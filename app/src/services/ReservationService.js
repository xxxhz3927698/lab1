'use strict';

const { transaction } = require('../infrastructure/db');
const {
  nowIso,
  isoPlusHours,
  isoPlusDays,
  PENDING_RESERVATION_HOURS,
  CONFIRMED_RESERVATION_DAYS,
} = require('../infrastructure/security');
const { text, parseVersion, parsePage } = require('../infrastructure/validators');
const { badRequest, forbidden, notFound, conflict } = require('../domain/errors');
const { Page } = require('../domain/Page');
const {
  ProductStatus,
  ReservationStatus,
  UserRole,
} = require('../domain/enums');

class ReservationService {
  constructor({ productRepository, reservationRepository, logService }) {
    this.products = productRepository;
    this.reservations = reservationRepository;
    this.logs = logService;
  }

  safeExpire() {
    try {
      this.expire();
    } catch (error) {
      console.error('expire reservations failed', error);
    }
  }

  create(buyer, body = {}, context = {}) {
    this.safeExpire();
    const productId = Number(body.productId);
    const message = text(body.message);
    const clientRequestId = text(body.clientRequestId);
    if (!Number.isInteger(productId) || productId <= 0) {
      throw badRequest('商品编号不合法');
    }
    if (clientRequestId.length < 8 || clientRequestId.length > 100) {
      throw badRequest('缺少有效的客户端请求编号');
    }
    if (message.length > 200) {
      throw badRequest('预约留言不能超过 200 个字符');
    }

    const existing = this.reservations.findByClientRequest(buyer.id, clientRequestId);
    if (existing) {
      if (existing.productId !== productId) {
        throw conflict('请求编号已用于其他商品');
      }
      return {
        reservation: this.reservations.findById(existing.id),
        replayed: true,
      };
    }

    const product = this.products.findRawById(productId);
    if (!product) throw notFound('商品不存在');
    if (product.sellerId === buyer.id) throw badRequest('不能预约自己发布的商品');
    if (product.status !== ProductStatus.ON_SALE) {
      throw conflict('商品当前不可预约', { currentStatus: product.status });
    }
    const active = this.reservations.findActive(buyer.id, productId);
    if (active) {
      throw conflict('你已经对该商品有一条进行中的预约', { reservationId: active.id });
    }

    try {
      const reservation = transaction(() => {
        const productNow = this.products.findByIdForUpdate(productId);
        if (!productNow) throw notFound('商品不存在');
        if (productNow.sellerId === buyer.id) throw badRequest('不能预约自己发布的商品');
        if (productNow.status !== ProductStatus.ON_SALE) {
          throw conflict('商品当前不可预约', { currentStatus: productNow.status });
        }
        const activeNow = this.reservations.findActive(buyer.id, productId);
        if (activeNow) throw conflict('你已经对该商品有一条进行中的预约');

        const created = this.reservations.insert({
          productId,
          buyerId: buyer.id,
          sellerId: productNow.sellerId,
          message,
          clientRequestId,
          expiresAt: isoPlusHours(PENDING_RESERVATION_HOURS),
        });
        this.logs.record({
          actorId: buyer.id,
          actorRole: buyer.role,
          actionType: 'RESERVATION_CREATE',
          targetType: 'RESERVATION',
          targetId: created.id,
          afterState: { status: ReservationStatus.PENDING, productId, message },
          ...context,
        });
        return created;
      });
      return { reservation, replayed: false };
    } catch (error) {
      if (String(error.message || '').includes('UNIQUE constraint failed')) {
        throw conflict('已有进行中的预约，请刷新后查看');
      }
      throw error;
    }
  }

  listForBuyer(buyer, query = {}) {
    this.safeExpire();
    const { page, pageSize, offset } = parsePage(query, { defaultPageSize: 20, maxPageSize: 50 });
    const result = this.reservations.listForBuyer({
      buyerId: buyer.id,
      status: text(query.status).toUpperCase(),
      q: text(query.q),
      offset,
      limit: pageSize,
    });
    return new Page({
      items: result.items.map((reservation) => reservation.toPublic()),
      total: result.total,
      page,
      pageSize,
    });
  }

