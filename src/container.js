'use strict';

const { db, transaction } = require('./infrastructure/db');
const {
  UserRepository,
  SessionRepository,
  CategoryRepository,
  ProductRepository,
  ReservationRepository,
  ModerationRepository,
  OperationLogRepository,
} = require('./repositories');
const {
  LogService,
  AuthService,
  ProductService,
  SearchService,
  ReviewService,
  ReservationService,
  StatsService,
} = require('./services');

const repositories = {
  user: new UserRepository(db),
  session: new SessionRepository(db),
  category: new CategoryRepository(db),
  product: new ProductRepository(db),
  reservation: new ReservationRepository(db),
  moderation: new ModerationRepository(db),
  operationLog: new OperationLogRepository(db),
};

const logService = new LogService({
  operationLogRepository: repositories.operationLog,
});

const reservationService = new ReservationService({
  productRepository: repositories.product,
  reservationRepository: repositories.reservation,
  logService,
});

const authService = new AuthService({
  userRepository: repositories.user,
  sessionRepository: repositories.session,
  logService,
});

const productService = new ProductService({
  productRepository: repositories.product,
  categoryRepository: repositories.category,
  reservationService,
  logService,
});

const searchService = new SearchService({
  productRepository: repositories.product,
  reservationRepository: repositories.reservation,
  categoryRepository: repositories.category,
});

const reviewService = new ReviewService({
  productRepository: repositories.product,
  reservationRepository: repositories.reservation,
  moderationRepository: repositories.moderation,
  logService,
});

const statsService = new StatsService({
  productRepository: repositories.product,
  reservationRepository: repositories.reservation,
  userRepository: repositories.user,
});

const services = {
  auth: authService,
  product: productService,
  search: searchService,
  review: reviewService,
  reservation: reservationService,
  stats: statsService,
  log: logService,
};

module.exports = { db, transaction, repositories, services };
