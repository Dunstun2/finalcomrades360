const { Sequelize } = require('sequelize');
const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

// Load environment variables with robust path detection
const envPaths = [
  path.resolve(__dirname, '..', '..', '.env'),
  path.resolve(__dirname, '..', '.env'),
  path.resolve(__dirname, '.env')
];

// Load primary .env (always required)
envPaths.forEach(envPath => {
  if (fs.existsSync(envPath)) {
    // Use override: true to ensure local .env wins over OS environment variables
    dotenv.config({ path: envPath, override: true });
  }
});

// Now determine environment after loading .env
const env = process.env.NODE_ENV === 'production' ? 'production' : 'development';

// Force process.env.NODE_ENV to be consistent with our detection
process.env.NODE_ENV = env;

// OPTIONALLY load .env.production if it exists (for environment-specific overrides)
// This is optional - if not present, .env is sufficient
if (env === 'production') {
  const prodEnvPaths = [
    path.resolve(__dirname, '..', '..', '.env.production'),
    path.resolve(__dirname, '..', '.env.production'),
    path.resolve(__dirname, '.env.production')
  ];
  let prodEnvFound = false;
  prodEnvPaths.forEach(envPath => {
    if (fs.existsSync(envPath)) {
      dotenv.config({ path: envPath, override: true });
      prodEnvFound = true;
    }
  });
  if (!prodEnvFound) {
    console.log(`[Database] Using .env (no .env.production found - this is OK)`);
  }
}

console.log(`[Database] Final Operating Mode: ${env}`);

// Database configuration
const config = {
  development: {
    dialect: 'sqlite',
    storage: process.env.DB_STORAGE || path.join(__dirname, '..', 'database.sqlite'),
    logging: process.env.SEQUELIZE_LOGGING === 'true' ? console.log : false,
    dialectOptions: {
      mode: 2 | 4 // OPEN_READWRITE | OPEN_CREATE
    },
    define: {
      timestamps: true,
      underscored: false,
      freezeTableName: true,
    },
    pool: {
      max: 10,
      min: 2,
      acquire: 60000,
      idle: 10000,
    },
  },
  test: {
    dialect: 'sqlite',
    storage: ':memory:',
    logging: false,
  },
  production: {
    username: process.env.DB_USER,
    password: process.env.DB_PASS,
    database: process.env.DB_NAME,
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 3306,
    dialect: 'mysql', // Explicitly force mysql for production config
    logging: process.env.SEQUELIZE_LOGGING === 'true' ? console.log : false,
    pool: {
      max: 8, // Reduced from 25 to fit shared hosting 'max_user_connections' limits
      min: 0,
      acquire: 60000,
      idle: 10000,
    },
    dialectOptions: process.env.DB_SSL === 'true' ? {
      ssl: {
        require: true,
        rejectUnauthorized: false,
      },
    } : {},
  },
};

const dbConfig = config[env];
if (dbConfig.dialect === 'sqlite') {
  console.log(`[Database] SQLite Storage Path: ${dbConfig.storage}`);
}

// Initialize Sequelize
const sequelize = new Sequelize(dbConfig.database, dbConfig.username, dbConfig.password, {
  ...dbConfig,
  benchmark: env === 'development',
  retry: {
    max: 3,
    timeout: 90000,
  },
});

// Enable WAL mode (Only for SQLite)
sequelize.afterConnect(async (connection) => {
  if (dbConfig.dialect !== 'sqlite') return;

  try {
    if (connection.run) {
      connection.run('PRAGMA journal_mode=WAL;');
      connection.run('PRAGMA synchronous=NORMAL;');
      connection.run('PRAGMA temp_store=MEMORY;');
      connection.run('PRAGMA cache_size=-64000;');
      connection.run('PRAGMA mmap_size=268435456;');
    } else if (connection.execute) {
      await connection.execute('PRAGMA journal_mode=WAL;');
      await connection.execute('PRAGMA synchronous=NORMAL;');
      await connection.execute('PRAGMA temp_store=MEMORY;');
      await connection.execute('PRAGMA cache_size=-64000;');
      await connection.execute('PRAGMA mmap_size=268435456;');
    }
    console.log('✅ SQLite WAL Mode Enabled');
  } catch (err) {
    console.warn('⚠️ Could not enable WAL mode:', err.message);
  }
});

