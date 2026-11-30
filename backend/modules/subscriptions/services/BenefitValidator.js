/**
 * BenefitValidator Service
 * 
 * Validates benefit value structures based on limitType
 * and detects conflicting benefits within a package/plan
 */

class BenefitValidator {
  /**
   * Validate a benefit's value structure based on its limitType
   * @param {Object} benefit - The benefit object to validate
   * @returns {Object} { valid: boolean, errors: string[] }
   */
  static validateBenefitValue(benefit) {
    const errors = [];
    const { limitType, value, featureCode } = benefit;

    if (!value || typeof value !== 'object') {
      return { valid: false, errors: ['value must be an object'] };
    }

    switch (limitType) {
      case 'boolean':
        this.validateBooleanBenefit(value, featureCode, errors);
        break;
      case 'counter':
        this.validateCounterBenefit(value, errors);
        break;
      case 'rate':
        this.validateRateBenefit(value, errors);
        break;
      case 'value':
        this.validateValueBenefit(value, errors);
        break;
      case 'quota':
        this.validateQuotaBenefit(value, errors);
        break;
      case 'tier':
        this.validateTierBenefit(value, errors);
        break;
      case 'timebound':
        this.validateTimeboundBenefit(value, errors);
        break;
      case 'priority':
        this.validatePriorityBenefit(value, errors);
        break;
      default:
        errors.push(`Invalid limitType: ${limitType}`);
    }

    return { valid: errors.length === 0, errors };
  }

  static validateBooleanBenefit(value, featureCode, errors) {
    if (typeof value.enabled !== 'boolean' && value.enabled !== undefined) {
      errors.push('Boolean benefit: enabled must be a boolean value');
    }

    // Delivery-specific validations
    if (featureCode === 'free_delivery' || featureCode?.includes('delivery')) {
      if (value.conditions?.minOrderValue !== undefined &&
        (typeof value.conditions.minOrderValue !== 'number' || value.conditions.minOrderValue < 0)) {
        errors.push('free_delivery: minOrderValue must be a non-negative number');
      }
      if (value.maxFreeDeliveries !== undefined &&
        (typeof value.maxFreeDeliveries !== 'number' || value.maxFreeDeliveries < 0)) {
        errors.push('free_delivery: maxFreeDeliveries must be a non-negative number');
      }
      if (value.resetPeriod && !['daily', 'weekly', 'monthly'].includes(value.resetPeriod)) {
        errors.push('free_delivery: resetPeriod must be daily, weekly, or monthly');
      }
    }

    // Support-specific validations
    if (featureCode === 'priority_support') {
      if (value.responseTime && typeof value.responseTime !== 'string') {
        errors.push('priority_support: responseTime must be a string');
      }
      if (value.supportChannels && !Array.isArray(value.supportChannels) && typeof value.supportChannels !== 'string') {
        errors.push('priority_support: supportChannels must be an array or string');
      }
    }

    // Meal skip validations
    if (featureCode?.includes('skip')) {
      if (value.skipsPerMonth !== undefined &&
        (typeof value.skipsPerMonth !== 'number' || value.skipsPerMonth < 0)) {
        errors.push('skip_meals: skipsPerMonth must be a non-negative number');
      }
    }
  }

  static validateCounterBenefit(value, errors) {
    if (typeof value.limit !== 'number' || value.limit < 0) {
      errors.push('Counter benefit: limit must be a non-negative number');
    }

    if (value.resetPeriod && !['daily', 'weekly', 'monthly'].includes(value.resetPeriod)) {
      errors.push('Counter benefit: resetPeriod must be daily, weekly, or monthly');
    }

    if (value.maxMealValue !== undefined &&
      (typeof value.maxMealValue !== 'number' || value.maxMealValue < 0)) {
      errors.push('Counter benefit: maxMealValue must be a non-negative number');
    }
  }

  static validateRateBenefit(value, errors) {
    if (typeof value.discountPercent !== 'number' || value.discountPercent < 0 || value.discountPercent > 100) {
      errors.push('Rate benefit: discountPercent must be between 0 and 100');
    }

    if (value.conditions?.minOrderValue !== undefined &&
      (typeof value.conditions.minOrderValue !== 'number' || value.conditions.minOrderValue < 0)) {
      errors.push('Rate benefit: minOrderValue must be a non-negative number');
    }

    if (value.maxDiscount !== undefined &&
      (typeof value.maxDiscount !== 'number' || value.maxDiscount < 0)) {
      errors.push('Rate benefit: maxDiscount must be a non-negative number');
    }

    if (value.limit !== undefined &&
      (typeof value.limit !== 'number' || value.limit < 0)) {
      errors.push('Rate benefit: limit must be a non-negative number');
    }

    if (value.resetPeriod && !['daily', 'weekly', 'monthly'].includes(value.resetPeriod)) {
      errors.push('Rate benefit: resetPeriod must be daily, weekly, or monthly');
    }
  }

