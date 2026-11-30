'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('Cart', 'preparationChoice', {
      type: Sequelize.STRING,
      allowNull: true,
      comment: 'Customer choice for BOTH mode items: "ready" or "made_to_order"'
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.removeColumn('Cart', 'preparationChoice');
  }
};
