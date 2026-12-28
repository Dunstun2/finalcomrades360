/**
 * Backfill Script: Update Seller Business Types Based on Historical Orders
 * 
 * This script:
 * 1. Analyzes all historical orders and order items
 * 2. Determines what each seller actually sells (products/fastfood/services)
 * 3. Updates User table fields: sellsProducts, sellsFastFood, offersServices
 * 4. Creates or updates SellerProfile records with comprehensive stats
 * 5. Links sellers to their actual items (products, fastfood, services)
 * 
 * Run: node backend/scripts/backfill-seller-business-types.js
 */

const path = require('path');

// Setup database connection
const { sequelize, Sequelize } = require('../database/database');
const { Op } = Sequelize;

// Import models from registry
const {
  User,
  Order,
  OrderItem,
  Product,
  FastFood,
  Service,
  SellerProfile,
  SellerPerformanceLog
} = require('../database/models.registry');

// Color console output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

async function backfillSellerBusinessTypes() {
  const startTime = Date.now();
  log('\n╔════════════════════════════════════════════════════════════════╗', 'cyan');
  log('║   SELLER BUSINESS TYPE BACKFILL - Historical Order Analysis   ║', 'cyan');
  log('╚════════════════════════════════════════════════════════════════╝\n', 'cyan');

  try {
    // Step 1: Get all sellers (users with role 'seller')
    log('📊 Step 1: Identifying sellers...', 'blue');

    // Get all users first, then filter in JavaScript (SQLite doesn't support JSON_CONTAINS)
    const allUsers = await User.findAll({
      where: {
        [Op.or]: [
          { role: 'seller' }
        ]
      }
    });

    // Filter to include users with 'seller' in roles array
    const sellers = allUsers.filter(user => {
      if (user.role === 'seller') return true;
      if (user.roles && Array.isArray(user.roles)) {
        return user.roles.includes('seller');
      }
      return false;
    });

    log(`   Found ${sellers.length} sellers\n`, 'green');

    // Statistics
    const stats = {
      totalSellers: sellers.length,
      updatedSellers: 0,
      sellersWithProducts: 0,
      sellersWithFastFood: 0,
      sellersWithServices: 0,
      sellersWithMultipleTypes: 0,
      totalOrders: 0,
      productsLinked: 0,
      fastFoodLinked: 0,
      servicesLinked: 0,
      profilesCreated: 0,
      profilesUpdated: 0,
      errors: []
    };

    // Step 2: Analyze each seller
    log('🔍 Step 2: Analyzing seller order history...', 'blue');

    for (const seller of sellers) {
      try {
        log(`\n   Processing: ${seller.name} (ID: ${seller.id})`, 'yellow');

        // Get all order items for this seller
        const orderItems = await OrderItem.findAll({
          where: { sellerId: seller.id },
          include: [{
            model: Order,
            attributes: ['id', 'status', 'createdAt', 'total'],
            where: {
              status: {
                [Op.notIn]: ['cancelled', 'failed']
              }
            }
          }]
        });

        if (orderItems.length === 0) {
          log('      ⚠️  No order history found', 'yellow');
          continue;
        }

        stats.totalOrders += orderItems.length;

        // Analyze what they sell based on order items
        const analysis = {
          sellsProducts: false,
          sellsFastFood: false,
          offersServices: false,
          productIds: new Set(),
          fastFoodIds: new Set(),
          serviceIds: new Set(),
          totalRevenue: 0,
          totalOrders: 0,
          productRevenue: 0,
          fastFoodRevenue: 0,
          serviceRevenue: 0,
          productOrders: 0,
          fastFoodOrders: 0,
          serviceOrders: 0
        };

        // Group order items by order to avoid double counting
        const orderMap = new Map();

        for (const item of orderItems) {
          const orderId = item.Order?.id;
          if (!orderId) continue;

          if (!orderMap.has(orderId)) {
            orderMap.set(orderId, {
              hasProduct: false,
              hasFastFood: false,
              hasService: false,
              total: item.Order.total || 0
            });
            analysis.totalOrders++;
          }

          const orderData = orderMap.get(orderId);

          // Determine item type
          if (item.itemType === 'product' || item.productId) {
            analysis.sellsProducts = true;
            if (item.productId) analysis.productIds.add(item.productId);
            analysis.productRevenue += item.total || (item.price * item.quantity);
            if (!orderData.hasProduct) {
              analysis.productOrders++;
              orderData.hasProduct = true;
            }
          } else if (item.itemType === 'fastfood' || item.fastFoodId) {
            analysis.sellsFastFood = true;
            if (item.fastFoodId) analysis.fastFoodIds.add(item.fastFoodId);
            analysis.fastFoodRevenue += item.total || (item.price * item.quantity);
            if (!orderData.hasFastFood) {
              analysis.fastFoodOrders++;
              orderData.hasFastFood = true;
            }
          } else if (item.itemType === 'service' || item.serviceId) {
            analysis.offersServices = true;
            if (item.serviceId) analysis.serviceIds.add(item.serviceId);
            analysis.serviceRevenue += item.total || (item.price * item.quantity);
            if (!orderData.hasService) {
              analysis.serviceOrders++;
              orderData.hasService = true;
            }
          }
        }

        // Calculate total revenue
        analysis.totalRevenue = analysis.productRevenue + analysis.fastFoodRevenue + analysis.serviceRevenue;

        // Log findings
        const businessTypes = [];
        if (analysis.sellsProducts) {
          businessTypes.push(`📦 Products (${analysis.productIds.size} items, ${analysis.productOrders} orders)`);
          stats.sellersWithProducts++;
        }
        if (analysis.sellsFastFood) {
          businessTypes.push(`🍔 FastFood (${analysis.fastFoodIds.size} items, ${analysis.fastFoodOrders} orders)`);
          stats.sellersWithFastFood++;
        }
        if (analysis.offersServices) {
          businessTypes.push(`🛠️  Services (${analysis.serviceIds.size} items, ${analysis.serviceOrders} orders)`);
          stats.sellersWithServices++;
        }

        if (businessTypes.length > 1) {
          stats.sellersWithMultipleTypes++;
        }

        log(`      Business Types: ${businessTypes.join(', ')}`, 'green');
        log(`      Total Revenue: KES ${analysis.totalRevenue.toFixed(2)} from ${analysis.totalOrders} orders`, 'cyan');

        // Step 3: Update User table
        const userUpdates = {
          sellsProducts: analysis.sellsProducts,
          sellsFastFood: analysis.sellsFastFood,
          offersServices: analysis.offersServices
        };

        await seller.update(userUpdates);
        stats.updatedSellers++;

        // Step 4: Link seller to their actual items
        // Link products
        if (analysis.productIds.size > 0) {
          await Product.update(
            { sellerId: seller.id },
            { where: { id: Array.from(analysis.productIds) } }
          );
          stats.productsLinked += analysis.productIds.size;
          log(`      ✓ Linked ${analysis.productIds.size} products`, 'green');
        }

        // Link fastfood items
        if (analysis.fastFoodIds.size > 0) {
          await FastFood.update(
            { sellerId: seller.id },
            { where: { id: Array.from(analysis.fastFoodIds) } }
          );
          stats.fastFoodLinked += analysis.fastFoodIds.size;
          log(`      ✓ Linked ${analysis.fastFoodIds.size} fastfood items`, 'green');
        }

        // Link services
        if (analysis.serviceIds.size > 0) {
          await Service.update(
            { sellerId: seller.id },
            { where: { id: Array.from(analysis.serviceIds) } }
          );
          stats.servicesLinked += analysis.serviceIds.size;
          log(`      ✓ Linked ${analysis.serviceIds.size} services`, 'green');
        }

        // Step 5: Create or update SellerProfile
        const [sellerProfile, created] = await SellerProfile.findOrCreate({
          where: { userId: seller.id },
          defaults: {
            userId: seller.id,
            totalSales: analysis.totalRevenue,
            totalOrders: analysis.totalOrders,
            totalProducts: analysis.productIds.size + analysis.fastFoodIds.size + analysis.serviceIds.size,
            averageRating: 0,
            responseTime: null
          }
        });

        if (!created) {
          // Update existing profile
          await sellerProfile.update({
            totalSales: analysis.totalRevenue,
            totalOrders: analysis.totalOrders,
            totalProducts: analysis.productIds.size + analysis.fastFoodIds.size + analysis.serviceIds.size
          });
          stats.profilesUpdated++;
          log('      ✓ Updated SellerProfile', 'green');
        } else {
          stats.profilesCreated++;
          log('      ✓ Created SellerProfile', 'green');
        }

        // Step 6: Create performance log entry
        const now = new Date();
        const periodStart = new Date(now.getFullYear(), 0, 1); // Jan 1 of current year
        const periodEnd = now;

        await SellerPerformanceLog.create({
          userId: seller.id,
          periodStart: periodStart.toISOString().split('T')[0],
          periodEnd: periodEnd.toISOString().split('T')[0],
          salesAmount: analysis.totalRevenue,
          ordersCount: analysis.totalOrders,
          earningsAmount: analysis.totalRevenue,
          commissionsAmount: 0,
          averageOrderValue: analysis.totalOrders > 0 ? (analysis.totalRevenue / analysis.totalOrders) : 0,
          snapshot: {
            source: 'backfill_script',
            timestamp: now.toISOString(),
            analysis: {
              totalRevenue: analysis.totalRevenue,
              businessTypes: {
                products: analysis.sellsProducts,
                fastfood: analysis.sellsFastFood,
                services: analysis.offersServices
              },
              itemCounts: {
                products: analysis.productIds.size,
                fastfood: analysis.fastFoodIds.size,
                services: analysis.serviceIds.size
              },
              revenue: {
                products: analysis.productRevenue,
                fastfood: analysis.fastFoodRevenue,
                services: analysis.serviceRevenue
              },
              orders: {
                products: analysis.productOrders,
                fastfood: analysis.fastFoodOrders,
                services: analysis.serviceOrders
              }
            }
          }
        });
        log('      ✓ Created PerformanceLog entry', 'green');

      } catch (error) {
        log(`      ❌ Error processing seller ${seller.id}: ${error.message}`, 'red');
        stats.errors.push({
          sellerId: seller.id,
          sellerName: seller.name,
          error: error.message
        });
      }
    }

    // Final Report
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);

    log('\n╔════════════════════════════════════════════════════════════════╗', 'cyan');
    log('║                      BACKFILL COMPLETE                         ║', 'cyan');
    log('╚════════════════════════════════════════════════════════════════╝\n', 'cyan');

    log('📊 SUMMARY STATISTICS:', 'bright');
    log(`   Total Sellers: ${stats.totalSellers}`, 'white');
    log(`   Sellers Updated: ${stats.updatedSellers}`, 'green');
    log(`   Total Orders Analyzed: ${stats.totalOrders}`, 'cyan');
    log('');
    log('🏪 BUSINESS TYPE BREAKDOWN:', 'bright');
    log(`   Sellers with Products: ${stats.sellersWithProducts}`, 'white');
    log(`   Sellers with FastFood: ${stats.sellersWithFastFood}`, 'white');
    log(`   Sellers with Services: ${stats.sellersWithServices}`, 'white');
    log(`   Sellers with Multiple Types: ${stats.sellersWithMultipleTypes}`, 'yellow');
    log('');
    log('🔗 ITEMS LINKED:', 'bright');
    log(`   Products: ${stats.productsLinked}`, 'white');
    log(`   FastFood Items: ${stats.fastFoodLinked}`, 'white');
    log(`   Services: ${stats.servicesLinked}`, 'white');
    log('');
    log('📝 PROFILES:', 'bright');
    log(`   Profiles Created: ${stats.profilesCreated}`, 'green');
    log(`   Profiles Updated: ${stats.profilesUpdated}`, 'yellow');
    log('');

    if (stats.errors.length > 0) {
      log(`❌ ERRORS (${stats.errors.length}):`, 'red');
      stats.errors.forEach(err => {
        log(`   • ${err.sellerName} (ID: ${err.sellerId}): ${err.error}`, 'red');
      });
      log('');
    }

    log(`⏱️  Execution Time: ${duration}s`, 'cyan');
    log('\n✅ Backfill completed successfully!\n', 'green');

    process.exit(0);

  } catch (error) {
    log(`\n❌ FATAL ERROR: ${error.message}`, 'red');
    console.error(error);
    process.exit(1);
  }
}

// Run the script
if (require.main === module) {
  backfillSellerBusinessTypes();
}

module.exports = { backfillSellerBusinessTypes };
