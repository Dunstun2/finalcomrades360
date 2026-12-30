const express = require('express');
const router = express.Router();
const { auth, adminOnly } = require('../../../middleware/auth');
const sellerController = require('../controllers/sellerManagement.controller');

// ═══════════════════════════════════════════════════════════
// SELLER MANAGEMENT ROUTES (Admin Only)
// ═══════════════════════════════════════════════════════════

// Get all sellers with filtering and pagination
router.get('/sellers', auth, adminOnly, sellerController.getAllSellers);

// Get seller analytics
router.get('/sellers/analytics', auth, adminOnly, sellerController.getSellerAnalytics);

// Get detailed seller information
router.get('/sellers/:sellerId', auth, adminOnly, sellerController.getSellerDetails);

// Get unified seller inventory, offerings & earnings history
router.get('/sellers/:sellerId/history', auth, adminOnly, sellerController.getSellerInventoryHistory);

// Get seller's products
router.get('/sellers/:sellerId/products', auth, adminOnly, sellerController.getSellerProducts);

// Get seller's orders
router.get('/sellers/:sellerId/orders', auth, adminOnly, sellerController.getSellerOrders);

// Get seller's transactions/earnings
router.get('/sellers/:sellerId/transactions', auth, adminOnly, sellerController.getSellerTransactions);

// Suspend/unsuspend seller
router.patch('/sellers/:sellerId/suspend', auth, adminOnly, sellerController.suspendSeller);

// Verify/unverify seller
router.patch('/sellers/:sellerId/verify', auth, adminOnly, sellerController.verifySeller);

module.exports = router;
