const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const LoyaltyPointsLedger = sequelize.define('LoyaltyPointsLedger', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      comment: 'FK to User'
    },
    transactionType: {
      type: DataTypes.ENUM(
        'order_purchase',       // Points earned from order completion
        'redemption',          // Points spent for discount
        'bonus',              // Admin-issued bonus
        'adjustment',         // Admin adjustment
        'refund',            // Points returned (order cancelled)
        'subscription_bonus'  // Extra points from subscription benefit
      ),
      allowNull: false
    },
    amount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      comment: 'Number of points (positive for earning, negative for spending)'
    },
    orderId: {
      type: DataTypes.INTEGER,
      allowNull: true,
      comment: 'Related Order ID if transaction type is order_purchase or redemption'
    },
    orderNumber: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'Order number for reference'
    },
    reference: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'Generic reference (e.g., "Subscription Bonus", "Manual Adjustment")'
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
      comment: 'Detailed description of the transaction'
    },
    pointsEarningRule: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'Rule applied (e.g., "1 point per 10 KES", "2x multiplier for subscriber")'
    },
    previousBalance: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      comment: 'Balance before this transaction'
    },
    newBalance: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      comment: 'Balance after this transaction'
    },
    performedBy: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'Admin ID or "system" if automated'
    },
    status: {
      type: DataTypes.ENUM('pending', 'completed', 'failed', 'cancelled'),
      defaultValue: 'completed'
    },
    metadata: {
      type: DataTypes.JSON,
      allowNull: true,
      comment: 'Additional data (subscription benefits applied, etc.)'
    },
    createdAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW
    },
    updatedAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW
    }
  }, {
    sequelize,
    timestamps: true,
    modelName: 'LoyaltyPointsLedger',
    tableName: 'LoyaltyPointsLedger',
    indexes: [
      { fields: ['userId'] },
      { fields: ['orderId'] },
      { fields: ['createdAt'] },
      { fields: ['transactionType'] }
    ]
  });

  return LoyaltyPointsLedger;
};
