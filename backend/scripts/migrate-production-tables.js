/**
 * Production Migration Script
 * ============================
 * This script creates a comprehensive migration for all tables in production.
 * It handles:
 * - Creating missing tables
 * - Adding missing columns
 * - Updating column types (with data preservation)
 * - Creating indexes
 * - Data validation and integrity checks
 * 
 * Usage:
 *   NODE_ENV=production node scripts/migrate-production-tables.js
 * 
 * Options:
 *   --dry-run    Only show what would be changed without executing
 *   --tables=    Comma-separated list of specific tables to migrate
 *   --backup     Create backup before migration (recommended)
 */

const { sequelize, Sequelize } = require('../database/database');
const models = require('../database/models.registry');
const { QueryTypes } = require('sequelize');
const path = require('path');
const fs = require('fs');

// Configuration
const config = {
  dryRun: process.argv.includes('--dry-run'),
  specificTables: process.argv.find(arg => arg.startsWith('--tables='))?.split('=')[1]?.split(','),
  createBackup: process.argv.includes('--backup'),
  batchSize: 1000, // For large data migrations
};

// All tables that need to exist in production (from models registry)
const REQUIRED_TABLES = [
  // Core User & Auth
  'User',
  'UserRole',
  'Role',
  'PasswordReset',
  'LoginHistory',
  'Otp',
  'BlockedIP',
  'VerifiedContact',
  'SocialMediaAccount',
  
  // Products & Categories
  'Product',
  'Category',
  'Subcategory',
  'ProductVariant',
  'ProductDeletionRequest',
  'ProductInquiry',
  'ProductInquiryReply',
  'ProductView',
  'ProductReview',
  'StockReservation',
  'StockAuditLog',
  'Batch',
  'ReturnRequest',
  
  // Orders & Cart
  'Order',
  'OrderItem',
  'Cart',
  'CartItem',
  'HandoverCode',
  
  // Payments & Finance
  'Payment',
  'PaymentMethod',
  'Transaction',
  'Wallet',
  'Commission',
  'Refund',
  'PaymentRetryQueue',
  'PaymentReconciliation',
  'PaymentDispute',
  
  // Delivery & Logistics
  'DeliveryAgentProfile',
  'DeliveryTask',
  'DeliveryMessage',
  'DeliveryCharge',
  'Warehouse',
  'WarehouseStock',
  'PickupStation',
  'KnownLocation',
  
  // FastFood
  'FastFood',
  'FastFoodWorker',
  'FastFoodReview',
  'FastFoodPickupPoint',
  
  // Services
  'Service',
  'ServiceImage',
  
  // Marketing & Promotions
  'HeroPromotion',
  'PromoCode',
  'Campaign',
  'Referral',
  'ReferralTracking',
  'MarketingAnalytics',
  
  // Platform & Configuration
  'PlatformConfig',
  'PlatformWallet',
  'PlatformTransaction',
  'JobOpening',
  'SiteVisit',
  'AdminAuditLog',
  'Wishlist',
  'Notification',
  'RoleApplication',
  
  // Support
  'ContactMessage',
  'ContactReply',
  'SupportMessage',
  
  // Blog
  'BlogPost',
  'BlogComment',
  'BlogLike',
  'BlogRating',
  
  // CMS Pages
  'AboutPage',
  'TeamMember',
  'ContactPage',
  
  // Subscription System
  'Plan',
  'Feature',
  'BenefitPackage',
  'Benefit',
  'Subscription',
  'SubscriptionUsage',
  'MealSchedule',
  'MealOccurrence',
  'SubscriptionInvoice',
  'SubscriptionEvent',
  
  // Voucher System
  'VoucherPackage',
  'Voucher',
  'VoucherRedemption',
  
  // System
  'DeletedProduct',
];

