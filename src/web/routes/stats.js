'use strict';

const express = require('express');
const { wrap } = require('../http');
const { requireRole, services } = require('../middleware/auth');

const router = express.Router();

router.get('/seller', requireRole('SELLER'), wrap((req, res) => {
  res.json(services.stats.sellerStats(req.user, req.query));
}));

router.get('/platform', requireRole('ADMIN'), wrap((req, res) => {
  res.json(services.stats.platformStats(req.user, req.query));
}));

module.exports = router;
