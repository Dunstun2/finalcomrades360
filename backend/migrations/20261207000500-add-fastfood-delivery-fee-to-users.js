'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const tableInfo = await queryInterface.describeTable('User');
    if (!tableInfo.fastFoodDeliveryFee) {
      await queryInterface.addColumn('User', 'fastFoodDeliveryFee', {
        type: Sequelize.DECIMAL(10, 2),
        allowNull: true,
        defaultValue: null,
      });
    }
  },

  down: async (queryInterface) => {
    const tableInfo = await queryInterface.describeTable('User');
    if (tableInfo.fastFoodDeliveryFee) {
      await queryInterface.removeColumn('User', 'fastFoodDeliveryFee');
    }
  }
};
