const express = require('express');
const router = express.Router();
const { auth, adminOnly, optionalAuth } = require('../../../middleware/auth');
const voucherPackageController = require('../controllers/voucherPackage.controller');
const voucherController = require('../controllers/voucher.controller');

// ── Public Storefront Routes ───────────────────────────────────────────────
router.get('/packages/active', voucherPackageController.getActivePackages);
router.post('/purchase', optionalAuth, (req, res) => voucherController.initiatePurchase(req, res));
router.get('/status/:voucherId', (req, res) => voucherController.checkPaymentStatus(req, res));
router.post('/validate', optionalAuth, (req, res) => voucherController.validateForCheckout(req, res));
router.post('/request-otp', optionalAuth, (req, res) => voucherController.requestRedemptionOtp(req, res));
router.post('/verify-otp', optionalAuth, (req, res) => voucherController.verifyRedemptionOtp(req, res));
router.post('/lookup', (req, res) => voucherController.lookupVoucher(req, res));

// ── Customer / Account Routes ──────────────────────────────────────────────
router.get('/my', auth, (req, res) => voucherController.myVouchers(req, res));
router.post('/claim', auth, (req, res) => voucherController.claimGuestVoucher(req, res));

// ── Admin Routes ───────────────────────────────────────────────────────────
// Package management
router.get('/packages', auth, adminOnly, (req, res) => voucherPackageController.listPackages(req, res));
router.post('/packages', auth, adminOnly, (req, res) => voucherPackageController.createPackage(req, res));
router.put('/packages/:id', auth, adminOnly, (req, res) => voucherPackageController.updatePackage(req, res));
router.delete('/packages/:id', auth, adminOnly, (req, res) => voucherPackageController.deletePackage(req, res));

// Voucher instance management
router.get('/admin/all', auth, adminOnly, (req, res) => voucherController.getAllVouchers(req, res));
router.post('/admin/issue', auth, adminOnly, (req, res) => voucherController.directIssue(req, res));
router.post('/admin/:id/adjust', auth, adminOnly, (req, res) => voucherController.adjustBalance(req, res));
router.post('/admin/:id/extend', auth, adminOnly, (req, res) => voucherController.extendExpiry(req, res));
router.post('/admin/:id/revoke', auth, adminOnly, (req, res) => voucherController.revokeVoucher(req, res));
router.post('/admin/:id/restore', auth, adminOnly, (req, res) => voucherController.restoreVoucher(req, res));
router.post('/admin/:id/resend', auth, adminOnly, (req, res) => voucherController.resendNotification(req, res));
router.post('/admin/:id/approve-payment', auth, adminOnly, (req, res) => voucherController.approveManualPayment(req, res));
router.post('/admin/:id/reject-payment', auth, adminOnly, (req, res) => voucherController.rejectManualPayment(req, res));
router.get('/admin/redemptions', auth, adminOnly, (req, res) => voucherController.getRedemptionLedger(req, res));
router.get('/admin/analytics', auth, adminOnly, (req, res) => voucherController.getAnalytics(req, res));

module.exports = router;

