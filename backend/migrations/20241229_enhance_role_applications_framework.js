'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('RoleApplication', 'fullName', {
      type: Sequelize.STRING,
      allowNull: true,
      comment: 'Official names'
    });

    await queryInterface.addColumn('RoleApplication', 'phoneNumber', {
      type: Sequelize.STRING,
      allowNull: true,
      comment: 'Active contact number'
    });

    await queryInterface.addColumn('RoleApplication', 'emailAddress', {
      type: Sequelize.STRING,
      allowNull: true,
      comment: 'Functional email'
    });

    await queryInterface.addColumn('RoleApplication', 'currentLocation', {
      type: Sequelize.STRING,
      allowNull: true,
      comment: 'Current town or area'
    });

    await queryInterface.addColumn('RoleApplication', 'education', {
      type: Sequelize.STRING,
      allowNull: true,
      comment: 'Highest academic qualification'
    });

    await queryInterface.addColumn('RoleApplication', 'experience', {
      type: Sequelize.TEXT,
      allowNull: true,
      comment: 'Previous employment or relevant experience'
    });

    await queryInterface.addColumn('RoleApplication', 'skills', {
      type: Sequelize.TEXT,
      allowNull: true,
      comment: 'Relevant abilities for the position'
    });

    await queryInterface.addColumn('RoleApplication', 'availability', {
      type: Sequelize.STRING,
      allowNull: true,
      comment: 'When they can start working'
    });

    await queryInterface.addColumn('RoleApplication', 'cvUrl', {
      type: Sequelize.STRING,
      allowNull: true,
      comment: 'CV document upload URL'
    });

    await queryInterface.addColumn('RoleApplication', 'references', {
      type: Sequelize.TEXT,
      allowNull: true,
      comment: 'Referees who can verify their experience (JSON)'
    });

    await queryInterface.addColumn('RoleApplication', 'expectedRemuneration', {
      type: Sequelize.STRING,
      allowNull: true,
      comment: 'Their salary or payment expectations'
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.removeColumn('RoleApplication', 'fullName');
    await queryInterface.removeColumn('RoleApplication', 'phoneNumber');
    await queryInterface.removeColumn('RoleApplication', 'emailAddress');
    await queryInterface.removeColumn('RoleApplication', 'currentLocation');
    await queryInterface.removeColumn('RoleApplication', 'education');
    await queryInterface.removeColumn('RoleApplication', 'experience');
    await queryInterface.removeColumn('RoleApplication', 'skills');
    await queryInterface.removeColumn('RoleApplication', 'availability');
    await queryInterface.removeColumn('RoleApplication', 'cvUrl');
    await queryInterface.removeColumn('RoleApplication', 'references');
    await queryInterface.removeColumn('RoleApplication', 'expectedRemuneration');
  }
};
