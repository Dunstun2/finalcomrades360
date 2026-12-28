#!/usr/bin/env node
/**
 * run-drop-legacy-deliveryfee.js
 * Drop the legacy deliveryFee column from FastFoods table
 */

require('dotenv').config();
const { sequelize } = require('./database/database');

const queryInterface = sequelize.getQueryInterface();

(async () => {
  console.log('🗑️  Dropping Legacy deliveryFee Column\n');
  console.log(`   DB dialect : ${sequelize.getDialect()}`);
  console.log(`   DB host    : ${sequelize.config.host || 'local'}`);
  console.log(`   DB name    : ${sequelize.config.database}\n`);

  try {
    // Check if column exists first
    const tableDesc = await queryInterface.describeTable('FastFoods');
    
    if (!tableDesc.deliveryFee) {
      console.log('✅ Column "deliveryFee" does not exist - already removed!');
      process.exit(0);
    }

    console.log('📋 Found legacy deliveryFee column. Removing...\n');
    
    await queryInterface.removeColumn('FastFoods', 'deliveryFee');
    
    console.log('✅ Successfully dropped legacy deliveryFee column from FastFoods table');
    console.log('\n📝 System will now use only:');
    console.log('   - prepareOnOrderDeliveryFee (for made-to-order items)');
    console.log('   - readyToOrderDeliveryFee (for ready-to-order items)\n');
    
    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err.message);
    console.error(err.stack);
    process.exit(1);
  } finally {
    await sequelize.close();
  }
})();
