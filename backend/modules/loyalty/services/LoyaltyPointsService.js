const { User, LoyaltyPointsLedger, LoyaltyPointsConfig, LoyaltyEarningRule, Order, Subscription, sequelize, Op } = require('../../../database/models.registry');

class LoyaltyPointsService {
  /**
   * Get or initialize loyalty points configuration
   */
  async initializeConfig() {
    const configs = {
      'redemption_rate': { value: 100, description: '100 points = 100 KES discount', category: 'redemption' },
      'max_points_per_order': { value: 5000, description: 'Maximum points per single order', category: 'caps' },
      'max_points_redemption_per_order': { value: 10000, description: 'Max discount from points per order', category: 'caps' }
    };

    for (const [key, config] of Object.entries(configs)) {
      const existing = await LoyaltyPointsConfig.findOne({ where: { key } });
      if (!existing) {
        await LoyaltyPointsConfig.create({
          key,
          value: config.value,
          description: config.description,
          category: config.category,
          isActive: true
        });
      }
    }

    // Initialize default earning rules (if none exist)
    const existingRules = await LoyaltyEarningRule.count();
    if (existingRules === 0) {
      await LoyaltyEarningRule.create({
        name: 'Base Earning Rate',
        ruleType: 'base_earning',
        value: 0.1,
        description: 'Earn 1 point per 10 KES spent',
        priority: 100,
        isActive: true
      });

      await LoyaltyEarningRule.create({
        name: 'Subscriber Bonus',
        ruleType: 'subscription_bonus',
        value: 2.0,
        description: 'Double points for active subscribers',
        priority: 50,
        isActive: true
      });

      console.log('✅ Default earning rules created');
    }

    console.log('✅ Loyalty Points Config initialized');
  }

  /**
   * Get a config value
   */
  async getConfig(key) {
    const config = await LoyaltyPointsConfig.findOne({ where: { key, isActive: true } });
    return config ? Number(config.value) : null;
  }

  /**
   * Get all active earning rules
   */
  async getEarningRules(ruleType = null) {
    const where = {
      isActive: true,
      [Op.and]: [
        {
          [Op.or]: [
            { startDate: { [Op.lte]: new Date() } },
            { startDate: null }
          ]
        },
        {
          [Op.or]: [
            { endDate: { [Op.gte]: new Date() } },
            { endDate: null }
          ]
        }
      ]
    };

    if (ruleType) {
      where.ruleType = ruleType;
    }

    return await LoyaltyEarningRule.findAll({
      where,
      order: [['priority', 'ASC']]
    });
  }

  /**
   * Calculate points earned from an order using dynamic rules
   */
  async calculateOrderPoints(orderId, orderTotal, userId, orderType = 'product') {
    if (!userId || !orderId || !orderTotal || orderTotal <= 0) {
      return 0;
    }

    try {
      // Start with base earning rule
      const baseRule = await LoyaltyEarningRule.findOne({
        where: {
          ruleType: 'base_earning',
          isActive: true
        }
      });

      const basePointsPerKES = baseRule ? Number(baseRule.value) : 0.1;
      let basePoints = Math.floor(orderTotal * basePointsPerKES);

      // Apply multipliers
      let multiplier = 1;
      let appliedRules = [];

      // Check subscription bonus
      try {
        const hasSubscription = await Subscription.findOne({
          where: {
            userId,
            status: 'active'
          },
          include: [{
            model: require('../../../database/models').Plan,
            as: 'plan',
            required: false,
            attributes: ['id']
          }]
        });

        if (hasSubscription) {
          const planBenefit = await require('../../../database/models').PlanBenefit.findOne({
            where: {
              planId: hasSubscription.planId,
              featureCode: 'double_points'
            }
          });

          if (planBenefit) {
            const subscriptionRule = await LoyaltyEarningRule.findOne({
              where: {
                ruleType: 'subscription_bonus',
                isActive: true
              }
            });

            if (subscriptionRule) {
              multiplier *= Number(subscriptionRule.value);
              appliedRules.push(`Subscription Bonus (${subscriptionRule.value}x)`);

              // Increment applied count
              await subscriptionRule.increment('appliedCount');
            }
          }
        }
      } catch (err) {
        console.warn('[LoyaltyPointsService] Error checking subscription benefits:', err.message);
      }

      // Check active seasonal/event bonuses
      const eventRules = await LoyaltyEarningRule.findAll({
        where: {
          ruleType: { [Op.in]: ['seasonal_bonus', 'custom_event'] },
          isActive: true,
          [Op.and]: [
            {
              [Op.or]: [
                { startDate: { [Op.lte]: new Date() } },
                { startDate: null }
              ]
            },
            {
              [Op.or]: [
                { endDate: { [Op.gte]: new Date() } },
                { endDate: null }
              ]
            }
          ]
        }
      });

      for (const eventRule of eventRules) {
        if (!eventRule.conditions || !eventRule.conditions.excludeOrderTypes ||
          !eventRule.conditions.excludeOrderTypes.includes(orderType)) {
          multiplier *= Number(eventRule.value);
          appliedRules.push(`${eventRule.name} (${eventRule.value}x)`);
          await eventRule.increment('appliedCount');
        }
      }

      const earnedPoints = Math.floor(basePoints * multiplier);
      const maxPointsPerOrder = await this.getConfig('max_points_per_order');
      const finalPoints = Math.min(earnedPoints, maxPointsPerOrder);

      console.log(`[LoyaltyPoints] User #${userId}: ${orderTotal} KES → ${finalPoints} points (Rules: ${appliedRules.join(', ')})`);

      return finalPoints;
    } catch (err) {
      console.error('[LoyaltyPointsService] Error calculating order points:', err);
      return 0;
    }
  }

