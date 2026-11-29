'use strict';

const { text } = require('../infrastructure/validators');
const { badRequest } = require('../domain/errors');

class StatsService {
  constructor({ productRepository, reservationRepository, userRepository }) {
    this.products = productRepository;
    this.reservations = reservationRepository;
    this.users = userRepository;
  }

  parseRange(query = {}) {
    const now = new Date();
    const defaultFrom = new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000);
    const fromRaw = text(query.from);
    const toRaw = text(query.to);
    const from = fromRaw ? new Date(`${fromRaw}T00:00:00.000Z`) : defaultFrom;
    const to = toRaw ? new Date(`${toRaw}T23:59:59.999Z`) : now;
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      throw badRequest('日期格式必须为 YYYY-MM-DD');
    }
    if (from.getTime() > to.getTime()) {
      throw badRequest('开始日期不能晚于结束日期');
    }
    return {
      fromIso: from.toISOString(),
      toIso: to.toISOString(),
      fromDate: from.toISOString().slice(0, 10),
      toDate: to.toISOString().slice(0, 10),
    };
  }

  sellerStats(seller, query = {}) {
    const range = this.parseRange(query);
    const productStatuses = this.products.statusCountsForSeller(seller.id);
    const created = this.reservations.countCreatedForSeller(
      seller.id,
      range.fromIso,
      range.toIso,
    );
    const confirmed = this.reservations.countConfirmedForSeller(
      seller.id,
      range.fromIso,
      range.toIso,
    );
    const completed = this.reservations.countCompletedForSeller(
      seller.id,
      range.fromIso,
      range.toIso,
    );
    const pendingNow = this.reservations.countPendingNowForSeller(seller.id);
    const completionRate = confirmed === 0
      ? 0
      : Math.round((completed / confirmed) * 10000) / 100;
    return {
      range: { from: range.fromDate, to: range.toDate },
      products: productStatuses,
      reservations: { created, confirmed, completed, pendingNow },
      completionRate,
    };
  }

  platformStats(_admin, query = {}) {
    const range = this.parseRange(query);
    const productStatuses = this.products.statusCounts();
    const categories = this.products.categoryCounts();
    const dailyNewProducts = this.products.dailyNewProducts(range.fromIso, range.toIso);
    const dailyCompleted = this.reservations.dailyCompleted(range.fromIso, range.toIso);
    const users = this.users.roleStatusCounts();
    const totals = {
      products: Object.values(productStatuses).reduce((sum, value) => sum + value, 0),
      reservations: this.reservations.countTotal(),
      completed: this.reservations.countCompleted(),
    };
    return {
      range: { from: range.fromDate, to: range.toDate },
      products: productStatuses,
      categories,
      dailyNewProducts,
      dailyCompleted,
      users,
      totals,
    };
  }
}

module.exports = { StatsService };
