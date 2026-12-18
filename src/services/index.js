'use strict';

const { LogService } = require('./LogService');
const { AuthService } = require('./AuthService');
const { ProductService } = require('./ProductService');
const { SearchService } = require('./SearchService');
const { ReviewService } = require('./ReviewService');
const { ReservationService } = require('./ReservationService');
const { StatsService } = require('./StatsService');

module.exports = {
  LogService,
  AuthService,
  ProductService,
  SearchService,
  ReviewService,
  ReservationService,
  StatsService,
};
