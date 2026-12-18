'use strict';

class AppError extends Error {
  constructor(message, statusCode = 400, details = {}) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

function badRequest(message, details = {}) {
  return new AppError(message, 400, details);
}

function unauthorized(message = '请先登录') {
  return new AppError(message, 401);
}

function forbidden(message = '没有权限执行此操作') {
  return new AppError(message, 403);
}

function notFound(message = '资源不存在') {
  return new AppError(message, 404);
}

function conflict(message, details = {}) {
  return new AppError(message, 409, details);
}

function locked(message, details = {}) {
  return new AppError(message, 423, details);
}

function isAppError(error) {
  return error instanceof AppError;
}

module.exports = {
  AppError,
  badRequest,
  unauthorized,
  forbidden,
  notFound,
  conflict,
  locked,
  isAppError,
};
