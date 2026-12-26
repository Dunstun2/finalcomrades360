const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class Benefit extends Model {
    static associate(models) {
      Benefit.belongsTo(models.Plan, { foreignKey: 'planId', as: 'plan' });
      Benefit.belongsTo(models.BenefitPackage, { foreignKey: 'packageId', as: 'package' });
      Benefit.belongsTo(models.Feature, { foreignKey: 'featureCode', targetKey: 'code', as: 'feature' });
    }
  }

  Benefit.init({
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    planId: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'Plan',
        key: 'id'
      },
      onDelete: 'CASCADE'
    },
    packageId: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'BenefitPackage',
        key: 'id'
      },
      onDelete: 'CASCADE'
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
      type: DataTypes.ENUM(
        'boolean',    // On/Off features (enabled/disabled)
        'counter',    // Count-based (5 meals, 10kg laundry)
        'rate',       // Percentage-based (10% discount)
        'value',      // Fixed value (500 KES, 100 Points)
        'quota',      // NEW: Data/resource quotas (100GB storage, 1000 API calls)
        'tier',       // NEW: Tiered benefits (Bronze/Silver/Gold features)
        'timebound',  // NEW: Time-limited benefits (24/7 access vs business hours)
        'priority'    // NEW: Queue priority levels (1-5, low-high)
      ),
      allowNull: false
    },
    featureName: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'Cached feature name for display (denormalized for performance)'
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
      comment: 'Short description of what this benefit provides'
    },
    category: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'Cached category for filtering (denormalized from Feature)'
    },
    adminNotes: {
      type: DataTypes.TEXT,
      allowNull: true,
      comment: 'Internal notes for admin reference only'
    },
    customerDescription: {
      type: DataTypes.TEXT,
      allowNull: true,
      comment: 'Customer-facing description shown in UI'
    },
    value: {
      type: DataTypes.JSON,
      allowNull: false,
      get() {
        const raw = this.getDataValue('value');
        if (typeof raw === 'string') {
          try {
            return JSON.parse(raw);
          } catch (e) {
            return raw;
          }
        }
        return raw || {};
      },
      set(val) {
        if (typeof val === 'string') {
          try {
            this.setDataValue('value', JSON.parse(val));
          } catch (e) {
            this.setDataValue('value', val);
          }
        } else {
          this.setDataValue('value', val);
        }
      }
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
    modelName: 'Benefit',
    freezeTableName: true,
    timestamps: true,
    validate: {
      hasTarget() {
        if (!this.planId && !this.packageId) {
          throw new Error('Benefit must be linked to either a Plan or a BenefitPackage');
        }
      }
    }
  });

  return Benefit;
};