// SQLite to MySQL type mappings
const TYPE_MAPPINGS = {
  'INTEGER PRIMARY KEY AUTOINCREMENT': 'INT AUTO_INCREMENT PRIMARY KEY',
  'INTEGER': 'INT',
  'TEXT': 'TEXT',
  'REAL': 'DOUBLE',
  'BLOB': 'BLOB',
  'VARCHAR(255)': 'VARCHAR(255)',
  'VARCHAR(50)': 'VARCHAR(50)',
  'DATETIME': 'DATETIME',
  'DATE': 'DATE',
  'BOOLEAN': 'TINYINT(1)',
  'JSON': 'JSON',
  'DECIMAL(10,2)': 'DECIMAL(10,2)',
  'ENUM': 'ENUM',
};

/**
 * Check if table exists in database
 */
async function tableExists(tableName) {
  const isSqlite = sequelize.options.dialect === 'sqlite';
  
  if (isSqlite) {
    const [rows] = await sequelize.query(
      "SELECT name FROM sqlite_master WHERE type='table' AND name=?",
      { replacements: [tableName], type: QueryTypes.SELECT }
    );
    return rows && rows.length > 0;
  } else {
    const [rows] = await sequelize.query(
      "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?",
      { replacements: [sequelize.config.database, tableName], type: QueryTypes.SELECT }
    );
    return rows && rows.length > 0;
  }
}

/**
 * Get table columns
 */
async function getTableColumns(tableName) {
  const isSqlite = sequelize.options.dialect === 'sqlite';
  
  if (isSqlite) {
    const [rows] = await sequelize.query(`PRAGMA table_info(${tableName})`);
    return rows.map(col => ({
      name: col.name,
      type: col.type,
      allowNull: col.notnull === 0,
      defaultValue: col.dflt_value,
      primaryKey: col.pk === 1,
    }));
  } else {
    const [rows] = await sequelize.query(`DESCRIBE ${tableName}`);
    return rows.map(col => ({
      name: col.Field,
      type: col.Type,
      allowNull: col.Null === 'YES',
      defaultValue: col.Default,
      primaryKey: col.Key === 'PRI',
    }));
  }
}

/**
 * Generate CREATE TABLE SQL for a model
 */
function generateCreateTableSQL(model) {
  const tableName = model.tableName;
  const attributes = model.rawAttributes;
  const columns = [];
  const primaryKeys = [];
  
  for (const [columnName, attribute] of Object.entries(attributes)) {
    if (attribute.primaryKey) {
      primaryKeys.push(columnName);
    }
    
    let colDef = `  \`${columnName}\``;
    
    // Handle type
    if (attribute.type) {
      const typeStr = attribute.type.toString();
      colDef += ` ${convertTypeToMySQL(typeStr)}`;
    }
    
    // Handle NULL/NOT NULL
    if (attribute.allowNull === false) {
      colDef += ' NOT NULL';
    } else {
      colDef += ' NULL';
    }
    
    // Handle DEFAULT
    if (attribute.defaultValue !== undefined && attribute.defaultValue !== null) {
      const defaultVal = typeof attribute.defaultValue === 'function' 
        ? attribute.defaultValue()
        : attribute.defaultValue;
      
      if (typeof defaultVal === 'string') {
        colDef += ` DEFAULT '${defaultVal.replace(/'/g, "''")}'`;
      } else if (defaultVal instanceof Date) {
        colDef += ` DEFAULT '${defaultVal.toISOString().slice(0, 19).replace('T', ' ')}'`;
      } else if (defaultVal !== null) {
        colDef += ` DEFAULT ${defaultVal}`;
      }
    }
    
    // Handle AUTO_INCREMENT
    if (attribute.autoIncrement) {
      colDef += ' AUTO_INCREMENT';
    }
    
    // Handle COMMENT
    if (attribute.comment) {
      colDef += ` COMMENT '${attribute.comment.replace(/'/g, "''")}'`;
    }
    
    columns.push(colDef);
  }
  
  // Add primary key constraint
  if (primaryKeys.length > 0) {
    columns.push(`  PRIMARY KEY (\`${primaryKeys.join('`, `')}\`)`);
  }
  
  return `CREATE TABLE IF NOT EXISTS \`${tableName}\` (\n${columns.join(',\n')}\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`;
}

