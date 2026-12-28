const { DataTypes, Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class SellerPayout extends Model { }

  SellerPayout.init({
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      comment: 'Seller user ID'
    },
    amount: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      comment: 'Payout amount'
    },
    method: {
      type: DataTypes.ENUM('mpesa', 'bank_transfer', 'paypal'),
      allowNull: false
    },
    status: {
      type: DataTypes.ENUM('pending', 'processing', 'completed', 'failed', 'cancelled'),
      defaultValue: 'pending'
    },
    recipientDetails: {
      type: DataTypes.JSON,
      allowNull: true,
      comment: 'Recipient account details (phone, account number, etc.)'
    },
    transactionReference: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'External payment provider transaction reference'
    },
    failureReason: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    processedBy: {
      type: DataTypes.INTEGER,
      allowNull: true,
      comment: 'Admin user who processed this payout'
    },
    processedAt: {
      type: DataTypes.DATE,
      allowNull: true
    },
    adminNotes: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    metadata: {
      type: DataTypes.JSON,
      allowNull: true,
      comment: 'Additional metadata like fees, exchange rates, etc.'
    }
  }, {
    sequelize,
    timestamps: true,
    paranoid: false,
    modelName: 'SellerPayout',
    tableName: 'SellerPayout',
    indexes: [
      { fields: ['userId'] },
      { fields: ['status'] },
      { fields: ['createdAt'] }
    ]
  });

  SellerPayout.associate = function (models) {
    SellerPayout.belongsTo(models.User, {
      foreignKey: 'userId',
      as: 'seller'
    });
    SellerPayout.belongsTo(models.User, {
      foreignKey: 'processedBy',
      as: 'processor'
    });
  };

  return SellerPayout;
};
