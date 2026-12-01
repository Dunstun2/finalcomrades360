'use strict';

/**
 * Migration: Add 'one_time' to Plan.billingCycle ENUM and
 * update existing meal-type plans to use NULL billingCycle (one-time payment).
 *
 * Business rule:
 *  - Meal plans  → one-time payment based on plan price. No renewal. billingCycle = NULL.
 *  - Seller / Service / Laundry / Delivery → recurring. billingCycle = 'weekly' | 'monthly' | 'daily'.
 *
 * SQLite note: SQLite does not enforce ENUM constraints at the DB level —
 * the ENUM lives only in Sequelize's model layer. So for SQLite we only
 * run the data-fix UPDATE. For production Postgres/MySQL the column change
 * is also applied.
 */

module.exports = {
  async up(queryInterface, Sequelize) {
    const dialect = queryInterface.sequelize.getDialect();

    if (dialect !== 'sqlite') {
      // For MySQL: modify the ENUM column to include 'one_time'
      await queryInterface.changeColumn('Plan', 'billingCycle', {
        type: Sequelize.ENUM('weekly', 'monthly', 'daily', 'one_time'),
        allowNull: true
      });
    }

    // Data fix: clear billingCycle for all existing meal-type plans.
    // NULL = one-time payment. This removes the misleading 'monthly'/'weekly' label.
    const q = dialect === 'mysql' ? '`' : '"';
    await queryInterface.sequelize.query(
      `UPDATE ${q}Plan${q} SET ${q}billingCycle${q} = NULL WHERE ${q}type${q} = 'meal'`
    );

    console.log('✅ Migration: meal-type plans billingCycle set to NULL (one-time payment)');
  },

  async down(queryInterface, Sequelize) {
    const dialect = queryInterface.sequelize.getDialect();
    const q = dialect === 'mysql' ? '`' : '"';

    // Restore 'weekly' as default for meal plans (reversible)
    await queryInterface.sequelize.query(
      `UPDATE ${q}Plan${q} SET ${q}billingCycle${q} = 'weekly' WHERE ${q}type${q} = 'meal' AND ${q}billingCycle${q} IS NULL`
    );

    if (dialect !== 'sqlite') {
      await queryInterface.changeColumn('Plan', 'billingCycle', {
        type: Sequelize.ENUM('weekly', 'monthly', 'daily'),
        allowNull: true
      });
    }
  }
};

