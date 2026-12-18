'use strict';

class Category {
  constructor(row = {}) {
    this.categoryId = Number(row.id ?? row.category_id ?? row.categoryId);
    this.name = row.name || '';
    this.status = row.status || 'ACTIVE';
    this.sortOrder = Number(row.sort_order ?? row.sortOrder ?? 0);
  }

  get id() {
    return this.categoryId;
  }

  isEnabled() {
    return this.status === 'ACTIVE';
  }

  toPublic() {
    return { id: this.categoryId, name: this.name };
  }

  static fromRow(row) {
    return row ? new Category(row) : null;
  }
}

module.exports = { Category };
