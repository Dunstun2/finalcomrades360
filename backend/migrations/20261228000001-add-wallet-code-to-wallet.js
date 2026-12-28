'use strict';

const crypto = require('crypto');

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGITS = '23456789';
const ALPHANUM = `${LETTERS}${DIGITS}`;

const generateCandidateCode = (usedSet) => {
  for (let attempt = 0; attempt < 50; attempt++) {
    const chars = [];
    for (let i = 0; i < 4; i++) {
      chars.push(DIGITS[crypto.randomInt(DIGITS.length)]);
      chars.push(LETTERS[crypto.randomInt(LETTERS.length)]);
    }
    while (chars.length < 9) {
      chars.push(ALPHANUM[crypto.randomInt(ALPHANUM.length)]);
    }
    for (let i = chars.length - 1; i > 0; i--) {
      const j = crypto.randomInt(i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    const code = chars.join('');
    if (!usedSet.has(code)) {
      usedSet.add(code);
      return code;
    }
  }
  throw new Error('Could not generate unique walletCode');
};

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const tableInfo = await queryInterface.describeTable('Wallet');
    if (!tableInfo.walletCode) {
      await queryInterface.addColumn('Wallet', 'walletCode', {
        type: Sequelize.STRING(16),
        allowNull: true,
      });
    }

    // Backfill unique 9-char alphanumeric Wallet IDs for all existing wallets without one
    const [existingRows] = await queryInterface.sequelize.query(
      'SELECT id, walletCode FROM Wallet;'
    );
    const usedCodes = new Set(
      existingRows.map(r => r.walletCode).filter(Boolean).map(c => String(c).toUpperCase())
    );

    for (const row of existingRows) {
      if (!row.walletCode) {
        const code = generateCandidateCode(usedCodes);
        await queryInterface.sequelize.query(
          'UPDATE Wallet SET walletCode = :code WHERE id = :id;',
          { replacements: { code, id: row.id } }
        );
      }
    }

    const indexes = await queryInterface.showIndex('Wallet');
    const hasUniqueIndex = indexes.some(idx =>
      idx.name === 'idx_wallet_wallet_code' ||
      (idx.unique && Array.isArray(idx.fields) && idx.fields.some(f => f.attribute === 'walletCode'))
    );
    if (!hasUniqueIndex) {
      await queryInterface.addIndex('Wallet', ['walletCode'], {
        unique: true,
        name: 'idx_wallet_wallet_code'
      });
    }
  },

  down: async (queryInterface) => {
    try {
      await queryInterface.removeIndex('Wallet', 'idx_wallet_wallet_code');
    } catch (_) { }
    const tableInfo = await queryInterface.describeTable('Wallet');
    if (tableInfo.walletCode) {
      await queryInterface.removeColumn('Wallet', 'walletCode');
    }
  }
};
