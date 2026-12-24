'use strict';

/**
 * Migration: Add validFrom field to vouchers table
 * 
 * This allows admin to specify a future date when the voucher becomes usable
 */

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // Check if column already exists before adding
    const tableInfo = await queryInterface.describeTable('vouchers');

    if (!tableInfo.validFrom) {
      await queryInterface.addColumn('vouchers', 'validFrom', {
        type: Sequelize.DATE,
        allowNull: true,
        comment: 'Optional: Date when voucher becomes usable. If null, usable immediately.',
        after: 'purchasedAt' // MySQL only, ignored by other DBs
      });
      console.log('✅ Added validFrom column to vouchers table');
    } else {
      console.log('⏭️  validFrom column already exists in vouchers table, skipping');
    }
  },

  down: async (queryInterface, Sequelize) => {
    const tableInfo = await queryInterface.describeTable('vouchers');

    if (tableInfo.validFrom) {
      await queryInterface.removeColumn('vouchers', 'validFrom');
      console.log('✅ Removed validFrom column from vouchers table');
    }
  }
};
