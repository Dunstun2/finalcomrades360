/**
 * Enable voucher and cash_on_delivery, and ensure 'admin' & 'superadmin' are in allowedRoles.
 */
const path = require('path');
const { Sequelize } = require('sequelize');

const sq = new Sequelize({
  dialect: 'sqlite',
  storage: path.join(__dirname, '..', 'database.sqlite'),
  logging: false,
});

async function run() {
  const fullRoles = JSON.stringify(['customer', 'guest', 'student', 'seller', 'marketer', 'admin', 'superadmin']);

  await sq.query(`
    UPDATE payment_methods
    SET 
      allowedRoles = '${fullRoles}'
  `);

  await sq.query(`
    UPDATE payment_methods
    SET 
      isEnabled = 1
    WHERE code IN ('voucher', 'cash_on_delivery', 'mpesa_till', 'stk_push')
  `);

  console.log('✅ Updated all payment_methods with full roles and enabled voucher + cod.');
  const [rows] = await sq.query('SELECT code, name, isEnabled, allowedRoles FROM payment_methods');
  console.table(rows);

  await sq.close();
}

run().catch(console.error);
