'use strict';

class ModerationRecord {
  constructor(row = {}) {
    this.recordId = Number(row.id ?? row.record_id ?? row.recordId);
    this.productId = Number(row.product_id ?? row.productId);
    this.adminId = Number(row.admin_id ?? row.adminId);
    this.action = row.action || '';
    this.reason = row.reason || '';
    this.createdAt = row.created_at ?? row.createdAt ?? null;
  }

  static fromRow(row) {
    return row ? new ModerationRecord(row) : null;
  }
}

module.exports = { ModerationRecord };