  /**
   * Award points to a user after order completion
   */
  async awardOrderPoints({ userId, orderId, orderNumber, orderTotal, orderType = 'product', transaction = null }) {
    if (!userId || !orderId) {
      throw new Error('userId and orderId are required');
    }

    const t = transaction || (await sequelize.transaction());

    try {
      const user = await User.findByPk(userId, { transaction: t, lock: t.LOCK.UPDATE });
      if (!user) {
        throw new Error('User not found');
      }

      const earnedPoints = await this.calculateOrderPoints(orderId, orderTotal, userId, orderType);

      if (earnedPoints <= 0) {
        if (!transaction) await t.commit();
        return { success: false, message: 'No points earned for this order', pointsAwarded: 0 };
      }

      const previousBalance = user.loyaltyPoints || 0;
      const newBalance = previousBalance + earnedPoints;

      // Update user balance
      await user.update({ loyaltyPoints: newBalance }, { transaction: t });

      // Record in ledger
      const ledgerEntry = await LoyaltyPointsLedger.create({
        userId,
        transactionType: 'order_purchase',
        amount: earnedPoints,
        orderId,
        orderNumber,
        description: `Points earned from Order #${orderNumber} (${orderType})`,
        pointsEarningRule: `Dynamic earning rules applied`,
        previousBalance,
        newBalance,
        performedBy: 'system',
        status: 'completed'
      }, { transaction: t });

      if (!transaction) await t.commit();

      console.log(`✅ [LoyaltyPoints] Awarded ${earnedPoints} points to User #${userId} for Order #${orderNumber}`);

      return {
        success: true,
        pointsAwarded: earnedPoints,
        previousBalance,
        newBalance,
        ledgerId: ledgerEntry.id
      };
    } catch (err) {
      if (!transaction) await t.rollback();
      throw err;
    }
  }

