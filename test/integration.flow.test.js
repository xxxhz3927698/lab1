'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

process.env.DB_PATH = ':memory:';
process.env.ADMIN_PASSWORD = 'Admin@12345';
const app = require('../server');

let server;
let baseUrl;

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

function createClient() {
  let cookie = '';
  return async function request(pathname, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (cookie) headers.cookie = cookie;
    const response = await fetch(baseUrl + pathname, { ...options, headers });
    const setCookies = response.headers.getSetCookie?.() || [];
    if (setCookies.length > 0) {
      cookie = setCookies.map((item) => item.split(';')[0]).join('; ');
    }
    const data = await response.json().catch(() => ({}));
    return { response, data };
  };
}

test('integration: auth, product, review, search, reservation, stats and log modules', async () => {
  const seller = createClient();
  const buyer = createClient();
  const admin = createClient();

  // 1. 认证模块
  const sellerRegister = await seller('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      account: 'flow_seller',
      password: 'Password123',
      displayName: '流程卖家',
      role: 'SELLER',
    }),
  });
  assert.equal(sellerRegister.response.status, 201);
  const buyerRegister = await buyer('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      account: 'flow_buyer',
      password: 'Password123',
      displayName: '流程买家',
      role: 'BUYER',
    }),
  });
  assert.equal(buyerRegister.response.status, 201);
  const adminLogin = await admin('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ account: 'admin', password: 'Admin@12345' }),
  });
  assert.equal(adminLogin.response.status, 200);

  // 2. 商品模块：创建草稿并提交审核
  const created = await seller('/api/seller/products', {
    method: 'POST',
    body: JSON.stringify({
      title: '流程测试商品',
      categoryId: 1,
      price: '199.00',
      condition: 'GOOD',
      description: '用于集成测试的完整商品描述，支持线下验货。',
      imageUrl: '',
    }),
  });
  assert.equal(created.response.status, 201);
  const product = created.data.product;
  assert.equal(product.status, 'DRAFT');
  const submitted = await seller(`/api/seller/products/${product.id}/submit`, {
    method: 'POST',
    body: JSON.stringify({ version: product.version }),
  });
  assert.equal(submitted.response.status, 200);

  // 3. 审核模块
  const approved = await admin(`/api/admin/review/products/${product.id}/approve`, {
    method: 'POST',
    body: JSON.stringify({ version: submitted.data.product.version }),
  });
  assert.equal(approved.response.status, 200);
  assert.equal(approved.data.product.status, 'ON_SALE');

  // 4. 查询模块
  const search = await buyer('/api/products?q=' + encodeURIComponent('流程测试商品'));
  assert.equal(search.response.status, 200);
  assert.equal(search.data.total, 1);
  const detail = await buyer(`/api/products/${product.id}`);
  assert.equal(detail.data.canReserve, true);

  // 5. 预约与交易模块
  const reservation = await buyer('/api/reservations', {
    method: 'POST',
    body: JSON.stringify({
      productId: product.id,
      clientRequestId: 'flow-request-0001',
      message: '集成测试预约',
    }),
  });
  assert.equal(reservation.response.status, 201);
  const confirmed = await seller(
    `/api/seller/reservations/${reservation.data.reservation.id}/confirm`,
    { method: 'POST', body: JSON.stringify({ version: 1 }) },
  );
  assert.equal(confirmed.response.status, 200);
  assert.equal(confirmed.data.reservation.status, 'CONFIRMED');
  const completed = await seller(
    `/api/seller/reservations/${reservation.data.reservation.id}/complete`,
    { method: 'POST', body: JSON.stringify({ version: confirmed.data.reservation.version }) },
  );
  assert.equal(completed.response.status, 200);
  assert.equal(completed.data.reservation.status, 'COMPLETED');

  // 6. 统计模块
  const sellerStats = await seller('/api/stats/seller');
  assert.equal(sellerStats.response.status, 200);
  assert.ok(sellerStats.data.products.SOLD >= 1);
  assert.ok(sellerStats.data.reservations.completed >= 1);

  // 7. 日志模块
  const logs = await admin('/api/admin/logs?actionType=RESERVATION_COMPLETE');
  assert.equal(logs.response.status, 200);
  assert.ok(logs.data.total >= 1);
});
