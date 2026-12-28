#!/usr/bin/env node
/**
 * run-seller-migration-safe.js
 * Run the seller management tables migration with index safety checks
 */

require('dotenv').config();
const { sequelize } = require('./database/database');

const queryInterface = sequelize.getQueryInterface();

async function safeAddIndex(tableName, columns, options = {}) {
  try {
    // Try to get existing indexes
    const indexes = await queryInterface.showIndex(tableName);
    const indexName = options.name || `${tableName}_${columns.join('_')}`;
    
    // Check if index already exists
    const exists = indexes.some(idx => 
      idx.name === indexName || 
      (Array.isArray(columns) && idx.name.includes(columns[0]))
    );
    
    if (exists) {
      console.log(`⚠️  Index on ${tableName}(${columns.join(', ')}) already exists - skipping`);
      return;
    }
    
    await queryInterface.addIndex(tableName, columns, options);
    console.log(`✅ Created index on ${tableName}(${columns.join(', ')})`);
  } catch (err) {
    if (err.message.includes('Duplicate key name') || err.message.includes('already exists')) {
      console.log(`⚠️  Index on ${tableName}(${columns.join(', ')}) already exists - skipping`);
    } else {
      throw err;
    }
  }
}

async function safeCreateTable(tableName, schema) {
  try {
    // Check if table exists
    const tables = await queryInterface.showAllTables();
    if (tables.includes(tableName)) {
      console.log(`⚠️  Table ${tableName} already exists - skipping creation`);
      return false;
    }
    
    await queryInterface.createTable(tableName, schema);
    console.log(`✅ Created table ${tableName}`);
    return true;
  } catch (err) {
    if (err.message.includes('already exists')) {
      console.log(`⚠️  Table ${tableName} already exists - skipping creation`);
      return false;
    }
    throw err;
  }
}