  static validateValueBenefit(value, errors) {
    if (typeof value.amount !== 'number' || value.amount < 0) {
      errors.push('Value benefit: amount must be a non-negative number');
    }

    if (!value.unit || typeof value.unit !== 'string') {
      errors.push('Value benefit: unit is required and must be a string (e.g., "KES", "Points", "Tokens")');
    }

    const validUnits = ['KES', 'USD', 'EUR', 'Points', 'Tokens', 'Credits'];
    if (value.unit && !validUnits.includes(value.unit)) {
      errors.push(`Value benefit: unit must be one of ${validUnits.join(', ')}`);
    }
  }

  static validateQuotaBenefit(value, errors) {
    if (typeof value.quota !== 'number' || value.quota <= 0) {
      errors.push('Quota benefit: quota must be a positive number');
    }

    if (!value.unit || typeof value.unit !== 'string') {
      errors.push('Quota benefit: unit is required (e.g., "GB", "API calls", "SMS")');
    }

    if (value.resetPeriod && !['hourly', 'daily', 'weekly', 'monthly', 'yearly'].includes(value.resetPeriod)) {
      errors.push('Quota benefit: resetPeriod must be hourly, daily, weekly, monthly, or yearly');
    }

    // Optional soft limit warning
    if (value.softLimit !== undefined) {
      if (typeof value.softLimit !== 'number' || value.softLimit < 0 || value.softLimit > value.quota) {
        errors.push('Quota benefit: softLimit must be between 0 and quota value');
      }
    }
  }

