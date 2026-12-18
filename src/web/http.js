'use strict';

const { isAppError } = require('../domain/errors');

function sendError(res, error) {
  if (isAppError(error)) {
    return res.status(error.statusCode).json({ error: error.message, ...error.details });
  }
  console.error(error);
  if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
    return res.status(409).json({ error: '数据已存在，请勿重复提交' });
  }
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ error: '请求体不是合法 JSON' });
  }
  return res.status(500).json({ error: '服务器内部错误' });
}

function wrap(handler) {
  return (req, res, next) => {
    try {
      const result = handler(req, res, next);
      if (result && typeof result.then === 'function') {
        result.catch(next);
      }
    } catch (error) {
      next(error);
    }
  };
}

module.exports = { sendError, wrap };
