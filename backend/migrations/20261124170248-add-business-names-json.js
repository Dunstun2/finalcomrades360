'use strict';

/**
 * Migration: Add businessNames JSON field
 * 
 * This migration adds a JSON field to store separate business names for different
 * seller categories (kitchen, store, service) while keeping the existing businessName
 * field for backward compatibility.
 */

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // Add the new JSON field for structured business names
    await queryInterface.addColumn('User', 'businessNames', {
      type: Sequelize.JSON,
      defaultValue: {},
      allowNull: true,
      comment: 'JSON object storing separate names: { kitchen: "...", store: "...", service: "..." }'
    });

    // Migrate existing businessName data to businessNames JSON structure
    // This copies the existing businessName to the appropriate field(s) based on seller preferences
    const dialect = queryInterface.sequelize.getDialect();
    
    if (dialect === 'sqlite') {
      // SQLite migration
      await queryInterface.sequelize.query(`
        UPDATE User 
        SET businessNames = json_object(
          'kitchen', CASE WHEN sellsFastFood = 1 THEN businessName ELSE NULL END,
          'store', CASE WHEN sellsProducts = 1 THEN businessName ELSE NULL END,
          'service', CASE WHEN offersServices = 1 THEN businessName ELSE NULL END
        )
        WHERE businessName IS NOT NULL AND businessName != ''
      `);
    } else if (dialect === 'mysql') {
      // MySQL migration
      await queryInterface.sequelize.query(`
        UPDATE User 
        SET businessNames = JSON_OBJECT(
          'kitchen', IF(sellsFastFood = 1, businessName, NULL),
          'store', IF(sellsProducts = 1, businessName, NULL),
          'service', IF(offersServices = 1, businessName, NULL)
        )
        WHERE businessName IS NOT NULL AND businessName != ''
      `);
    } else if (dialect === 'postgres') {
      // PostgreSQL migration
      await queryInterface.sequelize.query(`
        UPDATE "User" 
        SET "businessNames" = json_build_object(
          'kitchen', CASE WHEN "sellsFastFood" = true THEN "businessName" ELSE NULL END,
          'store', CASE WHEN "sellsProducts" = true THEN "businessName" ELSE NULL END,
          'service', CASE WHEN "offersServices" = true THEN "businessName" ELSE NULL END
        )
        WHERE "businessName" IS NOT NULL AND "businessName" != ''
      `);
    }

    console.log('✅ Migration complete: Added businessNames JSON field and migrated existing data');
  },

  down: async (queryInterface, Sequelize) => {
    // Remove the businessNames column
    await queryInterface.removeColumn('User', 'businessNames');
    
    console.log('✅ Rollback complete: Removed businessNames JSON field');
  }
};
