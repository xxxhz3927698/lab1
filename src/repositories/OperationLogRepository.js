'use strict';

const { db } = require('../infrastructure/db');
const { OperationLog } = require('../domain/OperationLog');

class OperationLogRepository {
  constructor(database = db) {
    this.db = database;
  }

  append({
    actorId = null,
    actorRole = null,
    actionType,
    targetType = null,
    targetId = null,
    beforeState = null,
    afterState = null,
    reason = null,
    requestId = null,
    ip = null,
    createdAt,
  }) {
    this.db.prepare(`
      INSERT INTO operation_logs (
        actor_id, actor_role, action_type, target_type, target_id,
        before_state, after_state, reason, request_id, ip, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      actorId,
      actorRole,
      actionType,
      targetType,
      targetId,
      beforeState == null ? null : JSON.stringify(beforeState),
      afterState == null ? null : JSON.stringify(afterState),
      reason,
      requestId,
      ip,
      createdAt,
    );
  }

  query({
    actorId = null,
    targetId = null,
    actionType = '',
    targetType = '',
    from = null,
    to = null,
    q = '',
    offset = 0,
    limit = 30,
  } = {}) {
    const where = [];
    const params = [];
    if (actorId !== null) {
      where.push('l.actor_id = ?');
      params.push(actorId);
    }
    if (targetId !== null) {
      where.push('l.target_id = ?');
      params.push(targetId);
    }
    if (actionType) {
      where.push('l.action_type = ?');
      params.push(actionType);
    }
    if (targetType) {
      where.push('l.target_type = ?');
      params.push(targetType);
    }
    if (from) {
      where.push('l.created_at >= ?');
      params.push(from);
    }
    if (to) {
      where.push('l.created_at <= ?');
      params.push(to);
    }
    if (q) {
      where.push('(l.request_id LIKE ? OR l.reason LIKE ? OR u.account LIKE ? OR u.display_name LIKE ?)');
      params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
    }
    const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const total = Number(this.db.prepare(`
      SELECT COUNT(*) AS count
      FROM operation_logs l LEFT JOIN users u ON u.id = l.actor_id
      ${whereSql}
    `).get(...params).count);
    const rows = this.db.prepare(`
      SELECT l.*, u.display_name AS actor_name, u.account AS actor_account
      FROM operation_logs l
      LEFT JOIN users u ON u.id = l.actor_id
      ${whereSql}
      ORDER BY l.created_at DESC, l.id DESC
      LIMIT ? OFFSET ?
    `).all(...params, limit, offset);
    return { items: rows.map(OperationLog.fromRow), total };
  }
}

module.exports = { OperationLogRepository };
