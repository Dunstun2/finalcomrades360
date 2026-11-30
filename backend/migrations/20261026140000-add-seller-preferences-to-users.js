'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('User', 'sellsProducts', {
      type: Sequelize.BOOLEAN,
      defaultValue: false,
      allowNull: false,
      comment: 'Whether seller sells physical products'
    });

    await queryInterface.addColumn('User', 'sellsFastFood', {
      type: Sequelize.BOOLEAN,
      defaultValue: false,
      allowNull: false,
      comment: 'Whether seller sells fast food/meals'
    });

    await queryInterface.addColumn('User', 'offersServices', {
      type: Sequelize.BOOLEAN,
      defaultValue: false,
      allowNull: false,
      comment: 'Whether seller offers services'
    });

    console.log('✅ Added seller preference columns to User table');
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeColumn('User', 'sellsProducts');
    await queryInterface.removeColumn('User', 'sellsFastFood');
    await queryInterface.removeColumn('User', 'offersServices');
    console.log('✅ Removed seller preference columns from User table');
  }
};
