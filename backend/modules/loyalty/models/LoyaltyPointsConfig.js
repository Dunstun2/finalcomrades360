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
      comment: 'Config value (for backward compatibility)'
    },
    // For redemption rate specifically: how many points
    pointsAmount: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: null,
      comment: 'Points amount for redemption ratio (e.g., 100 in "100 points = 10 KES")'
    },
    // For redemption rate specifically: how much KES
    kesAmount: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: true,
      defaultValue: null,
      comment: 'KES amount for redemption ratio (e.g., 10 in "100 points = 10 KES")'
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
