const express = require('express');
const { auth, checkRole } = require('../../../middleware/auth');
const {
  getWallet,
  creditWallet,
  withdraw,
  buyAirtime,
  requestDeposit,
  confirmDeposit,
  rejectDeposit,
  getPendingDeposits,
  getDepositHistory,
  convertEarnings,
  lookupP2PRecipient,
  transferToCustomer,
  getAdminWallets,
  getAdminWalletDetails,
  adminAdjustWallet
} = require('../controllers/wallet.controller');
const router = express.Router();

// Customer: view own wallet
router.get('/', auth, getWallet);

// Customer: submit a deposit request
router.post('/deposit/request', auth, requestDeposit);

// Public: preview withdrawal fee for a given amount (no auth needed — no sensitive data)
router.get('/withdrawal-fee', async (req, res) => {
  try {
    const { amount } = req.query;
    if (!amount || isNaN(amount)) return res.json({ fee: 0, netAmount: Number(amount) || 0 });
    const { PlatformConfig } = require('../../../database/models.registry');
    const { calculateWithdrawalFee } = require('../../../utils/walletHelpers');
    const config = await PlatformConfig.findOne({ where: { key: 'finance_settings' } });
    const settings = config ? (typeof config.value === 'string' ? JSON.parse(config.value) : config.value) : {};
    const fee = calculateWithdrawalFee(Number(amount), settings);
    const netAmount = Math.max(0, Number(amount) - fee);
    res.json({ fee, netAmount, amount: Number(amount) });
  } catch (err) {
    res.json({ fee: 0, netAmount: Number(req.query.amount) || 0 });
  }
});

// Customer: convert/transfer earnings from Seller/Marketer/Delivery into Customer shopping balance
router.post('/convert-earnings', auth, convertEarnings);

// Customer: P2P zero-fee transfer to another customer's Main Wallet
router.get('/recipient-lookup', auth, lookupP2PRecipient);
router.post('/transfer-p2p', auth, transferToCustomer);

// Admin: view pending deposit requests
router.get('/deposit/pending', auth, checkRole('admin', 'superadmin', 'super_admin', 'finance_manager'), getPendingDeposits);

// Admin: deposit history (completed + cancelled)
router.get('/deposit/history', auth, checkRole('admin', 'superadmin', 'super_admin', 'finance_manager'), getDepositHistory);

// Admin: confirm a deposit request → credits balance
router.post('/deposit/:txId/confirm', auth, checkRole('admin', 'superadmin', 'super_admin', 'finance_manager'), confirmDeposit);

// Admin: reject a deposit request
router.post('/deposit/:txId/reject', auth, checkRole('admin', 'superadmin', 'super_admin', 'finance_manager'), rejectDeposit);

// Admin: direct credit (top-up bypass, legacy)
router.post('/credit', auth, checkRole('admin', 'superadmin', 'super_admin', 'finance_manager'), creditWallet);

// Admin: Wallet Management directory, ledger inspection, and credit/debit adjustments
router.get('/admin/wallets', auth, checkRole('admin', 'superadmin', 'super_admin', 'finance_manager'), getAdminWallets);
router.get('/admin/wallets/:userId', auth, checkRole('admin', 'superadmin', 'super_admin', 'finance_manager'), getAdminWalletDetails);
router.post('/admin/wallets/:userId/adjust', auth, checkRole('admin', 'superadmin', 'super_admin', 'finance_manager'), adminAdjustWallet);

// Customer: withdraw to M-Pesa/bank
router.post('/withdraw', auth, withdraw);

// Customer: buy airtime from wallet
router.post('/airtime', auth, buyAirtime);

module.exports = router;

