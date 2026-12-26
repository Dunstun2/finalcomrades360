const { FastFood, sequelize } = require('./database/models.registry');

(async () => {
  try {
    await sequelize.authenticate();
    
    const foods = await FastFood.findAll({
      attributes: ['id', 'name', 'preparationType', 'readyQuantity', 'prepareOnOrderDeliveryFee', 'readyToOrderDeliveryFee'],
      limit: 20
    });
    
    console.log(`\nFound ${foods.length} FastFood items:\n`);
    console.log('='.repeat(80));
    
    foods.forEach(f => {
      console.log(`ID: ${f.id}`);
      console.log(`  Name: ${f.name}`);
      console.log(`  Preparation Type: ${f.preparationType || 'NOT SET'}`);
      console.log(`  Ready Quantity: ${f.readyQuantity || 0}`);
      console.log(`  Prepare on Order Fee: KES ${f.prepareOnOrderDeliveryFee || 'NULL'}`);
      console.log(`  Ready to Order Fee: KES ${f.readyToOrderDeliveryFee || 'NULL'}`);
      
      // Determine mode
      const isReady = f.preparationType === 'ready';
      const isMadeToOrder = f.preparationType === 'made_to_order' && (!f.readyQuantity || f.readyQuantity === 0);
      const isBoth = f.preparationType === 'made_to_order' && f.readyQuantity > 0;
      
      let mode = 'UNKNOWN';
      if (isReady) mode = 'READY ONLY';
      if (isMadeToOrder) mode = 'MADE TO ORDER ONLY';
      if (isBoth) mode = 'BOTH (FLEXIBLE)';
      
      console.log(`  Mode: ${mode}`);
      console.log('  ' + '-'.repeat(76));
    });
    
    console.log('='.repeat(80));
    
    // Count items needing fee updates
    const needingFees = foods.filter(f => !f.prepareOnOrderDeliveryFee && !f.readyToOrderDeliveryFee);
    console.log(`\n⚠️  ${needingFees.length} items have no delivery fees set\n`);
    
    await sequelize.close();
    process.exit(0);
  } catch (error) {
    console.error('Error:', error.message);
    await sequelize.close();
    process.exit(1);
  }
})();
