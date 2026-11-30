const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const PaymentMethod = sequelize.define('PaymentMethod', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    code: {
      type: DataTypes.STRING(50),
      allowNull: false,
      unique: true,
      comment: 'Identifier e.g. mpesa_till, cash_on_delivery, wallet, voucher, bank_transfer'
    },
    name: {
      type: DataTypes.STRING(100),
      allowNull: false,
      comment: 'Display title e.g. M-Pesa Buy Goods Till'
    },
    description: {
      type: DataTypes.STRING(255),
      allowNull: true,
      comment: 'Customer-facing subtitle or summary'
    },
    icon: {
      type: DataTypes.STRING(50),
      defaultValue: 'Smartphone',
      comment: 'Lucide icon name'
    },
    type: {
      type: DataTypes.STRING(50),
      defaultValue: 'manual_verification',
      comment: 'manual_verification | in_person | internal_balance | automated_gateway'
    },
    isEnabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      comment: 'Master toggle for this payment method'
    },
    displayOrder: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      comment: 'Sorting priority on storefront'
    },
    allowedScopes: {
      type: DataTypes.JSON,
      defaultValue: ['marketplace', 'fastfood', 'vouchers', 'subscriptions'],
      comment: 'Pages / domains where this method is enabled'
    },
    minOrderAmount: {
      type: DataTypes.FLOAT,
      defaultValue: 0,
      comment: 'Minimum cart total required'
    },
    maxOrderAmount: {
      type: DataTypes.FLOAT,
      allowNull: true,
      comment: 'Maximum cart total allowed (null for no limit)'
    },
    restrictedCategoryIds: {
      type: DataTypes.JSON,
      defaultValue: [],
      comment: 'Category IDs where this payment method is forbidden'
    },
    allowedRoles: {
      type: DataTypes.JSON,
      defaultValue: ['customer', 'guest', 'student', 'seller', 'marketer'],
      comment: 'User roles allowed to use this'
    },
    paybillOrTill: {
      type: DataTypes.STRING(50),
      allowNull: true,
      comment: 'Till or Paybill number'
    },
    accountNumber: {
      type: DataTypes.STRING(100),
      allowNull: true,
      comment: 'Account number (if paybill/bank)'
    },
    accountName: {
      type: DataTypes.STRING(150),
      allowNull: true,
      comment: 'Registered recipient/business/account name to verify on M-Pesa or Bank confirmation prompt'
    },
    instructions: {
      type: DataTypes.TEXT,
      allowNull: true,
      comment: 'Custom step-by-step instructions shown to buyer'
    },
    requireProofUpload: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      comment: 'Whether screenshot / proof of payment upload is required'
    },
    badgeText: {
      type: DataTypes.STRING(50),
      allowNull: true,
      comment: 'Optional badge e.g. "Popular", "Instant", "Recommended"'
    },
    isLocked: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      comment: 'If true, cannot be enabled by standard toggles'
    },
    lockedReason: {
      type: DataTypes.STRING(255),
      allowNull: true
    }
  }, {
    tableName: 'payment_methods',
    timestamps: true
  });

  return PaymentMethod;
};
