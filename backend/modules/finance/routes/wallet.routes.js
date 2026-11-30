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
  convertEarnings
} = require('../controllers/wallet.controller');
const router = express.Router();

// Customer: view own wallet
router.get('/', auth, getWallet);

// Customer: submit a deposit request
router.post('/deposit/request', auth, requestDeposit);

// Customer: convert/transfer earnings from Seller/Marketer/Delivery into Customer shopping balance
router.post('/convert-earnings', auth, convertEarnings);

// Admin: view pending deposit requests
router.get('/deposit/pending', auth, checkRole('admin', 'superadmin', 'super_admin', 'finance_manager'), getPendingDeposits);

// Admin: confirm a deposit request → credits balance
router.post('/deposit/:txId/confirm', auth, checkRole('admin', 'superadmin', 'super_admin', 'finance_manager'), confirmDeposit);

// Admin: reject a deposit request
router.post('/deposit/:txId/reject', auth, checkRole('admin', 'superadmin', 'super_admin', 'finance_manager'), rejectDeposit);

// Admin: direct credit (top-up bypass, legacy)
router.post('/credit', auth, checkRole('admin', 'superadmin', 'super_admin', 'finance_manager'), creditWallet);

// Customer: withdraw to M-Pesa/bank
router.post('/withdraw', auth, withdraw);

// Customer: buy airtime from wallet
router.post('/airtime', auth, buyAirtime);

module.exports = router;

