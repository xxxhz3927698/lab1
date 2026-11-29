'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { parsePriceToCents, formatPrice } = require('../src/domain/money');
const { Product } = require('../src/domain/Product');
const { Reservation } = require('../src/domain/Reservation');
const { User, Buyer, Seller, Admin } = require('../src/domain/User');
const { Page } = require('../src/domain/Page');
const { AppError } = require('../src/domain/errors');
const { validateProductInput } = require('../src/infrastructure/validators');

function productRow(overrides = {}) {
  return {
    id: 1,
    seller_id: 2,
    category_id: 3,
    category_name: '数码电子',
    seller_name: '卖家',
    seller_account: 'seller01',
    title: '机械键盘',
    description: '功能正常，支持线下验货',
    price_cents: 29900,
    condition: 'LIKE_NEW',
    image_url: '',
    status: 'ON_SALE',
    version: 4,
    review_reason: '',
    pending_count: 2,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-02T00:00:00.000Z',
    published_at: '2026-01-02T00:00:00.000Z',
    sold_at: null,
    ...overrides,
  };
}

function reservationRow(overrides = {}) {
  return {
    id: 10,
    product_id: 1,
    buyer_id: 3,
    seller_id: 2,
    product_title: '机械键盘',
    product_status: 'ON_SALE',
    product_image_url: '',
    product_price_cents: 29900,
    buyer_name: '买家',
    seller_name: '卖家',
    status: 'PENDING',
    message: '周末交易',
    price_cents: null,
    version: 1,
    expires_at: '2999-01-01T00:00:00.000Z',
    ...overrides,
  };
}

test('money helpers parse and format two-decimal prices', () => {
  assert.deepEqual(parsePriceToCents('299'), { cents: 29900 });
  assert.deepEqual(parsePriceToCents('299.9'), { cents: 29990 });
  assert.deepEqual(parsePriceToCents('0.01'), { cents: 1 });
  assert.match(parsePriceToCents('0').error, /大于 0/);
  assert.match(parsePriceToCents('12.345').error, /两位小数/);
  assert.equal(formatPrice(29990), '299.90');
});

test('product public mapping and state transitions are explicit', () => {
  const product = Product.fromRow(productRow());
  assert.equal(product.id, 1);
  assert.equal(product.isReservable(), true);
  assert.equal(product.isPublic(), true);
  assert.equal(product.canTransitionTo('PENDING_REVIEW'), true);
  assert.equal(product.canTransitionTo('SOLD'), false);
  assert.equal(product.nextStatusAfterEdit(), 'PENDING_REVIEW');

  const json = product.toPublic();
  assert.equal(json.price, '299.00');
  assert.equal(json.priceCents, 29900);
  assert.equal(json.category.name, '数码电子');
  assert.equal(json.pendingReservations, 2);
  assert.equal(Object.hasOwn(json, 'reviewReason'), false);
  assert.equal(product.toPublic({ includePrivate: true }).reviewReason, '');
});

test('product version mismatch raises a 409 application error', () => {
  const product = Product.fromRow(productRow());
  assert.throws(
    () => product.assertVersion(3),
    (error) => {
      assert.ok(error instanceof AppError);
      assert.equal(error.statusCode, 409);
      assert.equal(error.details.currentVersion, 4);
      assert.equal(error.details.currentStatus, 'ON_SALE');
      return true;
    },
  );
});

test('reservation exposes snapshot price, participant rules and expiry', () => {
  const reservation = Reservation.fromRow(reservationRow({ price_cents: 28800 }));
  assert.equal(reservation.isActive(), true);
  assert.equal(reservation.isPending(), true);
  assert.equal(reservation.isExpired(), false);
  assert.equal(reservation.belongsTo(3), true);
  assert.equal(reservation.belongsTo(99), false);

  const json = reservation.toPublic();
  assert.equal(json.price, '288.00');
  assert.equal(json.product.price, '299.00');
  assert.equal(json.buyer.displayName, '买家');

  const buyer = User.fromRow({ id: 3, role: 'BUYER', status: 'ACTIVE', account: 'b' });
  reservation.assertParticipant(buyer);
  assert.throws(
    () => reservation.assertParticipant(User.fromRow({ id: 4, role: 'BUYER', status: 'ACTIVE' })),
    (error) => error instanceof AppError && error.statusCode === 403,
  );

  const expired = Reservation.fromRow(reservationRow({
    expires_at: '2000-01-01T00:00:00.000Z',
  }));
  assert.equal(expired.isExpired(), true);
});

test('user roles map to logical subclasses and permissions', () => {
  const buyer = User.fromRow({ id: 1, role: 'BUYER', status: 'ACTIVE' });
  const seller = User.fromRow({ id: 2, role: 'SELLER', status: 'ACTIVE' });
  const admin = User.fromRow({ id: 3, role: 'ADMIN', status: 'ACTIVE' });
  assert.ok(buyer instanceof Buyer);
  assert.ok(seller instanceof Seller);
  assert.ok(admin instanceof Admin);
  assert.equal(buyer.can('reservation:create'), true);
  assert.equal(buyer.can('product:create'), false);
  assert.equal(seller.can('product:create'), true);
  assert.equal(admin.can('product:review'), true);
  assert.equal(admin.can('product:review'), true);

  const disabledAdmin = User.fromRow({ id: 4, role: 'ADMIN', status: 'DISABLED' });
  assert.equal(disabledAdmin.can('user:manage'), false);
});

test('page calculates hasMore consistently', () => {
  const page = new Page({ items: [1, 2], total: 5, page: 1, pageSize: 2 });
  assert.equal(page.hasMore, true);
  const last = new Page({ items: [5], total: 5, page: 3, pageSize: 2 });
  assert.equal(last.hasMore, false);
  assert.deepEqual(page.toJSON(), {
    items: [1, 2],
    total: 5,
    page: 1,
    pageSize: 2,
    hasMore: true,
  });
});

test('product input validation reports field errors and normalizes values', () => {
  const { errors, values } = validateProductInput({
    title: '机械键盘',
    description: '功能正常，支持线下验货，成色良好。',
    categoryId: 1,
    price: '299.00',
    condition: 'like_new',
    imageUrl: '',
  });
  assert.deepEqual(errors, []);
  assert.equal(values.condition, 'LIKE_NEW');
  assert.equal(values.priceCents, 29900);

  const invalid = validateProductInput({
    title: 'x',
    description: 'short',
    categoryId: 0,
    price: '0',
    condition: 'BAD',
  });
  assert.ok(invalid.errors.length >= 5);
});
