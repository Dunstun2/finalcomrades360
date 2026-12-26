/**
 * Update existing fastfood items with default delivery fees
 * This sets sensible defaults based on preparation type
 */

const { FastFood, sequelize } = require('./database/models.registry');

(async () => {
  try {
    await sequelize.authenticate();
    console.log('✓ Database connected\n');

    // Default fees (can be customized per business needs)
    const DEFAULT_READY_FEE = 100;      // Lower fee for ready items (faster delivery)
    const DEFAULT_PREPARED_FEE = 150;    // Higher fee for prepared items (requires prep time)

    console.log('Updating fastfood delivery fees...');
    console.log(`  - Ready to Order Fee: KES ${DEFAULT_READY_FEE}`);
    console.log(`  - Prepare on Order Fee: KES ${DEFAULT_PREPARED_FEE}\n`);
    console.log('='.repeat(80));

    const foods = await FastFood.findAll();
    let updated = 0;

    for (const food of foods) {
      const updates = {};
      let needsUpdate = false;

      // Set readyToOrderDeliveryFee for ready items or items with both modes
      if (food.preparationType === 'ready' || (food.preparationType === 'made_to_order' && food.readyQuantity > 0)) {
        if (!food.readyToOrderDeliveryFee) {
          updates.readyToOrderDeliveryFee = DEFAULT_READY_FEE;
          needsUpdate = true;
        }
      }

      // Set prepareOnOrderDeliveryFee for made_to_order items
      if (food.preparationType === 'made_to_order') {
        if (!food.prepareOnOrderDeliveryFee) {
          updates.prepareOnOrderDeliveryFee = DEFAULT_PREPARED_FEE;
          needsUpdate = true;
        }
      }

      if (needsUpdate) {
        await food.update(updates);
        updated++;

        const mode = food.preparationType === 'made_to_order' && food.readyQuantity > 0
          ? 'BOTH'
          : food.preparationType === 'ready'
          ? 'READY'
          : 'MADE TO ORDER';

        console.log(`✓ Updated: ${food.name}`);
        console.log(`    Mode: ${mode}`);
        if (updates.readyToOrderDeliveryFee) {
          console.log(`    Ready Fee: KES ${updates.readyToOrderDeliveryFee}`);
        }
        if (updates.prepareOnOrderDeliveryFee) {
          console.log(`    Prepared Fee: KES ${updates.prepareOnOrderDeliveryFee}`);
        }
        console.log('');
      }
    }

    console.log('='.repeat(80));
    console.log(`\n✅ Successfully updated ${updated} fastfood items with delivery fees\n`);

    // Show summary
    const summary = await FastFood.findAll({
      attributes: [
        'preparationType',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
        [sequelize.fn('AVG', sequelize.col('readyToOrderDeliveryFee')), 'avgReadyFee'],
        [sequelize.fn('AVG', sequelize.col('prepareOnOrderDeliveryFee')), 'avgPreparedFee']
      ],
      group: ['preparationType']
    });

    console.log('Summary by Preparation Type:');
    console.log('='.repeat(80));
    summary.forEach(s => {
      const raw = s.toJSON();
      console.log(`\n${raw.preparationType.toUpperCase()}:`);
      console.log(`  Items: ${raw.count}`);
      if (raw.avgReadyFee) {
        console.log(`  Avg Ready Fee: KES ${parseFloat(raw.avgReadyFee).toFixed(2)}`);
      }
      if (raw.avgPreparedFee) {
        console.log(`  Avg Prepared Fee: KES ${parseFloat(raw.avgPreparedFee).toFixed(2)}`);
      }
    });

    console.log('\n' + '='.repeat(80));
    console.log('\n📌 NEXT STEPS:');
    console.log('  1. Run the test again: node backend/test-complete-worker-system.js');
    console.log('  2. Sellers can customize fees per item in the FastFood form');
    console.log('  3. Create BOTH mode items by setting preparationType=made_to_order AND readyQuantity > 0\n');

    await sequelize.close();
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Error:', error.message);
    console.error(error.stack);
    await sequelize.close();
    process.exit(1);
  }
})();
