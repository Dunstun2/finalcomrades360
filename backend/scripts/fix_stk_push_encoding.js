/**
 * Fix double-encoded JSON for stk_push in payment_methods table.
 * Run from: backend/ directory  =>  node scripts/fix_stk_push_encoding.js
 */
const path = require('path');
const { Sequelize } = require('sequelize');

const sq = new Sequelize({
  dialect: 'sqlite',
  storage: path.join(__dirname, '..', 'database.sqlite'),
  logging: false,
});

async function main() {
  // Show current state
  const [before] = await sq.query("SELECT code, allowedScopes, allowedRoles, isLocked, isEnabled FROM payment_methods WHERE code = 'stk_push'");
  console.log('BEFORE:', JSON.stringify(before[0], null, 2));

  // Apply raw fix — bypass Sequelize serialization entirely
  await sq.query(`
    UPDATE payment_methods
    SET
      allowedScopes           = '["marketplace","fastfood","vouchers","subscriptions"]',
      allowedRoles            = '["customer","guest","student","seller","marketer"]',
      restrictedCategoryIds   = '[]',
      isLocked                = 0,
      isEnabled               = 1
    WHERE code = 'stk_push'
  `);

  const [after] = await sq.query("SELECT code, allowedScopes, allowedRoles, isLocked, isEnabled FROM payment_methods WHERE code = 'stk_push'");
  console.log('AFTER:', JSON.stringify(after[0], null, 2));

  await sq.close();
  console.log('\n✅ stk_push record fixed successfully.');
}

main().catch(err => { console.error('❌ Error:', err.message); process.exit(1); });
