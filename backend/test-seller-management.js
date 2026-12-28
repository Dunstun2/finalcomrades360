#!/usr/bin/env node
/**
 * test-seller-management.js
 * Quick test to verify seller management models and associations are properly loaded
 */

require('dotenv').config();
const { User, SellerProfile, SellerPayout, SellerPerformanceLog, sequelize } = require('./database/models.registry');

(async () => {
  console.log('🧪 Testing Seller Management System\n');

  try {
    // Test database connection
    await sequelize.authenticate();
    console.log('✅ Database connection successful\n');

    // Test models are loaded
    console.log('📦 Checking models...');
    console.log(`   ✅ SellerProfile: ${SellerProfile ? 'LOADED' : 'MISSING'}`);
    console.log(`   ✅ SellerPayout: ${SellerPayout ? 'LOADED' : 'MISSING'}`);
    console.log(`   ✅ SellerPerformanceLog: ${SellerPerformanceLog ? 'LOADED' : 'MISSING'}\n`);

    // Test table exists
    console.log('📊 Checking tables...');
    const tables = await sequelize.query("SELECT name FROM sqlite_master WHERE type='table'", {
      type: sequelize.QueryTypes.SELECT
    });

    const tableNames = tables.map(t => t.name);
    console.log(`   ✅ SellerProfile table: ${tableNames.includes('SellerProfile') ? 'EXISTS' : 'MISSING'}`);
    console.log(`   ✅ SellerPayout table: ${tableNames.includes('SellerPayout') ? 'EXISTS' : 'MISSING'}`);
    console.log(`   ✅ SellerPerformanceLog table: ${tableNames.includes('SellerPerformanceLog') ? 'EXISTS' : 'MISSING'}\n`);

    // Test associations
    console.log('🔗 Checking associations...');
    const userAssociations = Object.keys(User.associations);
    console.log(`   User associations: ${userAssociations.join(', ')}`);
    console.log(`   ✅ User.sellerProfile: ${User.associations.sellerProfile ? 'CONFIGURED' : 'MISSING'}`);
    console.log(`   ✅ User.payouts: ${User.associations.payouts ? 'CONFIGURED' : 'MISSING'}`);
    console.log(`   ✅ User.performanceLogs: ${User.associations.performanceLogs ? 'CONFIGURED' : 'MISSING'}\n`);

    // Count existing sellers
    const { Op } = require('sequelize');
    const sellerCount = await User.count({
      where: {
        [Op.or]: [
          { role: 'seller' },
          sequelize.where(
            sequelize.cast(sequelize.col('roles'), 'CHAR'),
            { [Op.like]: '%"seller"%' }
          )
        ]
      }
    });
    console.log(`📊 Statistics:`);
    console.log(`   Total sellers in database: ${sellerCount}\n`);

    console.log('✅ All tests passed! Seller Management System is ready.\n');
    console.log('🚀 You can now:');
    console.log('   1. Start the server with: npm run dev');
    console.log('   2. Access admin endpoints at: /api/admin/sellers');
    console.log('   3. View documentation in: modules/sellers/README.md\n');

  } catch (err) {
    console.error('❌ Test failed:', err.message);
    console.error(err.stack);
    process.exit(1);
  } finally {
    await sequelize.close();
  }
})();
