'use strict';

const {
  text,
  parsePage,
  optionalCents,
} = require('../infrastructure/validators');
const { badRequest, notFound } = require('../domain/errors');
const { Page } = require('../domain/Page');
const {
  ProductStatus,
  PUBLIC_PRODUCT_STATUSES,
  UserRole,
} = require('../domain/enums');

class SearchService {
  constructor({ productRepository, reservationRepository, categoryRepository }) {
    this.products = productRepository;
    this.reservations = reservationRepository;
    this.categories = categoryRepository;
  }

  listCategories() {
    return this.categories.findAllEnabled().map((category) => category.toPublic());
  }

  search(query = {}) {
    const { page, pageSize, offset } = parsePage(query, { defaultPageSize: 12, maxPageSize: 50 });
    const categoryId = query.categoryId ? Number(query.categoryId) : null;
    const status = text(query.status).toUpperCase();
    const sort = text(query.sort) || 'newest';
    if (categoryId !== null && (!Number.isInteger(categoryId) || categoryId <= 0)) {
      throw badRequest('分类参数不合法');
    }
    if (status && !PUBLIC_PRODUCT_STATUSES.has(status)) {
      throw badRequest('公开查询只能使用在售或已预订状态');
    }
    const minResult = optionalCents(query.minPrice, { allowZero: true });
    const maxResult = optionalCents(query.maxPrice, { allowZero: true });
    if (minResult.error) throw badRequest(minResult.error);
    if (maxResult.error) throw badRequest(maxResult.error);
    if (minResult.value !== null && maxResult.value !== null && minResult.value > maxResult.value) {
      throw badRequest('最低价不能大于最高价');
    }

    const statuses = status ? [status] : ['ON_SALE', 'RESERVED'];
    const result = this.products.searchPublic({
      statuses,
      q: text(query.q),
      categoryId,
      minCents: minResult.value,
      maxCents: maxResult.value,
      sort,
      offset,
      limit: pageSize,
    });
    return new Page({
      items: result.items.map((product) => product.toPublic()),
      total: result.total,
      page,
      pageSize,
    });
  }

  getDetail(productId, viewer = null) {
    const id = Number(productId);
    if (!Number.isInteger(id) || id <= 0) throw badRequest('商品编号不合法');
    const product = this.products.findById(id);
    if (!product) throw notFound('商品不存在');

    const isOwner = Boolean(viewer && viewer.id === product.sellerId);
    const isAdmin = Boolean(viewer && viewer.role === UserRole.ADMIN);
    if (!product.isVisibleToPublic() && !isOwner && !isAdmin) {
      throw notFound('商品不存在或不可见');
    }

    const activeReservation = viewer && viewer.role === UserRole.BUYER
      ? this.reservations.findActive(viewer.id, id)
      : null;
    const canReserve = Boolean(
      viewer
      && viewer.role === UserRole.BUYER
      && product.status === ProductStatus.ON_SALE
      && product.sellerId !== viewer.id
      && !activeReservation,
    );
    return {
      product: product.toPublic({ includePrivate: isOwner || isAdmin }),
      canReserve,
      activeReservationId: activeReservation ? activeReservation.id : null,
      viewer: viewer ? { id: viewer.id, role: viewer.role } : null,
    };
  }
}

module.exports = { SearchService };
