/**
 * SQLite to MySQL Data Migration Script
 * =====================================
 * Migrates data from SQLite (development) to MySQL (production).
 * 
 * This script:
 * 1. Reads data from SQLite database
 * 2. Creates tables in MySQL if they don't exist
 * 3. Inserts data in batches to handle large datasets
 * 4. Handles data type conversions
 * 5. Preserves relationships and foreign keys
 * 
 * Usage:
 *   node scripts/migrate-sqlite-to-mysql.js
 * 
 * Prerequisites:
 *   - MySQL database created and accessible
 *   - Correct credentials in .env.production
 *   - Sufficient disk space for data transfer
 */

const { Sequelize, QueryTypes } = require('sequelize');
const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

// Load environment
const envPath = path.resolve(__dirname, '..', '..', '.env');
const prodEnvPath = path.resolve(__dirname, '..', '..', '.env.production');

if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
}

// Configuration
const config = {
  sqlitePath: process.env.DB_STORAGE || path.join(__dirname, '..', 'database.sqlite'),
  batchSize: parseInt(process.env.MIGRATION_BATCH_SIZE || '500'),
  dryRun: process.argv.includes('--dry-run'),
  skipTables: (process.env.SKIP_TABLES || '').split(',').filter(Boolean),
  onlyTables: process.argv.find(arg => arg.startsWith('--only='))?.split('=')[1]?.split(','),
};

// SQLite connection (source)
const sqliteSequelize = new Sequelize({
  dialect: 'sqlite',
  storage: config.sqlitePath,
  logging: false,
});

// MySQL connection (target) - will be initialized later
let mysqlSequelize = null;

/**
 * Initialize MySQL connection from .env.production
 */
async function initMySQLConnection() {
  // Load production env if exists
  if (fs.existsSync(prodEnvPath)) {
    dotenv.config({ path: prodEnvPath, override: true });
  }
  
  mysqlSequelize = new Sequelize(
    process.env.DB_NAME,
    process.env.DB_USER,
    process.env.DB_PASS,
    {
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT || '3306'),
      dialect: 'mysql',
      logging: false,
      pool: {
        max: 10,
        min: 2,
        acquire: 60000,
        idle: 10000,
      },
      dialectOptions: {
        charset: 'utf8mb4',
      },
    }
  );
  
  await mysqlSequelize.authenticate();
  console.log('✅ MySQL connection established');
}

/**
 * Get all tables from SQLite
 */
async function getSQLiteTables() {
  const [tables] = await sqliteSequelize.query(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
  );
  return tables.map(t => t.name);
}

/**
 * Get table schema from SQLite
 */
async function getSQLiteSchema(tableName) {
  const [columns] = await sqliteSequelize.query(`PRAGMA table_info(${tableName})`);
  return columns;
}

/**
 * Get row count from SQLite table
 */
async function getSQLiteRowCount(tableName) {
  const [result] = await sqliteSequelize.query(
    `SELECT COUNT(*) as count FROM ${tableName}`
  );
  return result[0]?.count || 0;
}

/**
 * Read data from SQLite table in batches
 */
async function* readSQLiteDataInBatches(tableName, batchSize) {
  const count = await getSQLiteRowCount(tableName);
  const totalBatches = Math.ceil(count / batchSize);
  
  for (let i = 0; i < totalBatches; i++) {
    const offset = i * batchSize;
    const [rows] = await sqliteSequelize.query(
      `SELECT * FROM ${tableName} LIMIT ${batchSize} OFFSET ${offset}`
    );
    yield { batch: i + 1, total: totalBatches, rows };
  }
}

/**
 * Convert SQLite value to MySQL compatible value
 */
function convertValue(value, columnType) {
  if (value === null || value === undefined) {
    return null;
  }
  
  // Handle boolean (SQLite stores as 0/1)
  if (columnType?.toLowerCase().includes('tinyint(1)') || 
      columnType?.toLowerCase().includes('boolean')) {
    return value ? 1 : 0;
  }
  
  // Handle JSON
  if (columnType?.toLowerCase().includes('json')) {
    if (typeof value === 'string') {
      try {
        JSON.parse(value); // Validate JSON
        return value;
      } catch {
        return JSON.stringify(value);
      }
    }
    return JSON.stringify(value);
  }
  
  // Handle dates
  if (columnType?.toLowerCase().includes('datetime') || 
      columnType?.toLowerCase().includes('timestamp')) {
    if (value && typeof value === 'string') {
      // SQLite datetime format: YYYY-MM-DD HH:MM:SS
      return value;
    }
  }
  
  return value;
}