// Comprehensive schema specification for HeroPromotions table
const HERO_PROMOTION_COLUMNS = [
  { name: 'sellerId', sql: 'INT NULL' },
  { name: 'productIds', sql: 'TEXT NULL' },
  { name: 'fastFoodIds', sql: 'TEXT NULL' },
  { name: 'promoType', sql: "VARCHAR(50) NOT NULL DEFAULT 'product'" },
  { name: 'bannerLocation', sql: "TEXT NULL" },
  { name: 'fallbackLocation', sql: 'TEXT NULL' },
  { name: 'status', sql: "VARCHAR(50) NOT NULL DEFAULT 'pending_payment'" },
  { name: 'paymentStatus', sql: "VARCHAR(50) NOT NULL DEFAULT 'unpaid'" },
  { name: 'amount', sql: 'DECIMAL(10,2) NOT NULL DEFAULT 0.00' },
  { name: 'durationDays', sql: 'INT NOT NULL DEFAULT 7' },
  { name: 'slotsCount', sql: 'INT NOT NULL DEFAULT 1' },
  { name: 'startAt', sql: 'DATETIME NULL' },
  { name: 'endAt', sql: 'DATETIME NULL' },
  { name: 'approvedBy', sql: 'INT NULL' },
  { name: 'notes', sql: 'TEXT NULL' },
  { name: 'paymentProofUrl', sql: 'TEXT NULL' },
  { name: 'title', sql: 'VARCHAR(255) NULL' },
  { name: 'subtitle', sql: 'TEXT NULL' },
  { name: 'customImageUrl', sql: 'TEXT NULL' },
  { name: 'targetUrl', sql: 'TEXT NULL' },
  { name: 'ctaText', sql: 'VARCHAR(255) NULL' },
  { name: 'eyebrow', sql: 'VARCHAR(255) NULL' },
  { name: 'isSystem', sql: 'TINYINT(1) DEFAULT 0' },
  { name: 'isDefault', sql: 'TINYINT(1) DEFAULT 0' },
  { name: 'priority', sql: 'INT DEFAULT 0' },
  { name: 'trustPoints', sql: 'TEXT NULL' },
  { name: 'videoUrl', sql: 'TEXT NULL' },
  { name: 'videoType', sql: "VARCHAR(50) DEFAULT 'background'" },
  { name: 'videoAutoplay', sql: 'TINYINT(1) DEFAULT 1' },
  { name: 'videoLoop', sql: 'TINYINT(1) DEFAULT 1' },
  { name: 'videoMuted', sql: 'TINYINT(1) DEFAULT 1' },
  { name: 'mediaMode', sql: "VARCHAR(50) DEFAULT 'image'" },
  { name: 'scheduleType', sql: "VARCHAR(50) DEFAULT 'continuous'" },
  { name: 'recurringDays', sql: 'TEXT NULL' },
  { name: 'specificDates', sql: 'TEXT NULL' },
  { name: 'timeSlotStart', sql: 'VARCHAR(50) NULL' },
  { name: 'timeSlotEnd', sql: 'VARCHAR(50) NULL' },
  { name: 'timezone', sql: "VARCHAR(100) DEFAULT 'Africa/Nairobi'" },
  { name: 'dateTimeMode', sql: "VARCHAR(50) DEFAULT 'same'" },
  { name: 'dateSpecificTimes', sql: 'TEXT NULL' },
  { name: 'impressions', sql: 'INT NOT NULL DEFAULT 0' },
  { name: 'clicks', sql: 'INT NOT NULL DEFAULT 0' }
];

const ensureHeroPromotionsSchema = async (sequelizeInstance = sequelize) => {
  try {
    const isSqlite = sequelizeInstance.options.dialect === 'sqlite';
    let tableNames = [];
    if (isSqlite) {
      const [rows] = await sequelizeInstance.query("SELECT name FROM sqlite_master WHERE type='table';");
      tableNames = rows.map(r => r.name);
    } else {
      const [rows] = await sequelizeInstance.query("SHOW TABLES;");
      tableNames = rows.map(r => Object.values(r)[0]);
    }

    const actualTable = tableNames.find(t => t.toLowerCase() === 'heropromotions');
    if (!actualTable) {
      console.warn('⚠️ HeroPromotions table not found in database yet.');
      return { ok: false, error: 'HeroPromotions table not found' };
    }

    let existingCols = new Set();
    if (isSqlite) {
      const [cols] = await sequelizeInstance.query(`PRAGMA table_info(\`${actualTable}\`);`);
      existingCols = new Set(cols.map(c => c.name.toLowerCase()));
    } else {
      const [cols] = await sequelizeInstance.query(`DESCRIBE \`${actualTable}\`;`);
      existingCols = new Set(cols.map(c => c.Field.toLowerCase()));
    }

    const added = [];
    for (const col of HERO_PROMOTION_COLUMNS) {
      if (!existingCols.has(col.name.toLowerCase())) {
        try {
          await sequelizeInstance.query(`ALTER TABLE \`${actualTable}\` ADD COLUMN \`${col.name}\` ${col.sql};`);
          console.log(`✅ [Self-Healing] Added missing column '${col.name}' to '${actualTable}' table.`);
          added.push(col.name);
        } catch (addErr) {
          if (!addErr.message?.includes('duplicate column') && !addErr.message?.includes('already exists')) {
            console.warn(`⚠️ [Self-Healing] Failed to add column '${col.name}':`, addErr.message);
          }
        }
      }
    }
    return { ok: true, table: actualTable, addedCount: added.length, added };
  } catch (err) {
    console.warn('⚠️ [Self-Healing] ensureHeroPromotionsSchema error:', err.message);
    return { ok: false, error: err.message };
  }
};

