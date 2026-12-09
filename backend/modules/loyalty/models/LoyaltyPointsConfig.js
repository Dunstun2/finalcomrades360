const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const LoyaltyPointsConfig = sequelize.define('LoyaltyPointsConfig', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    key: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
      comment: 'Config key (e.g., "points_per_shilling", "redemption_rate")'
    },
    value: {
      type: DataTypes.DECIMAL(10, 4),
      allowNull: false,
      comment: 'Config value'
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
      comment: 'Description of what this setting controls'
    },
    category: {
      type: DataTypes.ENUM('earning', 'redemption', 'bonus', 'caps'),
      defaultValue: 'earning'
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      defaultValue: true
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
    modelName: 'LoyaltyPointsConfig',
    tableName: 'LoyaltyPointsConfig'
  });

  return LoyaltyPointsConfig;
};
