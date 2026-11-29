'use strict';

const { db } = require('../infrastructure/db');

class ModerationRepository {
  constructor(database = db) {
    this.db = database;
  }

  save({ productId, adminId, action, reason = '' }) {
    const info = this.db.prepare(`
      INSERT INTO moderation_records (product_id, admin_id, action, reason)
      VALUES (?, ?, ?, ?)
    `).run(Number(productId), Number(adminId), action, reason);
    return Number(info.lastInsertRowid);
  }
}

module.exports = { ModerationRepository };
