/**
 * Benefit Templates Service
 * 
 * Provides pre-configured benefit templates for common use cases
 */

class BenefitTemplates {
  /**
   * Get all available benefit templates
   * @returns {Array} Array of template objects
   */
  static getAllTemplates() {
    return [
      // ============ MEAL PLAN TEMPLATES ============
      {
        id: 'basic_meal_plan',
        name: 'Basic Meal Plan',
        description: 'Simple meal plan with free delivery and meal discounts',
        type: 'meal',
        benefits: [
          {
            featureCode: 'free_delivery',
            featureName: 'Free Delivery',
            category: 'Delivery',
            limitType: 'boolean',
            description: 'Free delivery on all meal orders',
            value: {
              enabled: true,
              conditions: { minOrderValue: 0 },
              maxFreeDeliveries: 0,
              resetPeriod: 'monthly'
            }
          },
          {
            featureCode: 'meal_discount',
            featureName: 'Meal Discount',
            category: 'Meal',
            limitType: 'rate',
            description: '10% discount on all meals',
            value: {
              discountPercent: 10,
              conditions: { minOrderValue: 0 },
              maxDiscount: 0,
              limit: 0,
              resetPeriod: 'monthly'
            }
          }
        ]
      },
      {
        id: 'premium_meal_plan',
        name: 'Premium Meal Plan',
        description: 'Comprehensive meal plan with free meals, delivery, and priority support',
        type: 'meal',
        benefits: [
          {
            featureCode: 'free_meals',
            featureName: 'Free Meals Included',
            category: 'Meal',
            limitType: 'counter',
            description: '5 free meals per month',
            value: { limit: 5, resetPeriod: 'monthly', maxMealValue: 1000 }
          },
          {
            featureCode: 'free_delivery',
            featureName: 'Free Delivery',
            category: 'Delivery',
            limitType: 'boolean',
            description: 'Unlimited free delivery',
            value: {
              enabled: true,
              conditions: { minOrderValue: 0 },
              maxFreeDeliveries: 0,
              resetPeriod: 'monthly'
            }
          },
          {
            featureCode: 'skip_meals',
            featureName: 'Skip Meals',
            category: 'Meal',
            limitType: 'boolean',
            description: 'Skip up to 2 meals per month',
            value: { enabled: true, skipsPerMonth: 2 }
          },
          {
            featureCode: 'priority_support',
            featureName: 'Priority Support',
            category: 'Support',
            limitType: 'boolean',
            description: 'Fast response times',
            value: {
              enabled: true,
              responseTime: '2 hours',
              supportChannels: ['chat', 'phone']
            }
          }
        ]
      },

      // ============ SELLER TEMPLATES ============
      {
        id: 'starter_seller',
        name: 'Starter Seller Package',
        description: 'Basic package for new sellers',
        type: 'seller',
        benefits: [
          {
            featureCode: 'max_products',
            featureName: 'Maximum Products',
            category: 'Limits',
            limitType: 'counter',
            description: 'List up to 50 products',
            value: { limit: 50, resetPeriod: 'monthly' }
          },
          {
            featureCode: 'seller_commission_discount',
            featureName: 'Commission Discount',
            category: 'Finance',
            limitType: 'rate',
            description: '5% commission discount',
            value: {
              discountPercent: 5,
              conditions: { minOrderValue: 0 },
              maxDiscount: 0,
              limit: 0,
              resetPeriod: 'monthly'
            }
          },
          {
            featureCode: 'priority_support',
            featureName: 'Priority Support',
            category: 'Support',
            limitType: 'boolean',
            description: 'Email and chat support',
            value: {
              enabled: true,
              responseTime: '24 hours',
              supportChannels: ['email', 'chat']
            }
          }
        ]
      },
      {
        id: 'professional_seller',
        name: 'Professional Seller Package',
        description: 'Advanced seller features with analytics and marketing',
        type: 'seller',
        benefits: [
          {
            featureCode: 'max_products',
            featureName: 'Maximum Products',
            category: 'Limits',
            limitType: 'counter',
            description: 'List up to 200 products',
            value: { limit: 200, resetPeriod: 'monthly' }
          },
          {
            featureCode: 'seller_commission_discount',
            featureName: 'Commission Discount',
            category: 'Finance',
            limitType: 'rate',
            description: '15% commission discount',
            value: {
              discountPercent: 15,
              conditions: { minOrderValue: 0 },
              maxDiscount: 0,
              limit: 0,
              resetPeriod: 'monthly'
            }
          },
          {
            featureCode: 'featured_product',
            featureName: 'Featured Product',
            category: 'Visibility',
            limitType: 'boolean',
            description: 'Homepage hero banner feature',
            value: { enabled: true }
          },
          {
            featureCode: 'boosted_products',
            featureName: 'Boosted Products',
            category: 'Visibility',
            limitType: 'counter',
            description: 'Boost up to 10 products',
            value: { limit: 10, resetPeriod: 'monthly' }
          },
          {
            featureCode: 'advanced_analytics',
            featureName: 'Advanced Analytics',
            category: 'Analytics',
            limitType: 'boolean',
            description: 'Deep insights dashboard',
            value: { enabled: true }
          },
          {
            featureCode: 'free_delivery',
            featureName: 'Free Inventory Delivery',
            category: 'Delivery',
            limitType: 'boolean',
            description: 'Free delivery to warehouse (5 times/month)',
            value: {
              enabled: true,
              conditions: { minOrderValue: 0 },
              maxFreeDeliveries: 5,
              resetPeriod: 'monthly'
            }
          }
        ]
      },

      // ============ LAUNDRY TEMPLATES ============
      {
        id: 'basic_laundry',
        name: 'Basic Laundry Package',
        description: 'Essential laundry service with free kg allowance',
        type: 'laundry',
        benefits: [
          {
            featureCode: 'free_laundry_kg',
            featureName: 'Free Laundry (Kg)',
            category: 'Laundry',
            limitType: 'counter',
            description: '10kg free laundry per month',
            value: { limit: 10, resetPeriod: 'monthly' }
          },
          {
            featureCode: 'reduced_delivery_fee',
            featureName: 'Reduced Delivery Fee',
            category: 'Delivery',
            limitType: 'rate',
            description: '30% delivery fee discount',
            value: {
              discountPercent: 30,
              conditions: { minOrderValue: 0 },
              maxDiscount: 0,
              limit: 0,
              resetPeriod: 'monthly'
            }
          }
        ]
      },

      // ============ SERVICE TEMPLATES ============
      {
        id: 'home_services',
        name: 'Home Services Package',
        description: 'Regular home cleaning and maintenance',
        type: 'service',
        benefits: [
          {
            featureCode: 'free_services',
            featureName: 'Free Services',
            category: 'Service',
            limitType: 'counter',
            description: '2 free service bookings per month',
            value: { limit: 2, resetPeriod: 'monthly' }
          },
          {
            featureCode: 'service_discount',
            featureName: 'Service Discount',
            category: 'Service',
            limitType: 'rate',
            description: '20% discount on all services',
            value: {
              discountPercent: 20,
              conditions: { minOrderValue: 0 },
              maxDiscount: 500,
              limit: 0,
              resetPeriod: 'monthly'
            }
          },
          {
            featureCode: 'priority_support',
            featureName: 'Priority Support',
            category: 'Support',
            limitType: 'boolean',
            description: 'Priority booking and support',
            value: {
              enabled: true,
              responseTime: '4 hours',
              supportChannels: ['chat', 'phone']
            }
          }
        ]
      }
    ];
  }

  /**
   * Get template by ID
   * @param {string} templateId 
   * @returns {Object|null}
   */
  static getTemplateById(templateId) {
    return this.getAllTemplates().find(t => t.id === templateId) || null;
  }

  /**
   * Get templates by type
   * @param {string} type - Plan type (meal, seller, service, laundry, delivery)
   * @returns {Array}
   */
  static getTemplatesByType(type) {
    return this.getAllTemplates().filter(t => t.type === type);
  }

  /**
   * Apply template to create benefit array
   * @param {string} templateId 
   * @param {Object} customizations - Optional customizations to override template values
   * @returns {Array|null}
   */
  static applyTemplate(templateId, customizations = {}) {
    const template = this.getTemplateById(templateId);
    if (!template) return null;

    let benefits = JSON.parse(JSON.stringify(template.benefits)); // Deep clone

    // Apply customizations
    if (customizations.benefits) {
      benefits = benefits.map(benefit => {
        const custom = customizations.benefits.find(c => c.featureCode === benefit.featureCode);
        if (custom) {
          return { ...benefit, ...custom, value: { ...benefit.value, ...custom.value } };
        }
        return benefit;
      });
    }

    return benefits;
  }
}

module.exports = BenefitTemplates;
