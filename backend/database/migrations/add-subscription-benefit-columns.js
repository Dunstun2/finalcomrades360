'use strict';

const { sequelize } = require('../database');

const addSubscriptionBenefitColumns = async (queryInterface = sequelize.getQueryInterface()) => {
  const isSqlite = sequelize.options.dialect === 'sqlite';

  const safeAddColumn = async (table, column, definition) => {
    try {
      let existingCols = new Set();
      if (isSqlite) {
        const [cols] = await sequelize.query(`PRAGMA table_info("${table}");`);
        existingCols = new Set(cols.map(c => c.name.toLowerCase()));
      } else {
        const [cols] = await sequelize.query(`DESCRIBE \`${table}\`;`);
        existingCols = new Set(cols.map(c => c.Field.toLowerCase()));
      }

      if (!existingCols.has(column.toLowerCase())) {
        await queryInterface.addColumn(table, column, definition);
        console.log(`✅ [Migration] Added column '${column}' to '${table}'.`);
      }
    } catch (err) {
      if (!err.message?.includes('duplicate column') && !err.message?.includes('already exists')) {
        console.warn(`⚠️ [Migration] Could not add '${column}' to '${table}':`, err.message);
      }
    }
  };

  const Sequelize = sequelize.Sequelize || require('sequelize');

  // Benefit table missing columns
  await safeAddColumn('Benefit', 'featureName', {
    type: Sequelize.STRING,
    allowNull: true
  });
  await safeAddColumn('Benefit', 'description', {
    type: Sequelize.TEXT,
    allowNull: true
  });
  await safeAddColumn('Benefit', 'category', {
    type: Sequelize.STRING,
    allowNull: true
  });
  await safeAddColumn('Benefit', 'adminNotes', {
    type: Sequelize.TEXT,
    allowNull: true
  });
  await safeAddColumn('Benefit', 'customerDescription', {
    type: Sequelize.TEXT,
    allowNull: true
  });

  // Feature table missing columns
  await safeAddColumn('Feature', 'allowedTypes', {
    type: Sequelize.JSON,
    allowNull: true
  });

  // BenefitPackage table missing columns
  await safeAddColumn('BenefitPackage', 'isActive', {
    type: Sequelize.BOOLEAN,
    allowNull: false,
    defaultValue: true
  });
  await safeAddColumn('BenefitPackage', 'createdBy', {
    type: Sequelize.INTEGER,
    allowNull: true
  });
  await safeAddColumn('BenefitPackage', 'updatedBy', {
    type: Sequelize.INTEGER,
    allowNull: true
  });

  // BlogRating table missing columns
  await safeAddColumn('BlogRating', 'visitorId', {
    type: Sequelize.STRING,
    allowNull: true
  });
};

module.exports = {
  up: (queryInterface) => addSubscriptionBenefitColumns(queryInterface),
  addSubscriptionBenefitColumns
};

if (require.main === module) {
  addSubscriptionBenefitColumns()
    .then(() => {
      console.log('Migration finished successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}
