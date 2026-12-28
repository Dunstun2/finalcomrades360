'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // Create SellerProfile table
    await queryInterface.createTable('SellerProfile', {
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
    await queryInterface.createTable('SellerPayout', {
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
    await queryInterface.createTable('SellerPerformanceLog', {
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

    // Add indexes
    await queryInterface.addIndex('SellerProfile', ['userId'], { unique: true });
    await queryInterface.addIndex('SellerProfile', ['sellerTier']);
    await queryInterface.addIndex('SellerProfile', ['accountHealthScore']);
    await queryInterface.addIndex('SellerProfile', ['isVerifiedSeller']);
    await queryInterface.addIndex('SellerProfile', ['kycStatus']);
    
    await queryInterface.addIndex('SellerPayout', ['userId']);
    await queryInterface.addIndex('SellerPayout', ['status']);
    await queryInterface.addIndex('SellerPayout', ['createdAt']);
    
    await queryInterface.addIndex('SellerPerformanceLog', ['userId']);
    await queryInterface.addIndex('SellerPerformanceLog', ['periodStart', 'periodEnd']);
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.dropTable('SellerPerformanceLog');
    await queryInterface.dropTable('SellerPayout');
    await queryInterface.dropTable('SellerProfile');
  }
};
