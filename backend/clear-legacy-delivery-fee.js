#!/usr/bin/env node
/**
 * clear-legacy-delivery-fee.js
 * Clear the legacy deliveryFee field from FastFoods table
 * The new prepareOnOrderDeliveryFee and readyToOrderDeliveryFee fields should be used instead
 */

require('dotenv').config();
const { sequelize } = require('./database/database');

(async () => {
  console.log('🔧 Clearing Legacy deliveryFee Field from FastFoods\n');
  console.log(`   DB dialect : ${sequelize.getDialect()}`);
  console.log(`   DB host    : ${sequelize.config.host || 'local'}`);
  console.log(`   DB name    : ${sequelize.config.database}\n`);

  try {
    // First, check how many items have the legacy field set
    const countQuery = await sequelize.query(
      'SELECT COUNT(*) as count FROM FastFoods WHERE deliveryFee IS NOT NULL',
      { type: sequelize.QueryTypes.SELECT }
    );
    
    const affectedCount = countQuery[0].count;
    console.log(`📊 Found ${affectedCount} items with legacy deliveryFee field set\n`);
    
    if (affectedCount === 0) {
      console.log('✅ No items to update. All good!');
      process.exit(0);
    }
    
    // Show a sample before clearing
    const sampleBefore = await sequelize.query(
      'SELECT id, name, deliveryFee, prepareOnOrderDeliveryFee, readyToOrderDeliveryFee FROM FastFoods WHERE deliveryFee IS NOT NULL LIMIT 3',
      { type: sequelize.QueryTypes.SELECT }
    );
    
    console.log('📋 Sample items BEFORE clearing:\n');
    sampleBefore.forEach(item => {
      console.log(`   ID ${item.id}: ${item.name}`);
      console.log(`      Legacy deliveryFee: ${item.deliveryFee}`);
      console.log(`      prepareOnOrderDeliveryFee: ${item.prepareOnOrderDeliveryFee || 'NULL'}`);
      console.log(`      readyToOrderDeliveryFee: ${item.readyToOrderDeliveryFee || 'NULL'}\n`);
    });
    
    // Clear the legacy field
    console.log('🔄 Clearing legacy deliveryFee field...\n');
    
    const [results] = await sequelize.query(
      'UPDATE FastFoods SET deliveryFee = NULL WHERE deliveryFee IS NOT NULL'
    );
    
    console.log(`✅ Successfully cleared legacy deliveryFee from ${results.affectedRows || affectedCount} items\n`);
    
    // Verify
    const verifyQuery = await sequelize.query(
      'SELECT COUNT(*) as count FROM FastFoods WHERE deliveryFee IS NOT NULL',
      { type: sequelize.QueryTypes.SELECT }
    );
    
    const remaining = verifyQuery[0].count;
    
    if (remaining === 0) {
      console.log('✅ Verification passed: No items have legacy deliveryFee field set anymore');
      console.log('\n📝 Note: The system will now use prepareOnOrderDeliveryFee and readyToOrderDeliveryFee');
      console.log('   based on the item\'s preparation type and customer choice.\n');
    } else {
      console.log(`⚠️  Warning: ${remaining} items still have legacy deliveryFee set`);
    }
    
    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err.message);
    console.error(err.stack);
    process.exit(1);
  } finally {
    await sequelize.close();
  }
})();
