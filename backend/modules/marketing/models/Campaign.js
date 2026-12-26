'use strict';

module.exports = (sequelize, DataTypes) => {
  const Campaign = sequelize.define('Campaign', {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true
    },
    name: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: false
    },
    status: {
      type: DataTypes.ENUM('draft', 'pending_approval', 'active', 'paused', 'completed', 'rejected'),
      defaultValue: 'draft',
      allowNull: false
    },
    startDate: {
      type: DataTypes.DATE,
      allowNull: false
    },
    endDate: {
      type: DataTypes.DATE,
      allowNull: false
    },
    budget: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      defaultValue: 0
    },
    targetAudience: {
      type: DataTypes.STRING(500),
      allowNull: false
    },
    platforms: {
      type: DataTypes.JSON,
      defaultValue: []
    },
    createdBy: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    approvedBy: {
      type: DataTypes.INTEGER,
      allowNull: true
    },
    feedback: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    creative: {
      type: DataTypes.JSON,
      defaultValue: {}
    },
    metrics: {
      type: DataTypes.JSON,
      defaultValue: { impressions: 0, clicks: 0, conversions: 0, spend: 0 }
    }
  }, {
    tableName: 'campaigns',
    timestamps: true
  });

  Campaign.associate = (models) => {
    Campaign.belongsTo(models.User, { foreignKey: 'createdBy', as: 'creator' });
    Campaign.belongsTo(models.User, { foreignKey: 'approvedBy', as: 'approver' });
  };

  return Campaign;
};
