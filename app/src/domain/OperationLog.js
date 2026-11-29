'use strict';

function parseState(value) {
  if (value == null || value === '') return null;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

class OperationLog {
  constructor(row = {}) {
    this.logId = Number(row.id ?? row.log_id ?? row.logId);
    this.actorId = row.actor_id == null ? null : Number(row.actor_id);
    this.actorName = row.actor_name || (row.actor_role === 'SYSTEM' ? '系统任务' : '未知用户');
    this.actorRole = row.actor_role ?? null;
    this.actionType = row.action_type || '';
    this.targetType = row.target_type ?? null;
    this.targetId = row.target_id == null ? null : Number(row.target_id);
    this.beforeState = parseState(row.before_state);
    this.afterState = parseState(row.after_state);
    this.reason = row.reason || '';
    this.requestId = row.request_id || '';
    this.ip = row.ip || '';
    this.createdAt = row.created_at ?? null;
  }

  toPublic() {
    return {
      id: this.logId,
      actorId: this.actorId,
      actorName: this.actorName,
      actorRole: this.actorRole,
      actionType: this.actionType,
      targetType: this.targetType,
      targetId: this.targetId,
      beforeState: this.beforeState,
      afterState: this.afterState,
      reason: this.reason,
      requestId: this.requestId,
      ip: this.ip,
      createdAt: this.createdAt,
    };
  }

  static fromRow(row) {
    return row ? new OperationLog(row) : null;
  }
}

module.exports = { OperationLog, parseState };
