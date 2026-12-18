'use strict';

const { db } = require('../infrastructure/db');
const { Product } = require('../domain/Product');
const { ProductStatus } = require('../domain/enums');

const PRODUCT_SELECT = `
  SELECT
    p.*,
    c.name AS category_name,
    u.display_name AS seller_name,
    u.account AS seller_account,
    (
      SELECT COUNT(*) FROM reservations r
      WHERE r.product_id = p.id AND r.status = 'PENDING'
    ) AS pending_count
  FROM products p
  JOIN categories c ON c.id = p.category_id
  JOIN users u ON u.id = p.seller_id
`;

class ProductRepository {
  constructor(database = db) {
    this.db = database;
  }

  findById(id) {
    const row = this.db.prepare(PRODUCT_SELECT + ' WHERE p.id = ?').get(Number(id));
    return Product.fromRow(row);
  }

  findByIdForUpdate(id) {
    return this.findById(id);
  }

  findRawById(id) {
    const row = this.db.prepare('SELECT * FROM products WHERE id = ?').get(Number(id));
    return Product.fromRow(row);
  }

  findOwnedById(id, sellerId) {
    const row = this.db.prepare(
      'SELECT * FROM products WHERE id = ? AND seller_id = ?',
    ).get(Number(id), Number(sellerId));
    return Product.fromRow(row);
  }

  insert(values) {
    const info = this.db.prepare(`
      INSERT INTO products (
        seller_id, category_id, title, description, price_cents,
        condition, image_url, status, version
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'DRAFT', 1)
    `).run(
      values.sellerId,
      values.categoryId,
      values.title,
      values.description,
      values.priceCents,
      values.condition,
      values.imageUrl,
    );
    return this.findById(Number(info.lastInsertRowid));
  }

  updateEditable({ id, sellerId, version, values, nextStatus, now }) {
    const info = this.db.prepare(`
      UPDATE products
      SET category_id = ?, title = ?, description = ?, price_cents = ?,
          condition = ?, image_url = ?, status = ?, version = version + 1,
          review_reason = NULL, published_at = NULL, updated_at = ?
      WHERE id = ? AND seller_id = ? AND version = ?
    `).run(
      values.categoryId,
      values.title,
      values.description,
      values.priceCents,
      values.condition,
      values.imageUrl,
      nextStatus,
      now,
      Number(id),
      Number(sellerId),
      Number(version),
    );
    return Number(info.changes);
  }

  submitForReview({ id, sellerId, version, now }) {
    const info = this.db.prepare(`
      UPDATE products
      SET status = 'PENDING_REVIEW', version = version + 1,
          review_reason = NULL, published_at = NULL, updated_at = ?
      WHERE id = ? AND seller_id = ? AND version = ?
        AND status IN ('DRAFT', 'REJECTED')
    `).run(now, Number(id), Number(sellerId), Number(version));
    return Number(info.changes);
  }

  approve({ id, version, now }) {
    const info = this.db.prepare(`
      UPDATE products
      SET status = 'ON_SALE', version = version + 1, review_reason = NULL,
          published_at = ?, updated_at = ?
      WHERE id = ? AND version = ? AND status = 'PENDING_REVIEW'
    `).run(now, now, Number(id), Number(version));
    return Number(info.changes);
  }

  reject({ id, version, reason, now }) {
    const info = this.db.prepare(`
      UPDATE products
      SET status = 'REJECTED', version = version + 1, review_reason = ?,
          published_at = NULL, updated_at = ?
      WHERE id = ? AND version = ? AND status = 'PENDING_REVIEW'
    `).run(reason, now, Number(id), Number(version));
    return Number(info.changes);
  }

  delist({ id, sellerId, version, now }) {
    const info = this.db.prepare(`
      UPDATE products
      SET status = 'OFF_SHELF', version = version + 1, updated_at = ?
      WHERE id = ? AND seller_id = ? AND version = ? AND status = 'ON_SALE'
    `).run(now, Number(id), Number(sellerId), Number(version));
    return Number(info.changes);
  }

  removeForViolation({ id, version, reason, now }) {
    const info = this.db.prepare(`
      UPDATE products
      SET status = 'VIOLATION_REMOVED', version = version + 1,
          review_reason = ?, published_at = NULL, updated_at = ?
      WHERE id = ? AND version = ?
        AND status IN ('ON_SALE', 'PENDING_REVIEW', 'RESERVED')
    `).run(reason, now, Number(id), Number(version));
    return Number(info.changes);
  }

  markReserved(id, now) {
    return Number(this.db.prepare(`
      UPDATE products
      SET status = 'RESERVED', version = version + 1, updated_at = ?
      WHERE id = ? AND status = 'ON_SALE'
    `).run(now, Number(id)).changes);
  }

  releaseReserved(id, now) {
    return Number(this.db.prepare(`
      UPDATE products
      SET status = 'ON_SALE', version = version + 1, updated_at = ?
      WHERE id = ? AND status = 'RESERVED'
    `).run(now, Number(id)).changes);
  }

  markSold(id, now) {
    return Number(this.db.prepare(`
      UPDATE products
      SET status = 'SOLD', sold_at = ?, version = version + 1, updated_at = ?
      WHERE id = ? AND status = 'RESERVED'
    `).run(now, now, Number(id)).changes);
  }

