'use strict';

const { transaction } = require('../infrastructure/db');
const { nowIso } = require('../infrastructure/security');
const {
  text,
  validateProductInput,
  parseVersion,
  parsePage,
} = require('../infrastructure/validators');
const { badRequest, notFound, conflict } = require('../domain/errors');
const { Page } = require('../domain/Page');
const { ProductStatuses, ProductStatus } = require('../domain/enums');

class ProductService {
  constructor({ productRepository, categoryRepository, reservationService, logService }) {
    this.products = productRepository;
    this.categories = categoryRepository;
    this.reservations = reservationService;
    this.logs = logService;
  }

  validateInput(body) {
    const { errors, values } = validateProductInput(body);
    if (errors.length > 0) throw badRequest(errors[0], { fields: errors });
    const category = this.categories.findById(values.categoryId);
    if (!category || !category.isEnabled()) {
      throw badRequest('商品分类不存在');
    }
    return values;
  }

  createDraft(seller, body, context = {}) {
    const values = this.validateInput(body);
    const product = transaction(() => {
      const created = this.products.insert({ sellerId: seller.id, ...values });
      this.logs.record({
        actorId: seller.id,
        actorRole: seller.role,
        actionType: 'PRODUCT_CREATE',
        targetType: 'PRODUCT',
        targetId: created.id,
        afterState: { status: 'DRAFT', title: created.title, priceCents: created.priceCents },
        ...context,
      });
      return created;
    });
    return product;
  }

  update(seller, productId, body, context = {}) {
    const id = Number(productId);
    const version = parseVersion(body?.version);
    if (!Number.isInteger(id) || id <= 0) throw badRequest('商品编号不合法');
    if (version === null) throw badRequest('缺少有效的商品版本号');

    const existing = this.products.findOwnedById(id, seller.id);
    if (!existing) throw notFound('商品不存在');
    existing.assertVersion(version);
    if (!existing.isEditable()) {
      throw conflict('当前商品状态不允许修改', { currentStatus: existing.status });
    }

    const values = this.validateInput(body);
    const nextStatus = existing.nextStatusAfterEdit();
    const updated = transaction(() => {
      const changes = this.products.updateEditable({
        id,
        sellerId: seller.id,
        version,
        values,
        nextStatus,
        now: nowIso(),
      });
      if (changes !== 1) throw conflict('商品已被修改，请刷新后重试');
      if (nextStatus === ProductStatus.PENDING_REVIEW) {
        this.reservations.cancelPendingForProduct(
          id,
          '商品修改后重新审核',
          seller,
          context,
        );
      }
      this.logs.record({
        actorId: seller.id,
        actorRole: seller.role,
        actionType: 'PRODUCT_UPDATE',
        targetType: 'PRODUCT',
        targetId: id,
        beforeState: { status: existing.status, version: existing.version },
        afterState: { status: nextStatus, version: existing.version + 1 },
        ...context,
      });
      return this.products.findById(id);
    });
    return updated;
  }

  submitForReview(seller, productId, versionInput, context = {}) {
    const id = Number(productId);
    const version = parseVersion(versionInput);
    if (!Number.isInteger(id) || id <= 0) throw badRequest('商品编号不合法');
    if (version === null) throw badRequest('缺少有效的商品版本号');

    const existing = this.products.findOwnedById(id, seller.id);
    if (!existing) throw notFound('商品不存在');
    existing.assertVersion(version);
    if (![ProductStatus.DRAFT, ProductStatus.REJECTED].includes(existing.status)) {
      throw conflict('当前商品状态不能提交审核', { currentStatus: existing.status });
    }

    return transaction(() => {
      const changes = this.products.submitForReview({
        id,
        sellerId: seller.id,
        version,
        now: nowIso(),
      });
      if (changes !== 1) throw conflict('商品已被修改，请刷新后重试');
      this.logs.record({
        actorId: seller.id,
        actorRole: seller.role,
        actionType: 'PRODUCT_SUBMIT',
        targetType: 'PRODUCT',
        targetId: id,
        beforeState: { status: existing.status, version: existing.version },
        afterState: { status: ProductStatus.PENDING_REVIEW, version: existing.version + 1 },
        ...context,
      });
      return this.products.findById(id);
    });
  }

  delist(seller, productId, versionInput, context = {}) {
    const id = Number(productId);
    const version = parseVersion(versionInput);
    if (!Number.isInteger(id) || id <= 0) throw badRequest('商品编号不合法');
    if (version === null) throw badRequest('缺少有效的商品版本号');

    const existing = this.products.findOwnedById(id, seller.id);
    if (!existing) throw notFound('商品不存在');
    existing.assertVersion(version);
    if (existing.status !== ProductStatus.ON_SALE) {
      throw conflict('只有已发布商品可以下架', { currentStatus: existing.status });
    }

    return transaction(() => {
      const changes = this.products.delist({
        id,
        sellerId: seller.id,
        version,
        now: nowIso(),
      });
      if (changes !== 1) throw conflict('商品已被修改，请刷新后重试');
      this.reservations.cancelPendingForProduct(id, '卖家下架商品', seller, context);
      this.logs.record({
        actorId: seller.id,
        actorRole: seller.role,
        actionType: 'PRODUCT_DELIST',
        targetType: 'PRODUCT',
        targetId: id,
        beforeState: { status: existing.status, version: existing.version },
        afterState: { status: ProductStatus.OFF_SHELF, version: existing.version + 1 },
        ...context,
      });
      return this.products.findById(id);
    });
  }

  getSellerProduct(seller, productId) {
    const id = Number(productId);
    if (!Number.isInteger(id) || id <= 0) throw badRequest('商品编号不合法');
    const owned = this.products.findOwnedById(id, seller.id);
    if (!owned) throw notFound('商品不存在');
    return this.products.findById(id);
  }

  listSellerProducts(seller, query = {}) {
    const { page, pageSize, offset } = parsePage(query, { defaultPageSize: 20, maxPageSize: 50 });
    const status = text(query.status).toUpperCase();
    if (status && !ProductStatuses.has(status)) {
      throw badRequest('商品状态不合法');
    }
    const result = this.products.listForSeller({
      sellerId: seller.id,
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
}

module.exports = { ProductService };
