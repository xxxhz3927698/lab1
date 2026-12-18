'use strict';

const express = require('express');
const { wrap } = require('../http');
const {
  requireAuth,
  setSessionCookie,
  clearSessionCookie,
  services,
} = require('../middleware/auth');
const { buildContext } = require('../../infrastructure/requestContext');

const router = express.Router();

router.post('/register', wrap((req, res) => {
  const { user, session } = services.auth.register(req.body || {}, buildContext(req));
  setSessionCookie(res, session.token);
  res.status(201).json({ user: user.toPublic(), expiresAt: session.expiresAt });
}));

router.post('/login', wrap((req, res) => {
  const { user, session } = services.auth.login(req.body || {}, buildContext(req));
  setSessionCookie(res, session.token);
  res.json({ user: user.toPublic(), expiresAt: session.expiresAt });
}));

router.post('/logout', wrap((req, res) => {
  services.auth.logout(req.user, req.sessionId, buildContext(req));
  clearSessionCookie(res);
  res.json({ ok: true });
}));

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user.toPublic() });
});

router.post('/change-password', requireAuth, wrap((req, res) => {
  const body = req.body || {};
  services.auth.changePassword(
    req.user.id,
    typeof body.currentPassword === 'string' ? body.currentPassword : '',
    typeof body.newPassword === 'string' ? body.newPassword : '',
    buildContext(req),
  );
  clearSessionCookie(res);
  res.json({ ok: true, message: '密码已修改，请重新登录' });
}));

module.exports = router;
