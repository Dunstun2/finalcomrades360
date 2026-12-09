const express = require('express');
const { auth, adminOnly, requirePermission } = require('../../../middleware/auth');
const loyaltyController = require('../controllers/loyaltyController');
const earningRulesController = require('../controllers/earningRulesController');

const router = express.Router();

// ═══════════════════════════════════════════════════════════════════════════
// CUSTOMER ENDPOINTS
// ═══════════════════════════════════════════════════════════════════════════

// Get customer's loyalty points summary
router.get('/my-summary', auth, (req, res) => loyaltyController.getMyLoyaltySummary(req, res));

// Get customer's transaction history
router.get('/my-transactions', auth, (req, res) => loyaltyController.getMyTransactions(req, res));

// Preview redemption (how much discount for X points)
router.get('/redemption-preview', auth, (req, res) => loyaltyController.getRedemptionPreview(req, res));

// ═══════════════════════════════════════════════════════════════════════════
// ADMIN ENDPOINTS - LOYALTY MANAGEMENT
// ═══════════════════════════════════════════════════════════════════════════

// Get all loyalty ledger entries with filtering
router.get('/admin/ledger', auth, adminOnly, (req, res) => loyaltyController.adminGetLedger(req, res));

// Get specific user's loyalty summary
router.get('/admin/users/:userId', auth, adminOnly, (req, res) => loyaltyController.adminGetUserSummary(req, res));

// Get top earning users (leaderboard)
router.get('/admin/top-users', auth, adminOnly, (req, res) => loyaltyController.adminGetTopUsers(req, res));

// Get loyalty analytics
router.get('/admin/analytics', auth, adminOnly, (req, res) => loyaltyController.adminGetAnalytics(req, res));

// Award bonus points to user
router.post('/admin/award-bonus', auth, adminOnly, (req, res) => loyaltyController.adminAwardBonus(req, res));

// Adjust points for user
router.post('/admin/adjust-points', auth, adminOnly, (req, res) => loyaltyController.adminAdjustPoints(req, res));

// Get loyalty configuration
router.get('/admin/config', auth, adminOnly, (req, res) => loyaltyController.adminGetConfig(req, res));

// Update loyalty configuration
router.patch('/admin/config/:key', auth, adminOnly, (req, res) => loyaltyController.adminUpdateConfig(req, res));

// ═══════════════════════════════════════════════════════════════════════════
// ADMIN ENDPOINTS - EARNING RULES
// ═══════════════════════════════════════════════════════════════════════════

// Get all earning rules
router.get('/admin/rules', auth, adminOnly, (req, res) => earningRulesController.getAllRules(req, res));

// Get rule templates with examples
router.get('/admin/rules/templates', auth, adminOnly, (req, res) => earningRulesController.getRuleTemplates(req, res));

// Get active rules summary and statistics
router.get('/admin/rules/summary', auth, adminOnly, (req, res) => earningRulesController.getRulesSummary(req, res));

// Get specific rule
router.get('/admin/rules/:id', auth, adminOnly, (req, res) => earningRulesController.getRule(req, res));

// Create new earning rule
router.post('/admin/rules', auth, adminOnly, (req, res) => earningRulesController.createRule(req, res));

// Update earning rule
router.patch('/admin/rules/:id', auth, adminOnly, (req, res) => earningRulesController.updateRule(req, res));

// Toggle rule active/inactive
router.patch('/admin/rules/:id/toggle', auth, adminOnly, (req, res) => earningRulesController.toggleRuleStatus(req, res));

// Delete earning rule
router.delete('/admin/rules/:id', auth, adminOnly, (req, res) => earningRulesController.deleteRule(req, res));

module.exports = router;
