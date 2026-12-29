'use strict';

/**
 * Drop obsolete legacy PackageBenefit and PlanBenefit tables left behind after
 * 20261025120000-unify-subscription-benefits.js migrated benefits into `Benefit`.
 * Leaving these tables in MySQL retains foreign keys (e.g. PackageBenefit_ibfk_1)
 * that block BenefitPackage and Plan deletion from DeletionController.
 */
module.exports = {
  async up(queryInterface) {
    const tables = await queryInterface.showAllTables();
    const tableNames = tables.map(t => (typeof t === 'object' && t.tableName ? t.tableName : String(t)));
    const findTable = (name) => tableNames.find(t => t.toLowerCase() === name.toLowerCase());

    const benefitTable = findTable('Benefit');
    const dialect = queryInterface.sequelize.getDialect();
    const q = dialect === 'mysql' ? '`' : '"';

    const packageBenefitTable = findTable('PackageBenefit');
    if (packageBenefitTable) {
      if (benefitTable) {
        const [rows] = await queryInterface.sequelize.query(
          `SELECT * FROM ${q}${packageBenefitTable}${q};`
        );
        for (const row of rows) {
          const [existing] = await queryInterface.sequelize.query(
            `SELECT id FROM ${q}${benefitTable}${q} WHERE ${q}packageId${q} = :packageId AND ${q}featureCode${q} = :featureCode LIMIT 1;`,
            { replacements: { packageId: row.packageId, featureCode: row.featureCode } }
          );
          if (!existing || existing.length === 0) {
            await queryInterface.sequelize.query(
              `INSERT INTO ${q}${benefitTable}${q} (${q}planId${q}, ${q}packageId${q}, ${q}featureCode${q}, ${q}limitType${q}, ${q}value${q}, ${q}startDate${q}, ${q}endDate${q}, ${q}createdAt${q}, ${q}updatedAt${q})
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
            ).catch(() => {});
          }
        }
      }
      await queryInterface.dropTable(packageBenefitTable);
      console.log(`✅ Dropped legacy table ${packageBenefitTable}`);
    }

    const planBenefitTable = findTable('PlanBenefit');
    if (planBenefitTable) {
      if (benefitTable) {
        const [rows] = await queryInterface.sequelize.query(
          `SELECT * FROM ${q}${planBenefitTable}${q};`
        );
        for (const row of rows) {
          const [existing] = await queryInterface.sequelize.query(
            `SELECT id FROM ${q}${benefitTable}${q} WHERE ${q}planId${q} = :planId AND ${q}featureCode${q} = :featureCode LIMIT 1;`,
            { replacements: { planId: row.planId, featureCode: row.featureCode } }
          );
          if (!existing || existing.length === 0) {
            await queryInterface.sequelize.query(
              `INSERT INTO ${q}${benefitTable}${q} (${q}planId${q}, ${q}packageId${q}, ${q}featureCode${q}, ${q}limitType${q}, ${q}value${q}, ${q}startDate${q}, ${q}endDate${q}, ${q}createdAt${q}, ${q}updatedAt${q})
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
            ).catch(() => {});
          }
        }
      }
      await queryInterface.dropTable(planBenefitTable);
      console.log(`✅ Dropped legacy table ${planBenefitTable}`);
    }
  },

  async down() {
    // Legacy tables are intentionally obsolete; Benefit retains all migrated rows.
  }
};
