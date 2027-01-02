'use strict';

/**
 * Migration: Convert JobOpening.role and RoleApplication.appliedRole from rigid
 * MySQL ENUM('seller','marketer','delivery_agent','service_provider') to VARCHAR(100)
 * so admins can select any admin-created role from Roles or enter a custom role.
 */
module.exports = {
  up: async (queryInterface, Sequelize) => {
    const dialect = queryInterface.sequelize.getDialect();

    if (dialect === 'mysql' || dialect === 'mariadb') {
      await queryInterface.sequelize.query(
        'ALTER TABLE `JobOpening` MODIFY COLUMN `role` VARCHAR(100) NOT NULL;'
      );
      console.log('  ✓ Converted JobOpening.role to VARCHAR(100)');

      await queryInterface.sequelize.query(
        'ALTER TABLE `RoleApplication` MODIFY COLUMN `appliedRole` VARCHAR(100) NOT NULL;'
      );
      console.log('  ✓ Converted RoleApplication.appliedRole to VARCHAR(100)');
    } else {
      console.log(`  - Dialect ${dialect} uses unconstrained TEXT for role columns; skipping ALTER.`);
    }
  },

  down: async (queryInterface) => {
    const dialect = queryInterface.sequelize.getDialect();
    if (dialect === 'mysql' || dialect === 'mariadb') {
      console.log('  - Down migration skipped to avoid truncating custom role values.');
    }
  }
};
