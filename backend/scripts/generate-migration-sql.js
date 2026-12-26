/**
 * Generate Migration SQL File
 * ===========================
 * This script reads all models and generates a complete SQL migration file
 * that can be executed directly on MySQL production database.
 * 
 * Usage:
 *   node scripts/generate-migration-sql.js
 * 
 * Output:
 *   backend/migrations/production_migration.sql
 */

const path = require('path');
const fs = require('fs');
const { Sequelize, DataTypes } = require('sequelize');

// Create a temporary sequelize instance for type inspection
const sequelize = new Sequelize({ dialect: 'mysql', logging: false });

// Models registry will be loaded after database initialization
let modelsRegistry = null;

async function loadModels() {
  // Initialize database connection first
  const { sequelize: dbSequelize } = require('../database/database');
  await dbSequelize.authenticate();

  // Now load models
  modelsRegistry = require('../database/models.registry');
  return modelsRegistry;
}

// Output file
const OUTPUT_FILE = path.join(__dirname, '..', 'migrations', 'production_migration_complete.sql');

/**
 * Convert Sequelize attribute to MySQL column definition
 */
function attributeToMySQL(columnName, attribute) {
  const parts = [];

  // Column name
  parts.push(`  \`${columnName}\``);

  // Type handling
  let typeStr = 'TEXT';
  if (attribute.type) {
    const sequelizeType = attribute.type.toString();

    // Parse Sequelize type
    if (sequelizeType.includes('INTEGER') || sequelizeType === 'INT') {
      typeStr = 'INT';
    } else if (sequelizeType.includes('BIGINT')) {
      typeStr = 'BIGINT';
    } else if (sequelizeType.includes('SMALLINT')) {
      typeStr = 'SMALLINT';
    } else if (sequelizeType.includes('TINYINT') || sequelizeType === 'BOOLEAN') {
      typeStr = 'TINYINT(1)';
    } else if (sequelizeType.includes('FLOAT')) {
      typeStr = 'FLOAT';
    } else if (sequelizeType.includes('DOUBLE') || sequelizeType.includes('REAL')) {
      typeStr = 'DOUBLE';
    } else if (sequelizeType.includes('DECIMAL')) {
      // Extract precision if available
      const match = sequelizeType.match(/DECIMAL\((\d+),(\d+)\)/i);
      if (match) {
        typeStr = `DECIMAL(${match[1]},${match[2]})`;
      } else {
        typeStr = 'DECIMAL(10,2)';
      }
    } else if (sequelizeType.includes('VARCHAR')) {
      // Extract length if available
      const match = sequelizeType.match(/VARCHAR\((\d+)\)/i);
      if (match) {
        typeStr = `VARCHAR(${match[1]})`;
      } else {
        typeStr = 'VARCHAR(255)';
      }
    } else if (sequelizeType.includes('CHAR')) {
      typeStr = 'CHAR(36)';
    } else if (sequelizeType.includes('ENUM')) {
      // Keep ENUM as-is
      typeStr = sequelizeType;
    } else if (sequelizeType === 'JSON' || sequelizeType === 'JSONB') {
      typeStr = 'JSON';
    } else if (sequelizeType.includes('DATE')) {
      typeStr = 'DATETIME';
    } else if (sequelizeType === 'DATEONLY') {
      typeStr = 'DATE';
    } else if (sequelizeType.includes('TEXT')) {
      typeStr = 'TEXT';
    } else if (sequelizeType.includes('BLOB')) {
      typeStr = 'BLOB';
    } else {
      typeStr = 'TEXT';
    }
  }

  parts.push(typeStr);

  // NULL/NOT NULL
  if (attribute.primaryKey && attribute.autoIncrement) {
    parts.push('NOT NULL AUTO_INCREMENT');
  } else if (attribute.allowNull === false) {
    parts.push('NOT NULL');
  } else {
    parts.push('NULL');
  }

  // DEFAULT value
  if (attribute.defaultValue !== undefined && attribute.defaultValue !== null) {
    let defaultVal = attribute.defaultValue;

    // Handle function defaults
    if (typeof defaultVal === 'function') {
      const fnStr = defaultVal.toString();
      if (fnStr.includes('NOW') || fnStr.includes('sequelize.fn')) {
        parts.push('DEFAULT CURRENT_TIMESTAMP');
      }
    } else if (typeof defaultVal === 'string') {
      // Escape single quotes
      const escaped = defaultVal.replace(/'/g, "''");
      parts.push(`DEFAULT '${escaped}'`);
    } else if (typeof defaultVal === 'boolean') {
      parts.push(`DEFAULT ${defaultVal ? 1 : 0}`);
    } else if (typeof defaultVal === 'number') {
      parts.push(`DEFAULT ${defaultVal}`);
    } else if (defaultVal instanceof Date) {
      parts.push('DEFAULT CURRENT_TIMESTAMP');
    }
  }

  // COMMENT
  if (attribute.comment) {
    const escaped = attribute.comment.replace(/'/g, "''");
    parts.push(`COMMENT '${escaped}'`);
  }

  return parts.join(' ');
}

/**
 * Generate CREATE TABLE statement for a model
 */
function generateCreateTable(modelName, model) {
  const tableName = model.tableName || modelName;
  const attributes = model.rawAttributes || {};

  const columns = [];
  const primaryKeys = [];
  const indexes = [];
  const foreignKeys = [];

  // Process each attribute
  for (const [colName, attr] of Object.entries(attributes)) {
    // Build column definition
    columns.push(attributeToMySQL(colName, attr));

    // Collect primary keys
    if (attr.primaryKey) {
      primaryKeys.push(colName);
    }

    // Handle foreign keys
    if (attr.references) {
      const refTable = attr.references.model || attr.references.tableName;
      const refColumn = attr.references.key || 'id';
      const onDelete = attr.onDelete || 'SET NULL';
      const onUpdate = attr.onUpdate || 'CASCADE';

      foreignKeys.push(
        `  CONSTRAINT \`fk_${tableName}_${colName}\` FOREIGN KEY (\`${colName}\`) ` +
        `REFERENCES \`${refTable}\` (\`${refColumn}\`) ON DELETE ${onDelete} ON UPDATE ${onUpdate}`
      );
    }
  }

  // Add PRIMARY KEY constraint if not auto-increment single key
  if (primaryKeys.length > 0) {
    columns.push(`  PRIMARY KEY (\`${primaryKeys.join('`, `')}\`)`);
  }

  // Combine all parts
  const allParts = [...columns, ...foreignKeys];

  let sql = `-- Table: ${tableName}\n`;
  sql += `DROP TABLE IF EXISTS \`${tableName}\`;\n`;
  sql += `CREATE TABLE \`${tableName}\` (\n`;
  sql += allParts.join(',\n');
  sql += `\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='${modelName} model table';\n`;

  return sql;
}

/**
 * Generate ALTER TABLE statements to add missing columns
 */
function generateAlterTable(tableName, existingColumns, model) {
  const statements = [];
  const attributes = model.rawAttributes || {};

  for (const [colName, attr] of Object.entries(attributes)) {
    const colExists = existingColumns.some(
      c => c.toLowerCase() === colName.toLowerCase()
    );

    if (!colExists) {
      const colDef = attributeToMySQL(colName, attr);
      statements.push(
        `ALTER TABLE \`${tableName}\` ADD COLUMN ${colDef};`
      );
    }
  }

  return statements;
}

/**
 * Main function to generate the migration SQL file
 */
async function generateMigrationSQL() {
  console.log('🔧 Generating Production Migration SQL File...\n');

  // Load models first
  await loadModels();

  // Get all models - filter out non-model exports
  const modelNames = Object.keys(modelsRegistry).filter(key => {
    const item = modelsRegistry[key];
    // Check if it's a Sequelize model (Model class or object with rawAttributes)
    return item &&
      item.tableName &&
      item.rawAttributes &&
      !['sequelize', 'Sequelize', 'Op', 'PackageBenefit', 'PlanBenefit'].includes(key);
  });

  console.log(`📋 Found ${modelNames.length} models to process\n`);

  // Start building the SQL file
  let sqlContent = '';

  // Header
  sqlContent += `-- ============================================================\n`;
  sqlContent += `-- Comrades360 Production Database Migration\n`;
  sqlContent += `-- Generated: ${new Date().toISOString()}\n`;
  sqlContent += `-- Total Tables: ${modelNames.length}\n`;
  sqlContent += `-- ============================================================\n\n`;
  sqlContent += `-- IMPORTANT: Backup your database before running this migration!\n`;
  sqlContent += `-- mysqldump -u [user] -p [database] > backup_$(date +%Y%m%d_%H%M%S).sql\n\n`;
  sqlContent += `SET NAMES utf8mb4;\n`;
  sqlContent += `SET FOREIGN_KEY_CHECKS = 0;\n\n`;

  // Process each model
  const processed = [];
  const errors = [];

  // Define processing order for foreign key dependencies
  const processingOrder = [
    // Core tables first (no foreign keys)
    'User', 'Role', 'Category', 'PlatformConfig', 'PlatformWallet',
    // Then tables with FKs to core tables
    'UserRole', 'Product', 'Subcategory', 'Wallet', 'Notification',
    'PasswordReset', 'LoginHistory', 'Otp', 'BlockedIP', 'VerifiedContact',
    'SocialMediaAccount', 'Wishlist',
    // Orders and related
    'Order', 'OrderItem', 'Cart', 'CartItem', 'Payment', 'Transaction',
    'HandoverCode', 'DeliveryTask', 'DeliveryMessage',
    // Products extended
    'ProductVariant', 'ProductView', 'ProductReview', 'ProductInquiry',
    'ProductInquiryReply', 'StockReservation', 'StockAuditLog', 'Batch',
    'ReturnRequest', 'ProductDeletionRequest',
    // FastFood
    'FastFood', 'FastFoodWorker', 'FastFoodReview', 'FastFoodPickupPoint',
    // Services
    'Service', 'ServiceImage',
    // Marketing
    'HeroPromotion', 'PromoCode', 'Campaign', 'Referral', 'ReferralTracking',
    'MarketingAnalytics', 'Commission',
    // Delivery
    'DeliveryAgentProfile', 'Warehouse', 'PickupStation', 'WarehouseStock',
    'DeliveryCharge', 'KnownLocation',
    // Finance
    'PaymentMethod', 'Refund', 'PaymentRetryQueue', 'PaymentReconciliation',
    'PaymentDispute',
    // Platform
    'PlatformTransaction', 'JobOpening', 'SiteVisit', 'AdminAuditLog',
    'RoleApplication',
    // Support
    'ContactMessage', 'ContactReply', 'SupportMessage',
    // Blog
    'BlogPost', 'BlogComment', 'BlogLike', 'BlogRating',
    // CMS
    'AboutPage', 'TeamMember', 'ContactPage',
    // Subscriptions
    'Plan', 'Feature', 'BenefitPackage', 'Benefit', 'Subscription',
    'SubscriptionUsage', 'MealSchedule', 'MealOccurrence',
    'SubscriptionInvoice', 'SubscriptionEvent',
    // Vouchers
    'VoucherPackage', 'Voucher', 'VoucherRedemption',
    // System
    'DeletedProduct',
  ];

  // Sort models by processing order
  const sortedModels = modelNames.sort((a, b) => {
    const aIndex = processingOrder.indexOf(a);
    const bIndex = processingOrder.indexOf(b);
    if (aIndex === -1 && bIndex === -1) return 0;
    if (aIndex === -1) return 1;
    if (bIndex === -1) return -1;
    return aIndex - bIndex;
  });

  for (const modelName of sortedModels) {
    const model = modelsRegistry[modelName];
    if (!model || !model.tableName) {
      console.log(`  ⚠️  Skipping ${modelName} - no table definition`);
      continue;
    }

    try {
      console.log(`  📝 Processing: ${modelName} (${model.tableName})`);
      sqlContent += `\n-- --------------------------------------------------------\n`;
      sqlContent += `-- Model: ${modelName}\n`;
      sqlContent += `-- --------------------------------------------------------\n`;
      sqlContent += generateCreateTable(modelName, model);
      sqlContent += '\n';
      processed.push(modelName);
    } catch (err) {
      console.error(`  ❌ Error processing ${modelName}:`, err.message);
      errors.push({ model: modelName, error: err.message });
    }
  }

  // Footer
  sqlContent += `\n-- --------------------------------------------------------\n`;
  sqlContent += `-- End of Migration\n`;
  sqlContent += `-- --------------------------------------------------------\n\n`;
  sqlContent += `SET FOREIGN_KEY_CHECKS = 1;\n`;
  sqlContent += `-- Migration completed successfully!\n`;

  // Write to file
  console.log(`\n💾 Writing to: ${OUTPUT_FILE}`);
  fs.writeFileSync(OUTPUT_FILE, sqlContent, 'utf8');

  // Summary
  console.log('\n' + '='.repeat(60));
  console.log('📊 GENERATION SUMMARY');
  console.log('='.repeat(60));
  console.log(`✅ Tables processed: ${processed.length}`);
  console.log(`❌ Errors: ${errors.length}`);
  console.log(`📄 Output file: ${OUTPUT_FILE}`);

  if (errors.length > 0) {
    console.log('\n❌ Errors:');
    errors.forEach(e => console.log(`  - ${e.model}: ${e.error}`));
  }

  console.log('\n✅ Migration SQL file generated successfully!');
  console.log('\n📖 To apply this migration:');
  console.log('   mysql -u [user] -p [database] < migrations/production_migration_complete.sql');
  console.log('');
}

// Run the generator
generateMigrationSQL().catch(err => {
  console.error('❌ Generation failed:', err);
  process.exit(1);
});
