'use strict';

const {
  ProductStatus,
  PUBLIC_PRODUCT_STATUSES,
  VISIBLE_PRODUCT_STATUSES,
  PRODUCT_TRANSITIONS,
  canTransition,
} = require('./enums');
const { formatPrice } = require('./money');
const { conflict, forbidden } = require('./errors');

class Product {
  constructor(row = {}) {
    this.productId = Number(row.id ?? row.product_id ?? row.productId);
    this.sellerId = Number(row.seller_id ?? row.sellerId);
    this.categoryId = Number(row.category_id ?? row.categoryId);
    this.title = row.title || '';
    this.description = row.description || '';
    this.priceCents = Number(row.price_cents ?? row.priceCents);
    this.condition = row.condition || '';
    this.imageUrl = row.image_url ?? row.imageUrl ?? '';
    this.status = row.status || ProductStatus.DRAFT;
    this.version = Number(row.version || 1);
    this.reviewReason = row.review_reason ?? row.reviewReason ?? '';
    this.categoryName = row.category_name ?? row.categoryName ?? '';
    this.sellerName = row.seller_name ?? row.sellerName ?? '';
    this.sellerAccount = row.seller_account ?? row.sellerAccount ?? '';
    this.pendingCount = Number(row.pending_count ?? row.pendingCount ?? 0);
    this.createdAt = row.created_at ?? row.createdAt ?? null;
    this.updatedAt = row.updated_at ?? row.updatedAt ?? null;
    this.publishedAt = row.published_at ?? row.publishedAt ?? null;
    this.soldAt = row.sold_at ?? row.soldAt ?? null;
  }

  get id() {
    return this.productId;
  }

  isPublic() {
    return PUBLIC_PRODUCT_STATUSES.has(this.status);
  }

  isVisibleToPublic() {
    return VISIBLE_PRODUCT_STATUSES.has(this.status);
  }

  isReservable() {
    return this.status === ProductStatus.ON_SALE;
  }

  isOwnedBy(sellerId) {
    return this.sellerId === Number(sellerId);
  }

  assertOwner(sellerId) {
    if (!this.isOwnedBy(sellerId)) {
      throw forbidden('商品不存在');
    }
  }

  assertVersion(version) {
    if (this.version !== Number(version)) {
      throw conflict('商品已被修改，请刷新后重试', {
        currentVersion: this.version,
        currentStatus: this.status,
      });
    }
  }

  canTransitionTo(nextStatus) {
    return canTransition(PRODUCT_TRANSITIONS, this.status, nextStatus);
  }

  isEditable() {
    return [
      ProductStatus.DRAFT,
      ProductStatus.REJECTED,
      ProductStatus.OFF_SHELF,
      ProductStatus.ON_SALE,
    ].includes(this.status);
  }

  nextStatusAfterEdit() {
    return this.status === ProductStatus.ON_SALE
      ? ProductStatus.PENDING_REVIEW
      : ProductStatus.DRAFT;
  }

  toPublic({ includePrivate = false } = {}) {
    const product = {
      id: this.productId,
      sellerId: this.sellerId,
      seller: {
        id: this.sellerId,
        displayName: this.sellerName,
        account: this.sellerAccount,
      },
      category: {
        id: this.categoryId,
        name: this.categoryName,
      },
      title: this.title,
      description: this.description,
      price: formatPrice(this.priceCents),
      priceCents: this.priceCents,
      condition: this.condition,
      imageUrl: this.imageUrl,
      status: this.status,
      version: this.version,
      pendingReservations: this.pendingCount,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
      publishedAt: this.publishedAt,
      soldAt: this.soldAt,
    };
    if (includePrivate) {
      product.reviewReason = this.reviewReason || '';
    }
    return product;
  }

  static fromRow(row) {
    return row ? new Product(row) : null;
  }
}

module.exports = { Product };
