/**
 * Real-time Seller Business Type Updater
 * 
 * This script/function updates seller business types when new orders are created.
 * Can be:
 * 1. Called directly from order creation logic
 * 2. Run as a periodic sync job
 * 3. Triggered by webhooks/events
 * 
 * Usage in order creation:
 * ```javascript
 * const { updateSellerBusinessType } = require('./scripts/update-seller-on-order');
 * await updateSellerBusinessType(sellerId, itemType);
 * ```
 */

const { User, SellerProfile } = require('../database/models.registry');

/**
 * Update seller's business type flags based on item type
 * @param {number} sellerId - User ID of the seller
 * @param {string} itemType - Type of item ('product', 'fastfood', or 'service')
 * @returns {Promise<boolean>} - Success status
 */
async function updateSellerBusinessType(sellerId, itemType) {
  try {
    if (!sellerId || !itemType) {
      return false;
    }

    const seller = await User.findByPk(sellerId);
    if (!seller) {
      console.error(`Seller not found: ${sellerId}`);
      return false;
    }

    // Determine which field to update
    const updateFields = {};
    let needsUpdate = false;

    switch (itemType.toLowerCase()) {
      case 'product':
        if (!seller.sellsProducts) {
          updateFields.sellsProducts = true;
          needsUpdate = true;
        }
        break;
      case 'fastfood':
        if (!seller.sellsFastFood) {
          updateFields.sellsFastFood = true;
          needsUpdate = true;
        }
        break;
      case 'service':
        if (!seller.offersServices) {
          updateFields.offersServices = true;
          needsUpdate = true;
        }
        break;
      default:
        console.warn(`Unknown item type: ${itemType}`);
        return false;
    }

    // Update if needed
    if (needsUpdate) {
      await seller.update(updateFields);
      console.log(`✓ Updated seller ${sellerId}: ${Object.keys(updateFields)[0]} = true`);

      // Also ensure SellerProfile exists
      await SellerProfile.findOrCreate({
        where: { userId: sellerId },
        defaults: {
          userId: sellerId,
          totalSales: 0,
          totalOrders: 0,
          totalProducts: 0
        }
      });

      return true;
    }

    return false;
  } catch (error) {
    console.error(`Error updating seller business type:`, error);
    return false;
  }
}

/**
 * Update seller profile stats after order completion
 * @param {number} sellerId - User ID of the seller
 * @param {object} orderData - Order data { total, itemCount }
 * @returns {Promise<boolean>} - Success status
 */
async function updateSellerStats(sellerId, orderData) {
  try {
    const [profile, created] = await SellerProfile.findOrCreate({
      where: { userId: sellerId },
      defaults: {
        userId: sellerId,
        totalSales: orderData.total || 0,
        totalOrders: 1,
        totalProducts: orderData.itemCount || 0
      }
    });

    if (!created) {
      await profile.increment({
        totalSales: orderData.total || 0,
        totalOrders: 1
      });
      console.log(`✓ Updated seller ${sellerId} stats: +KES ${orderData.total}`);
    }

    return true;
  } catch (error) {
    console.error(`Error updating seller stats:`, error);
    return false;
  }
}

/**
 * Bulk update all sellers based on their order items
 * Useful for periodic sync jobs
 * @returns {Promise<object>} - Update statistics
 */
async function syncAllSellers() {
  const { Order, OrderItem, Op } = require('../database/models.registry');
  
  try {
    console.log('🔄 Starting seller sync...');

    // Get all sellers
    const sellers = await User.findAll({
      where: {
        [Op.or]: [
          { role: 'seller' }
        ]
      }
    });

    const stats = {
      processed: 0,
      updated: 0,
      errors: 0
    };

    for (const seller of sellers) {
      try {
        stats.processed++;

        // Check what they sell
        const orderItems = await OrderItem.findAll({
          where: { sellerId: seller.id },
          attributes: ['itemType'],
          group: ['itemType'],
          include: [{
            model: Order,
            where: {
              status: { [Op.notIn]: ['cancelled', 'failed'] }
            },
            attributes: []
          }]
        });

        const updates = {};
        let changed = false;

        for (const item of orderItems) {
          switch (item.itemType) {
            case 'product':
              if (!seller.sellsProducts) {
                updates.sellsProducts = true;
                changed = true;
              }
              break;
            case 'fastfood':
              if (!seller.sellsFastFood) {
                updates.sellsFastFood = true;
                changed = true;
              }
              break;
            case 'service':
              if (!seller.offersServices) {
                updates.offersServices = true;
                changed = true;
              }
              break;
          }
        }

        if (changed) {
          await seller.update(updates);
          stats.updated++;
          console.log(`✓ Synced seller ${seller.id}: ${Object.keys(updates).join(', ')}`);
        }

      } catch (error) {
        stats.errors++;
        console.error(`✗ Error syncing seller ${seller.id}:`, error.message);
      }
    }

    console.log(`\n✅ Sync complete: ${stats.updated}/${stats.processed} updated, ${stats.errors} errors`);
    return stats;

  } catch (error) {
    console.error('Fatal error during sync:', error);
    throw error;
  }
}

// If run directly, execute sync
if (require.main === module) {
  syncAllSellers()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}

module.exports = {
  updateSellerBusinessType,
  updateSellerStats,
  syncAllSellers
};
