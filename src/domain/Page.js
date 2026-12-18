'use strict';

class Page {
  constructor({ items = [], total = 0, page = 1, pageSize = 10 }) {
    this.items = items;
    this.total = Number(total);
    this.page = Number(page);
    this.pageSize = Number(pageSize);
    this.hasMore = (this.page - 1) * this.pageSize + this.items.length < this.total;
  }

  map(mapper) {
    return new Page({
      items: this.items.map(mapper),
      total: this.total,
      page: this.page,
      pageSize: this.pageSize,
    });
  }

  toJSON() {
    return {
      items: this.items,
      total: this.total,
      page: this.page,
      pageSize: this.pageSize,
      hasMore: this.hasMore,
    };
  }
}

module.exports = { Page };
