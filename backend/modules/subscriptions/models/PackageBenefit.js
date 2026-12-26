const { Model } = require('sequelize');

/**
 * @deprecated This model is deprecated in favor of the unified Benefit model.
 * The Benefit model handles both Plan and Package benefits via planId/packageId fields.
 * This file is kept for backwards compatibility only.
 * 
 * Migration path:
 * - Use Benefit model with packageId field instead
 * - PackageBenefit is aliased to Benefit in models.registry.js
 */

module.exports = (sequelize, DataTypes) => {
  console.warn('⚠️ PackageBenefit model is deprecated. Use the unified Benefit model instead.');

  class PackageBenefit extends Model {
    static associate(models) {
      PackageBenefit.belongsTo(models.BenefitPackage, { foreignKey: 'packageId', as: 'package' });
      PackageBenefit.belongsTo(models.Feature, { foreignKey: 'featureCode', targetKey: 'code', as: 'feature' });
    }
  }

  PackageBenefit.init({
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    packageId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'BenefitPackage',
        key: 'id'
      }
    },
    featureCode: {
      type: DataTypes.STRING,
      allowNull: false,
      references: {
        model: 'Feature',
        key: 'code'
      }
    },
    limitType: {
      type: DataTypes.ENUM('boolean', 'counter', 'rate', 'value', 'quota', 'tier', 'timebound', 'priority'),
      allowNull: false
    },
    value: {
      type: DataTypes.JSON,
      allowNull: false
    },
    startDate: {
      type: DataTypes.DATE,
      allowNull: true
    },
    endDate: {
      type: DataTypes.DATE,
      allowNull: true
    }
  }, {
    sequelize,
    modelName: 'PackageBenefit',
    freezeTableName: true,
    timestamps: true
  });

  return PackageBenefit;
};
