const { User, LoyaltyPointsLedger, LoyaltyPointsConfig, sequelize } = require('../../../database/models.registry');
const loyaltyService = require('../services/LoyaltyPointsService');

class LoyaltyController {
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
      const redemptionRate = await loyaltyService.getConfig('redemption_rate');
      const maxRedemption = await loyaltyService.getConfig('max_points_redemption_per_order');

      const pointsRequested = parseInt(points);

      if (pointsRequested > user.loyaltyPoints) {
        return res.json({
          success: false,
          error: 'Insufficient points',
          availablePoints: user.loyaltyPoints,
          requestedPoints: pointsRequested
        });
      }

      const discountAmount = (pointsRequested / redemptionRate) * 100;

      if (discountAmount > maxRedemption) {
        return res.json({
          success: true,
          warning: 'Exceeds max redemption per order',
          requestedDiscount: Number(discountAmount.toFixed(2)),
          maxAllowedDiscount: maxRedemption,
          adjustedPoints: (maxRedemption / 100) * redemptionRate
        });
      }

      res.json({
        success: true,
        pointsToRedeem: pointsRequested,
        discountAmount: Number(discountAmount.toFixed(2)),
        availablePoints: user.loyaltyPoints,
        remainingPoints: user.loyaltyPoints - pointsRequested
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

      const summary = await loyaltyService.getUserLoyaltySummary(parseInt(userId));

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
      const { value, description } = req.body;

      if (!value || isNaN(value)) {
        return res.status(400).json({ success: false, message: 'Invalid value' });
      }

      const config = await LoyaltyPointsConfig.findOne({ where: { key } });

      if (!config) {
        return res.status(404).json({ success: false, message: 'Config key not found' });
      }

      await config.update({
        value: parseFloat(value),
        description: description || config.description
      });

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
}

module.exports = new LoyaltyController();