(async () => {
  console.log('🚀 Starting Seller Management Migration (Safe Mode)');
  console.log(`   DB dialect : ${sequelize.getDialect()}`);
  console.log(`   DB host    : ${sequelize.config.host || 'local'}`);
  console.log(`   DB name    : ${sequelize.config.database}\n`);

  try {
    const Sequelize = sequelize.constructor;
    
    // Create SellerProfile table
    await safeCreateTable('SellerProfile', {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true
      },
      userId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        unique: true,
        references: {
          model: 'User',
          key: 'id'
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE'
      },
      
      // Business Verification & Compliance
      businessRegistrationNumber: {
        type: Sequelize.STRING,
        allowNull: true
      },
      taxIdentificationNumber: {
        type: Sequelize.STRING,
        allowNull: true
      },
      businessLicenseUrl: {
        type: Sequelize.TEXT,
        allowNull: true
      },
      businessLicenseStatus: {
        type: Sequelize.ENUM('none', 'pending', 'approved', 'rejected'),
        defaultValue: 'none'
      },
      businessLicenseRejectionReason: {
        type: Sequelize.TEXT,
        allowNull: true
      },
      kycStatus: {
        type: Sequelize.ENUM('none', 'pending', 'approved', 'rejected'),
        defaultValue: 'none'
      },
      kycCompletedAt: {
        type: Sequelize.DATE,
        allowNull: true
      },
      complianceScore: {
        type: Sequelize.INTEGER,
        defaultValue: 100
      },
      
      // Performance Metrics
      totalSales: {
        type: Sequelize.DECIMAL(12, 2),
        defaultValue: 0.00
      },
      totalOrders: {
        type: Sequelize.INTEGER,
        defaultValue: 0
      },
      totalProducts: {
        type: Sequelize.INTEGER,
        defaultValue: 0
      },
      averageRating: {
        type: Sequelize.DECIMAL(3, 2),
        allowNull: true
      },
      totalReviews: {
        type: Sequelize.INTEGER,
        defaultValue: 0
      },
      responseTime: {
        type: Sequelize.INTEGER,
        allowNull: true
      },
      responseRate: {
        type: Sequelize.DECIMAL(5, 2),
        defaultValue: 0.00
      },
      
      // Order Fulfillment Metrics
      onTimeDeliveryRate: {
        type: Sequelize.DECIMAL(5, 2),
        defaultValue: 100.00
      },
      orderCancellationRate: {
        type: Sequelize.DECIMAL(5, 2),
        defaultValue: 0.00
      },
      orderDefectRate: {
        type: Sequelize.DECIMAL(5, 2),
        defaultValue: 0.00
      },
      returnRate: {
        type: Sequelize.DECIMAL(5, 2),
        defaultValue: 0.00
      },
      
      // Financial Tracking
      totalEarnings: {
        type: Sequelize.DECIMAL(12, 2),
        defaultValue: 0.00
      },
      pendingEarnings: {
        type: Sequelize.DECIMAL(12, 2),
        defaultValue: 0.00
      },
      availableBalance: {
        type: Sequelize.DECIMAL(12, 2),
        defaultValue: 0.00
      },
      totalWithdrawals: {
        type: Sequelize.DECIMAL(12, 2),
        defaultValue: 0.00
      },
      totalCommissionsPaid: {
        type: Sequelize.DECIMAL(12, 2),
        defaultValue: 0.00
      },
      lastPayoutDate: {
        type: Sequelize.DATE,
        allowNull: true
      },
      
      // Payout Information
      payoutMethod: {
        type: Sequelize.ENUM('mpesa', 'bank_transfer', 'paypal'),
        allowNull: true
      },
      payoutDetails: {
        type: Sequelize.JSON,
        allowNull: true
      },
      minimumPayoutAmount: {
        type: Sequelize.DECIMAL(10, 2),
        defaultValue: 500.00
      },
      
      // Warnings & Sanctions
      warningCount: {
        type: Sequelize.INTEGER,
        defaultValue: 0
      },
      lastWarningDate: {
        type: Sequelize.DATE,
        allowNull: true
      },
      lastWarningReason: {
        type: Sequelize.TEXT,
        allowNull: true
      },
      strikeCount: {
        type: Sequelize.INTEGER,
        defaultValue: 0
      },
      restrictedUntil: {
        type: Sequelize.DATE,
        allowNull: true
      },
      restrictionReason: {
        type: Sequelize.TEXT,
        allowNull: true
      },
      
      // Seller Status & Tier
      sellerTier: {
        type: Sequelize.ENUM('bronze', 'silver', 'gold', 'platinum'),
        defaultValue: 'bronze'
      },
      isVerifiedSeller: {
        type: Sequelize.BOOLEAN,
        defaultValue: false
      },
      isFeaturedSeller: {
        type: Sequelize.BOOLEAN,
        defaultValue: false
      },
      accountHealthScore: {
        type: Sequelize.INTEGER,
        defaultValue: 100
      },
      
      // Analytics & Tracking
      profileViews: {
        type: Sequelize.INTEGER,
        defaultValue: 0
      },
      productViews: {
        type: Sequelize.INTEGER,
        defaultValue: 0
      },
      conversionRate: {
        type: Sequelize.DECIMAL(5, 2),
        allowNull: true
      },
      repeatCustomerRate: {
        type: Sequelize.DECIMAL(5, 2),
        defaultValue: 0.00
      },
      
      // Admin Notes & Metadata
      adminNotes: {
        type: Sequelize.TEXT,
        allowNull: true
      },
      tags: {
        type: Sequelize.JSON,
        defaultValue: []
      },
      lastActivityDate: {
        type: Sequelize.DATE,
        allowNull: true
      },
      profileCompleteness: {
        type: Sequelize.INTEGER,
        defaultValue: 0
      },
      
      createdAt: {
        type: Sequelize.DATE,
        allowNull: false
      },
      updatedAt: {
        type: Sequelize.DATE,
        allowNull: false
      }
    });

    // Create SellerPayout table
    await safeCreateTable('SellerPayout', {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true
      },
      userId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: 'User',
          key: 'id'
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE'
      },
      amount: {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: false
      },
      method: {
        type: Sequelize.ENUM('mpesa', 'bank_transfer', 'paypal'),
        allowNull: false
      },
      status: {
        type: Sequelize.ENUM('pending', 'processing', 'completed', 'failed', 'cancelled'),
        defaultValue: 'pending'
      },
      recipientDetails: {
        type: Sequelize.JSON,
        allowNull: true
      },
      transactionReference: {
        type: Sequelize.STRING,
        allowNull: true
      },
      failureReason: {
        type: Sequelize.TEXT,
        allowNull: true
      },
      processedBy: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: {
          model: 'User',
          key: 'id'
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL'
      },
      processedAt: {
        type: Sequelize.DATE,
        allowNull: true
      },
      adminNotes: {
        type: Sequelize.TEXT,
        allowNull: true
      },
      metadata: {
        type: Sequelize.JSON,
        allowNull: true
      },
      createdAt: {
        type: Sequelize.DATE,
        allowNull: false
      },
      updatedAt: {
        type: Sequelize.DATE,
        allowNull: false
      }
    });

    // Create SellerPerformanceLog table
    await safeCreateTable('SellerPerformanceLog', {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true
      },
      userId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: 'User',
          key: 'id'
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE'
      },
      periodStart: {
        type: Sequelize.DATEONLY,
        allowNull: false
      },
      periodEnd: {
        type: Sequelize.DATEONLY,
        allowNull: false
      },
      salesAmount: {
        type: Sequelize.DECIMAL(12, 2),
        defaultValue: 0.00
      },
      ordersCount: {
        type: Sequelize.INTEGER,
        defaultValue: 0
      },
      earningsAmount: {
        type: Sequelize.DECIMAL(12, 2),
        defaultValue: 0.00
      },
      commissionsAmount: {
        type: Sequelize.DECIMAL(12, 2),
        defaultValue: 0.00
      },
      averageOrderValue: {
        type: Sequelize.DECIMAL(10, 2),
        allowNull: true
      },
      cancellationRate: {
        type: Sequelize.DECIMAL(5, 2),
        defaultValue: 0.00
      },
      returnRate: {
        type: Sequelize.DECIMAL(5, 2),
        defaultValue: 0.00
      },
      reviewsReceived: {
        type: Sequelize.INTEGER,
        defaultValue: 0
      },
      averageRating: {
        type: Sequelize.DECIMAL(3, 2),
        allowNull: true
      },
      productViews: {
        type: Sequelize.INTEGER,
        defaultValue: 0
      },
      profileViews: {
        type: Sequelize.INTEGER,
        defaultValue: 0
      },
      conversionRate: {
        type: Sequelize.DECIMAL(5, 2),
        allowNull: true
      },
      snapshot: {
        type: Sequelize.JSON,
        allowNull: true
      },
      createdAt: {
        type: Sequelize.DATE,
        allowNull: false
      },
      updatedAt: {
        type: Sequelize.DATE,
        allowNull: false
      }
    });

    // Add indexes safely
    console.log('\n📊 Adding indexes...');
    await safeAddIndex('SellerProfile', ['userId'], { unique: true });
    await safeAddIndex('SellerProfile', ['sellerTier']);
    await safeAddIndex('SellerProfile', ['accountHealthScore']);
    await safeAddIndex('SellerProfile', ['isVerifiedSeller']);
    await safeAddIndex('SellerProfile', ['kycStatus']);
    
    await safeAddIndex('SellerPayout', ['userId']);
    await safeAddIndex('SellerPayout', ['status']);
    await safeAddIndex('SellerPayout', ['createdAt']);
    
    await safeAddIndex('SellerPerformanceLog', ['userId']);
    await safeAddIndex('SellerPerformanceLog', ['periodStart', 'periodEnd']);
    
    console.log('\n✅ Seller Management migration completed successfully.');
  } catch (err) {
    console.error('❌ Migration failed:', err.message);
    console.error(err.stack);
    process.exit(1);
  } finally {
    await sequelize.close();
  }
})();
