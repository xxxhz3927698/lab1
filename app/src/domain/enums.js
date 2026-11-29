'use strict';

const UserRole = Object.freeze({
  BUYER: 'BUYER',
  SELLER: 'SELLER',
  ADMIN: 'ADMIN',
});

const UserStatus = Object.freeze({
  ACTIVE: 'ACTIVE',
  DISABLED: 'DISABLED',
});

const ProductStatus = Object.freeze({
  DRAFT: 'DRAFT',
  PENDING_REVIEW: 'PENDING_REVIEW',
  ON_SALE: 'ON_SALE',
  RESERVED: 'RESERVED',
  SOLD: 'SOLD',
  OFF_SHELF: 'OFF_SHELF',
  REJECTED: 'REJECTED',
  VIOLATION_REMOVED: 'VIOLATION_REMOVED',
});

const ReservationStatus = Object.freeze({
  PENDING: 'PENDING',
  CONFIRMED: 'CONFIRMED',
  REJECTED: 'REJECTED',
  CANCELLED: 'CANCELLED',
  EXPIRED: 'EXPIRED',
  COMPLETED: 'COMPLETED',
});

const ProductCondition = Object.freeze({
  NEW: 'NEW',
  LIKE_NEW: 'LIKE_NEW',
  GOOD: 'GOOD',
  FAIR: 'FAIR',
});

const UserRoles = new Set(Object.values(UserRole));
const ProductStatuses = new Set(Object.values(ProductStatus));
const ReservationStatuses = new Set(Object.values(ReservationStatus));
const ProductConditions = new Set(Object.values(ProductCondition));

const PUBLIC_PRODUCT_STATUSES = new Set([
  ProductStatus.ON_SALE,
  ProductStatus.RESERVED,
]);

const VISIBLE_PRODUCT_STATUSES = new Set([
  ProductStatus.ON_SALE,
  ProductStatus.RESERVED,
  ProductStatus.SOLD,
]);

const ACTIVE_RESERVATION_STATUSES = new Set([
  ReservationStatus.PENDING,
  ReservationStatus.CONFIRMED,
]);

const PRODUCT_TRANSITIONS = Object.freeze({
  [ProductStatus.DRAFT]: [ProductStatus.PENDING_REVIEW],
  [ProductStatus.PENDING_REVIEW]: [
    ProductStatus.ON_SALE,
    ProductStatus.REJECTED,
    ProductStatus.DRAFT,
    ProductStatus.VIOLATION_REMOVED,
  ],
  [ProductStatus.ON_SALE]: [
    ProductStatus.PENDING_REVIEW,
    ProductStatus.OFF_SHELF,
    ProductStatus.RESERVED,
    ProductStatus.VIOLATION_REMOVED,
  ],
  [ProductStatus.RESERVED]: [
    ProductStatus.SOLD,
    ProductStatus.ON_SALE,
    ProductStatus.VIOLATION_REMOVED,
  ],
  [ProductStatus.OFF_SHELF]: [ProductStatus.PENDING_REVIEW],
  [ProductStatus.REJECTED]: [ProductStatus.DRAFT, ProductStatus.PENDING_REVIEW],
  [ProductStatus.SOLD]: [],
  [ProductStatus.VIOLATION_REMOVED]: [],
});

const RESERVATION_TRANSITIONS = Object.freeze({
  [ReservationStatus.PENDING]: [
    ReservationStatus.CONFIRMED,
    ReservationStatus.REJECTED,
    ReservationStatus.CANCELLED,
    ReservationStatus.EXPIRED,
  ],
  [ReservationStatus.CONFIRMED]: [
    ReservationStatus.COMPLETED,
    ReservationStatus.CANCELLED,
    ReservationStatus.EXPIRED,
  ],
  [ReservationStatus.REJECTED]: [],
  [ReservationStatus.CANCELLED]: [],
  [ReservationStatus.EXPIRED]: [],
  [ReservationStatus.COMPLETED]: [],
});

function canTransition(table, from, to) {
  const targets = table[from];
  return Array.isArray(targets) && targets.includes(to);
}

module.exports = {
  UserRole,
  UserStatus,
  ProductStatus,
  ReservationStatus,
  ProductCondition,
  UserRoles,
  ProductStatuses,
  ReservationStatuses,
  ProductConditions,
  PUBLIC_PRODUCT_STATUSES,
  VISIBLE_PRODUCT_STATUSES,
  ACTIVE_RESERVATION_STATUSES,
  PRODUCT_TRANSITIONS,
  RESERVATION_TRANSITIONS,
  canTransition,
};
