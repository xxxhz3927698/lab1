'use strict';

const {
  ReservationStatus,
  ACTIVE_RESERVATION_STATUSES,
  RESERVATION_TRANSITIONS,
  canTransition,
} = require('./enums');
const { formatPrice } = require('./money');
const { conflict, forbidden } = require('./errors');

class Reservation {
  constructor(row = {}) {
    this.reservationId = Number(row.id ?? row.reservation_id ?? row.reservationId);
    this.productId = Number(row.product_id ?? row.productId);
    this.buyerId = Number(row.buyer_id ?? row.buyerId);
    this.sellerId = Number(row.seller_id ?? row.sellerId);
    this.status = row.status || ReservationStatus.PENDING;
    this.message = row.message || '';
    this.priceCents = row.price_cents == null ? null : Number(row.price_cents);
    this.clientRequestId = row.client_request_id ?? row.clientRequestId ?? '';
    this.version = Number(row.version || 1);
    this.createdAt = row.created_at ?? row.createdAt ?? null;
    this.expiresAt = row.expires_at ?? row.expiresAt ?? null;
    this.confirmedAt = row.confirmed_at ?? row.confirmedAt ?? null;
    this.completedAt = row.completed_at ?? row.completedAt ?? null;
    this.closedAt = row.closed_at ?? row.closedAt ?? null;
    this.closeReason = row.close_reason ?? row.closeReason ?? '';

    this.productTitle = row.product_title ?? row.productTitle ?? '';
    this.productStatus = row.product_status ?? row.productStatus ?? '';
    this.productImageUrl = row.product_image_url ?? row.productImageUrl ?? '';
    this.productPriceCents = row.product_price_cents == null
      ? null
      : Number(row.product_price_cents);
    this.buyerName = row.buyer_name ?? row.buyerName ?? '';
    this.sellerName = row.seller_name ?? row.sellerName ?? '';
  }

  get id() {
    return this.reservationId;
  }

  isActive() {
    return ACTIVE_RESERVATION_STATUSES.has(this.status);
  }

  isPending() {
    return this.status === ReservationStatus.PENDING;
  }

  isConfirmed() {
    return this.status === ReservationStatus.CONFIRMED;
  }

  isExpired(now = Date.now()) {
    return Boolean(this.expiresAt && new Date(this.expiresAt).getTime() <= now);
  }

  belongsTo(userId) {
    const id = Number(userId);
    return this.buyerId === id || this.sellerId === id;
  }

  assertParticipant(user) {
    if (!user || (!this.belongsTo(user.id) && user.role !== 'ADMIN')) {
      throw forbidden('没有权限查看该预约');
    }
  }

  assertSeller(sellerId) {
    if (this.sellerId !== Number(sellerId)) {
      throw forbidden('预约不存在');
    }
  }

  assertVersion(version) {
    if (this.version !== Number(version)) {
      throw conflict('预约已被修改，请刷新后重试', { currentVersion: this.version });
    }
  }

  canTransitionTo(nextStatus) {
    return canTransition(RESERVATION_TRANSITIONS, this.status, nextStatus);
  }

  toPublic() {
    return {
      id: this.reservationId,
      product: {
        id: this.productId,
        title: this.productTitle,
        status: this.productStatus,
        imageUrl: this.productImageUrl,
        price: this.productPriceCents == null ? null : formatPrice(this.productPriceCents),
      },
      buyer: { id: this.buyerId, displayName: this.buyerName },
      seller: { id: this.sellerId, displayName: this.sellerName },
      status: this.status,
      message: this.message,
      price: this.priceCents == null ? null : formatPrice(this.priceCents),
      version: this.version,
      createdAt: this.createdAt,
      expiresAt: this.expiresAt,
      confirmedAt: this.confirmedAt,
      completedAt: this.completedAt,
      closedAt: this.closedAt,
      closeReason: this.closeReason,
    };
  }

  static fromRow(row) {
    return row ? new Reservation(row) : null;
  }
}

module.exports = { Reservation };