const ensureCartSchema = async (sequelizeInstance = sequelize) => {
  try {
    const { Cart } = require('./models.registry');
    await Cart.sync({ force: false, alter: false });

    const queryInterface = sequelizeInstance.getQueryInterface();
    let tableName = 'Cart';
    let columns;

    try {
      columns = await queryInterface.describeTable(tableName);
    } catch (_) {
      const isSqlite = sequelizeInstance.options.dialect === 'sqlite';
      if (isSqlite) {
        const [rows] = await sequelizeInstance.query(
          "SELECT name FROM sqlite_master WHERE type='table';"
        );
        tableName = rows.map(row => row.name).find(name =>
          String(name).toLowerCase() === 'cart'
        ) || tableName;
      } else {
        const [rows] = await sequelizeInstance.query('SHOW TABLES;');
        tableName = rows.map(row => Object.values(row)[0]).find(name =>
          String(name).toLowerCase() === 'cart'
        ) || tableName;
      }
      columns = await queryInterface.describeTable(tableName);
    }

    const requiredColumns = {
      cartType: { type: Sequelize.STRING, allowNull: false, defaultValue: 'personal' },
      itemType: { type: Sequelize.STRING, allowNull: false, defaultValue: 'product' },
      variantId: { type: Sequelize.STRING, allowNull: true },
      comboId: { type: Sequelize.STRING, allowNull: true },
      batchId: { type: Sequelize.INTEGER, allowNull: true },
      fastFoodId: { type: Sequelize.INTEGER, allowNull: true },
      serviceId: { type: Sequelize.INTEGER, allowNull: true },
      deliveryFee: { type: Sequelize.FLOAT, allowNull: true, defaultValue: 0 },
      itemCommission: { type: Sequelize.FLOAT, allowNull: true, defaultValue: 0 }
    };

    const added = [];
    for (const [name, definition] of Object.entries(requiredColumns)) {
      if (!columns[name] && !columns[name.toLowerCase()]) {
        await queryInterface.addColumn(tableName, name, definition);
        added.push(name);
      }
    }

    if (added.length) {
      console.error(`[Database] Cart schema healed. Added columns: ${added.join(', ')}`);
    }
    return { ok: true, added };
  } catch (error) {
    console.warn('[Database] Cart schema check failed:', error.message);
    return { ok: false, error: error.message };
  }
};