  /**
   * Redeem points for a discount (applied during checkout)
   */
  async redeemPoints({ userId, points, orderId, orderTotal, transaction = null }) {
    if (!userId || !points || points <= 0) {
      return { success: false, error: 'Invalid points amount' };
    }

    const t = transaction || (await sequelize.transaction());

    try {
      const user = await User.findByPk(userId, { transaction: t, lock: t.LOCK.UPDATE });
      if (!user) {
        throw new Error('User not found');
      }

      if (user.loyaltyPoints < points) {
        if (!transaction) await t.rollback();
        return {
          success: false,
          error: `Insufficient points. You have ${user.loyaltyPoints} points, but need ${points}.`,
          availablePoints: user.loyaltyPoints
        };
      }

      // Convert points to discount amount
      const redemptionRate = await this.getConfig('redemption_rate');
      const discountAmount = (points / redemptionRate) * 100;
      const maxRedemption = await this.getConfig('max_points_redemption_per_order');

      if (discountAmount > maxRedemption) {
        if (!transaction) await t.rollback();
        return {
          success: false,
          error: `Redemption exceeds maximum (${maxRedemption} KES per order)`,
          maxRedemption,
          pointsForMax: (maxRedemption / 100) * redemptionRate
        };
      }

      const previousBalance = user.loyaltyPoints;
      const newBalance = previousBalance - points;

      // Update user balance
      await user.update({ loyaltyPoints: newBalance }, { transaction: t });

      // Record in ledger
      const ledgerEntry = await LoyaltyPointsLedger.create({
        userId,
        transactionType: 'redemption',
        amount: -points,
        orderId,
        description: `Redeemed ${points} points for KES ${discountAmount.toFixed(2)} discount`,
        pointsEarningRule: `${redemptionRate} points = 100 KES`,
        previousBalance,
        newBalance,
        performedBy: 'system',
        status: 'completed',
        metadata: {
          discountAmount: Number(discountAmount.toFixed(2)),
          redemptionRate
        }
      }, { transaction: t });

      if (!transaction) await t.commit();

      return {
        success: true,
        pointsRedeemed: points,
        discountAmount: Number(discountAmount.toFixed(2)),
        previousBalance,
        newBalance,
        ledgerId: ledgerEntry.id
      };
    } catch (err) {
      if (!transaction) await t.rollback();
      throw err;
    }
  }

  /**
   * Refund points when order is cancelled
   */
  async refundOrderPoints({ userId, orderId, transaction = null }) {
    const t = transaction || (await sequelize.transaction());

    try {
      // Find the original earning transaction
      const ledgerEntry = await LoyaltyPointsLedger.findOne({
        where: {
          userId,
          orderId,
          transactionType: 'order_purchase'
        },
        transaction: t
      });

      if (!ledgerEntry) {
        if (!transaction) await t.commit();
        return { success: false, message: 'No points found for this order' };
      }

      const refundAmount = ledgerEntry.amount;
      const user = await User.findByPk(userId, { transaction: t, lock: t.LOCK.UPDATE });

      const previousBalance = user.loyaltyPoints;
      const newBalance = previousBalance + refundAmount;

      // Update user balance
      await user.update({ loyaltyPoints: newBalance }, { transaction: t });

      // Record refund in ledger
      await LoyaltyPointsLedger.create({
        userId,
        transactionType: 'refund',
        amount: refundAmount,
        orderId,
        description: `Refunded ${refundAmount} points due to order cancellation`,
        previousBalance,
        newBalance,
        performedBy: 'system',
        status: 'completed'
      }, { transaction: t });

      if (!transaction) await t.commit();

      console.log(`✅ [LoyaltyPoints] Refunded ${refundAmount} points to User #${userId} for cancelled Order #${orderId}`);

      return {
        success: true,
        pointsRefunded: refundAmount,
        newBalance
      };
    } catch (err) {
      if (!transaction) await t.rollback();
      throw err;
    }
  }

  /**
   * Admin: Award bonus points to a user
   */
  async awardBonusPoints({ userId, points, reason, adminId, transaction = null }) {
    if (!userId || !points || points <= 0) {
      throw new Error('Invalid userId or points amount');
    }

    const t = transaction || (await sequelize.transaction());

    try {
      const user = await User.findByPk(userId, { transaction: t, lock: t.LOCK.UPDATE });
      if (!user) {
        throw new Error('User not found');
      }

      const previousBalance = user.loyaltyPoints || 0;
      const newBalance = previousBalance + points;

      await user.update({ loyaltyPoints: newBalance }, { transaction: t });

      const ledgerEntry = await LoyaltyPointsLedger.create({
        userId,
        transactionType: 'bonus',
        amount: points,
        reference: reason || 'Admin bonus',
        description: `Admin awarded ${points} bonus points: ${reason}`,
        previousBalance,
        newBalance,
        performedBy: `Admin#${adminId}`,
        status: 'completed'
      }, { transaction: t });

      if (!transaction) await t.commit();

      return {
        success: true,
        pointsAwarded: points,
        newBalance,
        ledgerId: ledgerEntry.id
      };
    } catch (err) {
      if (!transaction) await t.rollback();
      throw err;
    }
  }

