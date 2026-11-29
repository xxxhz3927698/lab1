'use strict';

const express = require('express');
const { wrap } = require('../http');
const { requireRole, services } = require('../middleware/auth');
const { buildContext } = require('../../infrastructure/requestContext');

const router = express.Router();
router.use(requireRole('ADMIN'));

router.get('/products', wrap((req, res) => {
  const page = services.review.listAdminProducts(req.query);
  res.json(page.toJSON());
}));

router.post('/products/:id/violation', wrap((req, res) => {
  const body = req.body || {};
  const product = services.review.removeViolation(
    req.user,
    req.params.id,
    body.reason,
    body.version,
    buildContext(req),
  );
  res.json({ product: product.toPublic({ includePrivate: true }) });
}));

module.exports = router;
