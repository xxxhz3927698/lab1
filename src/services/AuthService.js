'use strict';

const { transaction } = require('../infrastructure/db');
const {
  SESSION_HOURS,
  MAX_LOGIN_FAILURES,
  LOCK_MINUTES,
  hashPassword,
  verifyPassword,
  hashToken,
  randomToken,
  nowIso,
  isoPlusHours,
  isoPlusMinutes,
} = require('../infrastructure/security');
const {
  text,
  normalizeRole,
  validateAccount,
  validatePassword,
  validateDisplayName,
  validateContact,
  validateRole,
  parsePage,
} = require('../infrastructure/validators');
const {
  badRequest,
  unauthorized,
  forbidden,
  notFound,
  conflict,
  locked,
} = require('../domain/errors');
const { Page } = require('../domain/Page');
const { UserStatus } = require('../domain/enums');

class AuthService {
  constructor({ userRepository, sessionRepository, logService }) {
    this.users = userRepository;
    this.sessions = sessionRepository;
    this.logs = logService;
  }

  createSession(userId) {
    const token = randomToken();
    const expiresAt = isoPlusHours(SESSION_HOURS);
    const session = this.sessions.create(userId, hashToken(token), expiresAt);
    session.token = token;
    return session;
  }

  register(input = {}, context = {}) {
    const account = text(input.account).toLowerCase();
    const password = typeof input.password === 'string' ? input.password : '';
    const displayName = text(input.displayName) || account;
    const contact = text(input.contact);
    const role = normalizeRole(input.role);

    const fieldErrors = [
      validateAccount(account),
      validatePassword(password),
      validateDisplayName(displayName),
      validateContact(contact),
      validateRole(role),
    ].filter(Boolean);
    if (fieldErrors.length > 0) {
      throw badRequest(fieldErrors[0], { fields: fieldErrors });
    }
    if (this.users.findByAccount(account)) {
      throw conflict('账号已存在，请更换账号');
    }

    const { salt, hash } = hashPassword(password);
    let createdUser;
    let session;
    transaction(() => {
      createdUser = this.users.create({
        account,
        passwordHash: hash,
        passwordSalt: salt,
        role,
        displayName,
        contact,
      });
      session = this.createSession(createdUser.id);
      this.logs.record({
        actorId: createdUser.id,
        actorRole: role,
        actionType: 'REGISTER',
        targetType: 'USER',
        targetId: createdUser.id,
        afterState: { account, role, status: UserStatus.ACTIVE },
        ...context,
      });
    });
    return { user: createdUser, session };
  }

  login(input = {}, context = {}) {
    const account = text(input.account).toLowerCase();
    const password = typeof input.password === 'string' ? input.password : '';
    const user = this.users.findByAccount(account);

    if (!user) {
      throw unauthorized('账号或密码错误');
    }
    if (user.status === UserStatus.DISABLED) {
      throw forbidden('账号已被禁用，请联系管理员');
    }
    if (user.isLocked()) {
      const seconds = Math.max(
        1,
        Math.ceil((new Date(user.lockedUntil).getTime() - Date.now()) / 1000),
      );
      throw locked('登录失败次数过多，账号已临时锁定', { retryAfterSeconds: seconds });
    }

    if (!verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      const nextAttempts = user.failedAttempts + 1;
      const shouldLock = nextAttempts >= MAX_LOGIN_FAILURES;
      const lockedUntil = shouldLock ? isoPlusMinutes(LOCK_MINUTES) : null;
      this.users.updateFailedLogin(
        user.id,
        nextAttempts,
        lockedUntil,
        nowIso(),
      );
      this.logs.record({
        actorId: user.id,
        actorRole: user.role,
        actionType: 'LOGIN_FAILED',
        targetType: 'USER',
        targetId: user.id,
        reason: shouldLock ? '连续失败达到上限，临时锁定' : '密码错误',
        ...context,
      });
      if (shouldLock) {
        throw locked(
          `连续登录失败 ${MAX_LOGIN_FAILURES} 次，账号已锁定 ${LOCK_MINUTES} 分钟`,
          { retryAfterSeconds: LOCK_MINUTES * 60 },
        );
      }
      throw unauthorized('账号或密码错误');
    }

    let session;
    transaction(() => {
      this.users.resetLoginFailures(user.id, nowIso());
      session = this.createSession(user.id);
      this.logs.record({
        actorId: user.id,
        actorRole: user.role,
        actionType: 'LOGIN',
        targetType: 'USER',
        targetId: user.id,
        ...context,
      });
    });
    return { user, session };
  }

