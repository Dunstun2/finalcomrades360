const { Subscription, Plan, Benefit, Feature } = require('../../../database/models.registry');
const { Op } = require('sequelize');

class BenefitService {
  /**
   * Resolves the active subscription for a user.
   * Caches or retrieves active states ('Trial', 'Active', 'Grace').
   */
  async getActiveSubscription(userId) {
    return await Subscription.findOne({
      where: {
        userId,
        status: ['Trial', 'Active', 'Grace']
      },
      include: [{
        model: Plan,
        as: 'plan'
      }]
    });
  }

  /**
   * Resolves the current benefit record for an active subscription.
   * Accounts for temporal benefit overrides (start/end dates).
   * Plan-specific benefit overrides take precedence over attached package benefits.
   */
  async getActiveBenefit(subscription, featureCode) {
    if (!subscription) return null;

    let plan = subscription.plan;
    if (!plan && subscription.planId) {
      plan = await Plan.findByPk(subscription.planId);
    }

    const now = new Date();
    const dateCondition = {
      [Op.and]: [
        {
          [Op.or]: [
            { startDate: null },
            { startDate: { [Op.lte]: now } }
          ]
        },
        {
          [Op.or]: [
            { endDate: null },
            { endDate: { [Op.gte]: now } }
          ]
        }
      ]
    };

    // 1. Explicit Plan Override: Check plan-specific benefit first
    if (subscription.planId) {
      const planBenefit = await Benefit.findOne({
        where: {
          planId: subscription.planId,
          featureCode,
          ...dateCondition
        },
        include: [{ model: Feature, as: 'feature' }]
      });
      if (planBenefit) return planBenefit;
    }

    // 2. Attached Package Benefit: Check package benefit if plan inherits from a package
    if (plan && plan.benefitPackageId) {
      const packageBenefit = await Benefit.findOne({
        where: {
          packageId: plan.benefitPackageId,
          featureCode,
          ...dateCondition
        },
        include: [{ model: Feature, as: 'feature' }]
      });
      if (packageBenefit) return packageBenefit;
    }

    return null;
  }

  /**
   * Resolves ALL active benefits for an active subscription.
   * Plan-specific benefits override attached package benefits with the same featureCode.
   */
  async getAllActiveBenefits(subscription) {
    if (!subscription) return [];

    let plan = subscription.plan;
    if (!plan && subscription.planId) {
      plan = await Plan.findByPk(subscription.planId);
    }

    const now = new Date();
    const dateCondition = {
      [Op.and]: [
        {
          [Op.or]: [
            { startDate: null },
            { startDate: { [Op.lte]: now } }
          ]
        },
        {
          [Op.or]: [
            { endDate: null },
            { endDate: { [Op.gte]: now } }
          ]
        }
      ]
    };

    const benefitMap = new Map();

    // 1. First load package benefits (base layer)
    if (plan && plan.benefitPackageId) {
      const pkgBenefits = await Benefit.findAll({
        where: {
          packageId: plan.benefitPackageId,
          ...dateCondition
        },
        include: [{ model: Feature, as: 'feature' }]
      });
      pkgBenefits.forEach(b => benefitMap.set(b.featureCode, b));
    }

    // 2. Then load plan-specific benefits (override layer)
    if (subscription.planId) {
      const planBenefits = await Benefit.findAll({
        where: {
          planId: subscription.planId,
          ...dateCondition
        },
        include: [{ model: Feature, as: 'feature' }]
      });
      planBenefits.forEach(b => benefitMap.set(b.featureCode, b));
    }

    return Array.from(benefitMap.values());
  }

  /**
   * Checks if a user has access to a specific feature.
   */
  async hasAccess(userId, featureCode) {
    const sub = await this.getActiveSubscription(userId);
    if (!sub) return false;

    const benefit = await this.getActiveBenefit(sub, featureCode);
    if (!benefit) return false;

    const val = typeof benefit.value === 'string' ? JSON.parse(benefit.value || '{}') : (benefit.value || {});

    // For boolean feature check, if limitType is boolean, check enabled
    if (benefit.limitType === 'boolean') {
      return val.enabled !== false;
    }

    return true; // Counter, rate, quota, tier, priority implies access
  }

  /**
   * Gets the parsed value or limit configuration for a feature.
   */
  async getBenefitValue(userId, featureCode) {
    const sub = await this.getActiveSubscription(userId);
    if (!sub) return null;

    const benefit = await this.getActiveBenefit(sub, featureCode);
    if (!benefit) return null;

    return typeof benefit.value === 'string' ? JSON.parse(benefit.value || '{}') : (benefit.value || {});
  }

  /**
   * Calculates discount percentage and max discount cap for an order.
   */
  async getDiscountForOrder(subscription, orderAmount = 0, featureCodes = ['meal_discount', 'service_discount', 'laundry_discount', 'disc']) {
    if (!subscription) return { discountPercent: 0, maxDiscount: 0, applies: false };

    let benefit = null;
    for (const code of featureCodes) {
      benefit = await this.getActiveBenefit(subscription, code);
      if (benefit) break;
    }

    if (!benefit) return { discountPercent: 0, maxDiscount: 0, applies: false };

    const val = typeof benefit.value === 'string' ? JSON.parse(benefit.value || '{}') : (benefit.value || {});
    const minOrder = val.conditions?.minOrderValue || val.minOrderValue || 0;
    if (orderAmount > 0 && orderAmount < minOrder) {
      return { discountPercent: 0, maxDiscount: 0, applies: false, reason: `Minimum order of KES ${minOrder} required` };
    }

    const discountPercent = val.discountPercent || val.amount || 0;
    const maxDiscount = val.maxDiscount || 0;

    return {
      discountPercent,
      maxDiscount,
      applies: discountPercent > 0,
      benefit
    };
  }

  /**
   * Determines if a subscription entitles the user to free delivery on an order.
   */
  async hasFreeDelivery(subscription, orderAmount = 0) {
    if (!subscription) return false;

    const fdBenefit = await this.getActiveBenefit(subscription, 'free_delivery');
    if (!fdBenefit) return false;

    const val = typeof fdBenefit.value === 'string' ? JSON.parse(fdBenefit.value || '{}') : (fdBenefit.value || {});
    if (val.enabled === false) return false;

    const minOrder = val.conditions?.minOrderValue || val.minOrderValue || 0;
    if (orderAmount > 0 && orderAmount < minOrder) return false;

    return true;
  }
}

module.exports = new BenefitService();
