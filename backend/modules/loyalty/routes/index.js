const express = require('express');
const { auth, adminOnly, requirePermission } = require('../../../middleware/auth');
const loyaltyController = require('../controllers/loyaltyController');
const earningRulesController = require('../controllers/earningRulesController');

const router = express.Router();

// ═══════════════════════════════════════════════════════════════════════════
// CUSTOMER ENDPOINTS
// ═══════════════════════════════════════════════════════════════════════════

// Get loyalty points configuration (public - for checkout display)
router.get('/config', (req, res) => loyaltyController.getConfig(req, res));

// Get customer's loyalty points summary
router.get('/my-summary', auth, (req, res) => loyaltyController.getMyLoyaltySummary(req, res));

// Get customer's transaction history
router.get('/my-transactions', auth, (req, res) => loyaltyController.getMyTransactions(req, res));

// Preview redemption (how much discount for X points)
router.get('/redemption-preview', auth, (req, res) => loyaltyController.getRedemptionPreview(req, res));

// Convert loyalty points to wallet balance
router.post('/convert-to-wallet', auth, (req, res) => loyaltyController.convertPointsToWallet(req, res));

module.exports = router;

// ═════════════════════════════════════════════════════════════════════════════
// ADMIN ROUTES ROUTER (exported separately for /api/admin/loyalty mounting)
// ═════════════════════════════════════════════════════════════════════════════
const adminRouter = express.Router();

adminRouter.get('/ledger', auth, adminOnly, (req, res) => loyaltyController.adminGetLedger(req, res));
adminRouter.get('/customers', auth, adminOnly, (req, res) => loyaltyController.adminGetAllCustomers(req, res));
adminRouter.get('/users/:userId', auth, adminOnly, (req, res) => loyaltyController.adminGetUserSummary(req, res));
adminRouter.get('/top-users', auth, adminOnly, (req, res) => loyaltyController.adminGetTopUsers(req, res));
adminRouter.get('/analytics', auth, adminOnly, (req, res) => loyaltyController.adminGetAnalytics(req, res));
adminRouter.post('/award-bonus', auth, adminOnly, (req, res) => loyaltyController.adminAwardBonus(req, res));
adminRouter.post('/adjust-points', auth, adminOnly, (req, res) => loyaltyController.adminAdjustPoints(req, res));
adminRouter.get('/config', auth, adminOnly, (req, res) => loyaltyController.adminGetConfig(req, res));
adminRouter.patch('/config/:key', auth, adminOnly, (req, res) => loyaltyController.adminUpdateConfig(req, res));

// Rules
adminRouter.get('/rules', auth, adminOnly, (req, res) => earningRulesController.getAllRules(req, res));
adminRouter.get('/rules/templates', auth, adminOnly, (req, res) => earningRulesController.getRuleTemplates(req, res));
adminRouter.get('/rules/summary', auth, adminOnly, (req, res) => earningRulesController.getRulesSummary(req, res));
adminRouter.get('/rules/:id', auth, adminOnly, (req, res) => earningRulesController.getRule(req, res));
adminRouter.post('/rules', auth, adminOnly, (req, res) => earningRulesController.createRule(req, res));
adminRouter.patch('/rules/:id', auth, adminOnly, (req, res) => earningRulesController.updateRule(req, res));
adminRouter.patch('/rules/:id/toggle', auth, adminOnly, (req, res) => earningRulesController.toggleRuleStatus(req, res));
adminRouter.delete('/rules/:id', auth, adminOnly, (req, res) => earningRulesController.deleteRule(req, res));

module.exports.adminRouter = adminRouter;
