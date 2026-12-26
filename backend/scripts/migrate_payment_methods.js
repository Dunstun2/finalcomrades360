const { sequelize } = require('../database/models.registry');

async function migratePaymentMethods() {
  console.log('--- MIGRATING PAYMENT METHODS TABLE ---');

  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS payment_methods (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code VARCHAR(50) NOT NULL UNIQUE,
      name VARCHAR(100) NOT NULL,
      description VARCHAR(255),
      icon VARCHAR(50) DEFAULT 'Smartphone',
      type VARCHAR(50) DEFAULT 'manual_verification',
      isEnabled BOOLEAN DEFAULT 1,
      displayOrder INTEGER DEFAULT 0,
      allowedScopes TEXT DEFAULT '["marketplace","fastfood","vouchers","subscriptions"]',
      minOrderAmount FLOAT DEFAULT 0,
      maxOrderAmount FLOAT,
      restrictedCategoryIds TEXT DEFAULT '[]',
      allowedRoles TEXT DEFAULT '["customer","guest","student","seller","marketer"]',
      paybillOrTill VARCHAR(50),
      accountNumber VARCHAR(100),
      instructions TEXT,
      requireProofUpload BOOLEAN DEFAULT 0,
      badgeText VARCHAR(50),
      isLocked BOOLEAN DEFAULT 0,
      lockedReason VARCHAR(255),
      createdAt DATETIME NOT NULL,
      updatedAt DATETIME NOT NULL
    );
  `);
  console.log('✅ payment_methods table created or exists.');

  const now = new Date().toISOString();
  const defaultMethods = [
    {
      code: 'mpesa_till',
      name: 'M-Pesa Buy Goods Till',
      description: 'Lipa na M-Pesa Buy Goods & upload receipt screenshot',
      icon: 'Smartphone',
      type: 'manual_verification',
      isEnabled: 1,
      displayOrder: 1,
      allowedScopes: JSON.stringify(['marketplace', 'fastfood', 'vouchers', 'subscriptions']),
      minOrderAmount: 1,
      maxOrderAmount: null,
      restrictedCategoryIds: JSON.stringify([]),
      allowedRoles: JSON.stringify(['customer', 'guest', 'student', 'seller', 'marketer']),
      paybillOrTill: '174379',
      accountNumber: null,
      instructions: '1. Go to Lipa na M-Pesa -> Buy Goods\n2. Enter Till: 174379\n3. Enter exact amount\n4. Upload confirmation screenshot',
      requireProofUpload: 1,
      badgeText: 'Recommended',
      isLocked: 0,
      lockedReason: null
    },
    {
      code: 'cash_on_delivery',
      name: 'Cash on Delivery',
      description: 'Pay cash or M-Pesa to delivery agent upon campus handover',
      icon: 'Banknote',
      type: 'in_person',
      isEnabled: 1,
      displayOrder: 2,
      allowedScopes: JSON.stringify(['marketplace', 'fastfood']),
      minOrderAmount: 0,
      maxOrderAmount: 5000,
      restrictedCategoryIds: JSON.stringify([]),
      allowedRoles: JSON.stringify(['customer', 'student', 'seller', 'marketer']),
      paybillOrTill: null,
      accountNumber: null,
      instructions: 'Hand over exact cash or send to agent M-Pesa upon receiving your order.',
      requireProofUpload: 0,
      badgeText: 'Campus Handover',
      isLocked: 0,
      lockedReason: null
    },
    {
      code: 'wallet',
      name: 'Comrades360 Internal Wallet',
      description: 'Pay instantly with your internal spendable wallet balance',
      icon: 'Wallet',
      type: 'internal_balance',
      isEnabled: 1,
      displayOrder: 3,
      allowedScopes: JSON.stringify(['marketplace', 'fastfood', 'vouchers', 'subscriptions']),
      minOrderAmount: 0,
      maxOrderAmount: null,
      restrictedCategoryIds: JSON.stringify([]),
      allowedRoles: JSON.stringify(['customer', 'student', 'seller', 'marketer']),
      paybillOrTill: null,
      accountNumber: null,
      instructions: 'Balance is deducted atomically from your Comrades360 account.',
      requireProofUpload: 0,
      badgeText: 'Instant',
      isLocked: 0,
      lockedReason: null
    },
    {
      code: 'voucher',
      name: 'Stored-Value Voucher',
      description: 'Redeem stored credit balance with secure 6-digit OTP',
      icon: 'Gift',
      type: 'internal_balance',
      isEnabled: 1,
      displayOrder: 4,
      allowedScopes: JSON.stringify(['marketplace', 'fastfood']),
      minOrderAmount: 0,
      maxOrderAmount: null,
      restrictedCategoryIds: JSON.stringify([]),
      allowedRoles: JSON.stringify(['customer', 'guest', 'student', 'seller', 'marketer']),
      paybillOrTill: null,
      accountNumber: null,
      instructions: 'Enter your COM-XXXX-YYYY code and verify via WhatsApp/SMS OTP.',
      requireProofUpload: 0,
      badgeText: 'Bonus Credit',
      isLocked: 0,
      lockedReason: null
    },
    {
      code: 'mpesa_paybill',
      name: 'M-Pesa Paybill',
      description: 'Pay via Business Paybill & enter Account Number',
      icon: 'Building',
      type: 'manual_verification',
      isEnabled: 0,
      displayOrder: 5,
      allowedScopes: JSON.stringify(['marketplace', 'vouchers']),
      minOrderAmount: 1,
      maxOrderAmount: null,
      restrictedCategoryIds: JSON.stringify([]),
      allowedRoles: JSON.stringify(['customer', 'guest', 'student', 'seller', 'marketer']),
      paybillOrTill: '714888',
      accountNumber: '223052',
      instructions: 'Paybill 714888, Account 223052. Upload screenshot after payment.',
      requireProofUpload: 1,
      badgeText: null,
      isLocked: 0,
      lockedReason: null
    },
    {
      code: 'stk_push',
      name: 'M-Pesa STK Push (Express)',
      description: 'Automated phone prompt pop-up (Locked)',
      icon: 'Smartphone',
      type: 'automated_gateway',
      isEnabled: 0,
      displayOrder: 6,
      allowedScopes: JSON.stringify([]),
      minOrderAmount: 1,
      maxOrderAmount: null,
      restrictedCategoryIds: JSON.stringify([]),
      allowedRoles: JSON.stringify([]),
      paybillOrTill: '174379',
      accountNumber: null,
      instructions: null,
      requireProofUpload: 0,
      badgeText: 'Locked',
      isLocked: 1,
      lockedReason: 'Permanently disabled across platform'
    }
  ];

  for (const m of defaultMethods) {
    const [existing] = await sequelize.query(`SELECT id FROM payment_methods WHERE code = ?`, {
      replacements: [m.code]
    });
    if (existing.length === 0) {
      await sequelize.query(`
        INSERT INTO payment_methods (
          code, name, description, icon, type, isEnabled, displayOrder,
          allowedScopes, minOrderAmount, maxOrderAmount, restrictedCategoryIds,
          allowedRoles, paybillOrTill, accountNumber, instructions, requireProofUpload,
          badgeText, isLocked, lockedReason, createdAt, updatedAt
        ) VALUES (
          ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
        )
      `, {
        replacements: [
          m.code, m.name, m.description, m.icon, m.type, m.isEnabled, m.displayOrder,
          m.allowedScopes, m.minOrderAmount, m.maxOrderAmount, m.restrictedCategoryIds,
          m.allowedRoles, m.paybillOrTill, m.accountNumber, m.instructions, m.requireProofUpload,
          m.badgeText, m.isLocked, m.lockedReason, now, now
        ]
      });
      console.log(`Inserted default payment method: ${m.code}`);
    } else {
      console.log(`Payment method ${m.code} already exists, skipping.`);
    }
  }

  console.log('✅ Migration complete!');
  process.exit(0);
}

migratePaymentMethods().catch(e => {
  console.error('Migration error:', e);
  process.exit(1);
});
