'use strict';

const { nowIso } = require('../infrastructure/security');
const { badRequest } = require('../domain/errors');
const { Page } = require('../domain/Page');
const { parsePage, dateBoundary, text } = require('../infrastructure/validators');

class LogService {
  constructor({ operationLogRepository }) {
    this.logs = operationLogRepository;
  }

  record({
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
  }) {
    this.logs.append({
      actorId,
      actorRole,
      actionType,
      targetType,
      targetId,
      beforeState,
      afterState,
      reason,
      requestId,
      ip,
      createdAt: nowIso(),
    });
  }

  query(query = {}) {
    const { page, pageSize, offset } = parsePage(query, { defaultPageSize: 30, maxPageSize: 100 });
    const actorId = query.actorId ? Number(query.actorId) : null;
    const targetId = query.targetId ? Number(query.targetId) : null;
    const actionType = text(query.actionType);
    const targetType = text(query.targetType).toUpperCase();
    const q = text(query.q);
    const from = dateBoundary(query.from, false);
    const to = dateBoundary(query.to, true);
    if (from.error) throw badRequest(from.error);
    if (to.error) throw badRequest(to.error);
    if (from.value && to.value && from.value > to.value) {
      throw badRequest('开始日期不能晚于结束日期');
    }
    if (actorId !== null && (!Number.isInteger(actorId) || actorId <= 0)) {
      throw badRequest('操作者编号不合法');
    }
    if (targetId !== null && (!Number.isInteger(targetId) || targetId <= 0)) {
      throw badRequest('目标编号不合法');
    }

    const result = this.logs.query({
      actorId,
      targetId,
      actionType,
      targetType,
      from: from.value,
      to: to.value,
      q,
      offset,
      limit: pageSize,
    });
    return new Page({
      items: result.items.map((item) => item.toPublic()),
      total: result.total,
      page,
      pageSize,
    });
  }
}

module.exports = { LogService };
