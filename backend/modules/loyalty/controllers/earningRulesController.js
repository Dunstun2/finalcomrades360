const { LoyaltyEarningRule, sequelize } = require('../../../database/models.registry');
const { Op } = require('sequelize');

class EarningRulesController {
  /**
   * Admin: Get all earning rules
   * GET /api/admin/loyalty/rules
   */
  async getAllRules(req, res) {
    try {
      const { ruleType, isActive } = req.query;

      const where = {};
      if (ruleType) where.ruleType = ruleType;
      if (isActive !== undefined) where.isActive = isActive === 'true';

      const rules = await LoyaltyEarningRule.findAll({
        where,
        order: [['priority', 'ASC']],
        raw: true
      });

      res.json({
        success: true,
        data: rules
      });
    } catch (err) {
      console.error('[earningRulesController.getAllRules] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * Admin: Get a specific rule
   * GET /api/admin/loyalty/rules/:id
   */
  async getRule(req, res) {
    try {
      const { id } = req.params;

      const rule = await LoyaltyEarningRule.findByPk(id);
      if (!rule) {
        return res.status(404).json({ success: false, message: 'Rule not found' });
      }

      res.json({
        success: true,
        data: rule
      });
    } catch (err) {
      console.error('[earningRulesController.getRule] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * Admin: Create new earning rule
   * POST /api/admin/loyalty/rules
   */
  async createRule(req, res) {
    try {
      const { name, ruleType, value, amount, description, productCategory, applicableProducts, conditions, priority, startDate, endDate } = req.body;
      const adminId = req.user.id;

      // Validate required fields
      if (!name || !ruleType || !value) {
        return res.status(400).json({ success: false, message: 'name, ruleType, and value are required' });
      }

      // Validate value
      if (isNaN(value) || value <= 0) {
        return res.status(400).json({ success: false, message: 'value must be a positive number' });
      }

      const rule = await LoyaltyEarningRule.create({
        name,
        ruleType,
        value: parseFloat(value),
        amount: amount ? parseFloat(amount) : null,
        description: description || null,
        productCategory: productCategory || null,
        applicableProducts: applicableProducts || null,
        conditions: conditions || null,
        priority: priority || 100,
        startDate: startDate ? new Date(startDate) : null,
        endDate: endDate ? new Date(endDate) : null,
        createdBy: adminId,
        isActive: true
      });

      res.status(201).json({
        success: true,
        message: 'Earning rule created successfully',
        data: rule
      });
    } catch (err) {
      console.error('[earningRulesController.createRule] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * Admin: Update earning rule
   * PATCH /api/admin/loyalty/rules/:id
   */
  async updateRule(req, res) {
    try {
      const { id } = req.params;
      const { name, value, amount, description, productCategory, applicableProducts, conditions, priority, startDate, endDate, isActive } = req.body;
      const adminId = req.user.id;

      const rule = await LoyaltyEarningRule.findByPk(id);
      if (!rule) {
        return res.status(404).json({ success: false, message: 'Rule not found' });
      }

      // Validate value if provided
      if (value !== undefined && (isNaN(value) || value <= 0)) {
        return res.status(400).json({ success: false, message: 'value must be a positive number' });
      }

      const updateData = {};
      if (name !== undefined) updateData.name = name;
      if (value !== undefined) updateData.value = parseFloat(value);
      if (amount !== undefined) updateData.amount = amount ? parseFloat(amount) : null;
      if (description !== undefined) updateData.description = description;
      if (productCategory !== undefined) updateData.productCategory = productCategory || null;
      if (applicableProducts !== undefined) updateData.applicableProducts = applicableProducts || null;
      if (conditions !== undefined) updateData.conditions = conditions;
      if (priority !== undefined) updateData.priority = priority;
      if (startDate !== undefined) updateData.startDate = startDate ? new Date(startDate) : null;
      if (endDate !== undefined) updateData.endDate = endDate ? new Date(endDate) : null;
      if (isActive !== undefined) updateData.isActive = isActive;
      updateData.lastModifiedBy = adminId;

      await rule.update(updateData);

      res.json({
        success: true,
        message: 'Earning rule updated successfully',
        data: rule
      });
    } catch (err) {
      console.error('[earningRulesController.updateRule] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * Admin: Delete earning rule
   * DELETE /api/admin/loyalty/rules/:id
   */
  async deleteRule(req, res) {
    try {
      const { id } = req.params;

      const rule = await LoyaltyEarningRule.findByPk(id);
      if (!rule) {
        return res.status(404).json({ success: false, message: 'Rule not found' });
      }

      await rule.destroy();

      res.json({
        success: true,
        message: 'Earning rule deleted successfully'
      });
    } catch (err) {
      console.error('[earningRulesController.deleteRule] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * Admin: Toggle rule active status
   * PATCH /api/admin/loyalty/rules/:id/toggle
   */
  async toggleRuleStatus(req, res) {
    try {
      const { id } = req.params;

      const rule = await LoyaltyEarningRule.findByPk(id);
      if (!rule) {
        return res.status(404).json({ success: false, message: 'Rule not found' });
      }

      await rule.update({ isActive: !rule.isActive });

      res.json({
        success: true,
        message: `Rule ${rule.isActive ? 'activated' : 'deactivated'} successfully`,
        data: rule
      });
    } catch (err) {
      console.error('[earningRulesController.toggleRuleStatus] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * Admin: Get rule templates with examples
   * GET /api/admin/loyalty/rules/templates
   */
  async getRuleTemplates(req, res) {
    try {
      const templates = [
        {
          ruleType: 'base_earning',
          name: 'Base Earning Rate',
          description: 'Standard points earned per KES spent',
          exampleValue: 0.1,
          exampleAmount: 10,
          exampleDescription: '1 point per 10 KES',
          conditions: null
        },
        {
          ruleType: 'subscription_bonus',
          name: 'Subscription Multiplier',
          description: 'Extra points multiplier for active subscribers',
          exampleValue: 2.0,
          exampleDescription: 'Double points (2x) for subscribers',
          conditions: { subscriptionRequired: true }
        },
        {
          ruleType: 'subscription_package',
          name: 'Subscription Package Points',
          description: 'Points earned when customers subscribe to packages',
          exampleValue: 1,
          exampleAmount: 100,
          exampleDescription: '1 point per 100 KES of subscription value',
          conditions: null
        },
        {
          ruleType: 'category_multiplier',
          name: 'Category Multiplier',
          description: 'Different earning rate for specific product categories',
          exampleValue: 1.5,
          exampleProductCategory: 'fastfood',
          exampleDescription: '1.5x multiplier for FastFood category',
          conditions: { category: 'fastfood' }
        },
        {
          ruleType: 'order_type_multiplier',
          name: 'Order Type Multiplier',
          description: 'Different earning rate based on order type',
          exampleValue: 2.0,
          exampleProductCategory: 'delivery',
          exampleDescription: '2x multiplier for Delivery orders',
          conditions: { orderType: 'delivery' }
        },
        {
          ruleType: 'tier_multiplier',
          name: 'Tiered Multiplier',
          description: 'Bonus based on order value threshold',
          exampleValue: 1.25,
          exampleProductCategory: 'Premium',
          exampleDescription: '1.25x for Premium tier members',
          conditions: { minOrderValue: 10000 }
        },
        {
          ruleType: 'seasonal_bonus',
          name: 'Seasonal Bonus',
          description: 'Temporary multiplier during special periods',
          exampleValue: 3.0,
          exampleProductCategory: 'Ramadan',
          exampleDescription: '3x multiplier during Ramadan',
          conditions: { seasonName: 'Ramadan' }
        },
        {
          ruleType: 'custom_event',
          name: 'Custom Event Bonus',
          description: 'Bonus for specific events (referrals, reviews, etc)',
          exampleValue: 1.5,
          exampleProductCategory: 'Referral',
          exampleDescription: '1.5x for referred customer orders',
          conditions: { eventType: 'referral' }
        },
        {
          ruleType: 'spending_milestone',
          name: 'Spending Milestone',
          description: 'Earn points when spending a specific amount on specific dates',
          exampleValue: 50,
          exampleAmount: 5000,
          exampleDescription: '50 points when spending 5000 KES',
          conditions: null
        },
        {
          ruleType: 'product_purchase',
          name: 'Product Purchase Bonus',
          description: 'Earn points when purchasing specific products',
          exampleValue: 25,
          exampleApplicableProducts: 'iPhone 15, Samsung S24',
          exampleDescription: '25 points per product purchase',
          conditions: null
        },
        {
          ruleType: 'custom',
          name: 'Custom Rule',
          description: 'Create a custom loyalty rule',
          exampleValue: 10,
          exampleDescription: 'Custom rule implementation',
          conditions: null
        }
      ];

      res.json({
        success: true,
        data: templates
      });
    } catch (err) {
      console.error('[earningRulesController.getRuleTemplates] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * Admin: Get active rules summary
   * GET /api/admin/loyalty/rules/summary
   */
  async getRulesSummary(req, res) {
    try {
      const activeRules = await LoyaltyEarningRule.findAll({
        where: { isActive: true },
        attributes: ['ruleType', 'name', 'value', 'priority', 'appliedCount'],
        order: [['priority', 'ASC']]
      });

      const summary = {
        totalActive: activeRules.length,
        rulesByType: {},
        topApplied: []
      };

      // Group by type
      activeRules.forEach(rule => {
        if (!summary.rulesByType[rule.ruleType]) {
          summary.rulesByType[rule.ruleType] = [];
        }
        summary.rulesByType[rule.ruleType].push({
          name: rule.name,
          value: rule.value,
          applied: rule.appliedCount
        });
      });

      // Top 5 applied
      const sorted = await LoyaltyEarningRule.findAll({
        where: { isActive: true },
        attributes: ['name', 'appliedCount'],
        order: [['appliedCount', 'DESC']],
        limit: 5
      });
      summary.topApplied = sorted;

      res.json({
        success: true,
        data: summary
      });
    } catch (err) {
      console.error('[earningRulesController.getRulesSummary] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }
}

module.exports = new EarningRulesController();
