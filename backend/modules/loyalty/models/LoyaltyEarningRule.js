const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const LoyaltyEarningRule = sequelize.define('LoyaltyEarningRule', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    name: {
      type: DataTypes.STRING,
      allowNull: false,
      comment: 'e.g., "Base Earning Rate", "Subscriber Bonus", "FastFood Multiplier"'
    },
    ruleType: {
      type: DataTypes.ENUM(
        'base_earning',           // Base points earned per KES
        'subscription_bonus',     // Multiplier for subscription members
        'subscription_package',   // Points for subscription packages
        'category_multiplier',    // Different multiplier per category
        'order_type_multiplier',  // Different multiplier per order type (fastfood, products, etc)
        'tier_multiplier',        // Tiered based on order value
        'seasonal_bonus',         // Temporary seasonal bonus
        'custom_event',           // Custom events (referral, review, etc)
        'spending_milestone',     // Points at spending thresholds
        'product_purchase',       // Bonus for specific products
        'custom'                  // Custom rule type
      ),
      allowNull: false,
      comment: 'Type of earning rule'
    },
    value: {
      type: DataTypes.DECIMAL(10, 4),
      allowNull: false,
      comment: 'The multiplier or earning rate value'
    },
    amount: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: true,
      comment: 'KES amount required or spent (for base_earning, spending_milestone, subscription_package)'
    },
    productCategory: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'Product category or tier level (for category_multiplier, tier_multiplier, etc)'
    },
    applicableProducts: {
      type: DataTypes.TEXT,
      allowNull: true,
      comment: 'Comma-separated list of applicable products'
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
      comment: 'Human-readable description'
    },
    conditions: {
      type: DataTypes.JSON,
      allowNull: true,
      comment: 'Conditions for rule application (e.g., min order value, subscription type)'
    },
    priority: {
      type: DataTypes.INTEGER,
      defaultValue: 100,
      comment: 'Lower number = higher priority when multiple rules apply'
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      comment: 'Enable/disable rule without deleting'
    },
    startDate: {
      type: DataTypes.DATE,
      allowNull: true,
      comment: 'When rule becomes effective'
    },
    endDate: {
      type: DataTypes.DATE,
      allowNull: true,
      comment: 'When rule expires (null = no expiry)'
    },
    appliedCount: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      comment: 'Number of times this rule has been applied'
    },
    createdBy: {
      type: DataTypes.INTEGER,
      allowNull: true,
      comment: 'Admin user ID who created this rule'
    },
    lastModifiedBy: {
      type: DataTypes.INTEGER,
      allowNull: true,
      comment: 'Admin user ID who last modified this rule'
    },
    createdAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW
    },
    updatedAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW
    }
  }, {
    sequelize,
    timestamps: true,
    modelName: 'LoyaltyEarningRule',
    tableName: 'LoyaltyEarningRule',
    indexes: [
      { fields: ['ruleType', 'isActive'] },
      { fields: ['priority'] },
      { fields: ['startDate', 'endDate'] }
    ]
  });

  return LoyaltyEarningRule;
};
