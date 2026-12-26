const { User, LoyaltyPointsLedger, LoyaltyPointsConfig, sequelize } = require('../../../database/models.registry');
const loyaltyService = require('../services/LoyaltyPointsService');

class LoyaltyController {
  /**
   * Public: Get loyalty points redemption configuration for checkout display
   * GET /api/loyalty/config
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
            key: 'redemption_rate',
            pointsAmount: 10,
            kesAmount: 1,
            value: 10,
            description: 'Default conversion rate: 10 points = 1 KES'
          }
        });
      }

      res.json({
        success: true,
        data: {
          key: config.key,
          pointsAmount: config.pointsAmount || 10,
          kesAmount: config.kesAmount || 1,
          value: config.value,
          description: config.description,
          category: config.category
        }
      });
    } catch (error) {
      console.error('[loyaltyController.getConfig] Error:', error);
      res.status(500).json({ success: false, error: 'Failed to fetch loyalty config' });
    }
  }

  /**
   * Customer: Get their loyalty points summary
   * GET /api/loyalty/my-summary
   */
  async getMyLoyaltySummary(req, res) {
    try {
      const userId = req.user.id;

      if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
      }

      const summary = await loyaltyService.getUserLoyaltySummary(userId);

      res.json({
        success: true,
        data: summary
      });
    } catch (err) {
      console.error('[loyaltyController.getMyLoyaltySummary] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * Customer: Get their transaction history
   * GET /api/loyalty/my-transactions
   */
  async getMyTransactions(req, res) {
    try {
      const userId = req.user.id;
      const { limit = 50, offset = 0 } = req.query;

      if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
      }

      const ledger = await loyaltyService.getLedger({
        userId,
        limit: parseInt(limit),
        offset: parseInt(offset)
      });

      res.json({
        success: true,
        data: ledger
      });
    } catch (err) {
      console.error('[loyaltyController.getMyTransactions] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * Customer: Check how many points they can redeem for a discount
   * GET /api/loyalty/redemption-preview?points=1000
   */
  async getRedemptionPreview(req, res) {
    try {
      const userId = req.user.id;
      const { points } = req.query;

      if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
      }

      if (!points || points <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid points amount' });
      }

      const user = await User.findByPk(userId, { attributes: ['loyaltyPoints'] });
      const redemptionConfig = await LoyaltyPointsConfig.findOne({ where: { key: 'redemption_rate' } });
      const maxRedemption = await loyaltyService.getConfig('max_points_redemption_per_order');

      const pointsRequested = parseInt(points);

      if (pointsRequested > user.loyaltyPoints) {
        return res.json({
          success: false,
          data: {
            error: 'Insufficient points',
            availablePoints: user.loyaltyPoints,
            requestedPoints: pointsRequested
          }
        });
      }

      // Calculate discount using new pointsAmount/kesAmount ratio
      let discountAmount = 0;
      if (redemptionConfig && redemptionConfig.pointsAmount && redemptionConfig.kesAmount) {
        discountAmount = (pointsRequested / redemptionConfig.pointsAmount) * redemptionConfig.kesAmount;
      } else {
        // Fallback to old calculation
        const redemptionRate = redemptionConfig ? Number(redemptionConfig.value) : 10;
        discountAmount = (pointsRequested / redemptionRate) * 100;
      }

      if (discountAmount > maxRedemption) {
        const adjustedPoints = (maxRedemption / (redemptionConfig?.kesAmount || 100)) * (redemptionConfig?.pointsAmount || 10);
        return res.json({
          success: true,
          data: {
            warning: 'Exceeds max redemption per order',
            requestedDiscount: Number(discountAmount.toFixed(2)),
            maxAllowedDiscount: maxRedemption,
            adjustedPoints: Math.floor(adjustedPoints)
          }
        });
      }

      res.json({
        success: true,
        data: {
          pointsToRedeem: pointsRequested,
          discountAmount: Number(discountAmount.toFixed(2)),
          availablePoints: user.loyaltyPoints,
          remainingPoints: user.loyaltyPoints - pointsRequested
        }
      });
    } catch (err) {
      console.error('[loyaltyController.getRedemptionPreview] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * Admin: Get all loyalty points ledger with filtering
   * GET /api/admin/loyalty/ledger?transactionType=order_purchase&limit=50
   */
  async adminGetLedger(req, res) {
    try {
      const { userId, transactionType, limit = 50, offset = 0 } = req.query;

      const ledger = await loyaltyService.getLedger({
        userId: userId ? parseInt(userId) : null,
        transactionType,
        limit: parseInt(limit),
        offset: parseInt(offset)
      });

      res.json({
        success: true,
        data: ledger
      });
    } catch (err) {
      console.error('[loyaltyController.adminGetLedger] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * Admin: Get user's loyalty summary
   * GET /api/admin/loyalty/users/:userId
   */
  async adminGetUserSummary(req, res) {
    try {
      const { userId } = req.params;

      // Support search by ID, email, or phone number
      const summary = await loyaltyService.getUserLoyaltySummaryByIdentifier(userId);

      res.json({
        success: true,
        data: summary
      });
    } catch (err) {
      console.error('[loyaltyController.adminGetUserSummary] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * Admin: Award bonus points to a user
   * POST /api/admin/loyalty/award-bonus
   */
  async adminAwardBonus(req, res) {
    try {
      const { userId, points, reason } = req.body;
      const adminId = req.user.id;

      if (!userId || !points || points <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid userId or points' });
      }

      const result = await loyaltyService.awardBonusPoints({
        userId: parseInt(userId),
        points: parseInt(points),
        reason: reason || 'Manual admin bonus',
        adminId
      });

      res.json({ success: true, data: result });
    } catch (err) {
      console.error('[loyaltyController.adminAwardBonus] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * Admin: Adjust points for a user
   * POST /api/admin/loyalty/adjust-points
   */
  async adminAdjustPoints(req, res) {
    try {
      const { userId, adjustment, reason } = req.body;
      const adminId = req.user.id;

      if (!userId || !adjustment || adjustment === 0) {
        return res.status(400).json({ success: false, message: 'Invalid userId or adjustment' });
      }

      const result = await loyaltyService.adjustPoints({
        userId: parseInt(userId),
        adjustment: parseInt(adjustment),
        reason: reason || 'Manual admin adjustment',
        adminId
      });

      res.json({ success: true, data: result });
    } catch (err) {
      console.error('[loyaltyController.adminAdjustPoints] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * Admin: Get top earning users (leaderboard)
   * GET /api/admin/loyalty/top-users?limit=10
   */
  async adminGetTopUsers(req, res) {
    try {
      const { limit = 10 } = req.query;

      const users = await loyaltyService.getTopUsers(parseInt(limit));

      res.json({
        success: true,
        data: users
      });
    } catch (err) {
      console.error('[loyaltyController.adminGetTopUsers] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * Admin: Get loyalty analytics and statistics
   * GET /api/admin/loyalty/analytics
   */
  async adminGetAnalytics(req, res) {
    try {
      const analytics = await loyaltyService.getAnalytics();

      res.json({
        success: true,
        data: analytics
      });
    } catch (err) {
      console.error('[loyaltyController.adminGetAnalytics] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * Admin: Get and update loyalty configuration
   * GET /api/admin/loyalty/config
   */
  async adminGetConfig(req, res) {
    try {
      const configs = await LoyaltyPointsConfig.findAll({
        where: { isActive: true }
      });

      res.json({
        success: true,
        data: configs
      });
    } catch (err) {
      console.error('[loyaltyController.adminGetConfig] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * Admin: Update loyalty configuration
   * PATCH /api/admin/loyalty/config/:key
   */
  async adminUpdateConfig(req, res) {
    try {
      const { key } = req.params;
      const { value, description, pointsAmount, kesAmount } = req.body;

      const config = await LoyaltyPointsConfig.findOne({ where: { key } });

      if (!config) {
        return res.status(404).json({ success: false, message: 'Config key not found' });
      }

      const updateData = {};

      // For redemption_rate, handle pointsAmount and kesAmount
      if (key === 'redemption_rate') {
        if (pointsAmount !== undefined && kesAmount !== undefined) {
          if (!pointsAmount || !kesAmount || isNaN(pointsAmount) || isNaN(kesAmount)) {
            return res.status(400).json({ success: false, message: 'Invalid pointsAmount or kesAmount' });
          }
          updateData.pointsAmount = parseInt(pointsAmount);
          updateData.kesAmount = parseFloat(kesAmount);
          // Also calculate and set value for backward compatibility
          updateData.value = parseFloat((parseFloat(kesAmount) / parseInt(pointsAmount)) * 100);
          // Update description to reflect new ratio
          updateData.description = `${parseInt(pointsAmount)} points = ${parseFloat(kesAmount)} KES discount`;
        } else if (value !== undefined) {
          if (isNaN(value)) {
            return res.status(400).json({ success: false, message: 'Invalid value' });
          }
          updateData.value = parseFloat(value);
        }
      } else {
        // For other configs, require value
        if (value === undefined || isNaN(value)) {
          return res.status(400).json({ success: false, message: 'Invalid value' });
        }
        updateData.value = parseFloat(value);
        if (description !== undefined) {
          updateData.description = description;
        }
      }

      await config.update(updateData);

      res.json({
        success: true,
        message: `Config "${key}" updated`,
        data: config
      });
    } catch (err) {
      console.error('[loyaltyController.adminUpdateConfig] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * Admin: Get all customers with loyalty data (paginated)
   * GET /api/admin/loyalty/customers?limit=50&offset=0&search=&sort=
   */
  async adminGetAllCustomers(req, res) {
    try {
      const {
        limit = 50,
        offset = 0,
        search = '',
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
      } = req.query;

      console.log('[adminGetAllCustomers] raw query:', JSON.stringify(req.query));

      const customers = await loyaltyService.getAllCustomers({
        limit: parseInt(limit),
        offset: parseInt(offset),
        search: search || null,
        sort: sort || 'cumulative',
        minPoints: minPoints !== undefined && minPoints !== '' ? parseFloat(minPoints) : undefined,
        maxPoints: maxPoints !== undefined && maxPoints !== '' ? parseFloat(maxPoints) : undefined,
        minEarned: minEarned !== undefined && minEarned !== '' ? parseFloat(minEarned) : undefined,
        maxEarned: maxEarned !== undefined && maxEarned !== '' ? parseFloat(maxEarned) : undefined,
        minRedeemed: minRedeemed !== undefined && minRedeemed !== '' ? parseFloat(minRedeemed) : undefined,
        maxRedeemed: maxRedeemed !== undefined && maxRedeemed !== '' ? parseFloat(maxRedeemed) : undefined,
        memberSince: memberSince || null,
        memberUntil: memberUntil || null,
        nameSearch: nameSearch || null,
        emailSearch: emailSearch || null,
        phoneSearch: phoneSearch || null
      });

      res.json({
        success: true,
        data: customers
      });
    } catch (err) {
      console.error('[loyaltyController.adminGetAllCustomers] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * Customer: Convert loyalty points to wallet balance
   * POST /api/loyalty/convert-to-wallet
   */
  async convertPointsToWallet(req, res) {
    try {
      const userId = req.user.id;
      const { points } = req.body;

      if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
      }

      if (!points || points <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid points amount' });
      }

      const result = await loyaltyService.convertPointsToWallet({
        userId: parseInt(userId),
        points: parseInt(points)
      });

      if (!result.success) {
        return res.status(400).json({ success: false, error: result.error });
      }

      res.json({
        success: true,
        data: result
      });
    } catch (err) {
      console.error('[loyaltyController.convertPointsToWallet] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }
}

module.exports = new LoyaltyController();
