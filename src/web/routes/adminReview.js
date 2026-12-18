'use strict';

const express = require('express');
const { wrap } = require('../http');
const { requireRole, services } = require('../middleware/auth');
const { buildContext } = require('../../infrastructure/requestContext');

const router = express.Router();
router.use(requireRole('ADMIN'));

router.get('/review/products', wrap((req, res) => {
  const page = services.review.listPending(req.query);
  res.json(page.toJSON());
}));

router.post('/review/products/:id/approve', wrap((req, res) => {
  const product = services.review.approve(
    req.user,
    req.params.id,
    req.body?.version,
    buildContext(req),
  );
  res.json({ product: product.toPublic({ includePrivate: true }) });
}));

router.post('/review/products/:id/reject', wrap((req, res) => {
  const body = req.body || {};
  const product = services.review.reject(
    req.user,
    req.params.id,
    body.reason,
    body.version,
    buildContext(req),
  );
  res.json({ product: product.toPublic({ includePrivate: true }) });
}));

module.exports = router;
