'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // Create LoyaltyPointsLedger table
    await queryInterface.createTable('LoyaltyPointsLedger', {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true
      },
      userId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: 'User',
          key: 'id'
        },
        onDelete: 'CASCADE'
      },
      transactionType: {
        type: Sequelize.ENUM(
          'order_purchase',
          'redemption',
          'bonus',
          'adjustment',
          'refund',
          'subscription_bonus'
        ),
        allowNull: false
      },
      amount: {
        type: Sequelize.INTEGER,
        allowNull: false,
        comment: 'Positive for earning, negative for spending'
      },
      orderId: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: {
          model: 'Order',
          key: 'id'
        },
        onDelete: 'SET NULL'
      },
      orderNumber: {
        type: Sequelize.STRING,
        allowNull: true
      },
      reference: {
        type: Sequelize.STRING,
        allowNull: true
      },
      description: {
        type: Sequelize.TEXT,
        allowNull: true
      },
      pointsEarningRule: {
        type: Sequelize.STRING,
        allowNull: true
      },
      previousBalance: {
        type: Sequelize.INTEGER,
        defaultValue: 0
      },
      newBalance: {
        type: Sequelize.INTEGER,
        defaultValue: 0
      },
      performedBy: {
        type: Sequelize.STRING,
        allowNull: true
      },
      status: {
        type: Sequelize.ENUM('pending', 'completed', 'failed', 'cancelled'),
        defaultValue: 'completed'
      },
      metadata: {
        type: Sequelize.JSON,
        allowNull: true
      },
      createdAt: {
        type: Sequelize.DATE,
        defaultValue: Sequelize.NOW
      },
      updatedAt: {
        type: Sequelize.DATE,
        defaultValue: Sequelize.NOW
      }
    }, {
      charset: 'utf8mb4',
      collate: 'utf8mb4_unicode_ci'
    });

    // Add indexes
    await queryInterface.addIndex('LoyaltyPointsLedger', ['userId']);
    await queryInterface.addIndex('LoyaltyPointsLedger', ['orderId']);
    await queryInterface.addIndex('LoyaltyPointsLedger', ['createdAt']);
    await queryInterface.addIndex('LoyaltyPointsLedger', ['transactionType']);

    // Create LoyaltyPointsConfig table
    await queryInterface.createTable('LoyaltyPointsConfig', {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true
      },
      key: {
        type: Sequelize.STRING,
        allowNull: false,
        unique: true
      },
      value: {
        type: Sequelize.DECIMAL(10, 4),
        allowNull: false
      },
      description: {
        type: Sequelize.TEXT,
        allowNull: true
      },
      category: {
        type: Sequelize.ENUM('earning', 'redemption', 'bonus', 'caps'),
        defaultValue: 'earning'
      },
      isActive: {
        type: Sequelize.BOOLEAN,
        defaultValue: true
      },
      createdAt: {
        type: Sequelize.DATE,
        defaultValue: Sequelize.NOW
      },
      updatedAt: {
        type: Sequelize.DATE,
        defaultValue: Sequelize.NOW
      }
    }, {
      charset: 'utf8mb4',
      collate: 'utf8mb4_unicode_ci'
    });

    // Create LoyaltyEarningRule table
    await queryInterface.createTable('LoyaltyEarningRule', {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true
      },
      name: {
        type: Sequelize.STRING,
        allowNull: false
      },
      ruleType: {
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
      },
      value: {
        type: Sequelize.DECIMAL(10, 4),
        allowNull: false
      },
      description: {
        type: Sequelize.TEXT,
        allowNull: true
      },
      conditions: {
        type: Sequelize.JSON,
        allowNull: true
      },
      priority: {
        type: Sequelize.INTEGER,
        defaultValue: 100
      },
      isActive: {
        type: Sequelize.BOOLEAN,
        defaultValue: true
      },
      startDate: {
        type: Sequelize.DATE,
        allowNull: true
      },
      endDate: {
        type: Sequelize.DATE,
        allowNull: true
      },
      appliedCount: {
        type: Sequelize.INTEGER,
        defaultValue: 0
      },
      createdBy: {
        type: Sequelize.INTEGER,
        allowNull: true
      },
      lastModifiedBy: {
        type: Sequelize.INTEGER,
        allowNull: true
      },
      createdAt: {
        type: Sequelize.DATE,
        defaultValue: Sequelize.NOW
      },
      updatedAt: {
        type: Sequelize.DATE,
        defaultValue: Sequelize.NOW
      }
    }, {
      charset: 'utf8mb4',
      collate: 'utf8mb4_unicode_ci'
    });

    // Add indexes to LoyaltyEarningRule
    await queryInterface.addIndex('LoyaltyEarningRule', ['ruleType', 'isActive']);
    await queryInterface.addIndex('LoyaltyEarningRule', ['priority']);
    await queryInterface.addIndex('LoyaltyEarningRule', ['startDate', 'endDate']);
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.dropTable('LoyaltyEarningRule');
    await queryInterface.dropTable('LoyaltyPointsLedger');
    await queryInterface.dropTable('LoyaltyPointsConfig');
  }
};