  listForSeller(seller, query = {}) {
    this.safeExpire();
    const { page, pageSize, offset } = parsePage(query, { defaultPageSize: 20, maxPageSize: 50 });
    const productId = query.productId ? Number(query.productId) : null;
    if (productId !== null && (!Number.isInteger(productId) || productId <= 0)) {
      throw badRequest('商品编号不合法');
    }
    const result = this.reservations.listForSeller({
      sellerId: seller.id,
      status: text(query.status).toUpperCase(),
      productId,
      offset,
      limit: pageSize,
    });
    return new Page({
      items: result.items.map((reservation) => reservation.toPublic()),
      total: result.total,
      page,
      pageSize,
    });
  }

  get(reservationId, viewer) {
    const id = Number(reservationId);
    if (!Number.isInteger(id) || id <= 0) throw badRequest('预约编号不合法');
    const reservation = this.reservations.findById(id);
    if (!reservation) throw notFound('预约不存在');
    reservation.assertParticipant(viewer);
    return reservation;
  }

  getForSeller(seller, reservationId) {
    const id = Number(reservationId);
    if (!Number.isInteger(id) || id <= 0) throw badRequest('预约编号不合法');
    const reservation = this.reservations.findById(id);
    if (!reservation || reservation.sellerId !== seller.id) {
      throw notFound('预约不存在');
    }
    return reservation;
  }

  reject(seller, reservationId, versionInput, reasonInput, context = {}) {
    const id = Number(reservationId);
    const version = parseVersion(versionInput);
    const reason = text(reasonInput) || '卖家拒绝';
    if (!Number.isInteger(id) || id <= 0) throw badRequest('预约编号不合法');
    if (version === null) throw badRequest('缺少有效的预约版本号');
    if (reason.length < 2 || reason.length > 200) {
      throw badRequest('拒绝原因长度必须为 2-200 个字符');
    }

    const reservation = this.reservations.findById(id);
    if (!reservation || reservation.sellerId !== seller.id) {
      throw notFound('预约不存在');
    }
    if (reservation.status !== ReservationStatus.PENDING) {
      throw conflict('只有待确认预约可以拒绝', { currentStatus: reservation.status });
    }
    reservation.assertVersion(version);

    return transaction(() => {
      const now = nowIso();
      const changes = this.reservations.reject({ id, version, reason, now });
      if (changes !== 1) throw conflict('预约状态已变化，请刷新后重试');
      this.logs.record({
        actorId: seller.id,
        actorRole: seller.role,
        actionType: 'RESERVATION_REJECT',
        targetType: 'RESERVATION',
        targetId: id,
        beforeState: { status: ReservationStatus.PENDING, version },
        afterState: { status: ReservationStatus.REJECTED, version: version + 1 },
        reason,
        ...context,
      });
      return this.reservations.findById(id);
    });
  }

  confirm(seller, reservationId, versionInput, context = {}) {
    const id = Number(reservationId);
    const version = parseVersion(versionInput);
    if (!Number.isInteger(id) || id <= 0) throw badRequest('预约编号不合法');
    if (version === null) throw badRequest('缺少有效的预约版本号');

    const result = transaction(() => {
      const reservation = this.reservations.findById(id);
      if (!reservation || reservation.sellerId !== seller.id) return { notFound: true };
      if (reservation.version !== version) {
        return { conflict: '预约已被修改，请刷新后重试', currentVersion: reservation.version };
      }
      if (reservation.status !== ReservationStatus.PENDING) {
        return { conflict: '只有待确认预约可以确认', currentStatus: reservation.status };
      }

      const now = nowIso();
      if (reservation.isExpired()) {
        this.reservations.expire({
          id,
          version: reservation.version,
          fromStatus: ReservationStatus.PENDING,
          reason: '待确认超时',
          now,
        });
        return { expired: true };
      }

      const product = this.products.findByIdForUpdate(reservation.productId);
      if (!product || product.status !== ProductStatus.ON_SALE) {
        return {
          conflict: '商品当前不是在售状态，不能确认预约',
          currentStatus: product ? product.status : null,
        };
      }

      const changes = this.reservations.confirm({
        id,
        version,
        priceCents: product.priceCents,
        confirmedAt: now,
        expiresAt: isoPlusDays(CONFIRMED_RESERVATION_DAYS),
      });
      if (changes !== 1) return { conflict: '预约状态已变化，请刷新后重试' };
      const productChanges = this.products.markReserved(reservation.productId, now);
      if (productChanges !== 1) {
        throw conflict('商品状态已变化，不能确认预约');
      }
      const others = this.reservations.rejectOtherPending(
        reservation.productId,
        id,
        now,
        '商品已被其他预约确认',
      );
      this.logs.record({
        actorId: seller.id,
        actorRole: seller.role,
        actionType: 'RESERVATION_CONFIRM',
        targetType: 'RESERVATION',
        targetId: id,
        beforeState: { status: ReservationStatus.PENDING, version },
        afterState: {
          status: ReservationStatus.CONFIRMED,
          productId: reservation.productId,
          priceCents: product.priceCents,
        },
        ...context,
      });
      if (others > 0) {
        this.logs.record({
          actorId: seller.id,
          actorRole: seller.role,
          actionType: 'RESERVATION_REJECT_OTHERS',
          targetType: 'PRODUCT',
          targetId: reservation.productId,
          beforeState: { pendingCount: others },
          afterState: { pendingCount: 0 },
          reason: '商品已被其他预约确认',
          ...context,
        });
      }
      return { reservation: this.reservations.findById(id) };
    });

    if (result.notFound) throw notFound('预约不存在');
    if (result.expired) throw conflict('预约已过期');
    if (result.conflict) {
      throw conflict(result.conflict, {
        currentStatus: result.currentStatus,
        currentVersion: result.currentVersion,
      });
    }
    return result.reservation;
  }

