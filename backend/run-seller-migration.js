#!/usr/bin/env node
/**
 * run-seller-migration.js
 * Run the seller management tables migration
 */

require('dotenv').config();
const { sequelize } = require('./database/database');
const migration = require('./migrations/20250128000000-create-seller-management-tables');

const queryInterface = sequelize.getQueryInterface();

(async () => {
  console.log('🚀 Starting Seller Management Migration');
  console.log(`   DB dialect : ${sequelize.getDialect()}`);
  console.log(`   DB host    : ${sequelize.config.host || 'local'}`);
  console.log(`   DB name    : ${sequelize.config.database}\n`);

  try {
    await migration.up(queryInterface, sequelize.constructor);
    console.log('✅ Seller Management tables created successfully.');
  } catch (err) {
    console.error('❌ Migration failed:', err.message);
    console.error(err.stack);
    process.exit(1);
  } finally {
    await sequelize.close();
  }
})();
