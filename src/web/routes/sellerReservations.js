'use strict';

const express = require('express');
const { wrap } = require('../http');
const { requireRole, services } = require('../middleware/auth');
const { buildContext } = require('../../infrastructure/requestContext');

const router = express.Router();
router.use(requireRole('SELLER'));

router.get('/', wrap((req, res) => {
  const page = services.reservation.listForSeller(req.user, req.query);
  res.json(page.toJSON());
}));

router.get('/:id', wrap((req, res) => {
  const reservation = services.reservation.getForSeller(req.user, req.params.id);
  res.json({ reservation: reservation.toPublic() });
}));

router.post('/:id/reject', wrap((req, res) => {
  const body = req.body || {};
  const reservation = services.reservation.reject(
    req.user,
    req.params.id,
    body.version,
    body.reason,
    buildContext(req),
  );
  res.json({ reservation: reservation.toPublic() });
}));

router.post('/:id/confirm', wrap((req, res) => {
  const reservation = services.reservation.confirm(
    req.user,
    req.params.id,
    req.body?.version,
    buildContext(req),
  );
  res.json({ reservation: reservation.toPublic() });
}));

router.post('/:id/complete', wrap((req, res) => {
  const reservation = services.reservation.complete(
    req.user,
    req.params.id,
    req.body?.version,
    buildContext(req),
  );
  res.json({ reservation: reservation.toPublic() });
}));

module.exports = router;
