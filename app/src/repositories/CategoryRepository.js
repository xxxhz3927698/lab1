'use strict';

const { db } = require('../infrastructure/db');
const { Category } = require('../domain/Category');

class CategoryRepository {
  constructor(database = db) {
    this.db = database;
  }

  findAllEnabled() {
    return this.db.prepare(`
      SELECT id, name, status, sort_order
      FROM categories
      WHERE status = 'ACTIVE'
      ORDER BY sort_order ASC, id ASC
    `).all().map(Category.fromRow);
  }

  findById(id) {
    const row = this.db.prepare('SELECT * FROM categories WHERE id = ?').get(Number(id));
    return Category.fromRow(row);
  }
}

module.exports = { CategoryRepository };
