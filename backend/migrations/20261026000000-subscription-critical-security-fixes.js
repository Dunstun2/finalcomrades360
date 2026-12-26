'use strict';

/**
 * Migration: Critical Subscription Security & Integrity Fixes
 * 1. Clean up duplicate records in SubscriptionUsage and MealOccurrence
 * 2. Add unique constraint on SubscriptionUsage(subscriptionId, featureCode)
 * 3. Add unique constraint on MealOccurrence(subscriptionId, mealScheduleId, date)
 * 4. Add guestManageTokenExpiresAt to Subscription
 */
module.exports = {
  up: async (queryInterface, Sequelize) => {
    const { DataTypes } = Sequelize;
    const dialect = queryInterface.sequelize.getDialect();
    console.log(`\n🔒 Running Subscription Critical Security Fixes on dialect: ${dialect}...`);

    // Helper to check table existence
    const tables = await queryInterface.showAllTables();
    const tableNames = tables.map(t => (typeof t === 'object' && t.tableName ? t.tableName : t));

    // 1. Deduplicate SubscriptionUsage if table exists
    if (tableNames.includes('SubscriptionUsage')) {
      console.log('🧹 Cleaning up duplicate SubscriptionUsage records...');
      try {
        // Find and remove duplicate records keeping the one with max quantityUsed / max id
        await queryInterface.sequelize.query(`
          DELETE FROM SubscriptionUsage
          WHERE id NOT IN (
            SELECT max_id FROM (
              SELECT MAX(id) as max_id
              FROM SubscriptionUsage
              GROUP BY subscriptionId, featureCode
            ) as keep_rows
          );
        `);
        console.log('✅ Deduplication of SubscriptionUsage complete.');
      } catch (err) {
        console.log(`⚠️ Deduplication query notice: ${err.message}`);
      }

      // Add unique index on SubscriptionUsage(subscriptionId, featureCode)
      try {
        await queryInterface.addIndex('SubscriptionUsage', ['subscriptionId', 'featureCode'], {
          unique: true,
          name: 'unique_subscription_usage_feature'
        });
        console.log('✅ Created unique index unique_subscription_usage_feature');
      } catch (err) {
        console.log(`ℹ️ Index unique_subscription_usage_feature may already exist: ${err.message}`);
      }
    }

    // 2. Deduplicate MealOccurrence if table exists
    if (tableNames.includes('MealOccurrence')) {
      console.log('🧹 Cleaning up duplicate MealOccurrence records...');
      try {
        await queryInterface.sequelize.query(`
          DELETE FROM MealOccurrence
          WHERE id NOT IN (
            SELECT max_id FROM (
              SELECT MAX(id) as max_id
              FROM MealOccurrence
              GROUP BY subscriptionId, mealScheduleId, date
            ) as keep_rows
          );
        `);
        console.log('✅ Deduplication of MealOccurrence complete.');
      } catch (err) {
        console.log(`⚠️ Deduplication query notice: ${err.message}`);
      }

      // Add unique index on MealOccurrence(subscriptionId, mealScheduleId, date)
      try {
        await queryInterface.addIndex('MealOccurrence', ['subscriptionId', 'mealScheduleId', 'date'], {
          unique: true,
          name: 'unique_meal_occurrence_schedule_date'
        });
        console.log('✅ Created unique index unique_meal_occurrence_schedule_date');
      } catch (err) {
        console.log(`ℹ️ Index unique_meal_occurrence_schedule_date may already exist: ${err.message}`);
      }
    }

    // 3. Add guestManageTokenExpiresAt to Subscription
    if (tableNames.includes('Subscription')) {
      try {
        const tableDescription = await queryInterface.describeTable('Subscription');
        if (!tableDescription.guestManageTokenExpiresAt) {
          await queryInterface.addColumn('Subscription', 'guestManageTokenExpiresAt', {
            type: DataTypes.DATE,
            allowNull: true,
            comment: 'Expiration timestamp for guest access token'
          });
          console.log('✅ Added column Subscription.guestManageTokenExpiresAt');
        } else {
          console.log('⏭️ Column Subscription.guestManageTokenExpiresAt already exists, skipping');
        }
      } catch (err) {
        console.log(`⚠️ Error checking/adding guestManageTokenExpiresAt: ${err.message}`);
      }
    }

    console.log('🔒 Completed Subscription Critical Security Fixes.\n');
  },

  down: async (queryInterface, Sequelize) => {
    try {
      await queryInterface.removeIndex('SubscriptionUsage', 'unique_subscription_usage_feature');
    } catch (e) {}
    try {
      await queryInterface.removeIndex('MealOccurrence', 'unique_meal_occurrence_schedule_date');
    } catch (e) {}
    try {
      await queryInterface.removeColumn('Subscription', 'guestManageTokenExpiresAt');
    } catch (e) {}
  }
};
