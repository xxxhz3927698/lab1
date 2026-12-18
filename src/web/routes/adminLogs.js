'use strict';

const express = require('express');
const { wrap } = require('../http');
const { requireRole, services } = require('../middleware/auth');

const router = express.Router();
router.use(requireRole('ADMIN'));

router.get('/logs', wrap((req, res) => {
  const page = services.log.query(req.query);
  res.json(page.toJSON());
}));

module.exports = router;
