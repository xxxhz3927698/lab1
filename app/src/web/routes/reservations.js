'use strict';

const express = require('express');
const { wrap } = require('../http');
const { requireAuth, requireRole, services } = require('../middleware/auth');
const { buildContext } = require('../../infrastructure/requestContext');

const router = express.Router();

router.post('/', requireRole('BUYER'), wrap((req, res) => {
  const result = services.reservation.create(
    req.user,
    req.body || {},
    buildContext(req),
  );
  const payload = {
    reservation: result.reservation.toPublic(),
    replayed: result.replayed,
  };
  if (result.replayed) {
    res.json(payload);
    return;
  }
  res.status(201).json(payload);
}));

router.get('/', requireRole('BUYER'), wrap((req, res) => {
  const page = services.reservation.listForBuyer(req.user, req.query);
  res.json(page.toJSON());
}));

router.get('/:id', requireAuth, wrap((req, res) => {
  const reservation = services.reservation.get(req.params.id, req.user);
  res.json({ reservation: reservation.toPublic() });
}));

router.post('/:id/cancel', requireAuth, wrap((req, res) => {
  const body = req.body || {};
  const reservation = services.reservation.cancel(
    req.user,
    req.params.id,
    body.version,
    body.reason,
    buildContext(req),
  );
  res.json({ reservation: reservation.toPublic() });
}));

module.exports = router;