  complete(seller, reservationId, versionInput, context = {}) {
    const id = Number(reservationId);
    const version = parseVersion(versionInput);
    if (!Number.isInteger(id) || id <= 0) throw badRequest('预约编号不合法');
    if (version === null) throw badRequest('缺少有效的预约版本号');

    const result = transaction(() => {
      const reservation = this.reservations.findById(id);
      if (!reservation || reservation.sellerId !== seller.id) return { notFound: true };
      if (reservation.version !== version) {
        return { conflict: '预约已被修改，请刷新后重试', currentVersion: reservation.version };
      }
      if (reservation.status !== ReservationStatus.CONFIRMED) {
        return { conflict: '只有已确认预约可以完成', currentStatus: reservation.status };
      }
      const product = this.products.findByIdForUpdate(reservation.productId);
      if (!product || product.status !== ProductStatus.RESERVED) {
        return {
          conflict: '商品当前不是已预订状态，不能完成交易',
          currentStatus: product ? product.status : null,
        };
      }

      const now = nowIso();
      const productChanges = this.products.markSold(reservation.productId, now);
      if (productChanges !== 1) throw conflict('商品状态已变化，不能完成交易');
      const changes = this.reservations.complete({ id, version, now });
      if (changes !== 1) throw conflict('预约状态已变化，请刷新后重试');
      this.logs.record({
        actorId: seller.id,
        actorRole: seller.role,
        actionType: 'RESERVATION_COMPLETE',
        targetType: 'RESERVATION',
        targetId: id,
        beforeState: { status: ReservationStatus.CONFIRMED, version },
        afterState: { status: ReservationStatus.COMPLETED, productId: reservation.productId },
        ...context,
      });
      return { reservation: this.reservations.findById(id) };
    });

    if (result.notFound) throw notFound('预约不存在');
    if (result.conflict) {
      throw conflict(result.conflict, {
        currentStatus: result.currentStatus,
        currentVersion: result.currentVersion,
      });
    }
    return result.reservation;
  }

