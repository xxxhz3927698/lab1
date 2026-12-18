'use strict';

const express = require('express');
const { wrap } = require('../http');
const { requireRole, services } = require('../middleware/auth');
const { buildContext } = require('../../infrastructure/requestContext');

const router = express.Router();
router.use(requireRole('ADMIN'));

router.get('/users', wrap((req, res) => {
  const page = services.auth.listUsers(req.query);
  res.json(page.toJSON());
}));

router.post('/users/:id/disable', wrap((req, res) => {
  const result = services.auth.disableUser(req.user, req.params.id, buildContext(req));
  res.json(result);
}));

router.post('/users/:id/enable', wrap((req, res) => {
  const result = services.auth.enableUser(req.user, req.params.id, buildContext(req));
  res.json(result);
}));

module.exports = router;