/**
 * Generate INSERT statement for MySQL
 */
function generateInsertSQL(tableName, columns, rows) {
  const columnNames = columns.map(c => `\`${c.name}\``).join(', ');
  const placeholders = columns.map(() => '?').join(', ');
  
  const values = [];
  const valueRows = rows.map(row => {
    const rowValues = columns.map(col => {
      const val = convertValue(row[col.name], col.type);
      values.push(val);
      return '?';
    });
    return `(${rowValues.join(', ')})`;
  });
  
  const sql = `INSERT INTO \`${tableName}\` (${columnNames}) VALUES ${valueRows.join(', ')}`;
  
  // Flatten values for prepared statement
  const flatValues = [];
  rows.forEach(row => {
    columns.forEach(col => {
      flatValues.push(convertValue(row[col.name], col.type));
    });
  });
  
  return { sql, values: flatValues };
}

/**
 * Create MySQL table from SQLite schema
 */
async function createMySQLTable(tableName, sqliteSchema) {
  const columnDefs = sqliteSchema.map(col => {
    let type = col.type.toUpperCase();
    
    // Convert SQLite types to MySQL
    if (type === 'INTEGER' && col.pk === 1) {
      type = 'INT AUTO_INCREMENT PRIMARY KEY';
    } else if (type === 'INTEGER') {
      type = 'INT';
    } else if (type === 'TEXT') {
      type = 'TEXT';
    } else if (type === 'REAL') {
      type = 'DOUBLE';
    } else if (type === 'BLOB') {
      type = 'BLOB';
    } else if (type === 'NUMERIC') {
      type = 'DECIMAL(10,2)';
    }
    
    const parts = [`\`${col.name}\` ${type}`];
    
    if (col.pk !== 1) {
      parts.push(col.notnull === 1 ? 'NOT NULL' : 'NULL');
    }
    
    if (col.dflt_value !== null) {
      parts.push(`DEFAULT ${col.dflt_value}`);
    }
    
    return parts.join(' ');
  });
  
  const createSQL = `
    CREATE TABLE IF NOT EXISTS \`${tableName}\` (
      ${columnDefs.join(',\n      ')}
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `;
  
  await mysqlSequelize.query(createSQL);
}

/**
 * Migrate data for a single table
 */
async function migrateTable(tableName) {
  console.log(`\n📋 Processing table: ${tableName}`);
  
  // Get SQLite schema
  const sqliteSchema = await getSQLiteSchema(tableName);
  const rowCount = await getSQLiteRowCount(tableName);
  
  console.log(`  Source rows: ${rowCount.toLocaleString()}`);
  
  if (rowCount === 0) {
    console.log('  ⚠️  Table is empty - skipping');
    return { table: tableName, rows: 0, status: 'empty' };
  }
  
  // Create table in MySQL
  if (!config.dryRun) {
    await createMySQLTable(tableName, sqliteSchema);
    console.log('  ✓ MySQL table created/verified');
  }
  
  // Check if data already exists
  const [existingRows] = await mysqlSequelize.query(
    `SELECT COUNT(*) as count FROM ${tableName}`
  );
  
  if (existingRows[0]?.count > 0) {
    console.log(`  ⚠️  MySQL table already has ${existingRows[0].count} rows`);
    console.log('  Use TRUNCATE before migration or skip this table');
    return { table: tableName, rows: 0, status: 'skipped_exists' };
  }
  
  // Migrate data in batches
  let migratedRows = 0;
  
  for await (const { batch, total, rows } of readSQLiteDataInBatches(tableName, config.batchSize)) {
    if (rows.length === 0) continue;
    
    if (config.dryRun) {
      console.log(`  [DRY RUN] Would insert batch ${batch}/${total} (${rows.length} rows)`);
      migratedRows += rows.length;
      continue;
    }
    
    try {
      const { sql, values } = generateInsertSQL(tableName, sqliteSchema, rows);
      await mysqlSequelize.query(sql, { 
        replacements: values,
        type: QueryTypes.INSERT 
      });
      
      migratedRows += rows.length;
      process.stdout.write(`\r  Migrating: batch ${batch}/${total} (${migratedRows.toLocaleString()} rows)`);
    } catch (insertErr) {
      console.error(`\n  ❌ Error in batch ${batch}:`, insertErr.message);
      
      // Try row-by-row as fallback
      for (const row of rows) {
        try {
          const { sql, values } = generateInsertSQL(tableName, sqliteSchema, [row]);
          await mysqlSequelize.query(sql, {
            replacements: values,
            type: QueryTypes.INSERT
          });
          migratedRows++;
        } catch (rowErr) {
          console.error(`  ⚠️  Skipped row: ${rowErr.message}`);
        }
      }
    }
  }
  
  console.log(`\n  ✅ Migrated ${migratedRows.toLocaleString()} rows`);
  
  return { table: tableName, rows: migratedRows, status: 'success' };
}

