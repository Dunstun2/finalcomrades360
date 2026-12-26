const { User, LoyaltyPointsLedger, LoyaltyPointsConfig, LoyaltyEarningRule, Order, Subscription, sequelize, Op } = require('../../../database/models.registry');
const { createNotification } = require('../../../utils/notificationHelpers');

class LoyaltyPointsService {
  /**
   * Get or initialize loyalty points configuration
   */
  async initializeConfig() {
    const configs = {
      'redemption_rate': {
        value: 10,
        pointsAmount: 100,
        kesAmount: 10,
        description: '100 points = 10 KES discount',
        category: 'redemption'
      },
      'max_points_per_order': {
        value: 5000,
        description: 'Maximum points per single order',
        category: 'caps'
      },
      'max_points_redemption_per_order': {
        value: 10000,
        description: 'Max discount from points per order',
        category: 'caps'
      }
    };

    for (const [key, config] of Object.entries(configs)) {
      const existing = await LoyaltyPointsConfig.findOne({ where: { key } });
      if (!existing) {
        // Only create if doesn't exist - don't overwrite existing configs
        await LoyaltyPointsConfig.create({
          key,
          value: config.value,
          pointsAmount: config.pointsAmount || null,
          kesAmount: config.kesAmount || null,
          description: config.description,
          category: config.category,
          isActive: true
        });
      }
      // If config already exists, leave it alone! The user may have customized it.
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
   * Get loyalty points configuration for display
   */
  async getConfig(req, res) {
    try {
      const config = await LoyaltyPointsConfig.findOne({
        where: { key: 'redemption_rate', isActive: true }
      });

      if (!config) {
        return res.json({
          success: true,
          data: {
            pointsAmount: 100,
            kesAmount: 10,
            description: '100 points = 10 KES discount'
          }
        });
      }

      res.json({
        success: true,
        data: {
          key: config.key,
          pointsAmount: config.pointsAmount || 100,
          kesAmount: config.kesAmount || 10,
          value: config.value,
          description: config.description,
          category: config.category
        }
      });
    } catch (error) {
      console.error('[getConfig] Error:', error);
      res.status(500).json({ error: 'Failed to fetch loyalty config' });
    }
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
   * Calculate points earned from an order using ONLY the configured rules
   * Rules define explicit point values - no complex multiplication
   */
  async calculateOrderPoints(orderId, orderTotal, userId, orderType = 'product') {
    if (!userId || !orderId || !orderTotal || orderTotal <= 0) {
      return 0;
    }

    try {
      // Get ALL active rules within their valid date ranges
      const activeRules = await LoyaltyEarningRule.findAll({
        where: {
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
        },
        order: [['priority', 'ASC']] // Apply rules in priority order (lower number = higher priority)
      });

      if (activeRules.length === 0) {
        console.log('[LoyaltyPoints] No active rules found');
        return 0;
      }

      let totalPoints = 0;
      let appliedRules = [];

      // Process each rule
      for (const rule of activeRules) {
        let pointsFromRule = 0;

        switch (rule.ruleType) {
          case 'base_earning':
            // Base earning: value = points per KES (e.g., 0.1 = 1 point per 10 KES)
            pointsFromRule = Math.floor(orderTotal * Number(rule.value));
            break;

          case 'fixed_points':
            // Fixed points per order regardless of amount
            pointsFromRule = Number(rule.value);
            break;

          case 'percentage_bonus':
            // Percentage bonus on current points (e.g., 50 for 50% bonus)
            pointsFromRule = Math.floor(totalPoints * (Number(rule.value) / 100));
            break;

          case 'spending_milestone':
            // Award points if order reaches spending threshold
            // value = points to award, amount = minimum spending required
            if (rule.amount && orderTotal >= Number(rule.amount)) {
              pointsFromRule = Number(rule.value);
            }
            break;

          case 'subscription_bonus':
            // Check if user has active subscription
            try {
              const hasSubscription = await Subscription.findOne({
                where: { userId, status: 'active' }
              });

              if (hasSubscription) {
                // If value is < 10, treat as multiplier (e.g., 2.0 = double)
                // If value is >= 10, treat as fixed bonus points
                if (Number(rule.value) < 10) {
                  pointsFromRule = Math.floor(totalPoints * Number(rule.value)) - totalPoints;
                } else {
                  pointsFromRule = Number(rule.value);
                }
              }
            } catch (err) {
              console.warn('[LoyaltyPoints] Subscription check error:', err.message);
            }
            break;

          case 'seasonal_bonus':
          case 'custom_event':
            // Seasonal/event bonuses: percentage bonus on current points
            // value = percentage (e.g., 50 for 50% bonus)
            pointsFromRule = Math.floor(totalPoints * (Number(rule.value) / 100));
            break;

          case 'category_multiplier':
            // Future: check if order contains products from specific category
            // For now, skip
            break;

          case 'order_type_multiplier':
            // Future: check order type (product, fastfood, service)
            // For now, skip
            break;

          default:
            // Unknown rule type - skip
            console.warn(`[LoyaltyPoints] Unknown rule type: ${rule.ruleType}`);
            break;
        }

        if (pointsFromRule > 0) {
          totalPoints += pointsFromRule;
          appliedRules.push(`${rule.name} (+${pointsFromRule})`);

          // Increment the rule's applied count
          await rule.increment('appliedCount');
        }
      }

      // Apply maximum points cap
      const maxPointsConfig = await LoyaltyPointsConfig.findOne({
        where: { key: 'max_points_per_order', isActive: true }
      });
      const maxPointsPerOrder = maxPointsConfig ? Number(maxPointsConfig.value) : 5000;
      const finalPoints = Math.min(totalPoints, maxPointsPerOrder);

      console.log(`[LoyaltyPoints] User #${userId}: ${orderTotal} KES → ${finalPoints} points (${appliedRules.join(', ')})`);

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

      // Get redemption config with both pointsAmount and kesAmount
      const redemptionConfig = await LoyaltyPointsConfig.findOne({
        where: { key: 'redemption_rate' }
      });

      let discountAmount = 0;
      let redemptionRatio = '';

      if (redemptionConfig && redemptionConfig.pointsAmount && redemptionConfig.kesAmount) {
        // Use the new points-to-KES ratio: pointsAmount points = kesAmount KES
        discountAmount = (points / redemptionConfig.pointsAmount) * redemptionConfig.kesAmount;
        redemptionRatio = `${redemptionConfig.pointsAmount} points = ${redemptionConfig.kesAmount} KES`;
      } else {
        // Fallback to old calculation if new fields not set
        const redemptionRate = redemptionConfig ? Number(redemptionConfig.value) : 10;
        discountAmount = (points / redemptionRate) * 100;
        redemptionRatio = `${redemptionRate} points = 100 KES`;
      }

      const maxRedemption = await this.getConfig('max_points_redemption_per_order');

      if (discountAmount > maxRedemption) {
        if (!transaction) await t.rollback();
        const pointsForMax = redemptionConfig && redemptionConfig.pointsAmount
          ? (maxRedemption / redemptionConfig.kesAmount) * redemptionConfig.pointsAmount
          : (maxRedemption / 100) * (redemptionConfig ? Number(redemptionConfig.value) : 10);
        return {
          success: false,
          error: `Redemption exceeds maximum (${maxRedemption} KES per order)`,
          maxRedemption,
          pointsForMax: Math.floor(pointsForMax)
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
        pointsEarningRule: redemptionRatio,
        previousBalance,
        newBalance,
        performedBy: 'system',
        status: 'completed',
        metadata: {
          discountAmount: Number(discountAmount.toFixed(2)),
          redemptionRatio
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

    // Calculate conversion rates using new pointsAmount/kesAmount ratio
    const redemptionConfig = await LoyaltyPointsConfig.findOne({ where: { key: 'redemption_rate' } });

    let potentialDiscount = 0;
    if (redemptionConfig && redemptionConfig.pointsAmount && redemptionConfig.kesAmount) {
      // Use new flexible ratio: pointsAmount points = kesAmount KES
      potentialDiscount = (user.loyaltyPoints / redemptionConfig.pointsAmount) * redemptionConfig.kesAmount;
    } else {
      // Fallback to old calculation for backward compatibility
      const redemptionRate = await this.getConfig('redemption_rate');
      potentialDiscount = (user.loyaltyPoints / redemptionRate) * 100;
    }

    return {
      user,
      currentBalance: user.loyaltyPoints,
      potentialDiscount: Number(potentialDiscount.toFixed(2)),
      redemptionRate: redemptionConfig ? Number(redemptionConfig.value) : 10,
      pointsAmount: redemptionConfig?.pointsAmount || 100,
      kesAmount: redemptionConfig?.kesAmount || 10,
      totalTransactions: ledgerCount,
      recentTransactions: transactions
    };
  }

  /**
   * Get user loyalty summary by flexible identifier (ID, email, or phone)
   */
  async getUserLoyaltySummaryByIdentifier(identifier) {
    if (!identifier) {
      throw new Error('Please provide user ID, email, or phone number');
    }

    // Try to find user by ID first (if it's a number)
    let user = null;

    if (!isNaN(identifier)) {
      user = await User.findByPk(parseInt(identifier), {
        attributes: ['id', 'name', 'email', 'phone', 'loyaltyPoints', 'createdAt']
      });
    }

    // If not found by ID, search by email or phone
    if (!user) {
      user = await User.findOne({
        where: {
          [Op.or]: [
            { email: identifier },
            { phone: identifier }
          ]
        },
        attributes: ['id', 'name', 'email', 'phone', 'loyaltyPoints', 'createdAt']
      });
    }

    if (!user) {
      throw new Error(`User not found with ID/Email/Phone: ${identifier}`);
    }

    const userId = user.id;
    const ledgerCount = await LoyaltyPointsLedger.count({ where: { userId } });

    const transactions = await LoyaltyPointsLedger.findAll({
      where: { userId },
      limit: 10,
      order: [['createdAt', 'DESC']],
      attributes: ['id', 'transactionType', 'amount', 'orderNumber', 'description', 'createdAt']
    });

    // Calculate conversion rates using new pointsAmount/kesAmount ratio
    const redemptionConfig = await LoyaltyPointsConfig.findOne({ where: { key: 'redemption_rate' } });

    let potentialDiscount = 0;
    if (redemptionConfig && redemptionConfig.pointsAmount && redemptionConfig.kesAmount) {
      // Use new flexible ratio: pointsAmount points = kesAmount KES
      potentialDiscount = (user.loyaltyPoints / redemptionConfig.pointsAmount) * redemptionConfig.kesAmount;
    } else {
      // Fallback to old calculation for backward compatibility
      const redemptionRate = await this.getConfig('redemption_rate');
      potentialDiscount = (user.loyaltyPoints / redemptionRate) * 100;
    }

    return {
      user,
      currentBalance: user.loyaltyPoints,
      potentialDiscount: Number(potentialDiscount.toFixed(2)),
      redemptionRate: redemptionConfig ? Number(redemptionConfig.value) : 10,
      pointsAmount: redemptionConfig?.pointsAmount || 100,
      kesAmount: redemptionConfig?.kesAmount || 10,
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
   * Get all customers with loyalty data (paginated and searchable)
   */
  async getAllCustomers({
    limit = 50,
    offset = 0,
    search = null,
    sort = 'cumulative',
    minPoints,
    maxPoints,
    minEarned,
    maxEarned,
    minRedeemed,
    maxRedeemed,
    memberSince,
    memberUntil,
    nameSearch,
    emailSearch,
    phoneSearch
  } = {}) {
    // Build where clause
    const where = {};
    console.log('[getAllCustomers] received params:', JSON.stringify({ search, nameSearch, emailSearch, phoneSearch, minPoints, maxPoints, minEarned, maxEarned, minRedeemed, maxRedeemed, memberSince, memberUntil }));

    // Quick search bar — matches name, email, or phone
    if (search) {
      where[Op.or] = [
        { name: { [Op.like]: `%${search}%` } },
        { email: { [Op.like]: `%${search}%` } },
        { phone: { [Op.like]: `%${search}%` } }
      ];
    }

    // Per-column filters (applied alongside quick search with AND)
    if (nameSearch) where.name = { [Op.like]: `%${nameSearch}%` };
    if (emailSearch) where.email = { [Op.like]: `%${emailSearch}%` };
    if (phoneSearch) where.phone = { [Op.like]: `%${phoneSearch}%` };

    // Current balance (loyaltyPoints column) range
    if (minPoints !== undefined || maxPoints !== undefined) {
      where.loyaltyPoints = {};
      if (minPoints !== undefined) where.loyaltyPoints[Op.gte] = minPoints;
      if (maxPoints !== undefined) where.loyaltyPoints[Op.lte] = maxPoints;
    }

    // Member since / until filters on account creation date
    if (memberSince || memberUntil) {
      where.createdAt = {};
      if (memberSince) where.createdAt[Op.gte] = new Date(memberSince);
      if (memberUntil) {
        const until = new Date(memberUntil);
        until.setHours(23, 59, 59, 999);
        where.createdAt[Op.lte] = until;
      }
    }

    // Build order clause
    let order = [['loyaltyPoints', 'DESC']];
    if (sort === 'name') {
      order = [['name', 'ASC']];
    } else if (sort === 'recent') {
      order = [['updatedAt', 'DESC']];
    }

    // Get users with loyalty data
    console.log('[getAllCustomers] final where:', JSON.stringify(where, null, 2));
    const { count, rows } = await User.findAndCountAll({
      where,
      attributes: ['id', 'name', 'email', 'phone', 'loyaltyPoints', 'createdAt', 'updatedAt'],
      limit,
      offset,
      order
    });

    // For each user, calculate cumulative earned and available balance
    let customers = await Promise.all(
      rows.map(async (user) => {
        // Get cumulative earned (all positive entries)
        const totalEarned = await LoyaltyPointsLedger.sum('amount', {
          where: {
            userId: user.id,
            amount: { [Op.gt]: 0 }
          }
        }) || 0;

        // Get total redeemed/spent (all negative entries)
        const totalRedeemed = Math.abs(
          await LoyaltyPointsLedger.sum('amount', {
            where: {
              userId: user.id,
              amount: { [Op.lt]: 0 }
            }
          }) || 0
        );

        // Available points is current loyaltyPoints
        const availablePoints = user.loyaltyPoints || 0;

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          cumulativePoints: totalEarned,
          availablePoints: availablePoints,
          totalRedeemed: totalRedeemed,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt
        };
      })
    );

    // Post-fetch filters on computed fields (earned / redeemed) that can't be done in SQL
    if (minEarned !== undefined) customers = customers.filter(c => c.cumulativePoints >= minEarned);
    if (maxEarned !== undefined) customers = customers.filter(c => c.cumulativePoints <= maxEarned);
    if (minRedeemed !== undefined) customers = customers.filter(c => c.totalRedeemed >= minRedeemed);
    if (maxRedeemed !== undefined) customers = customers.filter(c => c.totalRedeemed <= maxRedeemed);

    return {
      total: count,
      limit,
      offset,
      data: customers
    };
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
  /**
   * Convert loyalty points to wallet balance
   */
  async convertPointsToWallet({ userId, points, transaction = null }) {
    if (!userId || !points || points <= 0) {
      throw new Error('Invalid userId or points amount');
    }

    const { Wallet, Transaction } = require('../../../database/models.registry');
    const t = transaction || (await sequelize.transaction());

    try {
      // Get user and lock for update
      const user = await User.findByPk(userId, { transaction: t, lock: t.LOCK.UPDATE });
      if (!user) {
        throw new Error('User not found');
      }

      // Check loyalty points balance
      if (user.loyaltyPoints < points) {
        if (!transaction) await t.rollback();
        return {
          success: false,
          error: `Insufficient loyalty points. You have ${user.loyaltyPoints} points but requested ${points}.`,
          availablePoints: user.loyaltyPoints
        };
      }

      // Get redemption config to calculate wallet credit
      const redemptionConfig = await LoyaltyPointsConfig.findOne({
        where: { key: 'redemption_rate' },
        transaction: t
      });

      let walletCredit = 0;
      if (redemptionConfig && redemptionConfig.pointsAmount && redemptionConfig.kesAmount) {
        // Use new flexible ratio: pointsAmount points = kesAmount KES
        walletCredit = (points / redemptionConfig.pointsAmount) * redemptionConfig.kesAmount;
      } else {
        // Fallback to old calculation
        const redemptionRate = Number(redemptionConfig?.value || 10);
        walletCredit = (points / redemptionRate) * 100;
      }

      walletCredit = Number(walletCredit.toFixed(2));

      // Get or create user wallet
      let wallet = await Wallet.findOne({ where: { userId }, transaction: t, lock: t.LOCK.UPDATE });
      if (!wallet) {
        wallet = await Wallet.create({
          userId,
          balance: 0,
          pendingBalance: 0,
          successBalance: 0
        }, { transaction: t });
      }

      const previousWalletBalance = wallet.balance;
      const newWalletBalance = previousWalletBalance + walletCredit;

      // Update wallet balance
      await wallet.update({ balance: newWalletBalance }, { transaction: t });

      // Record wallet transaction
      const walletTransaction = await Transaction.create({
        userId,
        amount: walletCredit,
        type: 'credit',
        status: 'completed',
        description: `Loyalty points conversion: ${points} points = ${walletCredit} KES`,
        metadata: JSON.stringify({
          source: 'loyalty_points_conversion',
          pointsConverted: points,
          pointsAmount: redemptionConfig?.pointsAmount || null,
          kesAmount: redemptionConfig?.kesAmount || null,
          redemptionRatio: `${redemptionConfig?.pointsAmount || 10}:${redemptionConfig?.kesAmount || 100}`
        })
      }, { transaction: t });

      // Update user loyalty points balance
      const previousLoyaltyBalance = user.loyaltyPoints;
      const newLoyaltyBalance = previousLoyaltyBalance - points;

      console.log(`🎁 [LoyaltyService] Updating user ${userId}: ${previousLoyaltyBalance} - ${points} = ${newLoyaltyBalance}`);

      await user.update({ loyaltyPoints: newLoyaltyBalance }, { transaction: t });

      console.log(`🎁 [LoyaltyService] Update completed. Verifying...`);
      const updatedUser = await User.findByPk(userId, { transaction: t });
      console.log(`🎁 [LoyaltyService] Verification: user.loyaltyPoints = ${updatedUser.loyaltyPoints}`);

      // Record in loyalty ledger
      const ledgerEntry = await LoyaltyPointsLedger.create({
        userId,
        transactionType: 'wallet_conversion',
        amount: -points,
        description: `Converted ${points} points to wallet credit (${walletCredit} KES)`,
        pointsEarningRule: `${redemptionConfig?.pointsAmount || 10} points = ${redemptionConfig?.kesAmount || 100} KES`,
        previousBalance: previousLoyaltyBalance,
        newBalance: newLoyaltyBalance,
        performedBy: 'customer',
        status: 'completed',
        metadata: {
          walletCredit,
          walletTransactionId: walletTransaction.id
        }
      }, { transaction: t });

      if (!transaction) await t.commit();

      // Notify customer about loyalty points conversion
      try {
        await createNotification(
          userId,
          '🎁 Loyalty Points Converted to Wallet',
          `Successfully converted ${points} loyalty points to KES ${walletCredit.toFixed(2)} wallet credit!`,
          'success'
        );
      } catch (notifyErr) {
        console.error('Error sending loyalty conversion notification:', notifyErr.message);
      }

      return {
        success: true,
        pointsConverted: points,
        walletCreditAdded: walletCredit,
        previousLoyaltyBalance,
        newLoyaltyBalance,
        previousWalletBalance,
        newWalletBalance,
        ledgerId: ledgerEntry.id,
        transactionId: walletTransaction.id
      };
    } catch (err) {
      if (!transaction) await t.rollback();
      throw err;
    }
  }
}

module.exports = new LoyaltyPointsService();
