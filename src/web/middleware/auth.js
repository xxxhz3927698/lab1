'use strict';

const { services, repositories } = require('../../container');
const {
  SESSION_HOURS,
  hashToken,
  nowIso,
  parseCookies,
} = require('../../infrastructure/security');
const { unauthorized, forbidden } = require('../../domain/errors');

const COOKIE_NAME = 'sid';

function attachUser(req, _res, next) {
  const cookies = parseCookies(req.headers.cookie || '');
  const token = cookies[COOKIE_NAME];
  if (token) {
    const session = repositories.session.findValid(hashToken(token), nowIso());
    if (session) {
      req.sessionId = session.id;
      req.user = session.user;
    }
  }
  next();
}

function requireAuth(req, _res, next) {
  if (!req.user) return next(unauthorized());
  return next();
}

function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role)) return next(forbidden());
    return next();
  };
}

function setSessionCookie(res, token) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === 'true',
    maxAge: SESSION_HOURS * 60 * 60 * 1000,
    path: '/',
  });
}

function clearSessionCookie(res) {
  res.clearCookie(COOKIE_NAME, { path: '/' });
}

module.exports = {
  COOKIE_NAME,
  attachUser,
  requireAuth,
  requireRole,
  setSessionCookie,
  clearSessionCookie,
  services,
};
