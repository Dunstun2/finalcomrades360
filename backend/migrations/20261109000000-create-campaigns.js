'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('campaigns', {
      id: {
        type: Sequelize.INTEGER,
        autoIncrement: true,
        primaryKey: true,
        allowNull: false
      },
      name: {
        type: Sequelize.STRING(255),
        allowNull: false
      },
      description: {
        type: Sequelize.TEXT,
        allowNull: false
      },
      status: {
        type: Sequelize.ENUM('draft', 'pending_approval', 'active', 'paused', 'completed', 'rejected'),
        defaultValue: 'draft',
        allowNull: false
      },
      startDate: {
        type: Sequelize.DATE,
        allowNull: false
      },
      endDate: {
        type: Sequelize.DATE,
        allowNull: false
      },
      budget: {
        type: Sequelize.DECIMAL(10, 2),
        allowNull: false,
        defaultValue: 0
      },
      targetAudience: {
        type: Sequelize.STRING(500),
        allowNull: false
      },
      platforms: {
        type: Sequelize.JSON,
        defaultValue: '[]'
      },
      createdBy: {
        type: Sequelize.INTEGER,
        allowNull: false
      },
      approvedBy: {
        type: Sequelize.INTEGER,
        allowNull: true
      },
      feedback: {
        type: Sequelize.TEXT,
        allowNull: true
      },
      creative: {
        type: Sequelize.JSON,
        defaultValue: '{}'
      },
      metrics: {
        type: Sequelize.JSON,
        defaultValue: '{"impressions":0,"clicks":0,"conversions":0,"spend":0}'
      },
      createdAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      },
      updatedAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP')
      }
    });

    await queryInterface.addIndex('campaigns', ['createdBy', 'status']);
    await queryInterface.addIndex('campaigns', ['startDate', 'endDate']);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('campaigns');
  }
};