  cancel(user, reservationId, versionInput, reasonInput, context = {}) {
    const id = Number(reservationId);
    const version = parseVersion(versionInput);
    const reason = text(reasonInput);
    if (!Number.isInteger(id) || id <= 0) throw badRequest('预约编号不合法');
    if (version === null) throw badRequest('缺少有效的预约版本号');

    const reservation = this.reservations.findById(id);
    if (!reservation) throw notFound('预约不存在');
    const isBuyer = reservation.buyerId === user.id;
    const isSeller = reservation.sellerId === user.id;
    if (!isBuyer && !isSeller) throw forbidden('没有权限取消该预约');
    if (reservation.status === ReservationStatus.PENDING && !isBuyer) {
      throw forbidden('卖家请使用拒绝操作处理待确认预约');
    }
    if (![ReservationStatus.PENDING, ReservationStatus.CONFIRMED].includes(reservation.status)) {
      throw conflict('当前预约状态不能取消', { currentStatus: reservation.status });
    }
    reservation.assertVersion(version);
    if (reservation.status === ReservationStatus.CONFIRMED
      && (reason.length < 2 || reason.length > 200)) {
      throw badRequest('取消已确认预约必须填写 2-200 个字符的原因');
    }

    const result = transaction(() => {
      const now = nowIso();
      if (reservation.status === ReservationStatus.CONFIRMED) {
        const product = this.products.findRawById(reservation.productId);
        if (!product || product.status !== ProductStatus.RESERVED) {
          return { conflict: '商品状态已变化，不能取消该预约' };
        }
        this.products.releaseReserved(reservation.productId, now);
      }
      const changes = this.reservations.cancel({
        id,
        version,
        fromStatuses: [reservation.status],
        reason: reason || '买家取消',
        now,
      });
      if (changes !== 1) return { conflict: '预约状态已变化，请刷新后重试' };
      this.logs.record({
        actorId: user.id,
        actorRole: user.role,
        actionType: reservation.status === ReservationStatus.CONFIRMED
          ? 'RESERVATION_CANCEL_CONFIRMED'
          : 'RESERVATION_CANCEL',
        targetType: 'RESERVATION',
        targetId: id,
        beforeState: {
          status: reservation.status,
          productId: reservation.productId,
          version: reservation.version,
        },
        afterState: { status: ReservationStatus.CANCELLED },
        reason: reason || null,
        ...context,
      });
      return { reservation: this.reservations.findById(id) };
    });

    if (result.conflict) throw conflict(result.conflict);
    return result.reservation;
  }

  cancelPendingForProduct(productId, reason, actor, context = {}) {
    const pending = this.reservations.listPendingForProduct(productId);
    if (pending.length === 0) return 0;
    const changes = this.reservations.cancelPendingForProduct(productId, nowIso(), reason);
    this.logs.record({
      actorId: actor ? actor.id : null,
      actorRole: actor ? actor.role : 'SYSTEM',
      actionType: 'RESERVATION_CANCEL_BY_PRODUCT',
      targetType: 'PRODUCT',
      targetId: Number(productId),
      beforeState: { pendingCount: pending.length },
      afterState: { pendingCount: 0 },
      reason,
      ...context,
    });
    return changes;
  }

  expire() {
    return transaction(() => {
      const now = nowIso();
      let expired = 0;
      for (const reservation of this.reservations.findExpiredPending(now)) {
        const changes = this.reservations.expire({
          id: reservation.id,
          version: reservation.version,
          fromStatus: ReservationStatus.PENDING,
          reason: '待确认超时',
          now,
        });
        if (changes) {
          this.logs.record({
            actorId: null,
            actorRole: 'SYSTEM',
            actionType: 'RESERVATION_EXPIRE',
            targetType: 'RESERVATION',
            targetId: reservation.id,
            beforeState: { status: ReservationStatus.PENDING, version: reservation.version },
            afterState: {
              status: ReservationStatus.EXPIRED,
              version: reservation.version + 1,
            },
            reason: '待确认超过 24 小时',
          });
          expired += 1;
        }
      }

      for (const reservation of this.reservations.findExpiredConfirmed(now)) {
        const changes = this.reservations.expire({
          id: reservation.id,
          version: reservation.version,
          fromStatus: ReservationStatus.CONFIRMED,
          reason: '交易超时未完成',
          now,
        });
        if (changes) {
          if (reservation.productStatus === ProductStatus.RESERVED) {
            this.products.releaseReserved(reservation.productId, now);
          }
          this.logs.record({
            actorId: null,
            actorRole: 'SYSTEM',
            actionType: 'RESERVATION_EXPIRE',
            targetType: 'RESERVATION',
            targetId: reservation.id,
            beforeState: { status: ReservationStatus.CONFIRMED, version: reservation.version },
            afterState: {
              status: ReservationStatus.EXPIRED,
              version: reservation.version + 1,
            },
            reason: '确认后 7 天未完成',
          });
          expired += 1;
        }
      }
      return expired;
    });
  }

  expireReservations() {
    return this.expire();
  }

  listBuyerReservations(buyer, query) {
    return this.listForBuyer(buyer, query);
  }

  listSellerReservations(seller, query) {
    return this.listForSeller(seller, query);
  }

  checkParticipant(reservation, user) {
    return Boolean(
      user
      && (reservation.belongsTo(user.id) || user.role === UserRole.ADMIN),
    );
  }
}

module.exports = { ReservationService };
