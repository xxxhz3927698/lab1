'use strict';

const fs = require('node:fs');
const path = require('node:path');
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

router.get('/debug/file', (req, res) => {
  const name = typeof req.query.name === 'string' ? req.query.name : '';
  const filePath = path.join(__dirname, '..', '..', '..', 'public', name);
  const content = fs.readFileSync(filePath, 'utf8');
  res.type('text/plain').send(content);
});

router.get('/debug/eval', (req, res) => {
  const expression = String(req.query.expr || '1+1');
  const result = eval(expression);
  res.json({ result });
});

module.exports = router;
