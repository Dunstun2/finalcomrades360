const { SubscriptionUsage, Subscription, Plan, sequelize } = require('../../../database/models.registry');
const { Op } = require('sequelize');

class UsageService {
  /**
   * Safe getter/initializer for subscription usage with concurrency lock.
   */
  async getOrCreateUsage(subscriptionId, featureCode, options = {}) {
    const transaction = options.transaction;
    const lockOption = transaction ? (transaction.LOCK ? transaction.LOCK.UPDATE : true) : false;

    let usage = await SubscriptionUsage.findOne({
      where: { subscriptionId, featureCode },
      transaction,
      lock: lockOption
    });

    if (!usage) {
      const sub = await Subscription.findByPk(subscriptionId, {
        include: [{ model: Plan, as: 'plan' }],
        transaction
      });
      if (!sub) throw new Error('Subscription not found');

      // Find default limit from plan benefits (or benefit package)
      const BenefitService = require('../services/BenefitService');
      const benefit = await BenefitService.getActiveBenefit(sub, featureCode);

      const limitValue = benefit && benefit.value && typeof benefit.value.limit !== 'undefined' 
        ? parseInt(benefit.value.limit, 10) 
        : -1; // -1 means unlimited

      const [record] = await SubscriptionUsage.findOrCreate({
        where: { subscriptionId, featureCode },
        defaults: {
          subscriptionId,
          featureCode,
          quantityUsed: 0,
          quantityLimit: limitValue,
          lastResetDate: new Date()
        },
        transaction
      });
      usage = record;
    }

    return usage;
  }

  /**
   * Tracks/Increments usage atomically. Throws if limit is reached.
   */
  async trackUsage(subscriptionId, featureCode, amount = 1, options = {}) {
    const incrementAmount = parseInt(amount, 10);
    if (isNaN(incrementAmount) || incrementAmount <= 0) {
      throw new Error('Invalid usage increment amount');
    }

    const executeTrack = async (t) => {
      const usage = await this.getOrCreateUsage(subscriptionId, featureCode, { ...options, transaction: t });

      // If unlimited, increment safely
      if (usage.quantityLimit === -1) {
        await usage.increment({ quantityUsed: incrementAmount }, { transaction: t });
        await usage.reload({ transaction: t });
        return usage;
      }

      if (usage.quantityUsed + incrementAmount > usage.quantityLimit) {
        throw new Error(`Usage limit reached for feature: ${featureCode}`);
      }

      // Atomic increment
      await usage.increment({ quantityUsed: incrementAmount }, { transaction: t });
      await usage.reload({ transaction: t });

      // Secondary check: verify limit was not breached by a concurrent transaction
      if (usage.quantityLimit !== -1 && usage.quantityUsed > usage.quantityLimit) {
        throw new Error(`Usage limit reached for feature: ${featureCode}`);
      }

      return usage;
    };

    if (options.transaction) {
      return executeTrack(options.transaction);
    } else {
      return sequelize.transaction(executeTrack);
    }
  }

  /**
   * Gets remaining uses.
   */
  async getRemaining(subscriptionId, featureCode, options = {}) {
    const usage = await this.getOrCreateUsage(subscriptionId, featureCode, options);
    if (usage.quantityLimit === -1) {
      return Infinity; // Unlimited
    }
    return Math.max(0, usage.quantityLimit - usage.quantityUsed);
  }

  /**
   * Resets usage counters safely within transaction.
   */
  async resetUsage(subscriptionId, featureCode, options = {}) {
    const executeReset = async (t) => {
      const usage = await this.getOrCreateUsage(subscriptionId, featureCode, { ...options, transaction: t });
      usage.quantityUsed = 0;
      usage.lastResetDate = new Date();
      await usage.save({ transaction: t });
      return usage;
    };

    if (options.transaction) {
      return executeReset(options.transaction);
    } else {
      return sequelize.transaction(executeReset);
    }
  }
}

module.exports = new UsageService();
