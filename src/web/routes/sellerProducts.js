'use strict';

const express = require('express');
const { wrap } = require('../http');
const { requireRole, services } = require('../middleware/auth');
const { buildContext } = require('../../infrastructure/requestContext');

const router = express.Router();
router.use(requireRole('SELLER'));

router.get('/products', wrap((req, res) => {
  const page = services.product.listSellerProducts(req.user, req.query);
  res.json(page.toJSON());
}));

router.get('/products/:id', wrap((req, res) => {
  const product = services.product.getSellerProduct(req.user, req.params.id);
  res.json({ product: product.toPublic({ includePrivate: true }) });
}));

router.post('/products', wrap((req, res) => {
  const product = services.product.createDraft(
    req.user,
    req.body || {},
    buildContext(req),
  );
  res.status(201).json({ product: product.toPublic({ includePrivate: true }) });
}));

router.put('/products/:id', wrap((req, res) => {
  const product = services.product.update(
    req.user,
    req.params.id,
    req.body || {},
    buildContext(req),
  );
  res.json({ product: product.toPublic({ includePrivate: true }) });
}));

router.post('/products/:id/submit', wrap((req, res) => {
  const product = services.product.submitForReview(
    req.user,
    req.params.id,
    req.body?.version,
    buildContext(req),
  );
  res.json({ product: product.toPublic({ includePrivate: true }) });
}));

router.post('/products/:id/delist', wrap((req, res) => {
  const product = services.product.delist(
    req.user,
    req.params.id,
    req.body?.version,
    buildContext(req),
  );
  res.json({ product: product.toPublic({ includePrivate: true }) });
}));

module.exports = router;
