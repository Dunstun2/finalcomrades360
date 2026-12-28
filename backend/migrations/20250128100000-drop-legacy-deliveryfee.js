'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // Drop the legacy deliveryFee column from FastFoods table
    await queryInterface.removeColumn('FastFoods', 'deliveryFee');
    console.log('✅ Dropped legacy deliveryFee column from FastFoods table');
  },

  down: async (queryInterface, Sequelize) => {
    // Restore the column if we need to rollback
    await queryInterface.addColumn('FastFoods', 'deliveryFee', {
      type: Sequelize.DECIMAL(10, 2),
      allowNull: true,
      defaultValue: null
    });
    console.log('✅ Restored legacy deliveryFee column to FastFoods table');
  }
};
