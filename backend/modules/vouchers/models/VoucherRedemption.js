module.exports = (sequelize, DataTypes) => {
  const VoucherRedemption = sequelize.define('VoucherRedemption', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    voucherId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      comment: 'ID of the redeemed voucher'
    },
    orderId: {
      type: DataTypes.INTEGER,
      allowNull: true,
      comment: 'ID of the Order where the voucher was used (null for adjustments)'
    },
    orderNumber: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'Order checkout tracking number'
    },
    type: {
      type: DataTypes.ENUM('purchase', 'redemption', 'refund_restoration', 'admin_adjustment', 'expiry_forfeiture'),
      defaultValue: 'redemption',
      comment: 'Ledger entry type'
    },
    amount: {
      type: DataTypes.FLOAT,
      allowNull: false,
      comment: 'Amount deducted (positive for spend, positive for refund restoration)'
    },
    previousBalance: {
      type: DataTypes.FLOAT,
      allowNull: false,
      comment: 'Voucher balance immediately before this transaction'
    },
    newBalance: {
      type: DataTypes.FLOAT,
      allowNull: false,
      comment: 'Voucher balance immediately after this transaction'
    },
    performedBy: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'User ID, Admin ID, or actor label who initiated this action'
    },
    notes: {
      type: DataTypes.TEXT,
      allowNull: true,
      comment: 'Audit notes or description'
    }
  }, {
    tableName: 'voucher_redemptions',
    timestamps: true,
    indexes: [
      { fields: ['voucherId'] },
      { fields: ['orderId'] },
      { fields: ['type'] },
      { fields: ['createdAt'] }
    ]
  });

  return VoucherRedemption;
};