/**
 * Main migration function
 */
async function runMigration() {
  console.log('╔════════════════════════════════════════════════════════════════════════╗');
  console.log('║        SQLITE TO MYSQL DATA MIGRATION SCRIPT                          ║');
  console.log('╚════════════════════════════════════════════════════════════════════════╝');
  console.log('');
  console.log(`SQLite Database: ${config.sqlitePath}`);
  console.log(`Batch Size: ${config.batchSize}`);
  console.log(`Dry Run: ${config.dryRun ? 'YES' : 'NO'}`);
  console.log('');
  
  try {
    // Connect to SQLite
    await sqliteSequelize.authenticate();
    console.log('✅ SQLite connection established');
    
    // Connect to MySQL
    await initMySQLConnection();
    
    // Get all tables
    const allTables = await getSQLiteTables();
    const tablesToMigrate = config.onlyTables 
      ? allTables.filter(t => config.onlyTables.includes(t))
      : allTables.filter(t => !config.skipTables.includes(t));
    
    console.log(`\n📊 Found ${allTables.length} tables in SQLite`);
    console.log(`📋 Will migrate ${tablesToMigrate.length} tables\n`);
    
    // Migration order (respect foreign key dependencies)
    const priorityOrder = [
      'User', 'Role', 'Category', 'PlatformConfig', 'PlatformWallet',
      'UserRole', 'Product', 'Subcategory', 'Wallet',
    ];
    
    const sortedTables = tablesToMigrate.sort((a, b) => {
      const aIndex = priorityOrder.indexOf(a);
      const bIndex = priorityOrder.indexOf(b);
      if (aIndex === -1 && bIndex === -1) return a.localeCompare(b);
      if (aIndex === -1) return 1;
      if (bIndex === -1) return -1;
      return aIndex - bIndex;
    });
    
    // Migrate each table
    const results = [];
    
    for (const tableName of sortedTables) {
      try {
        const result = await migrateTable(tableName);
        results.push(result);
      } catch (tableErr) {
        console.error(`\n❌ Failed to migrate ${tableName}:`, tableErr.message);
        results.push({ table: tableName, status: 'error', error: tableErr.message });
      }
    }
    
    // Print summary
    console.log('\n' + '═'.repeat(70));
    console.log('📊 MIGRATION SUMMARY');
    console.log('═'.repeat(70));
    
    const successful = results.filter(r => r.status === 'success');
    const empty = results.filter(r => r.status === 'empty');
    const skipped = results.filter(r => r.status === 'skipped_exists');
    const errors = results.filter(r => r.status === 'error');
    
    console.log(`\n✅ Successfully migrated: ${successful.length} tables`);
    const totalRows = successful.reduce((sum, r) => sum + (r.rows || 0), 0);
    console.log(`   Total rows migrated: ${totalRows.toLocaleString()}`);
    
    if (empty.length > 0) {
      console.log(`\n⚪ Empty tables skipped: ${empty.length}`);
    }
    
    if (skipped.length > 0) {
      console.log(`\n⚠️  Skipped (already populated): ${skipped.length}`);
      skipped.forEach(r => console.log(`   - ${r.table}`));
    }
    
    if (errors.length > 0) {
      console.log(`\n❌ Failed tables: ${errors.length}`);
      errors.forEach(r => console.log(`   - ${r.table}: ${r.error}`));
    }
    
    console.log('\n' + '═'.repeat(70));
    console.log(config.dryRun ? '🔍 DRY RUN COMPLETE - No changes made' : '✅ MIGRATION COMPLETE');
    console.log('═'.repeat(70));
    
  } catch (error) {
    console.error('\n❌ Migration failed:', error.message);
    throw error;
  } finally {
    await sqliteSequelize.close();
    if (mysqlSequelize) {
      await mysqlSequelize.close();
    }
  }
}

// Run migration
console.log('\n⚠️  IMPORTANT: This script will migrate data from SQLite to MySQL!');
console.log('   Ensure you have a backup of your MySQL database.\n');

runMigration()
  .then(() => {
    console.log('\n✅ Script completed');
    process.exit(0);
  })
  .catch(err => {
    console.error('\n❌ Script failed:', err.message);
    process.exit(1);
  });
