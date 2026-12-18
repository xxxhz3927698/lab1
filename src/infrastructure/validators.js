'use strict';

const { ProductConditions, UserRoles, UserRole } = require('../domain/enums');
const { parsePriceToCents } = require('../domain/money');

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeRole(role) {
  return text(role).toUpperCase();
}

function validateAccount(account) {
  const value = text(account);
  if (!/^[A-Za-z0-9_]{3,32}$/.test(value)) {
    return '账号必须为 3-32 位字母、数字或下划线';
  }
  return null;
}

function validatePassword(password) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 64) {
    return '密码长度必须为 8-64 位';
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return '密码必须同时包含字母和数字';
  }
  return null;
}

function validateDisplayName(name) {
  const value = text(name);
  if (value.length < 1 || value.length > 30) {
    return '昵称长度必须为 1-30 个字符';
  }
  return null;
}

function validateContact(contact) {
  const value = text(contact);
  if (value.length > 50) {
    return '联系方式不能超过 50 个字符';
  }
  return null;
}

function validateRole(role) {
  const value = normalizeRole(role);
  if (value === UserRole.ADMIN) {
    return '管理员账号不开放公开注册';
  }
  if (!UserRoles.has(value) || value === UserRole.ADMIN) {
    return '角色只能是买家或卖家';
  }
  return null;
}

function validateProductInput(body = {}) {
  const errors = [];
  const title = text(body.title);
  const description = text(body.description);
  const imageUrl = text(body.imageUrl);
  const condition = text(body.condition).toUpperCase();
  const categoryId = Number(body.categoryId);
  const priceResult = parsePriceToCents(body.price);

  if (title.length < 2 || title.length > 80) errors.push('标题长度必须为 2-80 个字符');
  if (description.length < 10 || description.length > 2000) {
    errors.push('描述长度必须为 10-2000 个字符');
  }
  if (!Number.isInteger(categoryId) || categoryId <= 0) errors.push('请选择商品分类');
  if (!ProductConditions.has(condition)) errors.push('成色不合法');
  if (priceResult.error) errors.push(priceResult.error);
  if (imageUrl.length > 500) errors.push('图片地址不能超过 500 个字符');

  return {
    errors,
    values: {
      title,
      description,
      imageUrl,
      condition,
      categoryId,
      priceCents: priceResult.cents,
    },
  };
}

function parseVersion(value) {
  const version = Number(value);
  return Number.isInteger(version) && version > 0 ? version : null;
}

function parsePage(query = {}, { defaultPageSize = 20, maxPageSize = 50 } = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const pageSize = Math.min(
    maxPageSize,
    Math.max(1, Number.parseInt(query.pageSize, 10) || defaultPageSize),
  );
  return { page, pageSize, offset: (page - 1) * pageSize };
}

function optionalCents(value, { allowZero = false } = {}) {
  if (value === undefined || value === null || value === '') return { value: null };
  if (allowZero && String(value).trim() === '0') return { value: 0 };
  const result = parsePriceToCents(value);
  if (result.error) return { error: result.error };
  return { value: result.cents };
}

function dateBoundary(value, endOfDay = false) {
  const raw = text(value);
  if (!raw) return { value: null };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return { error: '日期格式必须为 YYYY-MM-DD' };
  return { value: `${raw}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z` };
}

module.exports = {
  text,
  normalizeRole,
  validateAccount,
  validatePassword,
  validateDisplayName,
  validateContact,
  validateRole,
  validateProductInput,
  parseVersion,
  parsePage,
  optionalCents,
  dateBoundary,
};