  static validateTierBenefit(value, errors) {
    if (!value.tier || typeof value.tier !== 'string') {
      errors.push('Tier benefit: tier is required (e.g., "Bronze", "Silver", "Gold")');
    }

    const validTiers = ['Basic', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Custom'];
    if (value.tier && !validTiers.includes(value.tier)) {
      errors.push(`Tier benefit: tier should be one of ${validTiers.join(', ')}`);
    }

    // Optional tier features
    if (value.features && !Array.isArray(value.features)) {
      errors.push('Tier benefit: features must be an array of feature codes');
    }
  }

  static validateTimeboundBenefit(value, errors) {
    // Can be time ranges or 24/7 access
    if (value.access247 !== undefined && typeof value.access247 !== 'boolean') {
      errors.push('Timebound benefit: access247 must be a boolean');
    }

    // If not 24/7, validate time windows
    if (!value.access247) {
      if (value.timeWindows && !Array.isArray(value.timeWindows)) {
        errors.push('Timebound benefit: timeWindows must be an array');
      }

      if (value.timeWindows) {
        value.timeWindows.forEach((window, idx) => {
          if (!window.start || !window.end) {
            errors.push(`Timebound benefit: timeWindow[${idx}] must have start and end times`);
          }
          // Validate time format (HH:MM)
          const timeRegex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;
          if (window.start && !timeRegex.test(window.start)) {
            errors.push(`Timebound benefit: timeWindow[${idx}].start must be in HH:MM format`);
          }
          if (window.end && !timeRegex.test(window.end)) {
            errors.push(`Timebound benefit: timeWindow[${idx}].end must be in HH:MM format`);
          }
        });
      }
    }

    // Optional timezone
    if (value.timezone && typeof value.timezone !== 'string') {
      errors.push('Timebound benefit: timezone must be a string (e.g., "Africa/Nairobi")');
    }
  }

  static validatePriorityBenefit(value, errors) {
    if (value.level === undefined || typeof value.level !== 'number') {
      errors.push('Priority benefit: level is required and must be a number');
    }

    if (value.level !== undefined && (value.level < 1 || value.level > 10)) {
      errors.push('Priority benefit: level must be between 1 (lowest) and 10 (highest)');
    }

    // Optional queue position override
    if (value.queuePosition !== undefined && typeof value.queuePosition !== 'string') {
      errors.push('Priority benefit: queuePosition must be a string (e.g., "front", "vip")');
    }
  }

  /**
   * Detect conflicting benefits in a collection
   * @param {Array} benefits - Array of benefit objects
   * @returns {Object} { hasConflicts: boolean, conflicts: Array<{benefit1, benefit2, reason}> }
   */
  static detectConflicts(benefits) {
    const conflicts = [];

    // Define conflict rules
    const conflictRules = [
      {
        codes: ['free_delivery', 'reduced_delivery_fee'],
        reason: 'Cannot have both free delivery and reduced delivery fee'
      },
      {
        codes: ['free_meals', 'meal_discount'],
        reason: 'Cannot have both free meals and meal discount - choose one discount approach'
      },
      {
        codes: ['seller_commission_discount', 'custom_finance_discount'],
        reason: 'Multiple finance discounts may conflict'
      },
      {
        codes: ['cashback_orders', 'double_points'],
        reason: 'Multiple loyalty rewards may be overly generous - review economics'
      }
    ];

    // Check for conflicts based on rules
    for (const rule of conflictRules) {
      const foundBenefits = benefits.filter(b => rule.codes.includes(b.featureCode));
      if (foundBenefits.length > 1) {
        conflicts.push({
          benefits: foundBenefits.map(b => b.featureCode),
          reason: rule.reason,
          severity: 'warning' // Can be 'error' or 'warning'
        });
      }
    }

    // Check for duplicate feature codes
    const featureCodes = benefits.map(b => b.featureCode);
    const duplicates = featureCodes.filter((code, index) => featureCodes.indexOf(code) !== index);
    if (duplicates.length > 0) {
      conflicts.push({
        benefits: [...new Set(duplicates)],
        reason: 'Duplicate feature codes detected - each feature should appear only once',
        severity: 'error'
      });
    }

    // Check for category conflicts (e.g., too many delivery benefits)
    const categoryCount = {};
    benefits.forEach(b => {
      if (b.category) {
        categoryCount[b.category] = (categoryCount[b.category] || 0) + 1;
      }
    });

    Object.entries(categoryCount).forEach(([category, count]) => {
      if (count > 5) {
        conflicts.push({
          benefits: [category],
          reason: `Too many benefits in ${category} category (${count} benefits). Consider consolidating.`,
          severity: 'warning'
        });
      }
    });

    return {
      hasConflicts: conflicts.length > 0,
      conflicts
    };
  }

  /**
   * Validate feature code format
   * @param {string} featureCode 
   * @returns {Object} { valid: boolean, error: string }
   */
  static validateFeatureCode(featureCode) {
    if (!featureCode || typeof featureCode !== 'string') {
      return { valid: false, error: 'featureCode is required and must be a string' };
    }

    // Check format: lowercase letters, numbers, underscores only
    const validFormat = /^[a-z0-9_]+$/;
    if (!validFormat.test(featureCode)) {
      return {
        valid: false,
        error: 'featureCode must contain only lowercase letters, numbers, and underscores (e.g., "free_delivery", "meal_discount_10")'
      };
    }

    if (featureCode.length < 3 || featureCode.length > 50) {
      return { valid: false, error: 'featureCode must be between 3 and 50 characters' };
    }

    return { valid: true };
  }

  /**
   * Validate all benefits in a package/plan
   * @param {Array} benefits 
   * @returns {Object} { valid: boolean, errors: Array, warnings: Array }
   */
  static validateBenefits(benefits) {
    const errors = [];
    const warnings = [];

    if (!Array.isArray(benefits)) {
      return { valid: false, errors: ['benefits must be an array'], warnings: [] };
    }

    // Validate each benefit's structure
    benefits.forEach((benefit, index) => {
      // Validate feature code
      const codeValidation = this.validateFeatureCode(benefit.featureCode);
      if (!codeValidation.valid) {
        errors.push(`Benefit #${index + 1}: ${codeValidation.error}`);
      }

      // Validate value structure
      const valueValidation = this.validateBenefitValue(benefit);
      if (!valueValidation.valid) {
        valueValidation.errors.forEach(err => {
          errors.push(`Benefit #${index + 1} (${benefit.featureCode}): ${err}`);
        });
      }
    });

    // Detect conflicts
    const conflictCheck = this.detectConflicts(benefits);
    if (conflictCheck.hasConflicts) {
      conflictCheck.conflicts.forEach(conflict => {
        if (conflict.severity === 'error') {
          errors.push(`Conflict: ${conflict.reason} (${conflict.benefits.join(', ')})`);
        } else {
          warnings.push(`Warning: ${conflict.reason} (${conflict.benefits.join(', ')})`);
        }
      });
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings
    };
  }
}

module.exports = BenefitValidator;
