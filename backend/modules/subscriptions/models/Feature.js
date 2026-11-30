const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class Feature extends Model {
    static associate(models) {
      Feature.hasMany(models.Benefit, { foreignKey: 'featureCode', sourceKey: 'code', as: 'benefits' });
      Feature.hasMany(models.SubscriptionUsage, { foreignKey: 'featureCode', sourceKey: 'code', as: 'usages' });
    }
  }

  Feature.init({
    code: {
      type: DataTypes.STRING,
      primaryKey: true,
      unique: true
    },
    name: {
      type: DataTypes.STRING,
      allowNull: false
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    category: {
      type: DataTypes.ENUM(
        'Analytics',
        'Marketing',
        'Orders',
        'Finance',
        'Visibility',
        'Support',
        'Delivery',
        'Meal',
        'Limits',
        'Laundry',
        'Service',
        'Inventory',      // NEW: Warehouse, stock management benefits
        'Communication',  // NEW: Notifications, alerts, SMS credits
        'Integration',    // NEW: API access, webhooks, third-party tools
        'Security',       // NEW: Enhanced security features, fraud protection
        'Compliance',     // NEW: Regulatory, tax, reporting features
        'Training',       // NEW: Training resources, onboarding support
        'Branding',       // NEW: Custom branding, white-label features
        'Data',           // NEW: Data exports, backups, retention
        'Performance',    // NEW: Speed optimizations, priority processing
        'Customization'   // NEW: Custom fields, workflows, automation
      ),
      allowNull: false
    },
    allowedTypes: {
      type: DataTypes.JSON,
      allowNull: true,
      comment: 'Array of plan types that can use this feature (e.g. ["meal", "seller"]). Null means all types allowed.',
      get() {
        const raw = this.getDataValue('allowedTypes');
        if (typeof raw === 'string') {
          try {
            return JSON.parse(raw);
          } catch (e) {
            return raw;
          }
        }
        return raw;
      },
      set(val) {
        if (typeof val === 'string') {
          try {
            this.setDataValue('allowedTypes', JSON.parse(val));
          } catch (e) {
            this.setDataValue('allowedTypes', val);
          }
        } else {
          this.setDataValue('allowedTypes', val);
        }
      }
    }
  }, {
    sequelize,
    modelName: 'Feature',
    freezeTableName: true,
    timestamps: true
  });

  return Feature;
};
