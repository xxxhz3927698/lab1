'use strict';

const { UserRole, UserStatus } = require('./enums');

const ACTION_ROLES = Object.freeze({
  'product:create': [UserRole.SELLER],
  'product:update': [UserRole.SELLER],
  'product:submit': [UserRole.SELLER],
  'product:delist': [UserRole.SELLER],
  'product:review': [UserRole.ADMIN],
  'product:violation': [UserRole.ADMIN],
  'reservation:create': [UserRole.BUYER],
  'reservation:confirm': [UserRole.SELLER],
  'reservation:complete': [UserRole.SELLER],
  'reservation:reject': [UserRole.SELLER],
  'user:manage': [UserRole.ADMIN],
  'log:query': [UserRole.ADMIN],
  'stats:seller': [UserRole.SELLER],
  'stats:platform': [UserRole.ADMIN],
});

class User {
  constructor(row = {}) {
    this.userId = Number(row.id ?? row.user_id ?? row.userId);
    this.account = row.account || '';
    this.passwordHash = row.password_hash ?? row.passwordHash ?? '';
    this.passwordSalt = row.password_salt ?? row.passwordSalt ?? '';
    this.role = row.role;
    this.status = row.status || UserStatus.ACTIVE;
    this.displayName = row.display_name ?? row.displayName ?? '';
    this.contact = row.contact || '';
    this.failedAttempts = Number(row.failed_attempts ?? row.failedAttempts ?? 0);
    this.lockedUntil = row.locked_until ?? row.lockedUntil ?? null;
    this.createdAt = row.created_at ?? row.createdAt ?? null;
    this.productCount = Number(row.product_count ?? row.productCount ?? 0);
  }

  get id() {
    return this.userId;
  }

  isActive() {
    return this.status === UserStatus.ACTIVE;
  }

  isLocked(now = Date.now()) {
    return Boolean(this.lockedUntil && new Date(this.lockedUntil).getTime() > now);
  }

  can(action) {
    if (!this.isActive()) return false;
    const roles = ACTION_ROLES[action];
    return Array.isArray(roles) && roles.includes(this.role);
  }

  toPublic() {
    return {
      id: this.userId,
      account: this.account,
      role: this.role,
      displayName: this.displayName,
      contact: this.contact,
      status: this.status,
      createdAt: this.createdAt,
    };
  }

  toAdminSummary() {
    return {
      id: this.userId,
      account: this.account,
      role: this.role,
      status: this.status,
      displayName: this.displayName,
      contact: this.contact,
      createdAt: this.createdAt,
      productCount: this.productCount,
    };
  }

  static fromRow(row) {
    if (!row) return null;
    if (row.role === UserRole.BUYER) return new Buyer(row);
    if (row.role === UserRole.SELLER) return new Seller(row);
    if (row.role === UserRole.ADMIN) return new Admin(row);
    return new User(row);
  }
}

class Buyer extends User {
  canReserve() {
    return this.role === UserRole.BUYER && this.isActive();
  }
}

class Seller extends User {
  canPublish() {
    return this.role === UserRole.SELLER && this.isActive();
  }
}

class Admin extends User {
  canReview() {
    return this.role === UserRole.ADMIN && this.isActive();
  }
}

module.exports = { User, Buyer, Seller, Admin, ACTION_ROLES };
