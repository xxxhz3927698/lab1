'use strict';

const express = require('express');
const { wrap } = require('../http');
const { services } = require('../middleware/auth');

const router = express.Router();

router.get('/categories', (_req, res) => {
  res.json({ categories: services.search.listCategories() });
});

router.get('/products', wrap((req, res) => {
  const page = services.search.search(req.query);
  res.json(page.toJSON());
}));

router.get('/products/:id', wrap((req, res) => {
  res.json(services.search.getDetail(req.params.id, req.user));
}));

module.exports = router;
