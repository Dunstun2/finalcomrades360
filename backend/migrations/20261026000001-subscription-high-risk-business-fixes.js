'use strict';

/**
 * Migration: High-Risk Business Logic Fixes
 * Adds totalRefunded and lastPlanChangeAt to Subscription table
 */
module.exports = {
  up: async (queryInterface, Sequelize) => {
    const { DataTypes } = Sequelize;
    console.log('\n🔒 Running Subscription High-Risk Business Fixes migration...');

    const tables = await queryInterface.showAllTables();
    const tableNames = tables.map(t => (typeof t === 'object' && t.tableName ? t.tableName : t));

    if (tableNames.includes('Subscription')) {
      const tableDescription = await queryInterface.describeTable('Subscription');

      if (!tableDescription.totalRefunded) {
        await queryInterface.addColumn('Subscription', 'totalRefunded', {
          type: DataTypes.FLOAT,
          allowNull: false,
          defaultValue: 0.0,
          comment: 'Accumulated refunded amount for this subscription across skips and cancellations'
        });
        console.log('✅ Added column Subscription.totalRefunded');
      } else {
        console.log('⏭️ Column Subscription.totalRefunded already exists');
      }

      if (!tableDescription.lastPlanChangeAt) {
        await queryInterface.addColumn('Subscription', 'lastPlanChangeAt', {
          type: DataTypes.DATE,
          allowNull: true,
          comment: 'Timestamp of last upgrade/downgrade to enforce anti-churn cooling periods'
        });
        console.log('✅ Added column Subscription.lastPlanChangeAt');
      } else {
        console.log('⏭️ Column Subscription.lastPlanChangeAt already exists');
      }
    }

    console.log('🔒 Completed Subscription High-Risk Business Fixes migration.\n');
  },

  down: async (queryInterface, Sequelize) => {
    try {
      await queryInterface.removeColumn('Subscription', 'totalRefunded');
    } catch (e) {}
    try {
      await queryInterface.removeColumn('Subscription', 'lastPlanChangeAt');
    } catch (e) {}
  }
};
