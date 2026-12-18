'use strict';

const { db } = require('../infrastructure/db');
const { User } = require('../domain/User');
const { Session } = require('../domain/Session');

class SessionRepository {
  constructor(database = db) {
    this.db = database;
  }

  create(userId, tokenHash, expiresAt) {
    const info = this.db.prepare(`
      INSERT INTO sessions (user_id, token_hash, expires_at)
      VALUES (?, ?, ?)
    `).run(Number(userId), tokenHash, expiresAt);
    return new Session({ id: Number(info.lastInsertRowid), expiresAt });
  }

  findValid(tokenHash, now) {
    const row = this.db.prepare(`
      SELECT
        s.id AS session_id,
        s.expires_at,
        u.id,
        u.account,
        u.role,
        u.status,
        u.display_name,
        u.contact,
        u.created_at
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?
        AND s.revoked_at IS NULL
        AND s.expires_at > ?
        AND u.status = 'ACTIVE'
    `).get(tokenHash, now);
    if (!row) return null;
    return new Session({
      id: Number(row.session_id),
      expiresAt: row.expires_at,
      user: User.fromRow(row),
    });
  }

  revokeById(id) {
    if (!id) return;
    this.db.prepare('UPDATE sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL')
      .run(new Date().toISOString(), Number(id));
  }

  revokeAllForUser(userId, now) {
    this.db.prepare(
      'UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL',
    ).run(now, Number(userId));
  }
}

module.exports = { SessionRepository };
