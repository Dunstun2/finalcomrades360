'use strict';

/**
 * Migration: Add activeRole column to User table
 * 
 * Purpose: Enable superadmin role-switching functionality
 * 
 * The activeRole field allows superadmins to switch between different role contexts
 * (seller, marketer, delivery agent, etc.) while maintaining their elevated privileges.
 * 
 * When activeRole is set:
 * - Superadmin views dashboards as if they have that role
 * - All superadmin permissions are preserved (bypass restrictions)
 * - Used for testing, debugging, and experiencing user perspectives
 * 
 * When activeRole is NULL:
 * - User operates with their primary role (stored in 'role' column)
 */

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const tableInfo = await queryInterface.describeTable('User');
    
    // Add activeRole column if it doesn't exist
    if (!tableInfo.activeRole) {
      await queryInterface.addColumn('User', 'activeRole', {
        type: Sequelize.STRING,
        allowNull: true,
        defaultValue: null,
        comment: 'Current role context for superadmin role-switching - when set, used instead of primary role for dashboard access'
      });
      
      console.log('✅ Added activeRole column to User table');
    } else {
      console.log('ℹ️  activeRole column already exists in User table');
    }
    
    // Add index for faster queries filtering by activeRole
    try {
      await queryInterface.addIndex('User', ['activeRole'], {
        name: 'idx_user_active_role',
        where: {
          activeRole: {
            [Sequelize.Op.ne]: null
          }
        }
      });
      console.log('✅ Added index on activeRole column');
    } catch (error) {
      // Index might already exist, ignore error
      if (!error.message.includes('already exists')) {
        console.warn('⚠️  Could not add index on activeRole:', error.message);
      }
    }
  },

  down: async (queryInterface, Sequelize) => {
    const tableInfo = await queryInterface.describeTable('User');
    
    // Remove index first
    try {
      await queryInterface.removeIndex('User', 'idx_user_active_role');
      console.log('✅ Removed index on activeRole column');
    } catch (error) {
      console.warn('⚠️  Could not remove index:', error.message);
    }
    
    // Remove activeRole column if it exists
    if (tableInfo.activeRole) {
      await queryInterface.removeColumn('User', 'activeRole');
      console.log('✅ Removed activeRole column from User table');
    } else {
      console.log('ℹ️  activeRole column does not exist in User table');
    }
  }
};