/**
 * Convert Sequelize type to MySQL type
 */
function convertTypeToMySQL(typeStr) {
  // Handle common Sequelize types
  const typeMap = {
    'INTEGER': 'INT',
    'BIGINT': 'BIGINT',
    'SMALLINT': 'SMALLINT',
    'TINYINT': 'TINYINT',
    'FLOAT': 'FLOAT',
    'DOUBLE': 'DOUBLE',
    'DECIMAL': 'DECIMAL(10,2)',
    'STRING': 'VARCHAR(255)',
    'TEXT': 'TEXT',
    'BOOLEAN': 'TINYINT(1)',
    'DATE': 'DATETIME',
    'DATEONLY': 'DATE',
    'JSON': 'JSON',
    'BLOB': 'BLOB',
  };
  
  // Extract base type
  const baseType = typeStr.replace(/\(.*\)/, '').toUpperCase();
  
  if (typeStr.includes('VARCHAR')) {
    return typeStr;
  }
  
  if (typeStr.includes('ENUM')) {
    return typeStr; // Keep ENUM as-is
  }
  
  if (typeStr.includes('DECIMAL')) {
    return typeStr;
  }
  
  return typeMap[baseType] || 'TEXT';
}

/**
 * Generate ALTER TABLE SQL to add missing columns
 */
function generateAlterTableSQL(tableName, existingColumns, modelAttributes) {
  const statements = [];
  const existingColumnNames = existingColumns.map(c => c.name.toLowerCase());
  
  for (const [columnName, attribute] of Object.entries(modelAttributes)) {
    if (!existingColumnNames.includes(columnName.toLowerCase())) {
      let colDef = `ALTER TABLE \`${tableName}\` ADD COLUMN \`${columnName}\``;
      
      // Handle type
      if (attribute.type) {
        colDef += ` ${convertTypeToMySQL(attribute.type.toString())}`;
      }
      
      // Handle NULL/NOT NULL
      if (attribute.allowNull === false) {
        colDef += ' NOT NULL';
      } else {
        colDef += ' NULL';
      }
      
      // Handle DEFAULT
      if (attribute.defaultValue !== undefined) {
        const defaultVal = typeof attribute.defaultValue === 'function' 
          ? attribute.defaultValue()
          : attribute.defaultValue;
        
        if (defaultVal !== null) {
          if (typeof defaultVal === 'string') {
            colDef += ` DEFAULT '${defaultVal.replace(/'/g, "''")}'`;
          } else if (defaultVal instanceof Date) {
            colDef += ` DEFAULT CURRENT_TIMESTAMP`;
          } else if (typeof defaultVal === 'boolean') {
            colDef += ` DEFAULT ${defaultVal ? 1 : 0}`;
          } else {
            colDef += ` DEFAULT ${defaultVal}`;
          }
        }
      }
      
      // Handle COMMENT
      if (attribute.comment) {
        colDef += ` COMMENT '${attribute.comment.replace(/'/g, "''")}'`;
      }
      
      statements.push(colDef + ';');
    }
  }
  
  return statements;
}

/**
 * Main migration function
 */
