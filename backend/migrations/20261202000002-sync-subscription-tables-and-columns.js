'use strict';

/**
 * Targeted migration to create missing subscription tables
 * (SubscriptionUsage, SubscriptionInvoice, SubscriptionEvent)
 * and add missing columns on Subscription, MealSchedule, and MealOccurrence.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const tables = await queryInterface.showAllTables();
    const tableNames = new Set(
      tables.map(t => (typeof t === 'object' && t.tableName ? t.tableName : t).toLowerCase())
    );

    const addColumnIfMissing = async (table, colName, definition) => {
      const desc = await queryInterface.describeTable(table);
      if (!desc[colName]) {
        await queryInterface.addColumn(table, colName, definition);
        console.log(`✅ Added ${table}.${colName}`);
      } else {
        console.log(`⏭️ ${table}.${colName} already exists, skipping`);
      }
    };

    // 1. SubscriptionUsage
    if (!tableNames.has('subscriptionusage')) {
      await queryInterface.createTable('SubscriptionUsage', {
        id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
        subscriptionId: { type: Sequelize.INTEGER, allowNull: false },
        featureCode: { type: Sequelize.STRING, allowNull: false },
        quantityUsed: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
        quantityLimit: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
        lastResetDate: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
        createdAt: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
        updatedAt: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') }
      });
      await queryInterface.addIndex('SubscriptionUsage', ['subscriptionId', 'featureCode'], {
        unique: true,
        name: 'unique_subscription_usage_feature'
      }).catch(() => {});
      console.log('✅ Created SubscriptionUsage table');
    }

    // 2. SubscriptionInvoice
    if (!tableNames.has('subscriptioninvoice')) {
      await queryInterface.createTable('SubscriptionInvoice', {
        id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
        subscriptionId: { type: Sequelize.INTEGER, allowNull: false },
        amount: { type: Sequelize.DECIMAL(10, 2), allowNull: false },
        status: { type: Sequelize.ENUM('pending', 'paid', 'failed'), allowNull: false, defaultValue: 'pending' },
        paymentReference: { type: Sequelize.STRING, allowNull: true },
        paymentMethod: { type: Sequelize.ENUM('wallet', 'mpesa'), allowNull: false },
        dueDate: { type: Sequelize.DATE, allowNull: false },
        paidAt: { type: Sequelize.DATE, allowNull: true },
        createdAt: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
        updatedAt: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') }
      });
      console.log('✅ Created SubscriptionInvoice table');
    }

    // 3. SubscriptionEvent
    if (!tableNames.has('subscriptionevent')) {
      await queryInterface.createTable('SubscriptionEvent', {
        id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
        subscriptionId: { type: Sequelize.INTEGER, allowNull: false },
        userId: { type: Sequelize.INTEGER, allowNull: false },
        eventType: { type: Sequelize.STRING, allowNull: false },
        oldPlanId: { type: Sequelize.INTEGER, allowNull: true },
        newPlanId: { type: Sequelize.INTEGER, allowNull: true },
        performedBy: { type: Sequelize.INTEGER, allowNull: false },
        reason: { type: Sequelize.TEXT, allowNull: true },
        metadata: { type: Sequelize.JSON, allowNull: true },
        createdAt: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
        updatedAt: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') }
      });
      console.log('✅ Created SubscriptionEvent table');
    }

    // 4. Subscription missing columns
    if (tableNames.has('subscription')) {
      await addColumnIfMissing('Subscription', 'cancelledBy', {
        type: Sequelize.STRING(50),
        allowNull: true
      });
    }

    // 5. MealSchedule missing columns
    if (tableNames.has('mealschedule')) {
      await addColumnIfMissing('MealSchedule', 'mealTimeType', {
        type: Sequelize.ENUM('breakfast', 'lunch', 'dinner'),
        allowNull: true
      });
      await addColumnIfMissing('MealSchedule', 'preferredTime', {
        type: Sequelize.STRING(5),
        allowNull: true
      });
      await addColumnIfMissing('MealSchedule', 'pickupStationId', {
        type: Sequelize.INTEGER,
        allowNull: true
      });
      await addColumnIfMissing('MealSchedule', 'deliveryAddress', {
        type: Sequelize.TEXT,
        allowNull: true
      });
      await addColumnIfMissing('MealSchedule', 'preferredFastFoodItemId', {
        type: Sequelize.INTEGER,
        allowNull: true
      });
    }

    // 6. MealOccurrence missing columns
    if (tableNames.has('mealoccurrence')) {
      await addColumnIfMissing('MealOccurrence', 'subscriptionId', {
        type: Sequelize.INTEGER,
        allowNull: true
      });
      await addColumnIfMissing('MealOccurrence', 'mealScheduleId', {
        type: Sequelize.INTEGER,
        allowNull: true
      });
      await addColumnIfMissing('MealOccurrence', 'date', {
        type: Sequelize.DATEONLY,
        allowNull: true
      });
      await addColumnIfMissing('MealOccurrence', 'preferredTime', {
        type: Sequelize.STRING(10),
        allowNull: true
      });
      await addColumnIfMissing('MealOccurrence', 'mealTimeType', {
        type: Sequelize.STRING(20),
        allowNull: true
      });
      await addColumnIfMissing('MealOccurrence', 'orderId', {
        type: Sequelize.INTEGER,
        allowNull: true
      });
      await addColumnIfMissing('MealOccurrence', 'deliveryAddress', {
        type: Sequelize.TEXT,
        allowNull: true
      });
      await addColumnIfMissing('MealOccurrence', 'pickupStationId', {
        type: Sequelize.INTEGER,
        allowNull: true
      });

      // Backfill legacy MealOccurrence columns if present
      const moDesc = await queryInterface.describeTable('MealOccurrence');
      const dialect = queryInterface.sequelize.getDialect();
      const q = dialect === 'mysql' ? '`' : '"';
      if (moDesc.scheduleId && moDesc.mealScheduleId) {
        await queryInterface.sequelize.query(
          `UPDATE ${q}MealOccurrence${q} SET ${q}mealScheduleId${q} = ${q}scheduleId${q} WHERE ${q}mealScheduleId${q} IS NULL AND ${q}scheduleId${q} IS NOT NULL`
        ).catch(() => {});
      }
      if (moDesc.occurrenceDate && moDesc.date) {
        await queryInterface.sequelize.query(
          `UPDATE ${q}MealOccurrence${q} SET ${q}date${q} = ${q}occurrenceDate${q} WHERE ${q}date${q} IS NULL AND ${q}occurrenceDate${q} IS NOT NULL`
        ).catch(() => {});
      }
    }
  },

  async down(queryInterface) {
    await queryInterface.dropTable('SubscriptionEvent').catch(() => {});
    await queryInterface.dropTable('SubscriptionInvoice').catch(() => {});
    await queryInterface.dropTable('SubscriptionUsage').catch(() => {});
  }
};
