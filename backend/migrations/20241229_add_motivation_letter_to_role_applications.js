'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('RoleApplication', 'motivationLetterUrl', {
      type: Sequelize.STRING,
      allowNull: true,
      comment: 'URL of uploaded motivation letter (alternative to typed motivation)'
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.removeColumn('RoleApplication', 'motivationLetterUrl');
  }
};
