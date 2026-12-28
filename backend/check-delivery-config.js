require('dotenv').config();
const {sequelize} = require('./database/database');

(async () => {
  try {
    console.log('📋 Checking Platform Delivery Fee Configurations\n');
    
    const configs = await sequelize.query(
      "SELECT * FROM PlatformConfig WHERE `key` LIKE '%delivery%' OR `key` LIKE '%fee%'",
      {type: sequelize.QueryTypes.SELECT}
    );
    
    console.log('Found', configs.length, 'configurations:\n');
    console.log('='.repeat(80));
    
    configs.forEach(c => {
      console.log(`${c.key}: ${c.value}`);
    });
    
    console.log('='.repeat(80));
    
    // Also check the User table for fastFoodDeliveryFee for the seller
    const userFee = await sequelize.query(
      "SELECT fastFoodDeliveryFee FROM User WHERE email = 'wambutsidunstun@gmail.com'",
      {type: sequelize.QueryTypes.SELECT}
    );
    
    console.log('\n📊 Seller Custom Delivery Fee:');
    console.log(userFee[0]?.fastFoodDeliveryFee || 'Not Set');
    
    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err.message);
    process.exit(1);
  } finally {
    await sequelize.close();
  }
})();
