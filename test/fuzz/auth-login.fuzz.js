'use strict';

process.env.DB_PATH = ':memory:';
process.env.ADMIN_PASSWORD = 'Admin@12345';

const { services } = require('../../src/container');

module.exports.fuzz = function fuzz(data) {
  const raw = data.toString('utf8');
  const account = raw.slice(0, 64);
  try {
    services.auth.login({ account, password: 'Password123' });
  } catch (error) {
    if (error && error.name === 'AppError') {
      return;
    }
    throw error;
  }
};
