const { sequelize, User, Campaign } = require('../database/models.registry');

async function ensureSchema() {
  try {
    const qi = sequelize.getQueryInterface();
    const isSqlite = sequelize.options.dialect === 'sqlite';

    // 1. Check User table columns
    const userCols = await qi.describeTable('User');
    const colsToAdd = [
      {
        name: 'customerVerificationStatus',
        sql: isSqlite
          ? "ALTER TABLE User ADD COLUMN customerVerificationStatus VARCHAR(50) DEFAULT 'none'"
          : "ALTER TABLE User ADD COLUMN customerVerificationStatus ENUM('pending', 'verified', 'expired', 'none') DEFAULT 'none'"
      },
      {
        name: 'customerVerificationToken',
        sql: "ALTER TABLE User ADD COLUMN customerVerificationToken VARCHAR(255) NULL"
      },
      {
        name: 'customerVerificationExpiry',
        sql: "ALTER TABLE User ADD COLUMN customerVerificationExpiry DATETIME NULL"
      },
      {
        name: 'createdByMarketerId',
        sql: "ALTER TABLE User ADD COLUMN createdByMarketerId INT NULL"
      }
    ];

    for (const col of colsToAdd) {
      if (!userCols[col.name]) {
        console.log(`[Schema] Adding missing column ${col.name} to User table...`);
        try {
          await sequelize.query(col.sql);
          console.log(`✅ [Schema] Added ${col.name} to User table`);
        } catch (e) {
          console.warn(`⚠️ [Schema] Could not add ${col.name}:`, e.message);
        }
      }
    }

    // 2. Ensure Campaign table exists
    try {
      await Campaign.sync();
      console.log('✅ [Schema] Campaign table synchronized');
    } catch (e) {
      console.warn('⚠️ [Schema] Campaign sync error:', e.message);
    }

    // 3. Test query on User
    const testUser = await User.findOne({ where: { email: '__test_probe__@example.com' } });
    console.log('✅ [Schema] User.findOne verification passed. Probe result:', testUser);
  } catch (error) {
    console.error('❌ [Schema] ensureSchema failed:', error);
    process.exit(1);
  }
}

if (require.main === module) {
  ensureSchema().then(() => {
    console.log('Schema update complete.');
    process.exit(0);
  });
}

module.exports = ensureSchema;

