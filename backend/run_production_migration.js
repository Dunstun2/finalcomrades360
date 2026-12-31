/**
 * Production migration runner — bypasses sequelize-cli (which crashes on some cPanel hosts).
 * Run with: node run_production_migration.js
 */
require('dotenv').config();
const { Sequelize } = require('sequelize');

// Use production DB credentials from .env
const db = new Sequelize(
  process.env.DB_NAME,
  process.env.DB_USER,
  process.env.DB_PASS,
  {
    host:    process.env.DB_HOST || 'localhost',
    port:    process.env.DB_PORT || 3306,
    dialect: 'mysql',
    logging: (msg) => console.log('[SQL]', msg),
  }
);

const migration = require('./migrations/20270101000000-role-application-framework-fields.js');

async function run() {
  console.log('Connecting to production MySQL...');
  try {
    await db.authenticate();
    console.log('Connected.\n');
    await migration.up(db.getQueryInterface(), Sequelize);
    console.log('\n✅ Migration applied successfully.');
  } catch (err) {
    console.error('\n❌ Migration failed:', err.message);
    process.exit(1);
  } finally {
    await db.close();
  }
}

run();
