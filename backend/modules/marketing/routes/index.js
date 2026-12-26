const express = require('express');
const { auth, checkRole } = require('../../../middleware/auth');
const { getShareUrl, redirectTracker, trackShare, myStats, lookupCustomer, getMarketerPublicDetails, getMyCustomers, getCustomerOrders, getLeaderboard, getMyCommissions } = require('../controllers/controller');
const { getMarketerWallet } = require('../../finance/controllers/marketerWallet.controller');
const { withdraw } = require('../../finance/controllers/wallet.controller');
const {
  getCampaigns,
  createCampaign,
  updateCampaign,
  deleteCampaign,
  getPendingApprovals,
  reviewCampaign
} = require('../controllers/campaign.controller');

const router = express.Router();

// Roles allowed for marketer endpoints — also allows admin oversight
const MARKETER_ROLES = ['marketer', 'admin', 'superadmin', 'super_admin'];
const ADMIN_ROLES = ['admin', 'superadmin', 'super_admin'];

// --- Campaign routes ---
// pending-approvals must be registered BEFORE /:id to prevent route shadowing
router.get('/campaigns/pending-approvals', auth, checkRole(ADMIN_ROLES), getPendingApprovals);
router.route('/campaigns')
  .get(auth, checkRole(MARKETER_ROLES), getCampaigns)
  .post(auth, checkRole(MARKETER_ROLES), createCampaign);
router.route('/campaigns/:id')
  .put(auth, checkRole(MARKETER_ROLES), updateCampaign)
  .delete(auth, checkRole(MARKETER_ROLES), deleteCampaign);
router.put('/campaigns/:id/review', auth, checkRole(ADMIN_ROLES), reviewCampaign);

// Marketer: generate platform share URLs
router.get('/share-url/:productId', auth, checkRole(MARKETER_ROLES), getShareUrl);

// Public redirect tracker (clicks)
router.get('/r', redirectTracker);

// Marketer: record a share action
router.post('/track-share', auth, checkRole(MARKETER_ROLES), trackShare);

// Marketer: my aggregated stats (includes weeklyEarnings, monthlyEarnings, lifetimeEarnings, timeSeries)
router.get('/stats/my', auth, checkRole(MARKETER_ROLES), myStats);

// Marketer: lookup customer by name or phone
router.get('/customer-lookup', auth, lookupCustomer);

// Public: get marketer details by referral code
router.get('/ref-details/:code', getMarketerPublicDetails);

// Wallet (admin can inspect marketer wallet for oversight)
router.get('/wallet', auth, checkRole(MARKETER_ROLES), getMarketerWallet);
router.post('/wallet/withdraw', auth, checkRole(MARKETER_ROLES), withdraw);

// Test route
router.get('/test-ok', (req, res) => res.json({ ok: true }));

// Customers
router.get('/my-customers', auth, checkRole(MARKETER_ROLES), getMyCustomers);
router.get('/customers/:customerId/orders', auth, checkRole(MARKETER_ROLES), getCustomerOrders);
router.get('/leaderboard', auth, getLeaderboard);
router.get('/commissions', auth, checkRole(MARKETER_ROLES), getMyCommissions);

module.exports = router;
