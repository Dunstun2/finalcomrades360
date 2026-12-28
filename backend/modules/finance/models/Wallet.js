const crypto = require('crypto');
const { DataTypes } = require('sequelize');
const { emitRealtimeUpdate } = require('../../../utils/realtimeEmitter');

const WALLET_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const WALLET_DIGITS = '23456789';
const WALLET_ALPHANUM = `${WALLET_LETTERS}${WALLET_DIGITS}`;

/**
 * Generate a 9-character (8-10 figure) alphanumeric Wallet ID guaranteed to contain
 * both uppercase letters and digits (e.g. "4K8M2P9X7").
 */
const buildCandidateWalletCode = (length = 9) => {
  const chars = [];
  // Guarantee at least 4 digits and 4 letters for a balanced alphanumeric ID
  for (let i = 0; i < 4; i++) {
    chars.push(WALLET_DIGITS[crypto.randomInt(WALLET_DIGITS.length)]);
    chars.push(WALLET_LETTERS[crypto.randomInt(WALLET_LETTERS.length)]);
  }
  while (chars.length < length) {
    chars.push(WALLET_ALPHANUM[crypto.randomInt(WALLET_ALPHANUM.length)]);
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
};

module.exports = (sequelize, DataTypes) => {

  const Wallet = sequelize.define("Wallet", {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.INTEGER, allowNull: false },
    walletCode: {
      type: DataTypes.STRING(16),
      allowNull: true,
      unique: true,
      comment: 'Unique 9-character auto-generated alphanumeric Wallet ID'
    },
    balance: { type: DataTypes.FLOAT, defaultValue: 0 },
    pendingBalance: { type: DataTypes.FLOAT, defaultValue: 0 },
    successBalance: { type: DataTypes.FLOAT, defaultValue: 0 }
  }, {
    freezeTableName: true,  // disables automatic pluralization
    timestamps: true
  });

  Wallet.generateUniqueWalletCode = async (transaction = null) => {
    for (let attempt = 0; attempt < 25; attempt++) {
      const candidate = buildCandidateWalletCode(9);
      const existing = await Wallet.findOne({
        where: { walletCode: candidate },
        attributes: ['id'],
        ...(transaction ? { transaction } : {})
      });
      if (!existing) return candidate;
    }
    throw new Error('Failed to generate unique walletCode');
  };

  Wallet.ensureWalletCode = async (wallet, transaction = null) => {
    if (!wallet) return null;
    if (wallet.walletCode) return wallet.walletCode;
    const code = await Wallet.generateUniqueWalletCode(transaction);
    await wallet.update({ walletCode: code }, transaction ? { transaction } : {});
    return code;
  };

  Wallet.beforeCreate(async (wallet, options) => {
    if (!wallet.walletCode) {
      wallet.walletCode = await Wallet.generateUniqueWalletCode(options?.transaction || null);
    }
  });

  Wallet.afterSave(async (wallet) => {
    emitRealtimeUpdate('users', { userId: wallet.userId });
  });

  Wallet.associate = (models) => {
    Wallet.belongsTo(models.User, {
      foreignKey: 'userId',
      as: 'user'
    });
  };

  return Wallet;
};
