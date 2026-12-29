'use strict';

/**
 * Remove obsolete dietaryTags, allergens, and nutritionalInfo columns from FastFoods table.
 */
module.exports = {
  async up(queryInterface) {
    const tables = await queryInterface.showAllTables();
    const tableNames = tables.map((t) => (typeof t === 'object' && t.tableName ? t.tableName : String(t)));
    const dialect = queryInterface.sequelize.getDialect();
    const colsToRemove = ['dietaryTags', 'allergens', 'nutritionalInfo'];

    for (const targetName of ['FastFoods', 'DeletedFastFoods']) {
      const actualTable = tableNames.find((t) => t.toLowerCase() === targetName.toLowerCase());
      if (!actualTable) continue;

      const desc = await queryInterface.describeTable(actualTable);
      for (const col of colsToRemove) {
        if (!desc[col]) continue;
        if (dialect === 'sqlite') {
          await queryInterface.sequelize.query(`ALTER TABLE "${actualTable}" DROP COLUMN "${col}";`);
        } else {
          await queryInterface.removeColumn(actualTable, col);
        }
        console.log(`✅ Removed column ${col} from ${actualTable}`);
      }
    }
  },

  async down(queryInterface, Sequelize) {
    const tables = await queryInterface.showAllTables();
    const tableNames = tables.map((t) => (typeof t === 'object' && t.tableName ? t.tableName : String(t)));
    const fastFoodTable = tableNames.find((t) => t.toLowerCase() === 'fastfoods');
    if (!fastFoodTable) return;

    const desc = await queryInterface.describeTable(fastFoodTable);
    if (!desc.allergens) {
      await queryInterface.addColumn(fastFoodTable, 'allergens', {
        type: Sequelize.JSON,
        defaultValue: []
      });
    }
    if (!desc.nutritionalInfo) {
      await queryInterface.addColumn(fastFoodTable, 'nutritionalInfo', {
        type: Sequelize.JSON,
        defaultValue: { calories: '', protein: '', carbs: '', fat: '' }
      });
    }
    if (!desc.dietaryTags) {
      await queryInterface.addColumn(fastFoodTable, 'dietaryTags', {
        type: Sequelize.JSON,
        defaultValue: []
      });
    }
  }
};
