'use strict';

/**
 * Migration: Add 'draft' value to JobOpening.status ENUM in MySQL.
 * SQLite uses TEXT columns for ENUMs so it is already compatible.
 */
module.exports = {
  up: async (queryInterface, Sequelize) => {
    const dialect = queryInterface.sequelize.getDialect();

    if (dialect === 'mysql' || dialect === 'mariadb') {
      await queryInterface.sequelize.query(
        "ALTER TABLE `JobOpening` MODIFY COLUMN `status` ENUM('draft', 'active', 'closed', 'filled') NOT NULL DEFAULT 'active';"
      );
      console.log("  ✓ Added 'draft' to JobOpening.status ENUM");
    } else {
      console.log(`  - Dialect ${dialect} uses unconstrained TEXT for status; skipping ALTER ENUM.`);
    }
  },

  down: async (queryInterface, Sequelize) => {
    const dialect = queryInterface.sequelize.getDialect();

    if (dialect === 'mysql' || dialect === 'mariadb') {
      await queryInterface.sequelize.query(
        "UPDATE `JobOpening` SET `status` = 'closed' WHERE `status` = 'draft';"
      );
      await queryInterface.sequelize.query(
        "ALTER TABLE `JobOpening` MODIFY COLUMN `status` ENUM('active', 'closed', 'filled') NOT NULL DEFAULT 'active';"
      );
    }
  }
};
