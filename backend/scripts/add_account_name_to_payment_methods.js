/**
 * Migration: Add accountName column to payment_methods table in SQLite.
 * Sets default accountName for M-Pesa Till, Paybill, and STK Push.
 */
const path = require('path');
const { Sequelize } = require('sequelize');

const sq = new Sequelize({
  dialect: 'sqlite',
  storage: path.join(__dirname, '..', 'database.sqlite'),
  logging: false,
});

async function run() {
  console.log('--- Checking payment_methods schema ---');
  const [cols] = await sq.query('PRAGMA table_info(payment_methods)');
  const colNames = cols.map(c => c.name);

  if (!colNames.includes('accountName')) {
    console.log('Adding accountName column to payment_methods...');
    await sq.query('ALTER TABLE payment_methods ADD COLUMN accountName VARCHAR(150) DEFAULT NULL');
    console.log('Column accountName added successfully.');
  } else {
    console.log('Column accountName already exists.');
  }

  // Set default account names for existing M-Pesa methods
  await sq.query(`
    UPDATE payment_methods
    SET accountName = 'COMRADES360'
    WHERE code IN ('mpesa_till', 'mpesa_paybill', 'stk_push')
      AND (accountName IS NULL OR accountName = '')
  `);

  const [methods] = await sq.query('SELECT id, code, name, paybillOrTill, accountNumber, accountName FROM payment_methods');
  console.log('Current payment methods with account names:');
  console.table(methods);

  await sq.close();
  console.log('Migration completed successfully.');
}

run().catch(err => {
  console.error('Migration failed:', err);
  process.exit(1);
});
