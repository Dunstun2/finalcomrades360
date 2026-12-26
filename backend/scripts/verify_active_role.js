/**
 * Verification script to check if activeRole column exists in User table
 */

const { sequelize, User } = require('../database/models.registry');

async function verifyActiveRoleColumn() {
  try {
    console.log('🔍 Verifying activeRole column in User table...\n');

    // Get table info
    const tableInfo = await sequelize.getQueryInterface().describeTable('User');
    
    if (tableInfo.activeRole) {
      console.log('✅ activeRole column EXISTS in User table');
      console.log('\nColumn Details:');
      console.log('  Type:', tableInfo.activeRole.type);
      console.log('  Nullable:', tableInfo.activeRole.allowNull);
      console.log('  Default:', tableInfo.activeRole.defaultValue);
      
      // Test the model
      const testUser = await User.findOne({ where: { role: 'superadmin' } });
      
      if (testUser) {
        console.log('\n✅ Found superadmin user:');
        console.log('  ID:', testUser.id);
        console.log('  Name:', testUser.name);
        console.log('  Role:', testUser.role);
        console.log('  ActiveRole:', testUser.activeRole || 'NULL (not set)');
        
        // Test the helper methods
        console.log('\n✅ Testing helper methods:');
        console.log('  User.isSuperAdmin():', User.isSuperAdmin(testUser));
        console.log('  User.getEffectiveRole():', User.getEffectiveRole(testUser));
      } else {
        console.log('\n⚠️  No superadmin users found in database');
        console.log('   You can test role switching once you have a superadmin account');
      }
      
      console.log('\n✅ Migration verified successfully!');
      console.log('   You can now use the role-switching feature.');
    } else {
      console.log('❌ activeRole column NOT FOUND in User table');
      console.log('   Please run the migration: npm run db:migrate');
    }
    
  } catch (error) {
    console.error('❌ Error verifying activeRole column:', error.message);
  } finally {
    await sequelize.close();
  }
}

verifyActiveRoleColumn();
