const { DataTypes, Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class SellerProfile extends Model { }

  SellerProfile.init({
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      unique: true,
      comment: 'Reference to User table - one seller profile per user'
    },
    
    // ═══════════════════════════════════════════════════════════
    // BUSINESS VERIFICATION & COMPLIANCE
    // ═══════════════════════════════════════════════════════════
    businessRegistrationNumber: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'Business/company registration number'
    },
    taxIdentificationNumber: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'Tax ID/TIN/VAT number'
    },
    businessLicenseUrl: {
      type: DataTypes.TEXT,
      allowNull: true,
      comment: 'URL to business license document'
    },
    businessLicenseStatus: {
      type: DataTypes.ENUM('none', 'pending', 'approved', 'rejected'),
      defaultValue: 'none',
      comment: 'Admin verification status of business license'
    },
    businessLicenseRejectionReason: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    kycStatus: {
      type: DataTypes.ENUM('none', 'pending', 'approved', 'rejected'),
      defaultValue: 'none',
      comment: 'Know Your Customer verification status'
    },
    kycCompletedAt: {
      type: DataTypes.DATE,
      allowNull: true
    },
    complianceScore: {
      type: DataTypes.INTEGER,
      defaultValue: 100,
      comment: 'Compliance score (0-100) - reduced for violations'
    },
    
    // ═══════════════════════════════════════════════════════════
    // PERFORMANCE METRICS
    // ═══════════════════════════════════════════════════════════
    totalSales: {
      type: DataTypes.DECIMAL(12, 2),
      defaultValue: 0.00,
      comment: 'Total sales amount (all time)'
    },
    totalOrders: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      comment: 'Total number of orders fulfilled'
    },
    totalProducts: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      comment: 'Total active products listed'
    },
    averageRating: {
      type: DataTypes.DECIMAL(3, 2),
      allowNull: true,
      comment: 'Average product/seller rating (0-5)'
    },
    totalReviews: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      comment: 'Total number of reviews received'
    },
    responseTime: {
      type: DataTypes.INTEGER,
      allowNull: true,
      comment: 'Average response time to customer inquiries in minutes'
    },
    responseRate: {
      type: DataTypes.DECIMAL(5, 2),
      defaultValue: 0.00,
      comment: 'Percentage of inquiries responded to (0-100)'
    },
    
    // ═══════════════════════════════════════════════════════════
    // ORDER FULFILLMENT METRICS
    // ═══════════════════════════════════════════════════════════
    onTimeDeliveryRate: {
      type: DataTypes.DECIMAL(5, 2),
      defaultValue: 100.00,
      comment: 'Percentage of orders delivered on time (0-100)'
    },
    orderCancellationRate: {
      type: DataTypes.DECIMAL(5, 2),
      defaultValue: 0.00,
      comment: 'Percentage of orders cancelled by seller (0-100)'
    },
    orderDefectRate: {
      type: DataTypes.DECIMAL(5, 2),
      defaultValue: 0.00,
      comment: 'Percentage of orders with issues/complaints (0-100)'
    },
    returnRate: {
      type: DataTypes.DECIMAL(5, 2),
      defaultValue: 0.00,
      comment: 'Percentage of orders returned (0-100)'
    },
    
    // ═══════════════════════════════════════════════════════════
    // FINANCIAL TRACKING
    // ═══════════════════════════════════════════════════════════
    totalEarnings: {
      type: DataTypes.DECIMAL(12, 2),
      defaultValue: 0.00,
      comment: 'Total earnings (after commissions/fees)'
    },
    pendingEarnings: {
      type: DataTypes.DECIMAL(12, 2),
      defaultValue: 0.00,
      comment: 'Earnings pending clearance/release'
    },
    availableBalance: {
      type: DataTypes.DECIMAL(12, 2),
      defaultValue: 0.00,
      comment: 'Available balance for withdrawal'
    },
    totalWithdrawals: {
      type: DataTypes.DECIMAL(12, 2),
      defaultValue: 0.00,
      comment: 'Total amount withdrawn'
    },
    totalCommissionsPaid: {
      type: DataTypes.DECIMAL(12, 2),
      defaultValue: 0.00,
      comment: 'Total platform commissions paid'
    },
    lastPayoutDate: {
      type: DataTypes.DATE,
      allowNull: true,
      comment: 'Date of last successful payout'
    },
    
    // ═══════════════════════════════════════════════════════════
    // PAYOUT INFORMATION
    // ═══════════════════════════════════════════════════════════
    payoutMethod: {
      type: DataTypes.ENUM('mpesa', 'bank_transfer', 'paypal'),
      allowNull: true,
      comment: 'Preferred payout method'
    },
    payoutDetails: {
      type: DataTypes.JSON,
      allowNull: true,
      comment: 'Encrypted payout account details (bank account, M-Pesa number, etc.)'
    },
    minimumPayoutAmount: {
      type: DataTypes.DECIMAL(10, 2),
      defaultValue: 500.00,
      comment: 'Minimum amount required to request payout'
    },
    
    // ═══════════════════════════════════════════════════════════
    // WARNINGS & SANCTIONS
    // ═══════════════════════════════════════════════════════════
    warningCount: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      comment: 'Number of warnings issued'
    },
    lastWarningDate: {
      type: DataTypes.DATE,
      allowNull: true
    },
    lastWarningReason: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    strikeCount: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      comment: 'Number of serious violations (3 strikes = suspension)'
    },
    restrictedUntil: {
      type: DataTypes.DATE,
      allowNull: true,
      comment: 'Date when temporary restriction is lifted'
    },
    restrictionReason: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    
    // ═══════════════════════════════════════════════════════════
    // SELLER STATUS & TIER
    // ═══════════════════════════════════════════════════════════
    sellerTier: {
      type: DataTypes.ENUM('bronze', 'silver', 'gold', 'platinum'),
      defaultValue: 'bronze',
      comment: 'Seller tier based on performance metrics'
    },
    isVerifiedSeller: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      comment: 'Badge for trusted/verified sellers'
    },
    isFeaturedSeller: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      comment: 'Featured on homepage/search results'
    },
    accountHealthScore: {
      type: DataTypes.INTEGER,
      defaultValue: 100,
      comment: 'Overall account health (0-100) - affects visibility'
    },
    
    // ═══════════════════════════════════════════════════════════
    // ANALYTICS & TRACKING
    // ═══════════════════════════════════════════════════════════
    profileViews: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      comment: 'Number of times seller profile was viewed'
    },
    productViews: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      comment: 'Total views across all products'
    },
    conversionRate: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: true,
      comment: 'Product view to sale conversion rate (%)'
    },
    repeatCustomerRate: {
      type: DataTypes.DECIMAL(5, 2),
      defaultValue: 0.00,
      comment: 'Percentage of repeat customers'
    },
    
    // ═══════════════════════════════════════════════════════════
    // ADMIN NOTES & METADATA
    // ═══════════════════════════════════════════════════════════
    adminNotes: {
      type: DataTypes.TEXT,
      allowNull: true,
      comment: 'Internal admin notes about this seller'
    },
    tags: {
      type: DataTypes.JSON,
      defaultValue: [],
      comment: 'Admin tags for categorization (e.g., ["high-risk", "vip"])'
    },
    lastActivityDate: {
      type: DataTypes.DATE,
      allowNull: true,
      comment: 'Last time seller performed any activity'
    },
    profileCompleteness: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      comment: 'Profile completion percentage (0-100)'
    }
  }, {
    sequelize,
    timestamps: true,
    paranoid: false,
    modelName: 'SellerProfile',
    tableName: 'SellerProfile',
    indexes: [
      { fields: ['userId'], unique: true },
      { fields: ['sellerTier'] },
      { fields: ['accountHealthScore'] },
      { fields: ['isVerifiedSeller'] },
      { fields: ['kycStatus'] }
    ]
  });

  // Instance method to calculate account health score
  SellerProfile.prototype.calculateHealthScore = function () {
    let score = 100;

    // Deduct for high cancellation rate
    if (this.orderCancellationRate > 10) score -= 20;
    else if (this.orderCancellationRate > 5) score -= 10;

    // Deduct for high defect rate
    if (this.orderDefectRate > 5) score -= 15;
    else if (this.orderDefectRate > 2) score -= 5;

    // Deduct for low response rate
    if (this.responseRate < 70) score -= 15;
    else if (this.responseRate < 85) score -= 5;

    // Deduct for strikes and warnings
    score -= (this.strikeCount * 10);
    score -= (this.warningCount * 3);

    // Bonus for high rating
    if (this.averageRating >= 4.5) score += 5;

    // Bonus for being verified
    if (this.isVerifiedSeller) score += 5;

    return Math.max(0, Math.min(100, score));
  };

  // Calculate seller tier based on performance
  SellerProfile.prototype.calculateTier = function () {
    const sales = parseFloat(this.totalSales) || 0;
    const rating = parseFloat(this.averageRating) || 0;
    const orders = this.totalOrders || 0;

    if (sales >= 1000000 && rating >= 4.5 && orders >= 500) return 'platinum';
    if (sales >= 500000 && rating >= 4.0 && orders >= 200) return 'gold';
    if (sales >= 100000 && rating >= 3.5 && orders >= 50) return 'silver';
    return 'bronze';
  };

  // Define associations
  SellerProfile.associate = function (models) {
    SellerProfile.belongsTo(models.User, {
      foreignKey: 'userId',
      as: 'user'
    });
  };

  return SellerProfile;
};