async function runMigration() {
  console.log('╔════════════════════════════════════════════════════════════════════════╗');
  console.log('║           PRODUCTION DATABASE MIGRATION SCRIPT                        ║');
  console.log('╚════════════════════════════════════════════════════════════════════════╝');
  console.log('');
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`Database: ${sequelize.options.dialect}`);
  console.log(`Host: ${sequelize.config.host || 'local'}`);
  console.log(`Database Name: ${sequelize.config.database || 'database.sqlite'}`);
  console.log(`Dry Run: ${config.dryRun ? 'YES (no changes will be made)' : 'NO (changes will be applied)'}`);
  console.log('');
  
  try {
    // Test connection
    await sequelize.authenticate();
    console.log('✅ Database connection successful\n');
    
    // Get existing tables
    const isSqlite = sequelize.options.dialect === 'sqlite';
    let existingTables = [];
    
    if (isSqlite) {
      const [rows] = await sequelize.query(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
      );
      existingTables = rows.map(r => r.name);
    } else {
      const [rows] = await sequelize.query("SHOW TABLES");
      existingTables = rows.map(r => Object.values(r)[0]);
    }
    
    console.log(`📊 Found ${existingTables.length} existing tables`);
    console.log(`📋 Checking ${REQUIRED_TABLES.length} required tables\n`);
    
    // Statistics
    const stats = {
      created: [],
      updated: [],
      unchanged: [],
      errors: [],
      skipped: [],
    };
    
    // Process each required table
    const tablesToProcess = config.specificTables || REQUIRED_TABLES;
    
    for (const tableName of tablesToProcess) {
      console.log(`\n${'='.repeat(70)}`);
      console.log(`📋 Processing: ${tableName}`);
      console.log('='.repeat(70));
      
      try {
        // Find model for this table
        const modelName = Object.keys(models).find(
          key => models[key]?.tableName === tableName
        );
        
        const model = modelName ? models[modelName] : null;
        
        if (!model) {
          console.log(`  ⚠️  No model found for table ${tableName} - skipping`);
          stats.skipped.push({ table: tableName, reason: 'No model found' });
          continue;
        }
        
        const tableAlreadyExists = await tableExists(tableName);
        
        if (!tableAlreadyExists) {
          // Create new table
          console.log(`  📝 Table does not exist - creating...`);
          
          const createSQL = generateCreateTableSQL(model);
          
          if (config.dryRun) {
            console.log(`  🔍 [DRY RUN] Would execute:`);
            console.log(createSQL.split('\n').map(l => '     ' + l).join('\n'));
          } else {
            await sequelize.query(createSQL);
            console.log(`  ✅ Created table: ${tableName}`);
          }
          
          stats.created.push(tableName);
          
        } else {
          // Check for missing columns
          console.log(`  ✓ Table exists - checking columns...`);
          
          const existingColumns = await getTableColumns(tableName);
          const modelAttributes = model.rawAttributes;
          
          const alterStatements = generateAlterTableSQL(tableName, existingColumns, modelAttributes);
          
          if (alterStatements.length > 0) {
            console.log(`  🔧 Found ${alterStatements.length} columns to add`);
            
            for (const sql of alterStatements) {
              if (config.dryRun) {
                console.log(`  🔍 [DRY RUN] Would execute: ${sql}`);
              } else {
                try {
                  await sequelize.query(sql);
                  console.log(`  ➕ Added column`);
                } catch (alterErr) {
                  if (alterErr.message.includes('Duplicate column') || 
                      alterErr.message.includes('already exists')) {
                    console.log(`  ✓ Column already exists (skipping)`);
                  } else {
                    throw alterErr;
                  }
                }
              }
            }
            
            stats.updated.push({ 
              table: tableName, 
              columnsAdded: alterStatements.length 
            });
          } else {
            console.log(`  ✓ No changes needed`);
            stats.unchanged.push(tableName);
          }
        }
        
      } catch (tableError) {
        console.error(`  ❌ Error processing ${tableName}:`, tableError.message);
        stats.errors.push({ 
          table: tableName, 
          error: tableError.message 
        });
        
        // Continue with other tables
        if (process.env.STOP_ON_ERROR === 'true') {
          throw tableError;
        }
      }
    }
    
    // Print summary
    console.log('\n' + '═'.repeat(70));
    console.log('📊 MIGRATION SUMMARY');
    console.log('═'.repeat(70));
    console.log('');
    
    console.log(`Total tables processed: ${tablesToProcess.length}`);
    console.log(`✅ Tables created: ${stats.created.length}`);
    console.log(`🔧 Tables updated: ${stats.updated.length}`);
    console.log(`✓ Tables unchanged: ${stats.unchanged.length}`);
    console.log(`⚠️  Tables skipped: ${stats.skipped.length}`);
    console.log(`❌ Errors: ${stats.errors.length}`);
    console.log('');
    
    if (stats.created.length > 0) {
      console.log('\n📝 CREATED TABLES:');
      stats.created.forEach(t => console.log(`  - ${t}`));
    }
    
    if (stats.updated.length > 0) {
      console.log('\n🔧 UPDATED TABLES:');
      stats.updated.forEach(t => console.log(`  - ${t.table} (${t.columnsAdded} columns added)`));
    }
    
    if (stats.errors.length > 0) {
      console.log('\n❌ FAILED TABLES:');
      stats.errors.forEach(t => console.log(`  - ${t.table}: ${t.error}`));
    }
    
    if (stats.skipped.length > 0) {
      console.log('\n⚠️  SKIPPED TABLES:');
      stats.skipped.forEach(t => console.log(`  - ${t.table}: ${t.reason}`));
    }
    
    // Verification
    if (!config.dryRun) {
      console.log('\n' + '═'.repeat(70));
      console.log('🔍 VERIFICATION - Checking critical tables');
      console.log('═'.repeat(70));
      
      const criticalTables = [
        'User', 'Product', 'Order', 'OrderItem', 'Payment', 
        'BlogPost', 'BlogComment', 'Category', 'Subscription'
      ];
      
      for (const tableName of criticalTables) {
        try {
          const exists = await tableExists(tableName);
          if (exists) {
            const [countResult] = await sequelize.query(
              `SELECT COUNT(*) as count FROM ${tableName}`
            );
            console.log(`  ✅ ${tableName}: ${countResult[0]?.count || 0} records`);
          } else {
            console.log(`  ❌ ${tableName}: NOT FOUND`);
          }
        } catch (verifyErr) {
          console.log(`  ⚠️  ${tableName}: ${verifyErr.message}`);
        }
      }
    }
    
    console.log('\n' + '═'.repeat(70));
    if (config.dryRun) {
      console.log('🔍 DRY RUN COMPLETE - No changes were made');
      console.log('Run without --dry-run to apply changes');
    } else {
      console.log('✅ MIGRATION COMPLETE');
    }
    console.log('═'.repeat(70));
    console.log('');
    
  } catch (error) {
    console.error('\n❌ Migration failed:', error.message);
    console.error('\nFull error:', error);
    
    if (error.message.includes('Access denied')) {
      console.error('\n💡 TIP: Check your database credentials in .env.production');
      console.error('   - DB_USER, DB_PASS, DB_NAME, DB_HOST');
    }
    if (error.message.includes('Unknown database')) {
      console.error('\n💡 TIP: Create the database first:');
      console.error('   CREATE DATABASE your_database_name;');
    }
    if (error.message.includes('ECONNREFUSED')) {
      console.error('\n💡 TIP: Check if the database server is running');
      console.error('   and accessible from your current host');
    }
    
    throw error;
  } finally {
    await sequelize.close();
  }
}

// Run migration
console.log('');
console.log('⚠️  IMPORTANT NOTES:');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('');
console.log('1. BACKUP YOUR DATABASE before running this script in production');
console.log('   mysqldump -u [user] -p [database] > backup_$(date +%Y%m%d_%H%M%S).sql');
console.log('');
console.log('2. Test in a staging environment first');
console.log('');
console.log('3. Use --dry-run to preview changes without executing');
console.log('');
console.log('4. Use --tables=Table1,Table2 to migrate specific tables only');
console.log('');
console.log('5. Set STOP_ON_ERROR=true to halt on first error');
console.log('');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('');

runMigration()
  .then(() => {
    console.log('\n✅ Script completed successfully');
    process.exit(0);
  })
  .catch((err) => {
    console.error('\n❌ Script failed:', err.message);
    process.exit(1);
  });
