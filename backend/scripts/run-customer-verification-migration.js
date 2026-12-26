#!/usr/bin/env node
/**
 * Migration Script: Add Customer Verification Fields
 * Run this script to add customer verification fields to the User table
 */

const { sequelize } = require('../database/models.registry');

async function runMigration() {
  console.log('🔄 Starting customer verification fields migration...\n');

  try {
    const queryInterface = sequelize.getQueryInterface();

    // Check if columns already exist
    const tableDescription = await queryInterface.describeTable('User');
    
    // Add customerVerificationStatus
    if (!tableDescription.customerVerificationStatus) {
      console.log('➕ Adding customerVerificationStatus column...');
      await queryInterface.addColumn('User', 'customerVerificationStatus', {
        type: sequelize.Sequelize.STRING,
        defaultValue: 'none',
        allowNull: true,
        comment: 'Verification status for marketer-created customer accounts'
      });
      console.log('✅ Added customerVerificationStatus\n');
    } else {
      console.log('⏭️  customerVerificationStatus already exists\n');
    }

    // Add customerVerificationToken
    if (!tableDescription.customerVerificationToken) {
      console.log('➕ Adding customerVerificationToken column...');
      await queryInterface.addColumn('User', 'customerVerificationToken', {
        type: sequelize.Sequelize.STRING,
        allowNull: true,
        comment: 'Token sent to customer for account verification'
      });
      console.log('✅ Added customerVerificationToken\n');
    } else {
      console.log('⏭️  customerVerificationToken already exists\n');
    }

    // Add customerVerificationExpiry
    if (!tableDescription.customerVerificationExpiry) {
      console.log('➕ Adding customerVerificationExpiry column...');
      await queryInterface.addColumn('User', 'customerVerificationExpiry', {
        type: sequelize.Sequelize.DATE,
        allowNull: true,
        comment: 'Expiry date for customer verification (30 days from creation)'
      });
      console.log('✅ Added customerVerificationExpiry\n');
    } else {
      console.log('⏭️  customerVerificationExpiry already exists\n');
    }

    // Add createdByMarketerId
    if (!tableDescription.createdByMarketerId) {
      console.log('➕ Adding createdByMarketerId column...');
      await queryInterface.addColumn('User', 'createdByMarketerId', {
        type: sequelize.Sequelize.INTEGER,
        allowNull: true,
        comment: 'ID of the marketer who created this customer account'
      });
      console.log('✅ Added createdByMarketerId\n');
    } else {
      console.log('⏭️  createdByMarketerId already exists\n');
    }

    // Add indexes
    console.log('🔍 Adding indexes...');
    
    try {
      await sequelize.query(`
        CREATE INDEX IF NOT EXISTS idx_customer_verification_cleanup 
        ON User (customerVerificationStatus, customerVerificationExpiry)
      `);
      console.log('✅ Added idx_customer_verification_cleanup index\n');
    } catch (err) {
      console.log('⚠️  Index idx_customer_verification_cleanup may already exist\n');
    }

    try {
      await sequelize.query(`
        CREATE INDEX IF NOT EXISTS idx_customer_verification_token 
        ON User (customerVerificationToken)
      `);
      console.log('✅ Added idx_customer_verification_token index\n');
    } catch (err) {
      console.log('⚠️  Index idx_customer_verification_token may already exist\n');
    }

    console.log('✅ Migration completed successfully!\n');
    console.log('📊 Verifying migration...\n');

    // Verify the changes
    const updatedDescription = await queryInterface.describeTable('User');
    const verificationFields = [
      'customerVerificationStatus',
      'customerVerificationToken',
      'customerVerificationExpiry',
      'createdByMarketerId'
    ];

    console.log('Verification Fields Status:');
    verificationFields.forEach(field => {
      const exists = !!updatedDescription[field];
      console.log(`  ${exists ? '✅' : '❌'} ${field}: ${exists ? 'EXISTS' : 'MISSING'}`);
    });

    console.log('\n🎉 Customer verification system is ready!');
    process.exit(0);

  } catch (error) {
    console.error('❌ Migration failed:', error.message);
    console.error(error);
    process.exit(1);
  }
}

// Run the migration
runMigration();
