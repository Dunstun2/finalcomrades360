const { User, Order, Subscription } = require('../database/models.registry');
const { Op } = require('sequelize');

/**
 * Cleanup expired unverified customer accounts
 * Runs daily to delete accounts that:
 * - Were created by marketers (createdByMarketerId IS NOT NULL)
 * - Have customerVerificationStatus of 'pending' or 'expired'
 * - Have expired verification tokens (past customerVerificationExpiry date)
 * Guards: skips any user who has placed orders or has an active subscription.
 */
async function cleanupUnverifiedCustomers() {
  try {
    const now = new Date();
    console.log('[cleanupUnverifiedCustomers] Starting cleanup job at', now.toISOString());

    // Only target marketer-created accounts that never verified
    const expiredUsers = await User.findAll({
      where: {
        customerVerificationStatus: {
          [Op.in]: ['pending', 'expired']
        },
        customerVerificationExpiry: {
          [Op.lt]: now
        },
        // Safety: only delete accounts explicitly created by a marketer
        createdByMarketerId: {
          [Op.ne]: null
        }
      }
    });

    if (expiredUsers.length === 0) {
      console.log('[cleanupUnverifiedCustomers] No expired unverified accounts found');
      return;
    }

    console.log(`[cleanupUnverifiedCustomers] Found ${expiredUsers.length} candidates — checking for existing data...`);

    const safeToDelete = [];
    for (const user of expiredUsers) {
      // Skip if user has placed any orders
      const orderCount = await Order.count({ where: { userId: user.id } });
      if (orderCount > 0) {
        console.log(`[cleanupUnverifiedCustomers] Skipping User #${user.id} — has ${orderCount} order(s)`);
        continue;
      }
      // Skip if user has any subscriptions
      const subCount = await Subscription.count({ where: { userId: user.id } });
      if (subCount > 0) {
        console.log(`[cleanupUnverifiedCustomers] Skipping User #${user.id} — has ${subCount} subscription(s)`);
        continue;
      }
      safeToDelete.push(user.id);
    }

    if (safeToDelete.length === 0) {
      console.log('[cleanupUnverifiedCustomers] All candidates have existing data — nothing deleted');
      return;
    }

    const deletedCount = await User.destroy({
      where: { id: { [Op.in]: safeToDelete } },
      force: true // Hard delete — these are unverified ghost accounts with no activity
    });

    console.log(`[cleanupUnverifiedCustomers] Deleted ${deletedCount} expired unverified accounts (${expiredUsers.length - safeToDelete.length} skipped — had existing data)`);

    safeToDelete.forEach(id => {
      const user = expiredUsers.find(u => u.id === id);
      console.log(`[cleanupUnverifiedCustomers] Deleted: ID=${id}, Name="${user?.name}", Expiry=${user?.customerVerificationExpiry}`);
    });

  } catch (error) {
    console.error('[cleanupUnverifiedCustomers] Error during cleanup:', error);
  }
}

module.exports = cleanupUnverifiedCustomers;
