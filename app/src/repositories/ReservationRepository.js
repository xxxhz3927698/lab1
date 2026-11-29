'use strict';

const { db } = require('../infrastructure/db');
const { Reservation } = require('../domain/Reservation');
const { ReservationStatus } = require('../domain/enums');

const RESERVATION_SELECT = `
  SELECT
    r.*,
    p.title AS product_title,
    p.price_cents AS product_price_cents,
    p.status AS product_status,
    p.image_url AS product_image_url,
    b.display_name AS buyer_name,
    s.display_name AS seller_name
  FROM reservations r
  JOIN products p ON p.id = r.product_id
  JOIN users b ON b.id = r.buyer_id
  JOIN users s ON s.id = r.seller_id
`;

class ReservationRepository {
  constructor(database = db) {
    this.db = database;
  }

  findById(id) {
    const row = this.db.prepare(RESERVATION_SELECT + ' WHERE r.id = ?').get(Number(id));
    return Reservation.fromRow(row);
  }

  findByIdForUpdate(id) {
    return this.findById(id);
  }

  findRawById(id) {
    const row = this.db.prepare('SELECT * FROM reservations WHERE id = ?').get(Number(id));
    return Reservation.fromRow(row);
  }

  findByClientRequest(buyerId, clientRequestId) {
    const row = this.db.prepare(
      'SELECT * FROM reservations WHERE buyer_id = ? AND client_request_id = ?',
    ).get(Number(buyerId), clientRequestId);
    return Reservation.fromRow(row);
  }

  findActive(buyerId, productId) {
    const row = this.db.prepare(`
      SELECT * FROM reservations
      WHERE product_id = ? AND buyer_id = ? AND status IN ('PENDING', 'CONFIRMED')
      LIMIT 1
    `).get(Number(productId), Number(buyerId));
    return Reservation.fromRow(row);
  }

  countConfirmed(productId) {
    return Number(this.db.prepare(
      "SELECT COUNT(*) AS count FROM reservations WHERE product_id = ? AND status = 'CONFIRMED'",
    ).get(Number(productId)).count);
  }

  insert({ productId, buyerId, sellerId, message, clientRequestId, expiresAt }) {
    const info = this.db.prepare(`
      INSERT INTO reservations (
        product_id, buyer_id, seller_id, status, message,
        client_request_id, version, expires_at
      ) VALUES (?, ?, ?, 'PENDING', ?, ?, 1, ?)
    `).run(
      Number(productId),
      Number(buyerId),
      Number(sellerId),
      message,
      clientRequestId,
      expiresAt,
    );
    return this.findById(Number(info.lastInsertRowid));
  }

  confirm({ id, version, priceCents, confirmedAt, expiresAt }) {
    return Number(this.db.prepare(`
      UPDATE reservations
      SET status = 'CONFIRMED', price_cents = ?, confirmed_at = ?,
          expires_at = ?, version = version + 1
      WHERE id = ? AND version = ? AND status = 'PENDING'
    `).run(priceCents, confirmedAt, expiresAt, Number(id), Number(version)).changes);
  }

  reject({ id, version, reason, now }) {
    return Number(this.db.prepare(`
      UPDATE reservations
      SET status = 'REJECTED', closed_at = ?, close_reason = ?, version = version + 1
      WHERE id = ? AND version = ? AND status = 'PENDING'
    `).run(now, reason, Number(id), Number(version)).changes);
  }

  complete({ id, version, now }) {
    return Number(this.db.prepare(`
      UPDATE reservations
      SET status = 'COMPLETED', completed_at = ?, version = version + 1
      WHERE id = ? AND version = ? AND status = 'CONFIRMED'
    `).run(now, Number(id), Number(version)).changes);
  }

  cancel({ id, version, fromStatuses, reason, now }) {
    const placeholders = fromStatuses.map(() => '?').join(', ');
    return Number(this.db.prepare(`
      UPDATE reservations
      SET status = 'CANCELLED', closed_at = ?, close_reason = ?,
          version = version + 1
      WHERE id = ? AND version = ? AND status IN (${placeholders})
    `).run(now, reason, Number(id), Number(version), ...fromStatuses).changes);
  }

  expire({ id, version, fromStatus, reason, now }) {
    return Number(this.db.prepare(`
      UPDATE reservations
      SET status = 'EXPIRED', closed_at = ?, close_reason = ?,
          version = version + 1
      WHERE id = ? AND version = ? AND status = ?
    `).run(now, reason, Number(id), Number(version), fromStatus).changes);
  }

  rejectOtherPending(productId, exceptId, now, reason) {
    return Number(this.db.prepare(`
      UPDATE reservations
      SET status = 'REJECTED', closed_at = ?, close_reason = ?,
          version = version + 1
      WHERE product_id = ? AND status = 'PENDING' AND id <> ?
    `).run(now, reason, Number(productId), Number(exceptId)).changes);
  }

  cancelPendingForProduct(productId, now, reason) {
    return Number(this.db.prepare(`
      UPDATE reservations
      SET status = 'CANCELLED', closed_at = ?, close_reason = ?,
          version = version + 1
      WHERE product_id = ? AND status = 'PENDING'
    `).run(now, reason, Number(productId)).changes);
  }

