const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class Plan extends Model {
    static associate(models) {
      Plan.hasMany(models.Benefit, { foreignKey: 'planId', as: 'benefits' });
      Plan.hasMany(models.Subscription, { foreignKey: 'planId', as: 'subscriptions' });
      Plan.belongsTo(models.BenefitPackage, { foreignKey: 'benefitPackageId', as: 'benefitPackage' });
      Plan.belongsTo(models.User, { foreignKey: 'creatorId', as: 'creator' });
    }
  }

  Plan.init({
    benefitPackageId: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'BenefitPackage',
        key: 'id'
      }
    },
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    creatorId: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'User',
        key: 'id'
      }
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
      type: DataTypes.ENUM('seller', 'meal', 'service', 'laundry', 'delivery', 'premium_customer'),
      allowNull: false
    },
    status: {
      type: DataTypes.ENUM('Draft', 'Published', 'Archived', 'Disabled'),
      allowNull: false,
      defaultValue: 'Draft'
    },
    price: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      defaultValue: 0.00
    },
    billingCycle: {
      // 'one_time' => meal plans pay once for full plan price, no renewal.
      // 'weekly'/'monthly'/'daily' => recurring plans (seller, service, laundry, delivery).
      // null => legacy/unset, treated as one_time for meal plans.
      type: DataTypes.ENUM('weekly', 'monthly', 'daily', 'one_time'),
      allowNull: true
    },
    currency: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: 'KES'
    },
    gracePeriodDays: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 3
    },
    trialPeriodDays: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0
    },
    isVisible: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true
    },
    // Meal Plan Template — only used when type = 'meal'
    // Stores an array of { dayOfWeek, mealTimeType, preferredTime, fastFoodItemId }
    templateSchedule: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: null
    },
    imageUrl: {
      type: DataTypes.STRING,
      allowNull: true
    },
    tags: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: []
    },
    // Set once the first time status changes to 'Published'. Never reset.
    // Used to prevent reverting a published plan back to Draft.
    firstPublishedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: null
    }
  }, {
    sequelize,
    modelName: 'Plan',
    freezeTableName: true,
    timestamps: true
  });

  return Plan;
};
