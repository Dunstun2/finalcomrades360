/**
 * Distribute Items to Sellers Script
 * 
 * FOR DEVELOPMENT ONLY - Distributes existing products, fastfood, and services
 * evenly across all sellers to populate their inventories for testing.
 * 
 * This script:
 * 1. Finds all sellers
 * 2. Finds all items (products, fastfood, services)
 * 3. Distributes them evenly across sellers
 * 4. Updates seller business type flags
 * 5. Updates seller profiles
 * 
 * Run: node backend/scripts/distribute-items-to-sellers.js
 */

const { User, Product, FastFood, Service, SellerProfile, Op } = require('../database/models.registry');

// Color console output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  magenta: '\x1b[35m',
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

async function distributeItemsToSellers() {
  const startTime = Date.now();
  
  log('\n╔════════════════════════════════════════════════════════════════╗', 'cyan');
  log('║          DISTRIBUTE ITEMS TO SELLERS (DEV MODE)               ║', 'cyan');
  log('╚════════════════════════════════════════════════════════════════╝\n', 'cyan');

  try {
    // Step 1: Get all sellers
    log('📊 Step 1: Finding sellers...', 'blue');
    const allUsers = await User.findAll({
      where: {
        [Op.or]: [
          { role: 'seller' }
        ]
      }
    });
    
    const sellers = allUsers.filter(user => {
      if (user.role === 'seller') return true;
      if (user.roles && Array.isArray(user.roles)) {
        return user.roles.includes('seller');
      }
      return false;
    });

    if (sellers.length === 0) {
      log('   ❌ No sellers found!', 'red');
      process.exit(1);
    }

    log(`   ✓ Found ${sellers.length} sellers`, 'green');

    // Step 2: Get all items
    log('\n📦 Step 2: Finding items...', 'blue');
    
    const products = await Product.findAll({
      where: {
        status: { [Op.ne]: 'deleted' }
      }
    });
    
    const fastfoods = await FastFood.findAll({
      where: {
        isActive: true
      }
    });
    
    const services = await Service.findAll({
      where: {
        status: { [Op.notIn]: ['deleted', 'suspended'] }
      }
    });

    log(`   • Products: ${products.length}`, 'white');
    log(`   • FastFood: ${fastfoods.length}`, 'white');
    log(`   • Services: ${services.length}`, 'white');
    log(`   ✓ Total items: ${products.length + fastfoods.length + services.length}`, 'green');

    if (products.length === 0 && fastfoods.length === 0 && services.length === 0) {
      log('\n   ⚠️  No items found to distribute!', 'yellow');
      process.exit(0);
    }

    // Step 3: Distribute items evenly
    log('\n🎲 Step 3: Distributing items to sellers...', 'blue');

    const stats = {
      productsDistributed: 0,
      fastfoodDistributed: 0,
      servicesDistributed: 0,
      sellersUpdated: 0,
      errors: []
    };

    // Distribute products
    if (products.length > 0) {
      log('\n   Distributing Products:', 'magenta');
      for (let i = 0; i < products.length; i++) {
        const seller = sellers[i % sellers.length]; // Round-robin distribution
        const product = products[i];
        
        try {
          await product.update({ sellerId: seller.id });
          stats.productsDistributed++;
          log(`      ✓ ${product.name} → ${seller.name}`, 'green');
        } catch (error) {
          log(`      ✗ Failed: ${product.name}`, 'red');
          stats.errors.push({ item: product.name, error: error.message });
        }
      }
    }

    // Distribute fastfoods (uses 'vendor' field)
    if (fastfoods.length > 0) {
      log('\n   Distributing FastFood:', 'magenta');
      for (let i = 0; i < fastfoods.length; i++) {
        const seller = sellers[i % sellers.length];
        const fastfood = fastfoods[i];
        
        try {
          await fastfood.update({ 
            vendor: seller.id,
            kitchenVendor: seller.businessNames?.kitchen || seller.businessName || seller.name
          });
          stats.fastfoodDistributed++;
          log(`      ✓ ${fastfood.name} → ${seller.name}`, 'green');
        } catch (error) {
          log(`      ✗ Failed: ${fastfood.name}`, 'red');
          stats.errors.push({ item: fastfood.name, error: error.message });
        }
      }
    }

    // Distribute services (uses 'userId' field)
    if (services.length > 0) {
      log('\n   Distributing Services:', 'magenta');
      for (let i = 0; i < services.length; i++) {
        const seller = sellers[i % sellers.length];
        const service = services[i];
        
        try {
          await service.update({ userId: seller.id });
          stats.servicesDistributed++;
          log(`      ✓ ${service.title} → ${seller.name}`, 'green');
        } catch (error) {
          log(`      ✗ Failed: ${service.title}`, 'red');
          stats.errors.push({ item: service.title, error: error.message });
        }
      }
    }

    // Step 4: Update seller flags and profiles
    log('\n🔄 Step 4: Updating seller profiles...', 'blue');

    for (const seller of sellers) {
      try {
        // Count items for this seller
        const productCount = await Product.count({ where: { sellerId: seller.id } });
        const fastfoodCount = await FastFood.count({ where: { vendor: seller.id } });
        const serviceCount = await Service.count({ where: { userId: seller.id } });

        // Update flags
        const updates = {
          sellsProducts: productCount > 0,
          sellsFastFood: fastfoodCount > 0,
          offersServices: serviceCount > 0
        };

        await seller.update(updates);

        // Update or create profile
        const [profile, created] = await SellerProfile.findOrCreate({
          where: { userId: seller.id },
          defaults: {
            userId: seller.id,
            totalSales: 0,
            totalOrders: 0,
            totalProducts: productCount + fastfoodCount + serviceCount
          }
        });

        if (!created) {
          await profile.update({
            totalProducts: productCount + fastfoodCount + serviceCount
          });
        }

        stats.sellersUpdated++;

        const types = [];
        if (productCount > 0) types.push(`📦 ${productCount} products`);
        if (fastfoodCount > 0) types.push(`🍔 ${fastfoodCount} fastfood`);
        if (serviceCount > 0) types.push(`🛠️  ${serviceCount} services`);

        log(`   ✓ ${seller.name}: ${types.join(', ')}`, 'green');

      } catch (error) {
        log(`   ✗ Failed to update ${seller.name}: ${error.message}`, 'red');
        stats.errors.push({ seller: seller.name, error: error.message });
      }
    }

    // Final Report
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    
    log('\n╔════════════════════════════════════════════════════════════════╗', 'cyan');
    log('║                    DISTRIBUTION COMPLETE                       ║', 'cyan');
    log('╚════════════════════════════════════════════════════════════════╝\n', 'cyan');

    log('📊 DISTRIBUTION SUMMARY:', 'bright');
    log(`   Products Distributed: ${stats.productsDistributed} / ${products.length}`, 'white');
    log(`   FastFood Distributed: ${stats.fastfoodDistributed} / ${fastfoods.length}`, 'white');
    log(`   Services Distributed: ${stats.servicesDistributed} / ${services.length}`, 'white');
    log(`   Total Items: ${stats.productsDistributed + stats.fastfoodDistributed + stats.servicesDistributed}`, 'cyan');
    log('');
    log(`👥 SELLERS UPDATED: ${stats.sellersUpdated} / ${sellers.length}`, 'bright');
    log('');

    if (stats.errors.length > 0) {
      log(`❌ ERRORS (${stats.errors.length}):`, 'red');
      stats.errors.slice(0, 5).forEach(err => {
        log(`   • ${err.item || err.seller}: ${err.error}`, 'red');
      });
      if (stats.errors.length > 5) {
        log(`   ... and ${stats.errors.length - 5} more errors`, 'red');
      }
      log('');
    }

    log(`⏱️  Execution Time: ${duration}s`, 'cyan');
    log('\n✅ Distribution completed successfully!\n', 'green');

    // Show distribution breakdown
    log('📈 SELLER INVENTORY BREAKDOWN:', 'bright');
    for (const seller of sellers) {
      const productCount = await Product.count({ where: { sellerId: seller.id } });
      const fastfoodCount = await FastFood.count({ where: { vendor: seller.id } });
      const serviceCount = await Service.count({ where: { userId: seller.id } });
      const total = productCount + fastfoodCount + serviceCount;

      if (total > 0) {
        log(`   ${seller.name}:`, 'yellow');
        if (productCount > 0) log(`      📦 ${productCount} products`, 'white');
        if (fastfoodCount > 0) log(`      🍔 ${fastfoodCount} fastfood`, 'white');
        if (serviceCount > 0) log(`      🛠️  ${serviceCount} services`, 'white');
        log(`      📊 Total: ${total} items`, 'cyan');
      }
    }

    log('\n💡 TIP: Run the backfill script to sync order data:', 'yellow');
    log('   node backend/scripts/backfill-seller-business-types.js\n', 'white');

    process.exit(0);

  } catch (error) {
    log(`\n❌ FATAL ERROR: ${error.message}`, 'red');
    console.error(error);
    process.exit(1);
  }
}

// Run the script
if (require.main === module) {
  distributeItemsToSellers();
}

module.exports = { distributeItemsToSellers };
