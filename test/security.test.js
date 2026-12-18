'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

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

async function request(pathname, options = {}) {
  const response = await fetch(baseUrl + pathname, options);
  const data = await response.json().catch(() => ({}));
  return { response, data };
}

test('unknown account login returns 401 instead of throwing null dereference', async () => {
  const { response, data } = await request('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ account: 'ghost_user_404', password: 'Password123' }),
  });
  assert.equal(response.status, 401);
  assert.match(data.error, /账号或密码错误/);
});

test('search query containing quote is parameterized and does not cause SQL error', async () => {
  const query = encodeURIComponent("' OR 1=1 --");
  const { response } = await request('/api/products?q=' + query);
  assert.equal(response.status, 200);
});

test('unsafe debug endpoints are removed', async () => {
  const evalResult = await request('/api/debug/eval?expr=1%2B2');
  assert.equal(evalResult.response.status, 404);
  const fileResult = await request('/api/debug/file?name=..%2F..%2Fpackage.json');
  assert.equal(fileResult.response.status, 404);
});

test('market page no longer assigns URL parameter to innerHTML', () => {
  const source = fs.readFileSync(
    path.join(__dirname, '..', 'public', 'market.js'),
    'utf8',
  );
  assert.doesNotMatch(source, /innerHTML\s*=\s*injectedTitle/);
  assert.doesNotMatch(source, /new URLSearchParams\(location\.search\)\.get\('title'\)/);
  assert.match(source, /escapeHtml\(product\.title\)/);
});
