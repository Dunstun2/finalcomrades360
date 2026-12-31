'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('RoleApplication', 'supportingDocuments', {
      type: Sequelize.JSON,
      allowNull: true,
      defaultValue: [],
      comment: 'Array of supporting document URLs uploaded by applicant'
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.removeColumn('RoleApplication', 'supportingDocuments');
  }
};
