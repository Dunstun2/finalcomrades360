/**
 * Ensure cash_on_delivery has 'guest' in allowedRoles.
 */
const path = require('path');
const { Sequelize } = require('sequelize');

const sq = new Sequelize({
  dialect: 'sqlite',
  storage: path.join(__dirname, '..', 'database.sqlite'),
  logging: false,
});

async function run() {
  await sq.query(`
    UPDATE payment_methods
    SET allowedRoles = '["customer","guest","student","seller","marketer"]'
    WHERE code = 'cash_on_delivery'
  `);
  console.log('Updated cash_on_delivery allowedRoles to include guest.');
  const [rows] = await sq.query("SELECT code, isEnabled, allowedRoles FROM payment_methods WHERE code = 'cash_on_delivery'");
  console.log(rows[0]);
  await sq.close();
}

run().catch(console.error);
