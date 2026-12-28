const { DataTypes, Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class SellerPerformanceLog extends Model { }

  SellerPerformanceLog.init({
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
    periodStart: {
      type: DataTypes.DATEONLY,
      allowNull: false,
      comment: 'Start date of performance period'
    },
    periodEnd: {
      type: DataTypes.DATEONLY,
      allowNull: false,
      comment: 'End date of performance period'
    },
    
    // Financial metrics for the period
    salesAmount: {
      type: DataTypes.DECIMAL(12, 2),
      defaultValue: 0.00
    },
    ordersCount: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    },
    earningsAmount: {
      type: DataTypes.DECIMAL(12, 2),
      defaultValue: 0.00
    },
    commissionsAmount: {
      type: DataTypes.DECIMAL(12, 2),
      defaultValue: 0.00
    },
    
    // Performance metrics for the period
    averageOrderValue: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: true
    },
    cancellationRate: {
      type: DataTypes.DECIMAL(5, 2),
      defaultValue: 0.00
    },
    returnRate: {
      type: DataTypes.DECIMAL(5, 2),
      defaultValue: 0.00
    },
    reviewsReceived: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    },
    averageRating: {
      type: DataTypes.DECIMAL(3, 2),
      allowNull: true
    },
    
    // Activity metrics
    productViews: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    },
    profileViews: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    },
    conversionRate: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: true
    },
    
    // Snapshot data
    snapshot: {
      type: DataTypes.JSON,
      allowNull: true,
      comment: 'Full snapshot of seller profile metrics at period end'
    }
  }, {
    sequelize,
    timestamps: true,
    paranoid: false,
    modelName: 'SellerPerformanceLog',
    tableName: 'SellerPerformanceLog',
    indexes: [
      { fields: ['userId'] },
      { fields: ['periodStart', 'periodEnd'] }
    ]
  });

  SellerPerformanceLog.associate = function (models) {
    SellerPerformanceLog.belongsTo(models.User, {
      foreignKey: 'userId',
      as: 'seller'
    });
  };

  return SellerPerformanceLog;
};
