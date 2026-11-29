'use strict';

function parsePriceToCents(value) {
  if (value === null || value === undefined || value === '') {
    return { error: '请输入价格' };
  }
  const raw = typeof value === 'number' ? String(value) : String(value).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) {
    return { error: '价格必须是最多两位小数的正数' };
  }
  const [whole, fraction = ''] = raw.split('.');
  const cents = Number(whole) * 100 + Number((fraction + '00').slice(0, 2));
  if (!Number.isSafeInteger(cents) || cents <= 0) {
    return { error: '价格必须大于 0' };
  }
  if (cents > 100000000) {
    return { error: '价格不能超过 1,000,000 元' };
  }
  return { cents };
}

function formatPrice(cents) {
  return (Number(cents) / 100).toFixed(2);
}

module.exports = { parsePriceToCents, formatPrice };
