'use strict';

const { transaction } = require('../infrastructure/db');
const { nowIso } = require('../infrastructure/security');
const { text, parseVersion, parsePage } = require('../infrastructure/validators');
const { badRequest, notFound, conflict } = require('../domain/errors');
const { Page } = require('../domain/Page');
const { ProductStatus, ProductStatuses } = require('../domain/enums');

class ReviewService {
  constructor({ productRepository, reservationRepository, moderationRepository, logService }) {
    this.products = productRepository;
    this.reservations = reservationRepository;
    this.moderation = moderationRepository;
    this.logs = logService;
  }

  listPending(query = {}) {
    const { page, pageSize, offset } = parsePage(query, { defaultPageSize: 20, maxPageSize: 50 });
    const result = this.products.listPending({
      q: text(query.q),
      offset,
      limit: pageSize,
    });
    return new Page({
      items: result.items.map((product) => product.toPublic({ includePrivate: true })),
      total: result.total,
      page,
      pageSize,
    });
  }

  approve(admin, productId, versionInput, context = {}) {
    const id = Number(productId);
    const version = parseVersion(versionInput);
    if (!Number.isInteger(id) || id <= 0) throw badRequest('商品编号不合法');
    if (version === null) throw badRequest('缺少有效的商品版本号');

    const existing = this.products.findRawById(id);
    if (!existing) throw notFound('商品不存在');
    if (existing.status !== ProductStatus.PENDING_REVIEW) {
      throw conflict('商品不在待审核状态', { currentStatus: existing.status });
    }
    existing.assertVersion(version);

    return transaction(() => {
      const now = nowIso();
      const changes = this.products.approve({ id, version, now });
      if (changes !== 1) throw conflict('商品已被其他管理员处理，请刷新后重试');
      this.moderation.save({ productId: id, adminId: admin.id, action: 'APPROVE', reason: '' });
      this.logs.record({
        actorId: admin.id,
        actorRole: admin.role,
        actionType: 'PRODUCT_APPROVE',
        targetType: 'PRODUCT',
        targetId: id,
        beforeState: { status: existing.status, version: existing.version },
        afterState: { status: ProductStatus.ON_SALE, version: existing.version + 1 },
        ...context,
      });
      return this.products.findById(id);
    });
  }

  reject(admin, productId, reasonInput, versionInput, context = {}) {
    const id = Number(productId);
    const version = parseVersion(versionInput);
    const reason = text(reasonInput);
    if (!Number.isInteger(id) || id <= 0) throw badRequest('商品编号不合法');
    if (version === null) throw badRequest('缺少有效的商品版本号');
    if (reason.length < 2 || reason.length > 500) {
      throw badRequest('驳回理由长度必须为 2-500 个字符');
    }

    const existing = this.products.findRawById(id);
    if (!existing) throw notFound('商品不存在');
    if (existing.status !== ProductStatus.PENDING_REVIEW) {
      throw conflict('商品不在待审核状态', { currentStatus: existing.status });
    }
    existing.assertVersion(version);

    return transaction(() => {
      const now = nowIso();
      const changes = this.products.reject({ id, version, reason, now });
      if (changes !== 1) throw conflict('商品已被其他管理员处理，请刷新后重试');
      this.moderation.save({
        productId: id,
        adminId: admin.id,
        action: 'REJECT',
        reason,
      });
      this.logs.record({
        actorId: admin.id,
        actorRole: admin.role,
        actionType: 'PRODUCT_REJECT',
        targetType: 'PRODUCT',
        targetId: id,
        beforeState: { status: existing.status, version: existing.version },
        afterState: { status: ProductStatus.REJECTED, version: existing.version + 1 },
        reason,
        ...context,
      });
      return this.products.findById(id);
    });
  }

  listAdminProducts(query = {}) {
    const { page, pageSize, offset } = parsePage(query, { defaultPageSize: 20, maxPageSize: 50 });
    const status = text(query.status).toUpperCase();
    if (status && !ProductStatuses.has(status)) throw badRequest('商品状态不合法');
    const result = this.products.listForAdmin({
      status,
      q: text(query.q),
      offset,
      limit: pageSize,
    });
    return new Page({
      items: result.items.map((product) => product.toPublic({ includePrivate: true })),
      total: result.total,
      page,
      pageSize,
    });
  }

  removeViolation(admin, productId, reasonInput, versionInput, context = {}) {
    const id = Number(productId);
    const version = parseVersion(versionInput);
    const reason = text(reasonInput);
    if (!Number.isInteger(id) || id <= 0) throw badRequest('商品编号不合法');
    if (version === null) throw badRequest('缺少有效的商品版本号');
    if (reason.length < 2 || reason.length > 500) {
      throw badRequest('违规处理理由长度必须为 2-500 个字符');
    }

    const existing = this.products.findRawById(id);
    if (!existing) throw notFound('商品不存在');
    if (![
      ProductStatus.ON_SALE,
      ProductStatus.PENDING_REVIEW,
      ProductStatus.RESERVED,
    ].includes(existing.status)) {
      throw conflict('当前状态不允许违规移除', { currentStatus: existing.status });
    }
    existing.assertVersion(version);

    return transaction(() => {
      const now = nowIso();
      const changes = this.products.removeForViolation({ id, version, reason, now });
      if (changes !== 1) throw conflict('商品已被处理，请刷新后重试');
      const cancelled = this.reservations.cancelActiveForProduct(
        id,
        now,
        `商品违规移除：${reason}`,
      );
      this.moderation.save({
        productId: id,
        adminId: admin.id,
        action: 'VIOLATION_REMOVE',
        reason,
      });
      this.logs.record({
        actorId: admin.id,
        actorRole: admin.role,
        actionType: 'PRODUCT_VIOLATION_REMOVE',
        targetType: 'PRODUCT',
        targetId: id,
        beforeState: { status: existing.status, version: existing.version },
        afterState: {
          status: ProductStatus.VIOLATION_REMOVED,
          version: existing.version + 1,
          cancelledReservations: cancelled,
        },
        reason,
        ...context,
      });
      return this.products.findById(id);
    });
  }
}

module.exports = { ReviewService };
