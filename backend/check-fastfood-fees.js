#!/usr/bin/env node
/**
 * check-fastfood-fees.js
 * Check FastFood delivery fees (simplified - no legacy field, no calculated fee)
 */

require('dotenv').config();
const { sequelize } = require('./database/database');

const itemName = process.argv[2] || '%';

(async () => {
  try {
    const query = `
      SELECT 
        id, name, category, vendor, preparationType, status, approved,
        prepareOnOrderDeliveryFee, readyToOrderDeliveryFee
      FROM FastFoods 
      WHERE name LIKE ?
      ORDER BY createdAt DESC
      LIMIT 10
    `;

    const items = await sequelize.query(query, {
      replacements: [`%${itemName}%`],
      type: sequelize.QueryTypes.SELECT
    });

    if (items.length === 0) {
      console.log(`❌ No items found matching "${itemName}"\n`);
      process.exit(1);
    }

    console.log(`\n📦 Found ${items.length} item(s):\n`);
    console.log('='.repeat(80));

    items.forEach((item, index) => {
      console.log(`\n[${index + 1}] ${item.name} (ID: ${item.id})`);
      console.log(`    Vendor: ${item.vendor} | Category: ${item.category}`);
      console.log(`    Type: ${item.preparationType} | Status: ${item.status} | Approved: ${item.approved ? 'Yes' : 'No'}`);
      console.log(`    💰 Delivery Fees:`);
      console.log(`       Prepare on Order: KSh ${item.prepareOnOrderDeliveryFee || 'Not Set'}`);
      console.log(`       Ready to Order: KSh ${item.readyToOrderDeliveryFee || 'Not Set'}`);
    });

    console.log('\n' + '='.repeat(80) + '\n');

    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err.message);
    process.exit(1);
  } finally {
    await sequelize.close();
  }
})();
