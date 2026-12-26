module.exports = (sequelize, DataTypes) => {
  const VoucherPackage = sequelize.define('VoucherPackage', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    code: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
      comment: 'Unique identifier code/slug for the package, e.g., SAVER1000'
    },
    name: {
      type: DataTypes.STRING,
      allowNull: false,
      comment: 'Display name, e.g., Campus Super Saver'
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
      comment: 'Marketing description and terms'
    },
    purchasePrice: {
      type: DataTypes.FLOAT,
      allowNull: false,
      comment: 'Price in KES the customer pays, e.g., 1000'
    },
    spendingValue: {
      type: DataTypes.FLOAT,
      allowNull: false,
      comment: 'Redeemable shopping credit value in KES, e.g., 1100'
    },
    bonusRate: {
      type: DataTypes.FLOAT,
      allowNull: false,
      defaultValue: 0,
      comment: 'Calculated bonus percentage: ((spendingValue - purchasePrice) / purchasePrice) * 100'
    },
    validityDays: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 30,
      comment: 'Days the voucher remains valid after purchase'
    },
    fixedExpiryDate: {
      type: DataTypes.DATE,
      allowNull: true,
      comment: 'Optional hard seasonal expiration cutoff date'
    },
    applicableScope: {
      type: DataTypes.ENUM('all', 'fastfood', 'products', 'services'),
      defaultValue: 'all',
      comment: 'Categories where this voucher can be spent'
    },
    minOrderValue: {
      type: DataTypes.FLOAT,
      defaultValue: 0,
      comment: 'Minimum order total required to use this voucher (0 = no minimum)'
    },
    maxPurchasePerUser: {
      type: DataTypes.INTEGER,
      allowNull: true,
      comment: 'Maximum vouchers of this package a single customer can buy (null = unlimited)'
    },
    totalQuota: {
      type: DataTypes.INTEGER,
      allowNull: true,
      comment: 'Total vouchers available for sale in this batch (null = unlimited)'
    },
    soldCount: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      comment: 'Number of vouchers sold so far'
    },
    badgeText: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'Badge text shown on card, e.g., "+10% Free", "Most Popular"'
    },
    cardTheme: {
      type: DataTypes.STRING,
      defaultValue: 'indigo',
      comment: 'Card visual theme: indigo, emerald, amber, purple, rose, cyan'
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      comment: 'Whether this package is currently available for purchase'
    },
    createdBy: {
      type: DataTypes.INTEGER,
      allowNull: true,
      comment: 'Admin User ID who created the package'
    }
  }, {
    tableName: 'voucher_packages',
    timestamps: true,
    indexes: [
      { fields: ['code'] },
      { fields: ['isActive'] },
      { fields: ['applicableScope'] }
    ]
  });

  return VoucherPackage;
};