  logout(user, sessionId, context = {}) {
    if (user) {
      this.sessions.revokeById(sessionId);
      this.logs.record({
        actorId: user.id,
        actorRole: user.role,
        actionType: 'LOGOUT',
        targetType: 'USER',
        targetId: user.id,
        ...context,
      });
    }
  }

  changePassword(userId, currentPassword, newPassword, context = {}) {
    const error = validatePassword(newPassword);
    if (error) throw badRequest(error);
    const user = this.users.findById(userId);
    if (!user || !verifyPassword(currentPassword, user.passwordSalt, user.passwordHash)) {
      throw unauthorized('当前密码错误');
    }
    if (currentPassword === newPassword) {
      throw badRequest('新密码不能与当前密码相同');
    }
    const { salt, hash } = hashPassword(newPassword);
    transaction(() => {
      this.users.updatePassword(user.id, hash, salt, nowIso());
      this.sessions.revokeAllForUser(user.id, nowIso());
      this.logs.record({
        actorId: user.id,
        actorRole: user.role,
        actionType: 'CHANGE_PASSWORD',
        targetType: 'USER',
        targetId: user.id,
        ...context,
      });
    });
  }

  listUsers(query = {}) {
    const { page, pageSize, offset } = parsePage(query, { defaultPageSize: 20, maxPageSize: 50 });
    const result = this.users.search({
      q: text(query.q),
      role: text(query.role).toUpperCase(),
      status: text(query.status).toUpperCase(),
      offset,
      limit: pageSize,
    });
    return new Page({
      items: result.items.map((user) => user.toAdminSummary()),
      total: result.total,
      page,
      pageSize,
    });
  }

  disableUser(actor, targetId, context = {}) {
    const id = Number(targetId);
    if (!Number.isInteger(id) || id <= 0) throw badRequest('用户编号不合法');
    const target = this.users.findById(id);
    if (!target) throw notFound('用户不存在');
    if (id === actor.id) throw badRequest('不能禁用自己');
    if (target.role === 'ADMIN') {
      if (target.isActive() && this.users.countActiveAdmins() <= 1) {
        throw conflict('不能禁用最后一个可用管理员');
      }
    }
    if (target.status === UserStatus.DISABLED) {
      return { user: target.toAdminSummary(), changed: false };
    }

    transaction(() => {
      const now = nowIso();
      this.users.setStatus(id, UserStatus.DISABLED, now);
      this.sessions.revokeAllForUser(id, now);
      this.logs.record({
        actorId: actor.id,
        actorRole: actor.role,
        actionType: 'USER_DISABLE',
        targetType: 'USER',
        targetId: id,
        beforeState: { status: UserStatus.ACTIVE },
        afterState: { status: UserStatus.DISABLED },
        ...context,
      });
    });
    target.status = UserStatus.DISABLED;
    return { user: target.toAdminSummary(), changed: true };
  }

  enableUser(actor, targetId, context = {}) {
    const id = Number(targetId);
    if (!Number.isInteger(id) || id <= 0) throw badRequest('用户编号不合法');
    const target = this.users.findById(id);
    if (!target) throw notFound('用户不存在');
    if (target.status === UserStatus.ACTIVE) {
      return { user: target.toAdminSummary(), changed: false };
    }
    transaction(() => {
      this.users.setStatus(id, UserStatus.ACTIVE, nowIso(), { resetFailures: true });
      this.logs.record({
        actorId: actor.id,
        actorRole: actor.role,
        actionType: 'USER_ENABLE',
        targetType: 'USER',
        targetId: id,
        beforeState: { status: UserStatus.DISABLED },
        afterState: { status: UserStatus.ACTIVE },
        ...context,
      });
    });
    target.status = UserStatus.ACTIVE;
    return { user: target.toAdminSummary(), changed: true };
  }

  checkPermission(user, action) {
    return Boolean(user && user.can(action));
  }
}

module.exports = { AuthService };