  searchPublic({ statuses, q, categoryId, minCents, maxCents, sort, offset, limit }) {
    const where = [];
    const params = [];
    where.push(`p.status IN (${statuses.map(() => '?').join(', ')})`);
    params.push(...statuses);
    if (q) {
      where.push('(p.title LIKE ? OR p.description LIKE ?)');
      params.push(`%${q}%`, `%${q}%`);
    }
    if (categoryId !== null) {
      where.push('p.category_id = ?');
      params.push(categoryId);
    }
    if (minCents !== null) {
      where.push('p.price_cents >= ?');
      params.push(minCents);
    }
    if (maxCents !== null) {
      where.push('p.price_cents <= ?');
      params.push(maxCents);
    }
    const orderBy = sort === 'price_asc'
      ? 'p.price_cents ASC, p.id DESC'
      : sort === 'price_desc'
        ? 'p.price_cents DESC, p.id DESC'
        : 'p.published_at DESC, p.id DESC';
    const whereSql = where.join(' AND ');
    const total = Number(this.db.prepare(
      `SELECT COUNT(*) AS count FROM products p WHERE ${whereSql}`,
    ).get(...params).count);
    const rows = this.db.prepare(`
      ${PRODUCT_SELECT}
      WHERE ${whereSql}
      ORDER BY ${orderBy}
      LIMIT ? OFFSET ?
    `).all(...params, limit, offset);
    return { items: rows.map(Product.fromRow), total };
  }

  listForSeller({ sellerId, status, q, offset, limit }) {
    const where = ['p.seller_id = ?'];
    const params = [Number(sellerId)];
    if (status) {
      where.push('p.status = ?');
      params.push(status);
    }
    if (q) {
      where.push('(p.title LIKE ? OR p.description LIKE ?)');
      params.push(`%${q}%`, `%${q}%`);
    }
    const whereSql = where.join(' AND ');
    const total = Number(this.db.prepare(
      `SELECT COUNT(*) AS count FROM products p WHERE ${whereSql}`,
    ).get(...params).count);
    const rows = this.db.prepare(`
      ${PRODUCT_SELECT}
      WHERE ${whereSql}
      ORDER BY p.updated_at DESC, p.id DESC
      LIMIT ? OFFSET ?
    `).all(...params, limit, offset);
    return { items: rows.map(Product.fromRow), total };
  }

  listPending({ q, offset, limit }) {
    const where = ["p.status = 'PENDING_REVIEW'"];
    const params = [];
    if (q) {
      where.push('(p.title LIKE ? OR u.display_name LIKE ?)');
      params.push(`%${q}%`, `%${q}%`);
    }
    const whereSql = where.join(' AND ');
    const total = Number(this.db.prepare(`
      SELECT COUNT(*) AS count
      FROM products p JOIN users u ON u.id = p.seller_id
      WHERE ${whereSql}
    `).get(...params).count);
    const rows = this.db.prepare(`
      ${PRODUCT_SELECT}
      WHERE ${whereSql}
      ORDER BY p.updated_at ASC, p.id ASC
      LIMIT ? OFFSET ?
    `).all(...params, limit, offset);
    return { items: rows.map(Product.fromRow), total };
  }

  listForAdmin({ status, q, offset, limit }) {
    const where = [];
    const params = [];
    if (status) {
      where.push('p.status = ?');
      params.push(status);
    }
    if (q) {
      where.push('(p.title LIKE ? OR u.display_name LIKE ? OR p.id = ?)');
      params.push(`%${q}%`, `%${q}%`, Number(q) || 0);
    }
    const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const total = Number(this.db.prepare(`
      SELECT COUNT(*) AS count
      FROM products p JOIN users u ON u.id = p.seller_id
      ${whereSql}
    `).get(...params).count);
    const rows = this.db.prepare(`
      ${PRODUCT_SELECT}
      ${whereSql}
      ORDER BY p.updated_at DESC, p.id DESC
      LIMIT ? OFFSET ?
    `).all(...params, limit, offset);
    return { items: rows.map(Product.fromRow), total };
  }

  statusCountsForSeller(sellerId) {
    const rows = this.db.prepare(
      'SELECT status, COUNT(*) AS count FROM products WHERE seller_id = ? GROUP BY status',
    ).all(Number(sellerId));
    return Object.fromEntries(rows.map((row) => [row.status, Number(row.count)]));
  }

  statusCounts() {
    const rows = this.db.prepare(
      'SELECT status, COUNT(*) AS count FROM products GROUP BY status',
    ).all();
    return Object.fromEntries(rows.map((row) => [row.status, Number(row.count)]));
  }

  categoryCounts() {
    return this.db.prepare(`
      SELECT c.name, COUNT(p.id) AS count
      FROM categories c LEFT JOIN products p ON p.category_id = c.id
      GROUP BY c.id, c.name ORDER BY c.sort_order, c.id
    `).all().map((row) => ({ name: row.name, count: Number(row.count) }));
  }

  dailyNewProducts(fromIso, toIso) {
    return this.db.prepare(`
      SELECT substr(created_at, 1, 10) AS date, COUNT(*) AS count
      FROM products
      WHERE created_at >= ? AND created_at <= ?
      GROUP BY substr(created_at, 1, 10)
      ORDER BY date ASC
    `).all(fromIso, toIso).map((row) => ({ date: row.date, count: Number(row.count) }));
  }

  countTotal() {
    return Number(this.db.prepare('SELECT COUNT(*) AS count FROM products').get().count);
  }

  countByStatus(status) {
    return Number(this.db.prepare(
      'SELECT COUNT(*) AS count FROM products WHERE status = ?',
    ).get(status).count);
  }

  static get statuses() {
    return ProductStatus;
  }
}

module.exports = { ProductRepository, PRODUCT_SELECT };
