'use strict';

const js = require('@eslint/js');
const globals = require('globals');
const security = require('eslint-plugin-security');
const noUnsanitized = require('eslint-plugin-no-unsanitized');

const securityPlugins = {
  ...security.configs.recommended.plugins,
  ...noUnsanitized.configs.recommended.plugins,
};
const securityRules = {
  ...security.configs.recommended.rules,
  ...noUnsanitized.configs.recommended.rules,
};

module.exports = [
  {
    ignores: ['node_modules/**', 'dist/**', 'data/**', 'coverage/**', 'analyze/**'],
  },
  js.configs.recommended,
  {
    files: ['src/**/*.js', 'server.js', 'scripts/**/*.js', 'test/**/*.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'commonjs',
      globals: { ...globals.node },
    },
    plugins: securityPlugins,
    rules: securityRules,
  },
  {
    files: ['public/**/*.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'script',
      globals: { ...globals.browser, ...globals.node },
    },
    plugins: securityPlugins,
    rules: securityRules,
  },
];
