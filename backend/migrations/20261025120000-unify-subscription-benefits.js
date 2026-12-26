'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const isMysql = queryInterface.sequelize.getDialect() === 'mysql';

    // 1. Create unified Benefit table
    const tables = await queryInterface.showAllTables();
    const tableNames = tables.map(t => (typeof t === 'object' && t.tableName ? t.tableName : t));

    if (!tableNames.includes('Benefit')) {
      await queryInterface.createTable('Benefit', {
        id: {
          type: Sequelize.INTEGER,
          primaryKey: true,
          autoIncrement: true,
          allowNull: false
        },
        planId: {
          type: Sequelize.INTEGER,
          allowNull: true,
          references: {
            model: 'Plan',
            key: 'id'
          },
          onDelete: 'CASCADE',
          onUpdate: 'CASCADE'
        },
        packageId: {
          type: Sequelize.INTEGER,
          allowNull: true,
          references: {
            model: 'BenefitPackage',
            key: 'id'
          },
          onDelete: 'CASCADE',
          onUpdate: 'CASCADE'
        },
        featureCode: {
          type: Sequelize.STRING,
          allowNull: false,
          references: {
            model: 'Feature',
            key: 'code'
          },
          onDelete: 'CASCADE',
          onUpdate: 'CASCADE'
        },
        limitType: {
          type: isMysql ? Sequelize.ENUM('boolean', 'counter', 'rate') : Sequelize.STRING,
          allowNull: false
        },
        value: {
          type: isMysql ? Sequelize.JSON : Sequelize.TEXT,
          allowNull: false
        },
        startDate: {
          type: Sequelize.DATE,
          allowNull: true
        },
        endDate: {
          type: Sequelize.DATE,
          allowNull: true
        },
        createdAt: {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
        },
        updatedAt: {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
        }
      });

      // Add performance indexes
      await queryInterface.addIndex('Benefit', ['planId']);
      await queryInterface.addIndex('Benefit', ['packageId']);
      await queryInterface.addIndex('Benefit', ['featureCode']);
      await queryInterface.addIndex('Benefit', ['planId', 'featureCode']);
      await queryInterface.addIndex('Benefit', ['packageId', 'featureCode']);
    }

    // 2. Migrate existing records from PlanBenefit if table exists
    if (tableNames.includes('PlanBenefit')) {
      const [planBenefits] = await queryInterface.sequelize.query(
        'SELECT * FROM PlanBenefit;'
      );

      for (const row of planBenefits) {
        await queryInterface.sequelize.query(
          `INSERT INTO Benefit (planId, packageId, featureCode, limitType, value, startDate, endDate, createdAt, updatedAt)
           VALUES (:planId, NULL, :featureCode, :limitType, :value, :startDate, :endDate, :createdAt, :updatedAt);`,
          {
            replacements: {
              planId: row.planId,
              featureCode: row.featureCode,
              limitType: row.limitType,
              value: typeof row.value === 'object' ? JSON.stringify(row.value) : row.value,
              startDate: row.startDate || null,
              endDate: row.endDate || null,
              createdAt: row.createdAt || new Date(),
              updatedAt: row.updatedAt || new Date()
            }
          }
        );
      }
      console.log(`✅ Migrated ${planBenefits.length} records from PlanBenefit to Benefit`);
    }

    // 3. Migrate existing records from PackageBenefit if table exists
    if (tableNames.includes('PackageBenefit')) {
      const [pkgBenefits] = await queryInterface.sequelize.query(
        'SELECT * FROM PackageBenefit;'
      );

      for (const row of pkgBenefits) {
        await queryInterface.sequelize.query(
          `INSERT INTO Benefit (planId, packageId, featureCode, limitType, value, startDate, endDate, createdAt, updatedAt)
           VALUES (NULL, :packageId, :featureCode, :limitType, :value, :startDate, :endDate, :createdAt, :updatedAt);`,
          {
            replacements: {
              packageId: row.packageId,
              featureCode: row.featureCode,
              limitType: row.limitType,
              value: typeof row.value === 'object' ? JSON.stringify(row.value) : row.value,
              startDate: row.startDate || null,
              endDate: row.endDate || null,
              createdAt: row.createdAt || new Date(),
              updatedAt: row.updatedAt || new Date()
            }
          }
        );
      }
      console.log(`✅ Migrated ${pkgBenefits.length} records from PackageBenefit to Benefit`);
    }
  },

  down: async (queryInterface, Sequelize) => {
    // Drop the unified table
    await queryInterface.dropTable('Benefit');
  }
};