  cancelActiveForProduct(productId, now, reason) {
    return Number(this.db.prepare(`
      UPDATE reservations
      SET status = 'CANCELLED', closed_at = ?, close_reason = ?,
          version = version + 1
      WHERE product_id = ? AND status IN ('PENDING', 'CONFIRMED')
    `).run(now, reason, Number(productId)).changes);
  }

  listPendingForProduct(productId) {
    return this.db.prepare(
      "SELECT id, version FROM reservations WHERE product_id = ? AND status = 'PENDING'",
    ).all(Number(productId)).map(Reservation.fromRow);
  }

  listForBuyer({ buyerId, status, q, offset, limit }) {
    const where = ['r.buyer_id = ?'];
    const params = [Number(buyerId)];
    if (status) {
      where.push('r.status = ?');
      params.push(status);
    }
    if (q) {
      where.push('p.title LIKE ?');
      params.push(`%${q}%`);
    }
    const whereSql = where.join(' AND ');
    const total = Number(this.db.prepare(`
      SELECT COUNT(*) AS count FROM reservations r
      JOIN products p ON p.id = r.product_id
      WHERE ${whereSql}
    `).get(...params).count);
    const rows = this.db.prepare(`
      ${RESERVATION_SELECT}
      WHERE ${whereSql}
      ORDER BY r.created_at DESC, r.id DESC
      LIMIT ? OFFSET ?
    `).all(...params, limit, offset);
    return { items: rows.map(Reservation.fromRow), total };
  }

  listForSeller({ sellerId, status, productId, offset, limit }) {
    const where = ['r.seller_id = ?'];
    const params = [Number(sellerId)];
    if (status) {
      where.push('r.status = ?');
      params.push(status);
    }
    if (productId !== null) {
      where.push('r.product_id = ?');
      params.push(Number(productId));
    }
    const whereSql = where.join(' AND ');
    const total = Number(this.db.prepare(
      `SELECT COUNT(*) AS count FROM reservations r WHERE ${whereSql}`,
    ).get(...params).count);
    const rows = this.db.prepare(`
      ${RESERVATION_SELECT}
      WHERE ${whereSql}
      ORDER BY CASE r.status WHEN 'PENDING' THEN 0 WHEN 'CONFIRMED' THEN 1 ELSE 2 END,
               r.created_at DESC, r.id DESC
      LIMIT ? OFFSET ?
    `).all(...params, limit, offset);
    return { items: rows.map(Reservation.fromRow), total };
  }

  findExpiredPending(now) {
    return this.db.prepare(`
      SELECT id, version FROM reservations
      WHERE status = 'PENDING' AND expires_at <= ?
    `).all(now).map(Reservation.fromRow);
  }

  findExpiredConfirmed(now) {
    return this.db.prepare(`
      SELECT r.id, r.version, r.product_id, p.status AS product_status
      FROM reservations r
      JOIN products p ON p.id = r.product_id
      WHERE r.status = 'CONFIRMED' AND r.expires_at <= ?
    `).all(now).map(Reservation.fromRow);
  }

  countCreatedForSeller(sellerId, fromIso, toIso) {
    return Number(this.db.prepare(`
      SELECT COUNT(*) AS count FROM reservations
      WHERE seller_id = ? AND created_at >= ? AND created_at <= ?
    `).get(Number(sellerId), fromIso, toIso).count);
  }

  countConfirmedForSeller(sellerId, fromIso, toIso) {
    return Number(this.db.prepare(`
      SELECT COUNT(*) AS count FROM reservations
      WHERE seller_id = ? AND confirmed_at IS NOT NULL
        AND confirmed_at >= ? AND confirmed_at <= ?
    `).get(Number(sellerId), fromIso, toIso).count);
  }

  countCompletedForSeller(sellerId, fromIso, toIso) {
    return Number(this.db.prepare(`
      SELECT COUNT(*) AS count FROM reservations
      WHERE seller_id = ? AND completed_at IS NOT NULL
        AND completed_at >= ? AND completed_at <= ?
    `).get(Number(sellerId), fromIso, toIso).count);
  }

  countPendingNowForSeller(sellerId) {
    return Number(this.db.prepare(
      "SELECT COUNT(*) AS count FROM reservations WHERE seller_id = ? AND status = 'PENDING'",
    ).get(Number(sellerId)).count);
  }

  countTotal() {
    return Number(this.db.prepare('SELECT COUNT(*) AS count FROM reservations').get().count);
  }

  countCompleted() {
    return Number(this.db.prepare(
      "SELECT COUNT(*) AS count FROM reservations WHERE status = 'COMPLETED'",
    ).get().count);
  }

  dailyCompleted(fromIso, toIso) {
    return this.db.prepare(`
      SELECT substr(completed_at, 1, 10) AS date, COUNT(*) AS count
      FROM reservations
      WHERE status = 'COMPLETED' AND completed_at >= ? AND completed_at <= ?
      GROUP BY substr(completed_at, 1, 10)
      ORDER BY date ASC
    `).all(fromIso, toIso).map((row) => ({ date: row.date, count: Number(row.count) }));
  }

  static get statuses() {
    return ReservationStatus;
  }
}

module.exports = { ReservationRepository, RESERVATION_SELECT };