// Test the database connection and sync models
const testConnection = async () => {
  try {
    await sequelize.authenticate();
    console.error(`✅ Database connected successfully (${dbConfig.dialect})`);

    const isProd = process.env.NODE_ENV === 'production';
    if (isProd && process.env.DB_SYNC !== 'true') {
      console.error('ℹ️ Skipping auto-sync (Production mode).');
    } else if (isProd || process.env.DB_SYNC === 'true') {
      console.error('🔄 Synchronizing database models...');
      await sequelize.sync({ force: false, alter: false });
    }

    // Self-healing: Ensure blog interaction tables exist — only when DB_SYNC is enabled
    if (process.env.DB_SYNC === 'true') {
      try {
        const { BlogPost, BlogComment, BlogLike, BlogRating } = require('./models.registry');
        if (BlogPost && BlogComment && BlogLike && BlogRating) {
          await BlogPost.sync({ alter: false });
          await BlogComment.sync({ alter: false });
          await BlogLike.sync({ alter: false });
          await BlogRating.sync({ alter: false });
          console.log('✅ Blog interaction tables verified/synced.');
        }
      } catch (blogSyncErr) {
        console.warn('⚠️ Warning: Blog tables self-healing check:', blogSyncErr.message);
      }
    }

    // Self-healing: Ensure loyalty points tables exist
    try {
      const { LoyaltyPointsConfig, LoyaltyEarningRule, LoyaltyPointsLedger } = require('./models.registry');
      if (LoyaltyPointsConfig && LoyaltyEarningRule && LoyaltyPointsLedger) {
        await LoyaltyPointsConfig.sync({ alter: true });
        await LoyaltyEarningRule.sync({ alter: true });
        await LoyaltyPointsLedger.sync({ alter: true });
        console.error('✅ Loyalty Points tables verified/synced.');
      }
    } catch (loyaltyErr) {
      console.warn('⚠️ Warning: Loyalty Points tables sync:', loyaltyErr.message);
    }

    // Self-healing: Enforce default roles
    try {
      const Role = sequelize.models.Role || sequelize.define('Role', {
        id: { type: Sequelize.STRING, primaryKey: true },
        name: Sequelize.STRING,
        isSystem: { type: Sequelize.BOOLEAN, defaultValue: true }
      });

      const defaultRoles = [
        { id: 'seller', name: 'Seller' },
        { id: 'admin', name: 'Admin' },
        { id: 'super_admin', name: 'Super Admin' },
        { id: 'delivery_agent', name: 'Delivery Agent' },
        { id: 'marketer', name: 'Marketer' },
        { id: 'service_provider', name: 'Service Provider' },
      ];

      for (const r of defaultRoles) {
        // Use findOrCreate to be safe across dialects (SQLite/MySQL)
        await sequelize.query(`
          INSERT INTO Roles (id, name, isSystem, permissions, accessLevels, createdAt, updatedAt)
          SELECT * FROM (SELECT '${r.id}' AS rid, '${r.name}' AS rname, 1 AS rsys, '[]' AS rperm, '{}' AS rlvl, NOW() AS rca, NOW() AS rua) AS tmp
          WHERE NOT EXISTS (
              SELECT id FROM Roles WHERE id = '${r.id}'
          ) LIMIT 1;
        `.replace(/NOW\(\)/g, dbConfig.dialect === 'sqlite' ? "datetime('now')" : "NOW()")
          .replace('OR IGNORE', '') // Cleanup any legacy attempts
        );
      }
      console.error('✅ Default roles verified/seeded.');
    } catch (roleErr) {
      console.warn('⚠️ Warning: Could not seed roles:', roleErr.message);
    }

    // Self-healing: Add missing Plan columns (firstPublishedAt, creatorId, benefitPackageId) if missing
    try {
      const planColDefs = [
        { name: 'firstPublishedAt', sql: 'DATETIME NULL DEFAULT NULL' },
        { name: 'creatorId', sql: 'INT NULL DEFAULT NULL' },
        { name: 'benefitPackageId', sql: 'INT NULL DEFAULT NULL' }
      ];
      for (const col of planColDefs) {
        await sequelize.query(`ALTER TABLE Plan ADD COLUMN ${col.name} ${col.sql}`)
          .catch(err => {
            if (!err.message?.includes('duplicate column') && !err.message?.includes('already exists') && !err.message?.includes('Duplicate column')) {
              console.warn(`⚠️ Could not add ${col.name} to Plan:`, err.message);
            }
          });
      }
    } catch (planColErr) {
      // safe
    }

    // Self-healing: Add preparationType and readyQuantity columns to FastFoods table if missing
    try {
      const isSqlite = dbConfig.dialect === 'sqlite';
      let existingFastFoodCols = new Set();
      if (isSqlite) {
        const [cols] = await sequelize.query(`PRAGMA table_info(\`FastFoods\`);`);
        existingFastFoodCols = new Set(cols.map(c => c.name.toLowerCase()));
      } else {
        const [cols] = await sequelize.query(`DESCRIBE \`FastFoods\`;`);
        existingFastFoodCols = new Set(cols.map(c => c.Field.toLowerCase()));
      }

      if (!existingFastFoodCols.has('preparationtype')) {
        const colDef = "VARCHAR(50) DEFAULT 'made_to_order'";
        await sequelize.query(`ALTER TABLE \`FastFoods\` ADD COLUMN \`preparationType\` ${colDef};`);
        console.error("✅ [Self-Healing] Added missing column 'preparationType' to FastFoods table.");
      } else if (!isSqlite) {
        // Ensure MySQL column is VARCHAR(50) to prevent strict ENUM truncation/mismatch errors
        try {
          await sequelize.query(`UPDATE \`FastFoods\` SET \`preparationType\` = 'ready' WHERE \`preparationType\` IN ('ready_to_order', 'ready_food');`);
          await sequelize.query(`UPDATE \`FastFoods\` SET \`preparationType\` = 'both' WHERE \`preparationType\` IN ('flexible', 'ready_and_made_to_order');`);
          await sequelize.query(`UPDATE \`FastFoods\` SET \`preparationType\` = 'made_to_order' WHERE \`preparationType\` IS NULL OR \`preparationType\` = '' OR \`preparationType\` NOT IN ('ready', 'made_to_order', 'both');`);
          await sequelize.query(`ALTER TABLE \`FastFoods\` MODIFY COLUMN \`preparationType\` VARCHAR(50) NOT NULL DEFAULT 'made_to_order';`);
        } catch (mErr) {
          console.warn('⚠️ Warning: Could not normalize FastFoods.preparationType column:', mErr.message);
        }
      }
      if (!existingFastFoodCols.has('readyquantity')) {
        await sequelize.query(`ALTER TABLE \`FastFoods\` ADD COLUMN \`readyQuantity\` INT NULL DEFAULT NULL;`);
        console.error("✅ [Self-Healing] Added missing column 'readyQuantity' to FastFoods table.");
      }
    } catch (ffColErr) {
      if (!ffColErr.message?.includes('duplicate column') && !ffColErr.message?.includes('already exists')) {
        console.warn('⚠️ Warning: FastFoods preparationType self-healing check:', ffColErr.message);
      }
    }

    // Self-healing: Ensure subscription benefit and package schema columns exist
    try {
      const { addSubscriptionBenefitColumns } = require('./migrations/add-subscription-benefit-columns');
      await addSubscriptionBenefitColumns(sequelize.getQueryInterface());
    } catch (subColErr) {
      console.warn('⚠️ Warning: Subscription benefit self-healing check:', subColErr.message);
    }

    // Self-healing: Ensure Wallet.walletCode exists and existing wallets have unique 9-char codes
    try {
      const isSqlite = dbConfig.dialect === 'sqlite';
      let existingWalletCols = new Set();
      if (isSqlite) {
        const [cols] = await sequelize.query('PRAGMA table_info(`Wallet`);');
        existingWalletCols = new Set(cols.map(c => c.name.toLowerCase()));
      } else {
        const [cols] = await sequelize.query('DESCRIBE `Wallet`;');
        existingWalletCols = new Set(cols.map(c => c.Field.toLowerCase()));
      }
      if (!existingWalletCols.has('walletcode')) {
        await sequelize.query('ALTER TABLE `Wallet` ADD COLUMN `walletCode` VARCHAR(16) NULL;');
        try {
          await sequelize.query('CREATE UNIQUE INDEX `idx_wallet_wallet_code` ON `Wallet` (`walletCode`);');
        } catch (_) { }
        console.error("✅ [Self-Healing] Added missing column 'walletCode' to Wallet table.");
      }
      const [missingCodeRows] = await sequelize.query('SELECT id FROM `Wallet` WHERE `walletCode` IS NULL OR `walletCode` = "";');
      if (Array.isArray(missingCodeRows) && missingCodeRows.length > 0) {
        const crypto = require('crypto');
        const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
        const digits = '23456789';
        const alphanum = letters + digits;
        const [allCodes] = await sequelize.query('SELECT `walletCode` FROM `Wallet` WHERE `walletCode` IS NOT NULL;');
        const used = new Set((allCodes || []).map(r => String(r.walletCode).toUpperCase()));
        for (const r of missingCodeRows) {
          let code = null;
          for (let i = 0; i < 40; i++) {
            const chars = [];
            for (let k = 0; k < 4; k++) {
              chars.push(digits[crypto.randomInt(digits.length)]);
              chars.push(letters[crypto.randomInt(letters.length)]);
            }
            while (chars.length < 9) chars.push(alphanum[crypto.randomInt(alphanum.length)]);
            for (let j = chars.length - 1; j > 0; j--) {
              const swapIdx = crypto.randomInt(j + 1);
              [chars[j], chars[swapIdx]] = [chars[swapIdx], chars[j]];
            }
            const cand = chars.join('');
            if (!used.has(cand)) { used.add(cand); code = cand; break; }
          }
          if (code) {
            await sequelize.query('UPDATE `Wallet` SET `walletCode` = :code WHERE `id` = :id;', {
              replacements: { code, id: r.id }
            });
          }
        }
        console.error(`✅ [Self-Healing] Backfilled walletCode for ${missingCodeRows.length} wallet(s).`);
      }
    } catch (walletColErr) {
      if (!walletColErr.message?.includes('duplicate column') && !walletColErr.message?.includes('already exists')) {
        console.warn('⚠️ Warning: Wallet walletCode self-healing check:', walletColErr.message);
      }
    }

    // Self-healing: Ensure standard subscription features exist in database
    try {
      const { seedStandardFeatures } = require('./seeds/seed-standard-features');
      await seedStandardFeatures();
    } catch (featErr) {
      console.warn('⚠️ Warning: Standard features seed check:', featErr.message);
    }

    // Self-healing: Enforce default platform configs
    try {
      const defaultConfigs = [
        {
          key: 'platform_settings',
          value: JSON.stringify({
            siteName: 'Comrades360',
            siteLogo: '',
            siteDescription: 'Your trusted marketplace',
            contactEmail: 'admin@comrades360.com',
            supportPhone: '+254700000000',
            currency: 'KES',
            timezone: 'Africa/Nairobi'
          })
        },
        {
          key: 'mpesa_config',
          value: JSON.stringify({
            consumerKey: process.env.MPESA_CONSUMER_KEY || '',
            consumerSecret: process.env.MPESA_CONSUMER_SECRET || '',
            passkey: process.env.MPESA_PASSKEY || '',
            shortcode: process.env.MPESA_SHORTCODE || '174379',
            stkTimeout: 60,
            mockMode: process.env.MPESA_MOCK_MODE === 'true'
          })
        },
        {
          key: 'mpesa_manual_instructions',
          value: JSON.stringify({ paybill: '714888', accountNumber: '223052' })
        },
        {
          key: 'airtel_config',
          value: JSON.stringify({
            clientId: process.env.AIRTEL_CLIENT_ID || '',
            clientSecret: process.env.AIRTEL_CLIENT_SECRET || '',
            callbackUrl: process.env.AIRTEL_CALLBACK_URL || ''
          })
        },
        {
          key: 'sms_config',
          value: JSON.stringify({
            username: process.env.AFRICASTALKING_USERNAME || '',
            apiKey: process.env.AFRICASTALKING_API_KEY || '',
            provider: 'africastalking'
          })
        },
        {
          key: 'whatsapp_config',
          value: JSON.stringify({
            method: 'cloud',
            metaAccessToken: '',
            metaPhoneNumberId: '',
            templates: {
              orderPlaced: `Hello {name}, your order #{orderNumber} has been placed successfully! 🛍️\n\nItems:\n{itemsList}\n\nDelivery Fee: KES {deliveryFee}\nTotal: KES {total}\nPayment: {paymentMethod}\n\nDelivery Information:\nMethod: {deliveryMethod}\nLocation: {deliveryLocation}\n\nTrack your order here: {trackUrl}\n\nThank you for shopping with Comrades360!`,
              orderInTransit: `Your order #{orderNumber} is on its way! 🚚\n\nHello {name}, your package has been collected by {agentName} ({agentPhone}) and is in transit.\n\n🔍 Live tracking:\n{trackUrl}\n\nPlease stay reachable for a smooth delivery!`,
              orderReadyPickup: `Your order #{orderNumber} is ready for collection! 📦\n\nHello {name}, your items are at the pickup station.\n\nPickup Details:\nStation: {stationName}\nLocation: {stationLocation}\nContact: {stationPhone}\n\n🔍 View order status:\n{trackUrl}`,
              orderDelivered: `Hi {name}, your order #{orderNumber} has been delivered! ✅\n\nThank you for shopping with Comrades360! 🌟`,
              deliveryUpdate: `Hello, your order #{orderNumber} status has been updated to: {status}.\n\n{message}\n\n🔍 Track your order:\n{trackUrl}`,
              agentArrived: `Your delivery agent {agentName} has arrived at your location! 📍\n\nPlease meet them to collect your order #{orderNumber}.\nAgent Phone: {agentPhone}`,
              agentTaskAssigned: `You have been assigned a new delivery task for order #{orderNumber}. Type: {deliveryType}`,
              agentTaskReassigned: `A delivery task for order #{orderNumber} has been reassigned to you.`,
              adminTaskRejected: `Delivery agent {agentName} rejected task for order #{orderNumber}. Reason: {reason}`,
              sellerConfirmed: `Hello {name}, good news! 🥗\n\nYour order #{orderNumber} has been confirmed by {sellerName} and is now being prepared.\n\n🔍 Track your order:\n{trackUrl}\n\nThank you for choosing Comrades360!`,
              orderOutForDelivery: `Hello {name}, your order #{orderNumber} is out for delivery! 🚚\n\nAgent {agentName} ({agentPhone}) is heading to your location now. Please keep your phone reachable.\n\n🔍 Track here:\n{trackUrl}`,
              orderThankYou: `Hello {name}, thank you for shopping with Comrades360! 🌟\n\nYour order #{orderNumber} has been delivered.{suffix}\n\n⭐ Rate & review your items:\n{reviewUrl}\n\nWe look forward to serving you again!`,
              sellerOrderPlaced: `🛍️ New Order Received!\n\nHello {name}, you have a new order #{orderNumber}.\n\nItems:\n{itemsList}\nTotal Earning: KES {amount}\n\nConfirm and prepare here:\n{dashboardUrl}\n\nThank you for selling with Comrades360!`,
              marketerOrderPlaced: `Success! 🚀 You placed order #{orderNumber} for {customerName}.\n\nTotal: KES {total}\nYour Commission: KES {commission}`,
              WELCOME_MARKETER_CREATED: `Hello {name}, your Comrades360 account has been created by {marketerName}! 🎉\n\n✨ WELCOME TO COMRADES360 ✨\nYour premier marketplace for products, fast food, and services - all in one place!\n\n⚠️ IMPORTANT: VERIFY YOUR ACCOUNT WITHIN 30 DAYS\nClick here to verify: {verificationUrl}\n\n🔐 Your temporary password: {tempPassword}\n📱 Login here: {loginUrl}\n\n💡 What you can do on Comrades360:\n✅ Shop from verified sellers\n✅ Order delicious fast food\n✅ Book professional services\n✅ Track orders in real-time\n✅ Earn loyalty points\n\n⚠️ Note: Unverified accounts will be automatically deleted after 30 days.\n\nWelcome to the Comrades360 family! 🛍️`,
              phoneVerification: 'Your Comrades360 verification OTP is {otp}. It expires in 10 minutes.\n\n@comrades360.shop #{otp}',
              registrationOtp: 'Your Comrades360 registration code is: {otp}. It expires in {minutes} minutes.\n\n@comrades360.shop #{otp}',
              guestCheckoutOtp: 'Your Comrades360 guest checkout code is: {otp}. Valid for 10 minutes.\n\n@comrades360.shop #{otp}',
              passwordReset: 'Your Comrades360 password reset code is {otp}. It expires in {minutes} minutes.\n\n@comrades360.shop #{otp}',
              securityChangeOtp: 'Your Comrades360 security change OTP is {otp}. It expires in 10 minutes.\n\n@comrades360.shop #{otp}',
              withdrawalStatus: 'Your withdrawal of KES {amount} has been processed successfully! 💰',
              subscriptionCreated: `Hello {name}, your "{planName}" subscription is now ACTIVE! 🎉\n\n✅ Your meals are being scheduled and you're all set.\n\n📋 Subscription ID: #{subscriptionId}\n💰 Amount: KES {amount}\n\n📱 Manage your subscription:\n{manageUrl}\n\nWelcome to Comrades360 meal plans! 🍽️`,
              subscriptionPaymentPending: `Hello {name}, your "{planName}" subscription has been received! ⏳\n\nWe've received your payment proof and our team will verify it shortly (usually within a few hours). You'll be notified once your subscription is activated.\n\n📋 Subscription ID: #{subscriptionId}\n💰 Amount: KES {amount}\n\n🔗 Track your subscription:\n{manageUrl}\n\nThank you for choosing Comrades360!`,
              subscriptionPaymentApproved: `Hello {name}, great news! 🎉\n\nYour payment for the "{planName}" subscription plan has been verified and approved!\n\nYour subscription is now ACTIVE and you can start enjoying all the benefits immediately.\n\nThank you for choosing Comrades360!`,
              subscriptionPaymentRejected: `Hello {name}, we regret to inform you that your payment for the "{planName}" subscription plan could not be verified. ❌\n\nReason: {reason}\n\nPlease re-submit a valid payment proof or try a different payment method. If you believe this is an error, contact our support team.\n\n— Comrades360 Team`,
              mealScheduledTomorrow: `Hello {name}, your {mealType} delivery has been scheduled! 🍽️\n\n📅 Date: {date}\n⏰ Time: {time}\n📍 Address: {address}\n\nNeed to change something?\n🔄 Reschedule: {rescheduleUrl}\n⏭️ Skip this meal: {skipUrl}\n\nYou can make changes up to 40 minutes before delivery.`,
              mealDeliveryReminderSoon: `Hello {name}, your {mealType} delivery is arriving in about 4 hours! 🚚\n\n⏰ Scheduled for: {time}\n📍 Address: {address}\n\nNeed to change something?\n🔄 Reschedule: {rescheduleUrl}\n⏭️ Skip this meal: {skipUrl}\n\n⚠️ Changes must be made at least 40 minutes before delivery.`,
              mealSkipped: `Hello {name}, your meal delivery has been skipped. ✅\n\nKES {refundAmount} has been credited back to your wallet.\n\nYou won't receive a delivery for that slot.`,
              mealRescheduled: `Hello {name}, your meal delivery has been rescheduled. 🔄\n\n📅 New Date: {newDate}\n⏰ New Time: {newTime}\n\nWe'll send you a reminder before delivery.`,
              subscriptionRenewed: `Hello {name}, your "{planName}" subscription has been automatically renewed! ✅\n\nKES {amount} has been deducted from your wallet.\n\nYour subscription is active and your meal deliveries continue as scheduled.`,
              subscriptionExpired: `Hello {name}, your meal plan subscription has expired. ⚠️\n\nReason: {reason}\n\nTo continue receiving meal deliveries, please renew or subscribe to a new plan on Comrades360.`,
              subscriptionExpiryWarning: `Hello {name}, your "{planName}" subscription is expiring on {expiryDate}. ⏳\n\nRenew now to continue enjoying uninterrupted meal deliveries.\n\n📱 Manage here:\n{manageUrl}`,
              voucherPurchasePending: `✅ *Voucher Purchase Received*\n\nHi {name},\n\nYour payment for voucher *{voucherCode}* (KES {amount}) for "{packageName}" has been received and is pending admin verification.\n\n{proofStatus}\n\nYour voucher will be activated within 24 hours once payment is confirmed. You'll receive a notification.\n\n_Comrades360_`,
              voucherPurchaseReady: `🎉 *Your Comrades360 Voucher is Ready!*\n\nHi {name},\n\nYour voucher is active and ready to use!\n\n💰 Value: *KES {value}*\n💳 Balance: *KES {balance}*\n📅 Expires: *{expiresAt}*\n🎯 Valid for: *{scope}*\n\n🛍️ *Ready to Shop?*\n👉 Tap here to redeem:\n{redeemUrl}\n\nOr manually enter code: *{voucherCode}*\n\n📌 _Save this message for future use_`,
              voucherGiftReceived: `🎁 *You received a Gift Voucher!*\n\nHi {recipientName},\n{buyerName} sent you a Comrades360 voucher worth *KES {value}*!\n\n💰 Balance: *KES {balance}*\n📅 Expires: *{expiresAt}*\n{giftMessage}\n🛍️ *Ready to Shop?*\n👉 Tap here to redeem:\n{redeemUrl}\n\nOr manually enter code: *{voucherCode}*\n\n📌 _Save this message for future use_`,
              voucherGiftBuyerActivated: `✅ *Gift Voucher Activated!*\n\nHi {buyerName},\n\nYour gift voucher *{voucherCode}* (KES {value}) for {recipientName} has been activated and sent to them!\n\n📅 Valid Until: {expiresAt}\n\n_Comrades360_`,
              voucherPaymentRejected: `❌ *Voucher Payment Rejected*\n\nHi {name},\n\nUnfortunately, we could not verify your payment for voucher *{voucherCode}*.\n\nReason: {reason}\n\nPlease contact support if you believe this is an error or try purchasing again at comrades360.shop\n\n_Comrades360_`,
              voucherAdminPendingAlert: `🔔 *New Manual Payment Voucher*\n\nVoucher: {voucherCode}\nBuyer: {buyerName} ({buyerPhone})\nPackage: {packageName}\nAmount: KES {amount}\n{proofStatus}\n\nPlease verify in Admin → Voucher Management → Pending Verification.`,
              voucherBalanceAdjusted: `💳 *Voucher Balance Updated*\n\nHi {name},\n\nThe balance on your voucher *{voucherCode}* has been updated by an administrator.\n\nPrevious Balance: KES {previousBalance}\nNew Balance: *KES {newBalance}*\nReason: {reason}\n\n📅 Expires: {expiresAt}\n👉 Redeem here: {redeemUrl}\n\n_Comrades360_`,
              voucherExpiryExtended: `📅 *Voucher Expiry Extended*\n\nHi {name},\n\nGood news! The expiry date for your voucher *{voucherCode}* has been updated.\n\nPrevious Expiry: {previousExpiry}\nNew Expiry: *{expiresAt}*\n💳 Available Balance: *KES {balance}*\n👉 Redeem here: {redeemUrl}\n\n_Comrades360_`,
              voucherRevoked: `🚫 *Voucher Revoked*\n\nHi {name},\n\nYour voucher *{voucherCode}* has been revoked by an administrator and can no longer be used.\n\nReason: {reason}\n\nIf you believe this is an error, please contact Comrades360 support.\n\n_Comrades360_`,
              voucherRestored: `✅ *Voucher Restored*\n\nHi {name},\n\nGood news! Your voucher *{voucherCode}* has been restored and its status is now *{status}*.\n\n💳 Balance: *KES {balance}*\n📅 Expires: *{expiresAt}*\nReason: {reason}\n👉 Redeem here: {redeemUrl}\n\n_Comrades360_`
            },
            channels: {
              passwordReset: { whatsapp: false, sms: true, email: true, in_app: false }
            }
          })
        },
        {
          key: 'finance_settings',
          value: JSON.stringify({
            referralSplit: { primary: 0.6, secondary: 0.4 },
            minPayout: {
              customer: 100,
              seller: 1000,
              marketer: 500,
              delivery_agent: 200,
              station_manager: 500,
              warehouse_manager: 1000,
              service_provider: 500
            },
            withdrawalTiers: [
              { min: 100, max: 500, feeType: 'flat', fee: 15, feePercent: 0 },
              { min: 501, max: 1500, feeType: 'flat', fee: 25, feePercent: 0 },
              { min: 1501, max: 5000, feeType: 'flat', fee: 45, feePercent: 0 },
              { min: 5001, max: 20000, feeType: 'flat', fee: 75, feePercent: 0 },
              { min: 20001, max: null, feeType: 'flat', fee: 120, feePercent: 0 }
            ]
          })
        },
        {
          key: 'logistic_settings',
          value: JSON.stringify({
            warehouseHours: { open: '08:00', close: '20:00' },
            autoCancelUnpaidHours: 24,
            deliveryFeeBuffer: 0,
            autoApproveRequests: false,
            autoDispatchOrders: false
          })
        },
        {
          key: 'delivery_route_fees',
          value: JSON.stringify({
            seller_to_warehouse: { fee: 50, note: 'Seller to Warehouse Hub' },
            warehouse_to_pickup_station: { fee: 30, note: 'Between Hubs' },
            seller_to_pickup_station: { fee: 40, note: 'Seller to Pickup Station' },
            warehouse_to_customer: { fee: 100, note: 'Warehouse to Customer' },
            pickup_station_to_customer: { fee: 80, note: 'Pickup Station to Customer' },
            seller_to_customer: { fee: 150, note: 'Direct Delivery' },
            fastfood_pickup_point: { fee: 50, note: 'Fastfood Hub Delivery' },
            last_mile: { fee: 100, note: 'Last Mile Delivery' }
          })
        },
        {
          key: 'security_settings',
          value: JSON.stringify({
            sessionTimeout: 30,
            passwordMinLength: 8,
            twoFactorEnabled: false,
            loginAttempts: 5,
            ipWhitelist: []
          })
        },
        {
          key: 'notification_settings',
          value: JSON.stringify({
            emailNotifications: true,
            smsNotifications: true,
            pushNotifications: false,
            orderConfirmations: true,
            deliveryUpdates: true
          })
        },
        {
          key: 'seo_settings',
          value: JSON.stringify({
            title: 'Comrades360 | University Marketplace',
            description: 'The #1 marketplace for university students in Kenya.',
            keywords: 'university, marketplace, students, kenya, electronics, fashion, food',
            socialLinks: {
              facebook: 'https://facebook.com/comrades360',
              instagram: 'https://instagram.com/comrades360',
              twitter: 'https://twitter.com/comrades360'
            }
          })
        },
        {
          key: 'maintenance_settings',
          value: JSON.stringify({
            enabled: false,
            message: 'Comrades360 is currently undergoing scheduled maintenance. We will be back shortly!'
          })
        },
        {
          key: 'system_env',
          value: JSON.stringify({
            server: {
              port: process.env.PORT || 4000,
              nodeEnv: process.env.NODE_ENV || 'development',
              baseUrl: process.env.BASE_URL || 'https://comrades360.shop',
              apiUrl: '/api'
            },
            app: {
              frontendUrl: process.env.FRONTEND_URL || 'https://comrades360.shop',
              supportEmail: 'support@comrades360.com'
            },
            database: {
              dialect: 'sqlite',
              storage: './database.sqlite'
            }
          })
        }
      ];

      for (const cfg of defaultConfigs) {
        const [config] = await sequelize.query(
          "SELECT `key` FROM PlatformConfig WHERE `key` = '" + cfg.key + "' LIMIT 1"
        );
        if (config.length === 0) {
          const now = new Date().toISOString();
          await sequelize.query(
            "INSERT INTO PlatformConfig (`key`, value, createdAt, updatedAt) VALUES ('" +
            cfg.key + "', '" + cfg.value.replace(/'/g, "''") + "', '" + now + "', '" + now + "')"
          );
          console.log(`🌱 Seeded default config: ${cfg.key}`);
        }
      }
    } catch (configErr) {
      console.warn('⚠️ Warning: Could not seed platform configs:', configErr.message);
    }

    // Self-healing: verify all HeroPromotions columns exist (both MySQL and SQLite)
    try {
      await ensureHeroPromotionsSchema(sequelize);
    } catch (hpErr) {
      console.warn('⚠️ Warning: HeroPromotions column self-healing check:', hpErr.message);
    }

    // Cart is a write-heavy production table. Verify critical columns even when
    // production auto-sync is disabled.
    await ensureCartSchema(sequelize);

  } catch (error) {
    console.error('❌ Unable to connect to the database:', error);
    throw error;
  }
};

// Export the database connection and Sequelize constructor
module.exports = {
  sequelize,
  Sequelize,
  testConnection,
  ensureHeroPromotionsSchema,
  ensureCartSchema,
};
