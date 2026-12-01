'use strict';

/**
 * MASTER MIGRATION: Fix All Missing Tables and Columns in Production
 * This migration ensures production database matches all model definitions
 * 
 * Covers:
 * - User table (activeRole, 2FA, phone/email verification, address fields)
 * - Voucher system (vouchers, voucher_packages, voucher_redemptions)
 * - Subscription system (Benefit, Feature, Plan enhancements)
 * - Campaign table
 */

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const { DataTypes } = Sequelize;
    const isMysql = queryInterface.sequelize.getDialect() === 'mysql';

    console.log('🔄 Starting MASTER MIGRATION to fix all missing tables/columns...\n');

    // Helper function to check if column exists
    const columnExists = async (tableName, columnName) => {
      try {
        const tableDescription = await queryInterface.describeTable(tableName);
        return !!tableDescription[columnName];
      } catch (error) {
        console.log(`⚠️ Table ${tableName} does not exist`);
        return false;
      }
    };

    // Helper function to safely add column
    const addColumnIfMissing = async (tableName, columnName, definition) => {
      const exists = await columnExists(tableName, columnName);
      if (!exists) {
        try {
          await queryInterface.addColumn(tableName, columnName, definition);
          console.log(`✅ Added column ${tableName}.${columnName}`);
          return true;
        } catch (error) {
          console.log(`⚠️ Could not add ${tableName}.${columnName}: ${error.message}`);
          return false;
        }
      } else {
        console.log(`⏭️ Column ${tableName}.${columnName} already exists, skipping`);
        return false;
      }
    };

    // Helper to check if table exists
    const tableExists = async (tableName) => {
      const tables = await queryInterface.showAllTables();
      const tableNames = tables.map(t => (typeof t === 'object' && t.tableName ? t.tableName : t));
      return tableNames.includes(tableName);
    };

    // ==========================================
    // 1. USER TABLE - Missing Columns
    // ==========================================
    console.log('📦 Processing User table...');

    // activeRole (CRITICAL - causing crash)
    await addColumnIfMissing('User', 'activeRole', {
      type: DataTypes.STRING(50),
      allowNull: true,
      defaultValue: null,
      comment: 'Current role context for superadmin role-switching'
    });

    // 2FA columns
    await addColumnIfMissing('User', 'twoFactorEnabled', {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
    });

    await addColumnIfMissing('User', 'twoFactorSecret', {
      type: DataTypes.STRING(255),
      allowNull: true
    });

    await addColumnIfMissing('User', 'twoFactorRecoveryCodes', {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: []
    });

    await addColumnIfMissing('User', 'twoFactorBackupCodes', {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: []
    });

    // Email change tracking
    await addColumnIfMissing('User', 'pendingEmail', {
      type: DataTypes.STRING(255),
      allowNull: true
    });

    await addColumnIfMissing('User', 'emailChangeToken', {
      type: DataTypes.STRING(255),
      allowNull: true
    });

    await addColumnIfMissing('User', 'emailChangeExpiresAt', {
      type: DataTypes.DATE,
      allowNull: true
    });

    // Phone verification
    await addColumnIfMissing('User', 'pendingPhone', {
      type: DataTypes.STRING(20),
      allowNull: true
    });

    await addColumnIfMissing('User', 'phoneOtp', {
      type: DataTypes.STRING(10),
      allowNull: true
    });

    await addColumnIfMissing('User', 'phoneOtpExpiresAt', {
      type: DataTypes.DATE,
      allowNull: true
    });

    // Address fields (fix townestate → town, estate)
    const userTableDef = await queryInterface.describeTable('User').catch(() => ({}));

    if (userTableDef.townestate && !userTableDef.town) {
      try {
        await queryInterface.renameColumn('User', 'townestate', 'town');
        console.log('✅ Renamed User.townestate → User.town');
      } catch (error) {
        console.log(`⚠️ Could not rename townestate: ${error.message}`);
      }
    }

    await addColumnIfMissing('User', 'estate', {
      type: DataTypes.STRING(255),
      allowNull: true
    });

    await addColumnIfMissing('User', 'town', {
      type: DataTypes.STRING(255),
      allowNull: true
    });

    // Seller preferences
    await addColumnIfMissing('User', 'sellsProducts', {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      comment: 'Whether seller sells physical products'
    });

    await addColumnIfMissing('User', 'sellsFastFood', {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      comment: 'Whether seller sells fast food/meals'
    });

    await addColumnIfMissing('User', 'offersServices', {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      comment: 'Whether seller offers services'
    });

    // ==========================================
    // 2. VOUCHER SYSTEM TABLES
    // ==========================================
    console.log('\n📦 Processing Voucher system tables...');

    // Create voucher_packages table if missing
    if (!await tableExists('voucher_packages')) {
      await queryInterface.createTable('voucher_packages', {
        id: {
          type: DataTypes.INTEGER,
          primaryKey: true,
          autoIncrement: true
        },
        code: {
          type: DataTypes.STRING,
          allowNull: false,
          unique: true
        },
        name: {
          type: DataTypes.STRING,
          allowNull: false
        },
        description: {
          type: DataTypes.TEXT,
          allowNull: true
        },
        purchasePrice: {
          type: DataTypes.FLOAT,
          allowNull: false
        },
        spendingValue: {
          type: DataTypes.FLOAT,
          allowNull: false
        },
        bonusRate: {
          type: DataTypes.FLOAT,
          allowNull: false,
          defaultValue: 0
        },
        validityDays: {
          type: DataTypes.INTEGER,
          allowNull: false,
          defaultValue: 30
        },
        fixedExpiryDate: {
          type: DataTypes.DATE,
          allowNull: true
        },
        applicableScope: {
          type: DataTypes.ENUM('all', 'fastfood', 'products', 'services'),
          defaultValue: 'all'
        },
        minOrderValue: {
          type: DataTypes.FLOAT,
          defaultValue: 0
        },
        maxPurchasePerUser: {
          type: DataTypes.INTEGER,
          allowNull: true
        },
        totalQuota: {
          type: DataTypes.INTEGER,
          allowNull: true
        },
        soldCount: {
          type: DataTypes.INTEGER,
          defaultValue: 0
        },
        badgeText: {
          type: DataTypes.STRING,
          allowNull: true
        },
        cardTheme: {
          type: DataTypes.STRING,
          defaultValue: 'indigo'
        },
        isActive: {
          type: DataTypes.BOOLEAN,
          defaultValue: true
        },
        createdBy: {
          type: DataTypes.INTEGER,
          allowNull: true
        },
        createdAt: {
          type: DataTypes.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
        },
        updatedAt: {
          type: DataTypes.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
        }
      });
      console.log('✅ Created voucher_packages table');
    }

    // Create vouchers table if missing
    if (!await tableExists('vouchers')) {
      await queryInterface.createTable('vouchers', {
        id: {
          type: DataTypes.INTEGER,
          primaryKey: true,
          autoIncrement: true
        },
        code: {
          type: DataTypes.STRING,
          allowNull: false,
          unique: true
        },
        voucherPackageId: {
          type: DataTypes.INTEGER,
          allowNull: true
        },
        userId: {
          type: DataTypes.INTEGER,
          allowNull: true
        },
        buyerName: {
          type: DataTypes.STRING,
          allowNull: false
        },
        buyerEmail: {
          type: DataTypes.STRING,
          allowNull: false
        },
        buyerPhone: {
          type: DataTypes.STRING,
          allowNull: false
        },
        isGift: {
          type: DataTypes.BOOLEAN,
          defaultValue: false
        },
        recipientName: {
          type: DataTypes.STRING,
          allowNull: true
        },
        recipientEmail: {
          type: DataTypes.STRING,
          allowNull: true
        },
        recipientPhone: {
          type: DataTypes.STRING,
          allowNull: true
        },
        giftMessage: {
          type: DataTypes.TEXT,
          allowNull: true
        },
        purchasePrice: {
          type: DataTypes.FLOAT,
          allowNull: false,
          defaultValue: 0
        },
        initialValue: {
          type: DataTypes.FLOAT,
          allowNull: false
        },
        currentBalance: {
          type: DataTypes.FLOAT,
          allowNull: false
        },
        currency: {
          type: DataTypes.STRING,
          defaultValue: 'KES'
        },
        applicableScope: {
          type: DataTypes.ENUM('all', 'fastfood', 'products', 'services'),
          defaultValue: 'all'
        },
        minOrderValue: {
          type: DataTypes.FLOAT,
          defaultValue: 0
        },
        purchasedAt: {
          type: DataTypes.DATE,
          allowNull: false,
          defaultValue: DataTypes.NOW
        },
        validFrom: {
          type: DataTypes.DATE,
          allowNull: true
        },
        expiresAt: {
          type: DataTypes.DATE,
          allowNull: false
        },
        status: {
          type: DataTypes.ENUM('active', 'partially_redeemed', 'fully_redeemed', 'expired', 'revoked'),
          defaultValue: 'active'
        },
        paymentStatus: {
          type: DataTypes.ENUM('pending', 'completed', 'failed', 'refunded'),
          defaultValue: 'completed'
        },
        paymentMethod: {
          type: DataTypes.STRING,
          defaultValue: 'mpesa'
        },
        paymentReference: {
          type: DataTypes.STRING,
          allowNull: true
        },
        lastUsedAt: {
          type: DataTypes.DATE,
          allowNull: true
        },
        revokedReason: {
          type: DataTypes.TEXT,
          allowNull: true
        },
        revokedAt: {
          type: DataTypes.DATE,
          allowNull: true
        },
        revokedBy: {
          type: DataTypes.INTEGER,
          allowNull: true
        },
        redemptionOtp: {
          type: DataTypes.STRING(10),
          allowNull: true
        },
        redemptionOtpExpiresAt: {
          type: DataTypes.DATE,
          allowNull: true
        },
        paymentProofUrl: {
          type: DataTypes.STRING,
          allowNull: true
        },
        paymentVerificationStatus: {
          type: DataTypes.STRING(50),
          defaultValue: 'not_required'
        },
        paymentVerifiedAt: {
          type: DataTypes.DATE,
          allowNull: true
        },
        paymentVerifiedBy: {
          type: DataTypes.INTEGER,
          allowNull: true
        },
        paymentRejectionReason: {
          type: DataTypes.TEXT,
          allowNull: true
        },
        createdAt: {
          type: DataTypes.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
        },
        updatedAt: {
          type: DataTypes.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
        }
      });
      console.log('✅ Created vouchers table');

      // Add indexes
      await queryInterface.addIndex('vouchers', ['code']);
      await queryInterface.addIndex('vouchers', ['userId']);
      await queryInterface.addIndex('vouchers', ['buyerPhone']);
      await queryInterface.addIndex('vouchers', ['recipientPhone']);
      await queryInterface.addIndex('vouchers', ['status']);
      await queryInterface.addIndex('vouchers', ['expiresAt']);
    }

    // Create voucher_redemptions table if missing
    if (!await tableExists('voucher_redemptions')) {
      await queryInterface.createTable('voucher_redemptions', {
        id: {
          type: DataTypes.INTEGER,
          primaryKey: true,
          autoIncrement: true
        },
        voucherId: {
          type: DataTypes.INTEGER,
          allowNull: false
        },
        orderId: {
          type: DataTypes.INTEGER,
          allowNull: true
        },
        orderNumber: {
          type: DataTypes.STRING,
          allowNull: true
        },
        type: {
          type: DataTypes.ENUM('purchase', 'redemption', 'refund_restoration', 'admin_adjustment', 'expiry_forfeiture'),
          defaultValue: 'redemption'
        },
        amount: {
          type: DataTypes.FLOAT,
          allowNull: false
        },
        previousBalance: {
          type: DataTypes.FLOAT,
          allowNull: false
        },
        newBalance: {
          type: DataTypes.FLOAT,
          allowNull: false
        },
        performedBy: {
          type: DataTypes.STRING,
          allowNull: true
        },
        notes: {
          type: DataTypes.TEXT,
          allowNull: true
        },
        createdAt: {
          type: DataTypes.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
        },
        updatedAt: {
          type: DataTypes.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
        }
      });
      console.log('✅ Created voucher_redemptions table');

      // Add indexes
      await queryInterface.addIndex('voucher_redemptions', ['voucherId']);
      await queryInterface.addIndex('voucher_redemptions', ['orderId']);
      await queryInterface.addIndex('voucher_redemptions', ['type']);
      await queryInterface.addIndex('voucher_redemptions', ['createdAt']);
    }

    // Add validFrom to existing vouchers table
    await addColumnIfMissing('vouchers', 'validFrom', {
      type: DataTypes.DATE,
      allowNull: true,
      comment: 'Optional: Date when voucher becomes usable'
    });

    // ==========================================
    // 3. BENEFIT TABLE - Missing Columns
    // ==========================================
    console.log('\n📦 Processing Benefit table...');

    if (await tableExists('Benefit')) {
      await addColumnIfMissing('Benefit', 'featureName', {
        type: DataTypes.STRING,
        allowNull: true,
        comment: 'Cached feature name for display'
      });

      await addColumnIfMissing('Benefit', 'description', {
        type: DataTypes.TEXT,
        allowNull: true,
        comment: 'Short description of what this benefit provides'
      });

      await addColumnIfMissing('Benefit', 'category', {
        type: DataTypes.STRING,
        allowNull: true,
        comment: 'Cached category for filtering'
      });

      await addColumnIfMissing('Benefit', 'adminNotes', {
        type: DataTypes.TEXT,
        allowNull: true,
        comment: 'Internal notes for admin reference'
      });

      await addColumnIfMissing('Benefit', 'customerDescription', {
        type: DataTypes.TEXT,
        allowNull: true,
        comment: 'Customer-facing description shown in UI'
      });

      // Update limitType ENUM to include new types
      try {
        // MySQL requires redefining ENUM to add values
        if (isMysql) {
          await queryInterface.sequelize.query(`
            ALTER TABLE \`Benefit\` 
            MODIFY COLUMN \`limitType\` ENUM(
              'boolean', 'counter', 'rate', 'value', 
              'quota', 'tier', 'timebound', 'priority'
            ) NOT NULL
          `);
          console.log('✅ Updated Benefit.limitType ENUM to include new types');
        }
      } catch (error) {
        console.log(`⚠️ Could not update Benefit.limitType: ${error.message}`);
      }
    } else {
      console.log('⚠️ Benefit table does not exist - run 20261025120000-unify-subscription-benefits.js first');
    }

    // ==========================================
    // 4. PLAN TABLE - Missing Columns
    // ==========================================
    console.log('\n📦 Processing Plan table...');

    await addColumnIfMissing('Plan', 'firstPublishedAt', {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: null,
      comment: 'Set once when status first changes to Published'
    });

    await addColumnIfMissing('Plan', 'benefitPackageId', {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'BenefitPackage',
        key: 'id'
      }
    });

    // ==========================================
    // 5. CAMPAIGN TABLE
    // ==========================================
    console.log('\n📦 Processing Campaign table...');

    if (!await tableExists('Campaign')) {
      await queryInterface.createTable('Campaign', {
        id: {
          type: DataTypes.INTEGER,
          primaryKey: true,
          autoIncrement: true
        },
        name: {
          type: DataTypes.STRING,
          allowNull: false
        },
        description: {
          type: DataTypes.TEXT,
          allowNull: true
        },
        type: {
          type: DataTypes.STRING,
          allowNull: false
        },
        startDate: {
          type: DataTypes.DATE,
          allowNull: true
        },
        endDate: {
          type: DataTypes.DATE,
          allowNull: true
        },
        isActive: {
          type: DataTypes.BOOLEAN,
          defaultValue: true
        },
        createdAt: {
          type: DataTypes.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
        },
        updatedAt: {
          type: DataTypes.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
        }
      });
      console.log('✅ Created Campaign table');
    }

    console.log('\n✅ MASTER MIGRATION completed successfully!');
    console.log('📋 Summary:');
    console.log('   - User table: activeRole, 2FA, verification, address fields');
    console.log('   - Voucher system: vouchers, voucher_packages, voucher_redemptions tables');
    console.log('   - Benefit table: featureName, description, category, adminNotes');
    console.log('   - Plan table: firstPublishedAt, benefitPackageId');
    console.log('   - Campaign table: created if missing');
  },

  down: async (queryInterface, Sequelize) => {
    console.log('🔄 Rolling back MASTER MIGRATION...');

    // Drop voucher tables
    await queryInterface.dropTable('voucher_redemptions').catch(() => { });
    await queryInterface.dropTable('vouchers').catch(() => { });
    await queryInterface.dropTable('voucher_packages').catch(() => { });
    await queryInterface.dropTable('Campaign').catch(() => { });

    // Remove User columns
    const userColumns = [
      'activeRole', 'twoFactorEnabled', 'twoFactorSecret', 'twoFactorRecoveryCodes',
      'twoFactorBackupCodes', 'pendingEmail', 'emailChangeToken', 'emailChangeExpiresAt',
      'pendingPhone', 'phoneOtp', 'phoneOtpExpiresAt', 'estate', 'town',
      'sellsProducts', 'sellsFastFood', 'offersServices'
    ];

    for (const col of userColumns) {
      await queryInterface.removeColumn('User', col).catch(() => { });
    }

    // Remove Benefit columns
    const benefitColumns = ['featureName', 'description', 'category', 'adminNotes', 'customerDescription'];
    for (const col of benefitColumns) {
      await queryInterface.removeColumn('Benefit', col).catch(() => { });
    }

    // Remove Plan columns
    await queryInterface.removeColumn('Plan', 'firstPublishedAt').catch(() => { });
    await queryInterface.removeColumn('Plan', 'benefitPackageId').catch(() => { });

    // Remove voucher columns
    await queryInterface.removeColumn('vouchers', 'validFrom').catch(() => { });

    console.log('✅ Rollback completed!');
  }
};
