'use strict';

const { UserRepository } = require('./UserRepository');
const { SessionRepository } = require('./SessionRepository');
const { CategoryRepository } = require('./CategoryRepository');
const { ProductRepository } = require('./ProductRepository');
const { ReservationRepository } = require('./ReservationRepository');
const { ModerationRepository } = require('./ModerationRepository');
const { OperationLogRepository } = require('./OperationLogRepository');

module.exports = {
  UserRepository,
  SessionRepository,
  CategoryRepository,
  ProductRepository,
  ReservationRepository,
  ModerationRepository,
  OperationLogRepository,
};
