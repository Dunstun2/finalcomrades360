'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const tableDesc = await queryInterface.describeTable('LoyaltyEarningRule');

    // Add new columns to LoyaltyEarningRule table if missing
    if (!tableDesc.amount) {
      await queryInterface.addColumn('LoyaltyEarningRule', 'amount', {
        type: Sequelize.DECIMAL(10, 2),
        allowNull: true,
        comment: 'KES amount required or spent (for base_earning, spending_milestone, subscription_package)'
      });
    }

    if (!tableDesc.productCategory) {
      await queryInterface.addColumn('LoyaltyEarningRule', 'productCategory', {
        type: Sequelize.STRING,
        allowNull: true,
        comment: 'Product category or tier level (for category_multiplier, tier_multiplier, etc)'
      });
    }

    if (!tableDesc.applicableProducts) {
      await queryInterface.addColumn('LoyaltyEarningRule', 'applicableProducts', {
        type: Sequelize.TEXT,
        allowNull: true,
        comment: 'Comma-separated list of applicable products'
      });
    }

    // Update ruleType ENUM to include new types
    await queryInterface.changeColumn('LoyaltyEarningRule', 'ruleType', {
      type: Sequelize.ENUM(
        'base_earning',
        'subscription_bonus',
        'subscription_package',
        'category_multiplier',
        'order_type_multiplier',
        'tier_multiplier',
        'seasonal_bonus',
        'custom_event',
        'spending_milestone',
        'product_purchase',
        'custom'
      ),
      allowNull: false
    });
  },

  down: async (queryInterface, Sequelize) => {
    // Revert ruleType ENUM
    await queryInterface.changeColumn('LoyaltyEarningRule', 'ruleType', {
      type: Sequelize.ENUM(
        'base_earning',
        'subscription_bonus',
        'category_multiplier',
        'order_type_multiplier',
        'tier_multiplier',
        'seasonal_bonus',
        'custom_event'
      ),
      allowNull: false
    });

    // Remove columns
    await queryInterface.removeColumn('LoyaltyEarningRule', 'amount');
    await queryInterface.removeColumn('LoyaltyEarningRule', 'productCategory');
    await queryInterface.removeColumn('LoyaltyEarningRule', 'applicableProducts');
  }
};
