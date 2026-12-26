const { sequelize } = require('../database/database');
const models = require('../database/models.registry');

(async () => {
  try {
    for (const [modelName, model] of Object.entries(models)) {
      if (!model || !model.rawAttributes) continue;
      const tableName = model.getTableName();
      try {
        const [cols] = await sequelize.query(`PRAGMA table_info("${tableName}");`);
        if (cols.length === 0) continue;
        const dbCols = new Set(cols.map(c => c.name.toLowerCase()));
        const missing = Object.keys(model.rawAttributes).filter(attr => !dbCols.has(attr.toLowerCase()));
        if (missing.length > 0) {
          console.log(`[Schema Diff] Model: ${modelName} (Table: ${tableName}) -> Missing: ${missing.join(', ')}`);
        }
      } catch (e) {
        console.error(`Error checking ${tableName}:`, e.message);
      }
    }
  } catch (err) {
    console.error('Fatal error:', err);
  } finally {
    process.exit(0);
  }
})();
