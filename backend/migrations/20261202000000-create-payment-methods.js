'use strict';

/**
 * Cross-dialect migration (MySQL + SQLite):
 * Creates `payment_methods` table if missing, ensures `accountName` column exists,
 * and seeds default payment methods if not yet present.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const tables = await queryInterface.showAllTables();
    const tableNames = tables.map(t => (typeof t === 'object' && t.tableName ? t.tableName : t).toLowerCase());

    if (!tableNames.includes('payment_methods')) {
      await queryInterface.createTable('payment_methods', {
        id: {
          type: Sequelize.INTEGER,
          primaryKey: true,
          autoIncrement: true,
          allowNull: false
        },
        code: {
          type: Sequelize.STRING(50),
          allowNull: false,
          unique: true
        },
        name: {
          type: Sequelize.STRING(100),
          allowNull: false
        },
        description: {
          type: Sequelize.STRING(255),
          allowNull: true
        },
        icon: {
          type: Sequelize.STRING(50),
          defaultValue: 'Smartphone'
        },
        type: {
          type: Sequelize.STRING(50),
          defaultValue: 'manual_verification'
        },
        isEnabled: {
          type: Sequelize.BOOLEAN,
          defaultValue: true
        },
        displayOrder: {
          type: Sequelize.INTEGER,
          defaultValue: 0
        },
        allowedScopes: {
          type: Sequelize.JSON,
          allowNull: true
        },
        minOrderAmount: {
          type: Sequelize.FLOAT,
          defaultValue: 0
        },
        maxOrderAmount: {
          type: Sequelize.FLOAT,
          allowNull: true
        },
        restrictedCategoryIds: {
          type: Sequelize.JSON,
          allowNull: true
        },
        allowedRoles: {
          type: Sequelize.JSON,
          allowNull: true
        },
        paybillOrTill: {
          type: Sequelize.STRING(50),
          allowNull: true
        },
        accountNumber: {
          type: Sequelize.STRING(100),
          allowNull: true
        },
        accountName: {
          type: Sequelize.STRING(150),
          allowNull: true
        },
        instructions: {
          type: Sequelize.TEXT,
          allowNull: true
        },
        requireProofUpload: {
          type: Sequelize.BOOLEAN,
          defaultValue: false
        },
        badgeText: {
          type: Sequelize.STRING(50),
          allowNull: true
        },
        isLocked: {
          type: Sequelize.BOOLEAN,
          defaultValue: false
        },
        lockedReason: {
          type: Sequelize.STRING(255),
          allowNull: true
        },
        createdAt: {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
        },
        updatedAt: {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
        }
      });
      console.log('✅ Created payment_methods table.');
    } else {
      const desc = await queryInterface.describeTable('payment_methods');
      if (!desc.accountName) {
        await queryInterface.addColumn('payment_methods', 'accountName', {
          type: Sequelize.STRING(150),
          allowNull: true
        });
        console.log('✅ Added accountName column to payment_methods.');
      }
    }

    // Seed default payment methods if missing
    const now = new Date();
    const defaults = [
      {
        code: 'mpesa_till',
        name: 'M-Pesa Buy Goods Till',
        description: 'Lipa na M-Pesa Buy Goods & upload receipt screenshot',
        icon: 'Smartphone',
        type: 'manual_verification',
        isEnabled: true,
        displayOrder: 1,
        allowedScopes: JSON.stringify(['marketplace', 'fastfood', 'vouchers', 'subscriptions']),
        minOrderAmount: 1,
        maxOrderAmount: null,
        restrictedCategoryIds: JSON.stringify([]),
        allowedRoles: JSON.stringify(['customer', 'guest', 'student', 'seller', 'marketer']),
        paybillOrTill: '174379',
        accountNumber: null,
        accountName: 'COMRADES360',
        instructions: '1. Go to Lipa na M-Pesa -> Buy Goods\n2. Enter Till: 174379\n3. Enter exact amount\n4. Upload confirmation screenshot',
        requireProofUpload: true,
        badgeText: 'Recommended',
        isLocked: false,
        lockedReason: null,
        createdAt: now,
        updatedAt: now
      },
      {
        code: 'cash_on_delivery',
        name: 'Cash on Delivery',
        description: 'Pay cash or M-Pesa to delivery agent upon campus handover',
        icon: 'Banknote',
        type: 'in_person',
        isEnabled: true,
        displayOrder: 2,
        allowedScopes: JSON.stringify(['marketplace', 'fastfood']),
        minOrderAmount: 0,
        maxOrderAmount: 5000,
        restrictedCategoryIds: JSON.stringify([]),
        allowedRoles: JSON.stringify(['customer', 'guest', 'student', 'seller', 'marketer']),
        paybillOrTill: null,
        accountNumber: null,
        accountName: null,
        instructions: 'Hand over exact cash or send to agent M-Pesa upon receiving your order.',
        requireProofUpload: false,
        badgeText: 'Campus Handover',
        isLocked: false,
        lockedReason: null,
        createdAt: now,
        updatedAt: now
      },
      {
        code: 'wallet',
        name: 'Comrades360 Internal Wallet',
        description: 'Pay instantly with your internal spendable wallet balance',
        icon: 'Wallet',
        type: 'internal_balance',
        isEnabled: true,
        displayOrder: 3,
        allowedScopes: JSON.stringify(['marketplace', 'fastfood', 'vouchers', 'subscriptions']),
        minOrderAmount: 0,
        maxOrderAmount: null,
        restrictedCategoryIds: JSON.stringify([]),
        allowedRoles: JSON.stringify(['customer', 'student', 'seller', 'marketer']),
        paybillOrTill: null,
        accountNumber: null,
        accountName: null,
        instructions: 'Balance is deducted atomically from your Comrades360 account.',
        requireProofUpload: false,
        badgeText: 'Instant',
        isLocked: false,
        lockedReason: null,
        createdAt: now,
        updatedAt: now
      },
      {
        code: 'voucher',
        name: 'Stored-Value Voucher',
        description: 'Redeem stored credit balance with secure 6-digit OTP',
        icon: 'Gift',
        type: 'internal_balance',
        isEnabled: true,
        displayOrder: 4,
        allowedScopes: JSON.stringify(['marketplace', 'fastfood']),
        minOrderAmount: 0,
        maxOrderAmount: null,
        restrictedCategoryIds: JSON.stringify([]),
        allowedRoles: JSON.stringify(['customer', 'guest', 'student', 'seller', 'marketer']),
        paybillOrTill: null,
        accountNumber: null,
        accountName: null,
        instructions: 'Enter your COM-XXXX-YYYY code and verify via WhatsApp/SMS OTP.',
        requireProofUpload: false,
        badgeText: 'Bonus Credit',
        isLocked: false,
        lockedReason: null,
        createdAt: now,
        updatedAt: now
      },
      {
        code: 'mpesa_paybill',
        name: 'M-Pesa Paybill',
        description: 'Pay via Business Paybill & enter Account Number',
        icon: 'Building',
        type: 'manual_verification',
        isEnabled: false,
        displayOrder: 5,
        allowedScopes: JSON.stringify(['marketplace', 'vouchers']),
        minOrderAmount: 1,
        maxOrderAmount: null,
        restrictedCategoryIds: JSON.stringify([]),
        allowedRoles: JSON.stringify(['customer', 'guest', 'student', 'seller', 'marketer']),
        paybillOrTill: '714888',
        accountNumber: '223052',
        accountName: 'COMRADES360',
        instructions: 'Paybill 714888, Account 223052. Upload screenshot after payment.',
        requireProofUpload: true,
        badgeText: null,
        isLocked: false,
        lockedReason: null,
        createdAt: now,
        updatedAt: now
      },
      {
        code: 'stk_push',
        name: 'M-Pesa STK Push (Express)',
        description: 'Automated phone prompt pop-up (Locked)',
        icon: 'Smartphone',
        type: 'automated_gateway',
        isEnabled: false,
        displayOrder: 6,
        allowedScopes: JSON.stringify([]),
        minOrderAmount: 1,
        maxOrderAmount: null,
        restrictedCategoryIds: JSON.stringify([]),
        allowedRoles: JSON.stringify([]),
        paybillOrTill: '174379',
        accountNumber: null,
        accountName: 'COMRADES360',
        instructions: null,
        requireProofUpload: false,
        badgeText: 'Locked',
        isLocked: true,
        lockedReason: 'Permanently disabled across platform',
        createdAt: now,
        updatedAt: now
      }
    ];

    for (const method of defaults) {
      const [existing] = await queryInterface.sequelize.query(
        'SELECT id FROM payment_methods WHERE code = :code LIMIT 1',
        { replacements: { code: method.code } }
      );
      if (existing.length === 0) {
        await queryInterface.bulkInsert('payment_methods', [method]);
        console.log(`🌱 Seeded payment method: ${method.code}`);
      }
    }
  },

  async down(queryInterface) {
    await queryInterface.dropTable('payment_methods');
  }
};
