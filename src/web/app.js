'use strict';

const path = require('node:path');
const express = require('express');
const { db } = require('../infrastructure/db');
const { attachUser } = require('./middleware/auth');
const { sendError } = require('./http');
const authRoutes = require('./routes/auth');
const catalogRoutes = require('./routes/catalog');
const sellerProductRoutes = require('./routes/sellerProducts');
const sellerReservationRoutes = require('./routes/sellerReservations');
const reservationRoutes = require('./routes/reservations');
const adminReviewRoutes = require('./routes/adminReview');
const adminProductsRoutes = require('./routes/adminProducts');
const adminUsersRoutes = require('./routes/adminUsers');
const adminLogsRoutes = require('./routes/adminLogs');
const statsRoutes = require('./routes/stats');

const app = express();

app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store');
  }
  next();
});
app.use(express.json({ limit: '1mb' }));
app.use(attachUser);

app.get('/api/health', (_req, res) => {
  db.prepare('SELECT 1 AS ok').get();
  res.json({
    ok: true,
    service: 'secondhand-trading',
    time: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api', catalogRoutes);
app.use('/api/reservations', reservationRoutes);
app.use('/api/seller', sellerProductRoutes);
app.use('/api/seller/reservations', sellerReservationRoutes);
app.use('/api/admin', adminReviewRoutes);
app.use('/api/admin', adminProductsRoutes);
app.use('/api/admin', adminUsersRoutes);
app.use('/api/admin', adminLogsRoutes);
app.use('/api/stats', statsRoutes);

app.use(express.static(path.join(__dirname, '..', '..', 'public'), {
  extensions: ['html'],
  maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0,
}));

app.use('/api', (_req, res) => {
  res.status(404).json({ error: '接口不存在' });
});

app.use((error, _req, res, _next) => {
  sendError(res, error);
});

module.exports = app;