  /**
   * Admin: Adjust points (increase or decrease)
   */
  async adjustPoints({ userId, adjustment, reason, adminId, transaction = null }) {
    if (!userId || !adjustment || adjustment === 0) {
      throw new Error('Invalid userId or adjustment amount');
    }

    const t = transaction || (await sequelize.transaction());

    try {
      const user = await User.findByPk(userId, { transaction: t, lock: t.LOCK.UPDATE });
      if (!user) {
        throw new Error('User not found');
      }

      const previousBalance = user.loyaltyPoints || 0;
      const newBalance = Math.max(0, previousBalance + adjustment);

      await user.update({ loyaltyPoints: newBalance }, { transaction: t });

      const ledgerEntry = await LoyaltyPointsLedger.create({
        userId,
        transactionType: 'adjustment',
        amount: adjustment,
        reference: reason || 'Admin adjustment',
        description: `Admin adjusted points by ${adjustment > 0 ? '+' : ''}${adjustment}: ${reason}`,
        previousBalance,
        newBalance,
        performedBy: `Admin#${adminId}`,
        status: 'completed'
      }, { transaction: t });

      if (!transaction) await t.commit();

      return {
        success: true,
        adjustment,
        previousBalance,
        newBalance,
        ledgerId: ledgerEntry.id
      };
    } catch (err) {
      if (!transaction) await t.rollback();
      throw err;
    }
  }

  /**
   * Get user loyalty points summary
   */
  async getUserLoyaltySummary(userId) {
    const user = await User.findByPk(userId, {
      attributes: ['id', 'name', 'email', 'phone', 'loyaltyPoints', 'createdAt']
    });

    if (!user) {
      throw new Error('User not found');
    }

    const ledgerCount = await LoyaltyPointsLedger.count({ where: { userId } });

    const transactions = await LoyaltyPointsLedger.findAll({
      where: { userId },
      limit: 10,
      order: [['createdAt', 'DESC']],
      attributes: ['id', 'transactionType', 'amount', 'orderNumber', 'description', 'createdAt']
    });

    // Calculate conversion rates
    const redemptionRate = await this.getConfig('redemption_rate');
    const potentialDiscount = (user.loyaltyPoints / redemptionRate) * 100;

    return {
      user,
      currentBalance: user.loyaltyPoints,
      potentialDiscount: Number(potentialDiscount.toFixed(2)),
      redemptionRate,
      totalTransactions: ledgerCount,
      recentTransactions: transactions
    };
  }

  /**
   * Get loyalty points ledger with filtering
   */
  async getLedger({ userId = null, transactionType = null, limit = 50, offset = 0 }) {
    const where = {};

    if (userId) where.userId = userId;
    if (transactionType) where.transactionType = transactionType;

    const { count, rows } = await LoyaltyPointsLedger.findAndCountAll({
      where,
      include: [
        {
          model: User,
          as: 'user',
          attributes: ['id', 'name', 'email', 'phone']
        }
      ],
      limit,
      offset,
      order: [['createdAt', 'DESC']]
    });

    return {
      total: count,
      limit,
      offset,
      data: rows
    };
  }

  /**
   * Get top earning users (leaderboard)
   */
  async getTopUsers(limit = 10) {
    const users = await User.findAll({
      where: { loyaltyPoints: { [Op.gt]: 0 } },
      attributes: ['id', 'name', 'email', 'phone', 'loyaltyPoints'],
      order: [['loyaltyPoints', 'DESC']],
      limit
    });

    return users;
  }

  /**
   * Get loyalty analytics
   */
  async getAnalytics() {
    const totalUsers = await User.count();
    const usersWithPoints = await User.count({ where: { loyaltyPoints: { [Op.gt]: 0 } } });
    const totalPointsDistributed = await User.sum('loyaltyPoints');

    const recentTransactions = await LoyaltyPointsLedger.findAll({
      where: {
        createdAt: {
          [Op.gte]: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
        }
      },
      attributes: [
        'transactionType',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
        [sequelize.fn('SUM', sequelize.col('amount')), 'totalAmount']
      ],
      group: ['transactionType']
    });

    const pointsRedeemed = await LoyaltyPointsLedger.sum('amount', {
      where: { transactionType: 'redemption' }
    });

    return {
      totalUsers,
      usersWithPoints,
      engagementRate: ((usersWithPoints / totalUsers) * 100).toFixed(2),
      totalPointsDistributed: totalPointsDistributed || 0,
      pointsRedeemed: Math.abs(pointsRedeemed || 0),
      transactionBreakdown: recentTransactions
    };
  }
}

module.exports = new LoyaltyPointsService();
