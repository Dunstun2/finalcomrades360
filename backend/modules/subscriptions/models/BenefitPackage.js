const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class BenefitPackage extends Model {
    static associate(models) {
      BenefitPackage.hasMany(models.Benefit, { foreignKey: 'packageId', as: 'benefits' });
      BenefitPackage.hasMany(models.Plan, { foreignKey: 'benefitPackageId', as: 'plans' });
      BenefitPackage.belongsTo(models.User, { foreignKey: 'createdBy', as: 'creator' });
      BenefitPackage.belongsTo(models.User, { foreignKey: 'updatedBy', as: 'updater' });
    }
  }

  BenefitPackage.init({
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    name: {
      type: DataTypes.STRING,
      allowNull: false
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    type: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: 'standard'
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      comment: 'Soft-disable: inactive packages are hidden from customers but preserved for historical plans'
    },
    createdBy: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'User',
        key: 'id'
      },
      comment: 'Admin user who created this package'
    },
    updatedBy: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'User',
        key: 'id'
      },
      comment: 'Admin user who last updated this package'
    }
  }, {
    sequelize,
    modelName: 'BenefitPackage',
    freezeTableName: true,
    timestamps: true
  });

  return BenefitPackage;
};
