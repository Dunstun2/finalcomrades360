'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('JobOpening', 'imageUrl', {
      type: Sequelize.STRING,
      allowNull: false,
      after: 'description',
      defaultValue: '' // Temporary default for existing records
    });

    // Update existing records to have a placeholder or empty string
    // await queryInterface.sequelize.query(
    //   "UPDATE JobOpening SET imageUrl = 'placeholder.jpg' WHERE imageUrl IS NULL OR imageUrl = ''"
    // );
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.removeColumn('JobOpening', 'imageUrl');
  }
};
