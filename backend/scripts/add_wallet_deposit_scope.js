/**
 * One-time migration: add 'wallet_deposit' to allowedScopes for payment methods
 * that make sense for wallet funding (mpesa_till, stk_push, mpesa_paybill, bank_transfer, etc.)
 *
 * Run: node backend/scripts/add_wallet_deposit_scope.js
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const { sequelize } = require('../database/models.registry');

const DEPOSIT_ELIGIBLE_CODES = ['mpesa_till', 'stk_push', 'mpesa_paybill', 'bank_transfer'];

async function run() {
  try {
    await sequelize.authenticate();
    console.log('✅ DB connected');

    const [rows] = await sequelize.query(
      `SELECT id, code, allowedScopes FROM payment_methods WHERE code IN (${DEPOSIT_ELIGIBLE_CODES.map(() => '?').join(',')})`,
      { replacements: DEPOSIT_ELIGIBLE_CODES }
    );

    for (const row of rows) {
      let scopes = [];
      try {
        scopes = typeof row.allowedScopes === 'string' ? JSON.parse(row.allowedScopes) : (row.allowedScopes || []);
        if (typeof scopes === 'string') scopes = JSON.parse(scopes); // double-encode guard
      } catch (_) { scopes = []; }

      if (!Array.isArray(scopes)) scopes = [];

      if (!scopes.includes('wallet_deposit')) {
        scopes.push('wallet_deposit');
        await sequelize.query(
          `UPDATE payment_methods SET allowedScopes = ? WHERE id = ?`,
          { replacements: [JSON.stringify(scopes), row.id] }
        );
        console.log(`✅ Updated ${row.code} → scopes: ${JSON.stringify(scopes)}`);
      } else {
        console.log(`⏭️  ${row.code} already has wallet_deposit scope`);
      }
    }

    if (rows.length === 0) {
      console.log('⚠️  No matching payment methods found. Run the migrate_payment_methods.js script first.');
    }

    console.log('✅ Done');
    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err.message);
    process.exit(1);
  }
}

run();
