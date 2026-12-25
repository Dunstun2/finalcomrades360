module.exports = (sequelize, DataTypes) => {
  const Voucher = sequelize.define('Voucher', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    code: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
      comment: 'Unique human-readable redemption code, e.g., COM-8K2Q-9PQ4'
    },
    voucherPackageId: {
      type: DataTypes.INTEGER,
      allowNull: true,
      comment: 'Associated VoucherPackage ID (null if direct admin-issued)'
    },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: true,
      comment: 'Owner User ID if registered, null if guest'
    },
    buyerName: {
      type: DataTypes.STRING,
      allowNull: false,
      comment: 'Name of the buyer'
    },
    buyerEmail: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'Email of the buyer (optional)'
    },
    buyerPhone: {
      type: DataTypes.STRING,
      allowNull: false,
      comment: 'Phone number of the buyer'
    },
    isGift: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      comment: 'Whether this voucher was purchased as a gift for someone else'
    },
    recipientName: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'Name of gift recipient'
    },
    recipientEmail: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'Email of gift recipient'
    },
    recipientPhone: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'Phone of gift recipient'
    },
    giftMessage: {
      type: DataTypes.TEXT,
      allowNull: true,
      comment: 'Personalized gift message'
    },
    purchasePrice: {
      type: DataTypes.FLOAT,
      allowNull: false,
      defaultValue: 0,
      comment: 'Actual amount paid for this voucher (0 if complimentary admin issue)'
    },
    initialValue: {
      type: DataTypes.FLOAT,
      allowNull: false,
      comment: 'Starting spendable balance in KES, e.g., 1100'
    },
    currentBalance: {
      type: DataTypes.FLOAT,
      allowNull: false,
      comment: 'Remaining spendable balance in KES'
    },
    currency: {
      type: DataTypes.STRING,
      defaultValue: 'KES'
    },
    applicableScope: {
      type: DataTypes.ENUM('all', 'fastfood', 'products', 'services'),
      defaultValue: 'all',
      comment: 'Allowed categories for this voucher'
    },
    minOrderValue: {
      type: DataTypes.FLOAT,
      defaultValue: 0,
      comment: 'Minimum order amount required to apply this voucher'
    },
    purchasedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW
    },
    validFrom: {
      type: DataTypes.DATE,
      allowNull: true,
      comment: 'Optional: Date when voucher becomes usable. If null, usable immediately.'
    },
    expiresAt: {
      type: DataTypes.DATE,
      allowNull: false,
      comment: 'Expiration timestamp'
    },
    status: {
      type: DataTypes.ENUM('active', 'partially_redeemed', 'fully_redeemed', 'expired', 'revoked'),
      defaultValue: 'active',
      comment: 'Current lifecycle state of the voucher'
    },
    paymentStatus: {
      type: DataTypes.ENUM('pending', 'completed', 'failed', 'refunded'),
      defaultValue: 'completed',
      comment: 'Payment status of the voucher purchase'
    },
    paymentMethod: {
      type: DataTypes.STRING,
      defaultValue: 'mpesa',
      comment: 'mpesa, wallet, admin_issued, etc.'
    },
    paymentReference: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'Transaction receipt reference, e.g., M-Pesa receipt number'
    },
    lastUsedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      comment: 'Timestamp when this voucher was last redeemed'
    },
    revokedReason: {
      type: DataTypes.TEXT,
      allowNull: true,
      comment: 'Reason if voucher was revoked or cancelled by admin'
    },
    revokedAt: {
      type: DataTypes.DATE,
      allowNull: true
    },
    revokedBy: {
      type: DataTypes.INTEGER,
      allowNull: true,
      comment: 'Admin User ID who revoked the voucher'
    },
    redemptionOtp: {
      type: DataTypes.STRING(10),
      allowNull: true,
      comment: 'Active 6-digit OTP code required to redeem this voucher at checkout'
    },
    redemptionOtpExpiresAt: {
      type: DataTypes.DATE,
      allowNull: true,
      comment: 'Expiration timestamp for the active redemption OTP'
    },
    paymentProofUrl: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'URL of uploaded manual payment screenshot for admin verification'
    },
    paymentVerificationStatus: {
      type: DataTypes.STRING(50),
      defaultValue: 'not_required',
      comment: 'Admin verification status for manual payment: not_required | pending | approved | rejected'
    },
    paymentVerifiedAt: {
      type: DataTypes.DATE,
      allowNull: true
    },
    paymentVerifiedBy: {
      type: DataTypes.INTEGER,
      allowNull: true,
      comment: 'Admin User ID who verified the payment'
    },
    paymentRejectionReason: {
      type: DataTypes.TEXT,
      allowNull: true
    }
  }, {
    tableName: 'vouchers',
    timestamps: true,
    indexes: [
      { fields: ['code'] },
      { fields: ['userId'] },
      { fields: ['buyerPhone'] },
      { fields: ['recipientPhone'] },
      { fields: ['status'] },
      { fields: ['expiresAt'] }
    ]
  });

  return Voucher;
};

