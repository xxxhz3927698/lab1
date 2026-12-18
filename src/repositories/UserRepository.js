'use strict';

const { db } = require('../infrastructure/db');
const { User } = require('../domain/User');

class UserRepository {
  constructor(database = db) {
    this.db = database;
  }

  findById(id) {
    const row = this.db.prepare('SELECT * FROM users WHERE id = ?').get(Number(id));
    return User.fromRow(row);
  }

  findByAccount(account) {
    const row = this.db.prepare('SELECT * FROM users WHERE account = ?').get(account);
    return User.fromRow(row);
  }

  create({ account, passwordHash, passwordSalt, role, displayName, contact }) {
    const info = this.db.prepare(`
      INSERT INTO users (account, password_hash, password_salt, role, status, display_name, contact)
      VALUES (?, ?, ?, ?, 'ACTIVE', ?, ?)
    `).run(account, passwordHash, passwordSalt, role, displayName, contact);
    return this.findById(Number(info.lastInsertRowid));
  }

  updateFailedLogin(id, attempts, lockedUntil, now) {
    this.db.prepare(`
      UPDATE users
      SET failed_attempts = ?, locked_until = ?, updated_at = ?
      WHERE id = ?
    `).run(lockedUntil ? 0 : attempts, lockedUntil, now, Number(id));
  }

  resetLoginFailures(id, now) {
    this.db.prepare(`
      UPDATE users
      SET failed_attempts = 0, locked_until = NULL, updated_at = ?
      WHERE id = ?
    `).run(now, Number(id));
  }

  updatePassword(id, passwordHash, passwordSalt, now) {
    this.db.prepare(`
      UPDATE users
      SET password_hash = ?, password_salt = ?, updated_at = ?
      WHERE id = ?
    `).run(passwordHash, passwordSalt, now, Number(id));
  }

  setStatus(id, status, now, { resetFailures = false } = {}) {
    if (resetFailures) {
      this.db.prepare(`
        UPDATE users
        SET status = ?, failed_attempts = 0, locked_until = NULL, updated_at = ?
        WHERE id = ?
      `).run(status, now, Number(id));
      return;
    }
    this.db.prepare('UPDATE users SET status = ?, updated_at = ? WHERE id = ?')
      .run(status, now, Number(id));
  }

  countActiveAdmins() {
    return Number(this.db.prepare(
      "SELECT COUNT(*) AS count FROM users WHERE role = 'ADMIN' AND status = 'ACTIVE'",
    ).get().count);
  }

  roleStatusCounts() {
    return this.db.prepare(
      'SELECT role, status, COUNT(*) AS count FROM users GROUP BY role, status',
    ).all().map((row) => ({ role: row.role, status: row.status, count: Number(row.count) }));
  }

  search({ q = '', role = '', status = '', offset = 0, limit = 20 } = {}) {
    const where = [];
    const params = [];
    if (q) {
      where.push('(u.account LIKE ? OR u.display_name LIKE ?)');
      params.push(`%${q}%`, `%${q}%`);
    }
    if (role) {
      where.push('u.role = ?');
      params.push(role);
    }
    if (status) {
      where.push('u.status = ?');
      params.push(status);
    }
    const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const total = Number(this.db.prepare(
      `SELECT COUNT(*) AS count FROM users u ${whereSql}`,
    ).get(...params).count);
    const rows = this.db.prepare(`
      SELECT u.*,
        (SELECT COUNT(*) FROM products p WHERE p.seller_id = u.id) AS product_count
      FROM users u
      ${whereSql}
      ORDER BY u.created_at DESC, u.id DESC
      LIMIT ? OFFSET ?
    `).all(...params, limit, offset);
    return { items: rows.map(User.fromRow), total };
  }
}

module.exports = { UserRepository };
