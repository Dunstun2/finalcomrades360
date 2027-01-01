const express = require('express');
const { Op } = require('sequelize');
const { User, Order, Subscription, Plan, SubscriptionInvoice, SubscriptionEvent } = require('../../../database/models.registry');
const { createNotification, sendCustomerNotificationAcrossChannels } = require('../../../utils/notificationHelpers');
const {
  getAllUsers,
  getPendingProducts,
  approveProduct,
  updateUserRole,
  setProductFlashSale,
  getAllProductsAdmin,
  notifySellerForProduct,
  deleteProduct,
  listDeletionRequests,
  approveDeletionRequest,
  denyDeletionRequest,
  rejectProduct,
  requestProductChanges,
  editAndApproveProduct,
  listCommissionsAdmin,
  bulkPayCommissions,
  bulkCancelCommissions,
  referralAnalytics,
  listMarketers,
  suspendMarketer,
  reactivateMarketer,
  suspendSeller,
  reactivateSeller,
  suspendDeliveryAgent,
  reactivateDeliveryAgent,
  suspendUserRoleGeneric,
  reactivateUserRoleGeneric,
  revokeReferralCode,
  assignReferralCode,
  updateProductCommissionRate,
  batchUpdateCategoryCommissionRate,
  getInventoryOverview,
  getInventoryItems,
  getLowStockAlerts,
  updateStockLevels,
  bulkUpdateStock,
  getProductAnalytics,
  getTopPerformingProducts,
  getProductPerformanceMetrics,
  getOrderAnalytics,
  bulkUpdateProducts,
  bulkUpdateCategories,
  bulkUpdatePrices,
  bulkUpdateStatus,
  getQualityMetrics,
  flagProductForReview,
  getFlaggedProducts,
  updateProductQualityScore,
  createCategoryPromotion,
  getPromotionAnalytics,
  manageFeaturedProducts,
  updateSearchPriority,
  getUserAnalytics,
  createUser,
  updateUser,
  updateVendorFastFoodFees,
  deleteUser,
  restoreUser,
  getSearchAnalytics,
  getRevenueAnalytics,
  verifyAdminPassword,
  getPlatformWalletDetails,
  withdrawPlatformFunds,
  getAdminCreatedItems,
  getItemPerformanceAnalytics
} = require('../controllers/controller');

const { auth, adminOnly, adminOrLogistics, adminOrLogisticsOrSeller, adminOrFinance } = require('../../../middleware/auth');
const {
  adminListDeliveryAgents,
  getAvailableAgentsForOrder,
  adminGetGlobalMapData,
  adminApproveRequest,
  adminRejectRequest,
  adminBulkApproveRequests,
  adminBulkRejectRequests,
  getAdminAgentDetail,
  getAdminAgentHistory,
  toggleAgentActiveStatus
} = require('../../delivery/controllers/controller');
const { getConfig, updateConfig } = require('../../platform/controllers/config.controller');
const adminHeroPromotionRoutes = require('./heroPromotion.routes');

// Import payment verification functions

const router = express.Router();

// Authentication is required for all routes
router.use(auth);

// Public / General Logistics access
router.get('/config/:key', adminOrLogistics, getConfig);
router.post('/config/:key', adminOnly, updateConfig);

// User management (Admin Only)
router.get('/users', adminOnly, getAllUsers);
router.post('/users', adminOnly, createUser);
router.patch('/users/:userId', adminOnly, updateUser);
router.delete('/users/:userId', adminOnly, deleteUser);
router.post('/users/:userId/restore', adminOnly, restoreUser);
router.get('/users/deletion-requests', adminOnly, listDeletionRequests);
router.post('/users/:userId/deletion-approve', adminOnly, approveDeletionRequest);
router.post('/users/:userId/deletion-deny', adminOnly, denyDeletionRequest);
router.patch('/users/:userId/role', adminOnly, updateUserRole);

// Product management (Admin Only)
router.get('/products/pending', adminOnly, getPendingProducts);
router.get('/products', adminOnly, getAllProductsAdmin);
router.patch('/products/:productId/approve', adminOnly, approveProduct);
router.patch('/products/:productId/reject', adminOnly, rejectProduct);
router.patch('/products/:productId/request-changes', adminOnly, requestProductChanges);
router.patch('/products/:productId/edit-approve', adminOnly, editAndApproveProduct);
router.get('/products/deletion-requests', adminOnly, listDeletionRequests);
router.post('/products/deletion-approve', adminOnly, approveDeletionRequest);
router.post('/products/deletion-deny', adminOnly, denyDeletionRequest);
router.delete('/products/:productId', adminOnly, deleteProduct);
router.patch('/products/:productId/flash-sale', adminOnly, setProductFlashSale);
router.post('/products/:productId/notify', adminOnly, notifySellerForProduct);

// Commission rate management
router.patch('/products/:productId/commission-rate', adminOnly, updateProductCommissionRate);
router.patch('/categories/:categoryId/commission-rate', adminOnly, batchUpdateCategoryCommissionRate);

// Commissions management
router.get('/commissions', adminOrFinance, listCommissionsAdmin);
router.post('/commissions/pay-bulk', adminOrFinance, bulkPayCommissions);
router.post('/commissions/cancel-bulk', adminOrFinance, bulkCancelCommissions);

// Referral analytics
router.get('/referrals/analytics', adminOrFinance, referralAnalytics);

// Marketer management
router.get('/marketers', adminOnly, listMarketers);
router.post('/marketers/:userId/suspend', adminOnly, suspendMarketer);
router.post('/marketers/:userId/reactivate', adminOnly, reactivateMarketer);
router.post('/marketers/:userId/referral/revoke', adminOnly, revokeReferralCode);
router.post('/marketers/:userId/referral/assign', adminOnly, assignReferralCode);

// Seller management
router.post('/sellers/:userId/suspend', adminOnly, suspendSeller);
router.post('/sellers/:userId/reactivate', adminOnly, reactivateSeller);
router.patch('/sellers/:userId/fastfood-fees', adminOnly, updateVendorFastFoodFees);

// Delivery agents management
router.get('/delivery/agents', adminOrLogistics, adminListDeliveryAgents);
router.get('/delivery/agents/available/:orderId', adminOrLogistics, getAvailableAgentsForOrder);
router.get('/delivery/agents/:agentId/detail', adminOrLogistics, getAdminAgentDetail);
router.get('/delivery/agents/:agentId/history', adminOrLogistics, getAdminAgentHistory);
router.patch('/delivery/agents/:agentId/toggle-status', adminOrLogistics, toggleAgentActiveStatus);
router.post('/delivery/agents/:userId/suspend', adminOnly, suspendDeliveryAgent);
router.post('/delivery/agents/:userId/reactivate', adminOnly, reactivateDeliveryAgent);
router.get('/delivery/global-map-data', adminOrLogistics, adminGetGlobalMapData);
router.post('/delivery/requests/bulk-approve', adminOrLogistics, adminBulkApproveRequests);
router.post('/delivery/requests/bulk-reject', adminOrLogistics, adminBulkRejectRequests);
router.post('/delivery/requests/:taskId/approve', adminOrLogistics, adminApproveRequest);
router.post('/delivery/requests/:taskId/reject', adminOrLogistics, adminRejectRequest);

// Generic role-based suspension
router.post('/users/:userId/roles/suspend', adminOnly, suspendUserRoleGeneric);
router.post('/users/:userId/roles/reactivate', adminOnly, reactivateUserRoleGeneric);

// User Analytics
router.get('/analytics/users', adminOnly, getUserAnalytics);

// Advanced inventory management
router.get('/inventory/overview', adminOrLogisticsOrSeller, getInventoryOverview);
router.get('/inventory/items', adminOrLogisticsOrSeller, getInventoryItems);
router.get('/inventory/on-behalf-items', adminOnly, getAdminCreatedItems);
router.get('/inventory/low-stock-alerts', adminOrLogisticsOrSeller, getLowStockAlerts);
router.patch('/products/:productId/stock', adminOrLogisticsOrSeller, updateStockLevels);
router.post('/inventory/bulk-update-stock', adminOrLogistics, bulkUpdateStock);

// Product analytics
router.get('/analytics/products', adminOnly, getProductAnalytics);
router.get('/analytics/top-products', adminOnly, getTopPerformingProducts);
router.get('/analytics/item-performance', adminOnly, getItemPerformanceAnalytics);
router.get('/orders/analytics', adminOnly, getOrderAnalytics);
router.get('/products/:productId/performance', adminOnly, getProductPerformanceMetrics);

// Bulk operations
router.post('/products/bulk-update', adminOnly, bulkUpdateProducts);
router.post('/products/bulk-update-categories', adminOnly, bulkUpdateCategories);
router.post('/products/bulk-update-prices', adminOnly, bulkUpdatePrices);
router.post('/products/bulk-update-status', adminOnly, bulkUpdateStatus);

// Quality monitoring
router.get('/quality/metrics', adminOnly, getQualityMetrics);
router.post('/products/:productId/flag', adminOnly, flagProductForReview);
router.get('/products/flagged', adminOnly, getFlaggedProducts);
router.patch('/products/:productId/quality-score', adminOnly, updateProductQualityScore);

// Advanced promotions
router.use('/hero-promotions', adminHeroPromotionRoutes);
router.post('/promotions/category', adminOnly, createCategoryPromotion);
router.get('/promotions/analytics', adminOnly, getPromotionAnalytics);
router.patch('/products/:productId/featured', adminOnly, manageFeaturedProducts);

// Search and discovery
router.patch('/products/:productId/search-priority', adminOnly, updateSearchPriority);
router.get('/analytics/search', adminOnly, getSearchAnalytics);
router.get('/analytics/revenue', adminOrFinance, getRevenueAnalytics);
router.get('/finance/platform-wallet', adminOrFinance, getPlatformWalletDetails);
router.post('/finance/platform-wallet/withdraw', adminOnly, withdrawPlatformFunds);

// Withdrawal management endpoints
const { getAdminWithdrawals, approveWithdrawal, rejectWithdrawal, getAdminWithdrawalStats } = require('../../finance/controllers/wallet.controller');
router.get('/wallet/withdrawals', adminOrFinance, getAdminWithdrawals);
router.get('/wallet/withdrawals/stats', adminOrFinance, getAdminWithdrawalStats);
router.post('/wallet/withdrawals/:txId/approve', adminOrFinance, approveWithdrawal);
router.post('/wallet/withdrawals/:txId/reject', adminOrFinance, rejectWithdrawal);

router.post('/verify-password', adminOnly, verifyAdminPassword);

// ============================================
// PAYMENT VERIFICATION ROUTES
// ============================================

// Get payment verifications (supports filtering by status: pending, rejected, approved, all)
router.get(['/payments/pending-verification', '/payments/pending'], adminOnly, async (req, res) => {
  try {
    const { status: filterStatus } = req.query;

    const whereClause = {
      paymentType: 'prepay',
      needsPaymentVerification: true
    };

    if (filterStatus === 'rejected') {
      whereClause.paymentVerificationStatus = 'rejected';
    } else if (filterStatus === 'approved') {
      whereClause.paymentVerificationStatus = 'approved';
    } else if (filterStatus === 'all') {
      // return all statuses
    } else {
      // Default: pending verification
      whereClause.paymentVerificationStatus = {
        [Op.or]: [null, 'pending']
      };
    }

    const pendingOrders = await Order.findAll({
      where: whereClause,
      include: [
        {
          model: User,
          as: 'user',
          attributes: ['id', 'name', 'email', 'phone']
        },
        {
          model: Subscription,
          as: 'subscription',
          include: [
            {
              model: Plan,
              as: 'plan',
              attributes: ['id', 'name', 'description']
            },
            {
              model: SubscriptionEvent,
              as: 'events',
              separate: true,
              order: [['createdAt', 'DESC']]
            }
          ]
        }
      ],
      order: [['updatedAt', 'DESC']]
    });

    const formattedOrders = pendingOrders.map(order => {
      // Prioritize guestData for display (which includes registered user info stored during order creation)
      let customerInfo = null;
      if (order.guestData) {
        customerInfo = {
          name: order.guestData.name,
          email: order.guestData.email,
          phone: order.guestData.phone,
          userId: order.guestData.userId || order.userId
        };
      } else if (order.user) {
        customerInfo = {
          name: order.user.name,
          email: order.user.email,
          phone: order.user.phone,
          userId: order.user.id
        };
      }

      const isResubmitted = !!(order.paymentRejectionReason && (order.paymentVerificationStatus === 'pending' || order.paymentVerificationStatus === null));
      const allEvents = order.subscription?.events || [];
      const customerMessages = allEvents.filter(e => ['AppealSubmitted', 'AdminMessage'].includes(e.eventType));
      const latestMessage = customerMessages[0] || null;

      return {
        orderId: order.id,
        orderNumber: order.orderNumber,
        subscriptionId: order.subscriptionId,
        amount: order.total,
        paymentSubType: order.paymentSubType,
        paymentProofUrl: order.paymentProofUrl,
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
        paymentVerificationStatus: order.paymentVerificationStatus || 'pending',
        paymentRejectionReason: order.paymentRejectionReason,
        paymentVerifiedAt: order.paymentVerifiedAt,
        isResubmitted,
        customerInfo: customerInfo,
        user: order.user,
        planName: order.subscription?.plan?.name || (order.subscription ? 'Custom Meal Plan' : 'Unknown Plan'),
        planDescription: order.subscription?.plan?.description || '',
        subscriptionStatus: order.subscription?.status,
        customerMessages,
        latestMessage
      };
    });

    // Also surface guest Pending subscriptions that don't have a payment Order yet
    // when viewing 'pending' or 'all' (never pollute 'rejected' / 'approved' views).
    let guestSubItems = [];
    if (!filterStatus || filterStatus === 'all' || filterStatus === 'pending') {
      const coveredSubIds = new Set(pendingOrders.map(o => o.subscriptionId).filter(Boolean));
      const guestPendingSubs = await Subscription.findAll({
        where: {
          status: 'Pending',
          userId: null, // guest only
          ...(coveredSubIds.size > 0 ? { id: { [Op.notIn]: Array.from(coveredSubIds) } } : {})
        },
        include: [
          { model: Plan, as: 'plan', required: false },
          { model: User, as: 'user', required: false }
        ],
        order: [['createdAt', 'DESC']]
      });

      guestSubItems = guestPendingSubs.map(sub => ({
        orderId: `sub-${sub.id}`,         // virtual ID so the frontend can distinguish
        orderNumber: `GSUB-${sub.id}`,
        subscriptionId: sub.id,
        amount: sub.costProjectionSnapshot?.totals?.finalTotal
          ? Math.round(sub.costProjectionSnapshot.totals.finalTotal)
          : (sub.customPrice || sub.plan?.price || 0),
        paymentSubType: 'Guest Subscription — Awaiting Payment Proof',
        paymentProofUrl: null,
        createdAt: sub.createdAt,
        updatedAt: sub.updatedAt,
        paymentVerificationStatus: 'pending',
        paymentRejectionReason: null,
        paymentVerifiedAt: null,
        isResubmitted: false,
        customerInfo: { name: sub.guestName, email: sub.guestEmail, phone: sub.guestPhone },
        user: null,
        planName: sub.plan?.name || 'Custom Meal Plan',
        planDescription: sub.plan?.description || '',
        subscriptionStatus: sub.status,
        customerMessages: [],
        latestMessage: null
      }));
    }

    res.json([...formattedOrders, ...guestSubItems]);
  } catch (error) {
    console.error('Error fetching pending payments:', error);
    res.status(500).json({ error: 'Failed to fetch pending payments' });
  }
});

// Approve payment
router.post('/payments/approve', adminOnly, async (req, res) => {
  try {
    const { subscriptionId } = req.body;
    let { orderId } = req.body;

    if (!subscriptionId) {
      return res.status(400).json({ error: 'subscriptionId is required' });
    }

    let targetOrder = null;
    const isVirtualGuestEntry = orderId && String(orderId).startsWith('sub-');
    if (isVirtualGuestEntry) {
      orderId = null;
    }

    if (orderId) {
      targetOrder = await Order.findByPk(orderId);
      if (!targetOrder) {
        return res.status(404).json({ error: 'Payment order not found' });
      }
      if (targetOrder.subscriptionId && Number(targetOrder.subscriptionId) !== Number(subscriptionId)) {
        return res.status(400).json({ error: 'Payment order does not belong to this subscription' });
      }
      if (targetOrder.paymentVerificationStatus === 'approved') {
        return res.status(400).json({ error: 'This payment has already been approved' });
      }
    } else {
      // Find the active pending payment order for this subscription
      targetOrder = await Order.findOne({
        where: {
          subscriptionId,
          needsPaymentVerification: true,
          paymentVerificationStatus: { [Op.or]: [null, 'pending'] }
        },
        order: [['createdAt', 'DESC']]
      });

      if (!targetOrder) {
        return res.status(400).json({
          error: 'No pending payment verification found for this subscription. Payment proof must be submitted and approved before the subscription can be activated.'
        });
      }
      orderId = targetOrder.id;
    }

    // Require an uploaded payment proof before approving/activating
    const hasUploadedProof = Boolean(
      targetOrder.paymentProofUrl &&
      String(targetOrder.paymentProofUrl).trim() !== '' &&
      targetOrder.paymentProofUrl !== 'pending_stk_push'
    );
    if (!hasUploadedProof) {
      return res.status(400).json({
        error: 'Cannot approve: customer has not submitted a payment proof screenshot yet.'
      });
    }

    // Update order payment verification status
    await Order.update({
      paymentVerificationStatus: 'approved',
      paymentVerifiedAt: new Date(),
      paymentVerifiedBy: req.user.id,
      paymentConfirmed: true,
      paymentRejectionReason: null,
      status: targetOrder.status === 'order_placed' ? 'processing' : targetOrder.status
    }, {
      where: { id: orderId }
    });

    // Load subscription + plan to correctly apply trial period (Bug #2)
    const subscription = await Subscription.findByPk(subscriptionId, {
      include: [
        { model: Plan, as: 'plan' },
        { model: User, as: 'user' }
      ]
    });

    if (!subscription) {
      return res.status(404).json({ error: 'Subscription not found' });
    }

    const trialDays = subscription.plan?.trialPeriodDays || 0;
    const newStatus = trialDays > 0 ? 'Trial' : 'Active';
    const now = new Date();

    await subscription.update({
      status: newStatus,
      activatedAt: now,
      // Stamp trial end if applicable
      ...(trialDays > 0 ? {
        trialEndsAt: new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000)
      } : {})
    });

    // Update existing pending SubscriptionInvoice or create a valid one (ENUM strictly accepts 'wallet' | 'mpesa')
    try {
      const order = await Order.findByPk(orderId);
      const { SubscriptionEvent } = require('../../../database/models.registry');
      const resolvedPaymentMethod = String(order?.paymentSubType || order?.paymentMethod || '')
        .toLowerCase()
        .includes('wallet')
        ? 'wallet'
        : 'mpesa';
      const pendingInvoice = await SubscriptionInvoice.findOne({
        where: { subscriptionId, status: 'pending' },
        order: [['createdAt', 'DESC']]
      });

      if (pendingInvoice) {
        await pendingInvoice.update({
          amount: order?.total ?? pendingInvoice.amount,
          status: 'paid',
          paidAt: now,
          paymentReference: order?.orderNumber || String(orderId),
          paymentMethod: resolvedPaymentMethod
        });
      } else {
        await SubscriptionInvoice.create({
          subscriptionId,
          amount: order?.total || subscription.customPrice || subscription.plan?.price || 0,
          status: 'paid',
          paidAt: now,
          paymentReference: order?.orderNumber || String(orderId),
          dueDate: now,
          paymentMethod: resolvedPaymentMethod
        });
      }

      await SubscriptionEvent.create({
        subscriptionId,
        userId: subscription.userId || null,
        eventType: 'PaymentApproved',
        performedBy: req.user.id,
        reason: 'Admin verified and approved payment proof',
        metadata: {
          orderId,
          orderNumber: order?.orderNumber || null,
          amount: order?.total || subscription.customPrice || subscription.plan?.price || 0
        }
      });
    } catch (invoiceErr) {
      console.error('[Approve] Failed to update/create SubscriptionInvoice or event:', invoiceErr);
    }

    // Trigger same-day meal generation immediately if this is a meal subscription
    if (!subscription.plan || subscription.plan.type === 'meal') {
      try {
        const MealSubscriptionService = require('../../subscriptions/services/MealSubscriptionService');
        const todayDateStr = new Date().toISOString().split('T')[0];
        MealSubscriptionService.generateDailyOccurrences(todayDateStr, {
          isSameDay: true,
          subscriptionId: subscription.id
        }).catch(err => {
          console.error(`[Approve] Failed to generate same-day occurrences for Sub #${subscription.id}:`, err);
        });
      } catch (mealGenErr) {
        console.error('[Approve] Error scheduling same-day meal generation:', mealGenErr);
      }
    }

    // Reactivate seller benefits if seller plan (Bug #3)
    if (subscription.plan?.type === 'seller' && subscription.userId) {
      try {
        const SellerSubscriptionService = require('../../subscriptions/services/SellerSubscriptionService');
        await SellerSubscriptionService.reactivateSellerBenefits(subscription.userId);
      } catch (sellerErr) {
        console.error('[Approve] Failed to reactivate seller benefits:', sellerErr);
      }
    }

    // Audit log (Bug #21)
    console.log(`[ADMIN_AUDIT] Payment approved by admin ${req.user.id} (${req.user.name || req.user.email}) for subscription ${subscriptionId}, order ${orderId}, status set to ${newStatus}`);

    // Send notification — supports both registered users and guests (Bug #4)
    try {
      const planName = subscription.plan?.name || 'your subscription';
      const approvalMsg = `Hello {name}, great news! 🎉\n\nYour payment for the "{planName}" subscription plan has been verified and approved!\n\nYour subscription is now ${newStatus === 'Trial' ? 'in TRIAL mode' : 'ACTIVE'} and you can start enjoying all the benefits immediately.\n\nThank you for choosing Comrades360!`;

      if (subscription.user) {
        // Registered user
        await sendCustomerNotificationAcrossChannels('subscriptionPaymentApproved', {
          name: subscription.user.name,
          planName,
          title: 'Payment Approved! 🎉',
          type: 'success',
          defaultTemplate: approvalMsg
        }, subscription.user);
      } else if (subscription.guestEmail || subscription.guestPhone) {
        // Guest subscriber — send via whichever channels we have
        const guestRecipient = {
          name: subscription.guestName || 'Customer',
          email: subscription.guestEmail || null,
          phone: subscription.guestPhone || null
        };
        await sendCustomerNotificationAcrossChannels('subscriptionPaymentApproved', {
          name: guestRecipient.name,
          planName,
          title: 'Payment Approved! 🎉',
          type: 'success',
          defaultTemplate: approvalMsg
        }, guestRecipient);
      }
    } catch (notificationError) {
      console.error('Failed to send approval notification:', notificationError);
    }

    // Attempt same-day meal occurrence generation
    try {
      const MealSubscriptionService = require('../../subscriptions/services/MealSubscriptionService');
      const todayDateStr = new Date().toISOString().split('T')[0];
      MealSubscriptionService.generateDailyOccurrences(todayDateStr, {
        isSameDay: true,
        subscriptionId
      }).catch(err => {
        console.error(`[Admin] Failed to generate same-day occurrences for Sub #${subscriptionId}:`, err);
      });
    } catch (mealErr) {
      console.error('Error triggering same-day meal generation:', mealErr);
    }

    res.json({
      success: true,
      message: 'Payment approved and subscription activated',
      subscription: {
        id: subscription.id,
        status: newStatus,
        planName: subscription.plan?.name
      }
    });
  } catch (error) {
    console.error('Error approving payment:', error);
    res.status(500).json({ error: 'Failed to approve payment' });
  }
});

// Reject payment
router.post('/payments/reject', adminOnly, async (req, res) => {
  try {
    const { subscriptionId, reason } = req.body;
    let { orderId } = req.body;

    if (!reason || !reason.trim()) {
      return res.status(400).json({ error: 'A rejection reason is required.' });
    }

    const now = new Date();

    // Virtual GSUB entries use orderId "sub-<id>" and have no Order row yet
    if (orderId && String(orderId).startsWith('sub-')) {
      orderId = null;
    }

    // If orderId not provided, resolve from the subscription
    if (!orderId) {
      const pendingOrder = await Order.findOne({
        where: {
          subscriptionId,
          needsPaymentVerification: true,
          paymentVerificationStatus: { [Op.or]: [null, 'pending'] }
        },
        order: [['createdAt', 'DESC']]
      });
      if (pendingOrder) {
        orderId = pendingOrder.id;
      } else {
        // No pending payment exists — still allow rejection (cancel the subscription)
        // but log that there was no payment order to mark as rejected
        console.warn(`[ADMIN_AUDIT] Rejecting subscription ${subscriptionId} with no pending payment order (admin override)`);
      }
    }

    // Update order payment status if we have an order to update
    if (orderId) {
      await Order.update({
        paymentVerificationStatus: 'rejected',
        paymentRejectionReason: reason,
        paymentVerifiedAt: now,
        paymentVerifiedBy: req.user.id
      }, {
        where: { id: orderId }
      });
    }

    // Cancel subscription and record admin attribution
    await Subscription.update({
      status: 'Cancelled',
      cancelledAt: now,
      cancelledBy: 'admin',
      cancellationReason: `Payment rejected: ${reason}`
    }, {
      where: { id: subscriptionId }
    });

    try {
      const { SubscriptionEvent } = require('../../../database/models.registry');
      const existingSub = await Subscription.findByPk(subscriptionId, { attributes: ['id', 'userId'] });
      await SubscriptionEvent.create({
        subscriptionId,
        userId: existingSub?.userId || null,
        eventType: 'PaymentRejected',
        performedBy: req.user.id,
        reason,
        metadata: { orderId: orderId || null }
      });
    } catch (eventErr) {
      console.error('[Reject] Failed to log SubscriptionEvent:', eventErr);
    }

    // Audit log (Bug #21)
    console.log(`[ADMIN_AUDIT] Payment rejected by admin ${req.user.id} (${req.user.name || req.user.email}) for subscription ${subscriptionId}, order ${orderId}, reason: ${reason}`);

    // Get subscription details for notification
    const subscription = await Subscription.findByPk(subscriptionId, {
      include: [
        { model: Plan, as: 'plan' },
        { model: User, as: 'user' }
      ]
    });

    // Send rejection notification — supports registered users AND guests (Bug #4)
    try {
      const planName = subscription?.plan?.name || 'your subscription';
      const rejectionMsg = `Hello {name}, we regret to inform you that your payment for the "{planName}" subscription plan could not be verified. ❌\n\nReason: ${reason}\n\nPlease re-submit a valid payment proof or try a different payment method. If you believe this is a mistake, please contact our support team.\n\n— Comrades360 Team`;

      if (subscription?.user) {
        // Registered user
        await sendCustomerNotificationAcrossChannels('subscriptionPaymentRejected', {
          name: subscription.user.name,
          planName,
          reason,
          title: 'Payment Rejected ❌',
          type: 'alert',
          defaultTemplate: rejectionMsg
        }, subscription.user);
      } else if (subscription?.guestEmail || subscription?.guestPhone) {
        // Guest subscriber
        const guestRecipient = {
          name: subscription.guestName || 'Customer',
          email: subscription.guestEmail || null,
          phone: subscription.guestPhone || null
        };
        await sendCustomerNotificationAcrossChannels('subscriptionPaymentRejected', {
          name: guestRecipient.name,
          planName,
          reason,
          title: 'Payment Rejected ❌',
          type: 'alert',
          defaultTemplate: rejectionMsg
        }, guestRecipient);
      }
    } catch (notificationError) {
      console.error('Failed to send rejection notification:', notificationError);
    }

    res.json({
      success: true,
      message: 'Payment rejected and user notified',
      reason
    });
  } catch (error) {
    console.error('Error rejecting payment:', error);
    res.status(500).json({ error: 'Failed to reject payment' });
  }
});

// Send admin notification about new payment submission (Gap #7)
router.post('/payments/notify-admin', auth, async (req, res) => {
  try {
    const { orderId, subscriptionId, amount, paymentMethod, customerInfo } = req.body;

    console.log('🔔 New payment verification needed:', { orderId, subscriptionId, amount, paymentMethod, customerInfo });

    // Find all admin users and send them an in-app notification
    const admins = await User.findAll({
      where: {
        role: { [Op.in]: ['admin', 'superadmin', 'super_admin'] }
      },
      attributes: ['id', 'name', 'email', 'phone']
    });

    const planName = customerInfo?.planName || 'a subscription';
    const customerName = customerInfo?.name || 'A customer';
    const amountFormatted = `KES ${Number(amount || 0).toLocaleString()}`;

    const notifyPromises = admins.map(admin =>
      createNotification(
        admin.id,
        '🔔 New Payment Awaiting Verification',
        `${customerName} submitted a payment proof of ${amountFormatted} for "${planName}". Please review it in the Payment Verification queue.`,
        'subscription_payment_pending',
        { orderId, subscriptionId, amount, paymentMethod, customerInfo }
      ).catch(err => console.error(`Failed to notify admin ${admin.id}:`, err))
    );

    await Promise.allSettled(notifyPromises);

    res.json({ success: true, message: 'Admins notified', adminCount: admins.length });
  } catch (error) {
    console.error('Error notifying admin:', error);
    res.status(500).json({ error: 'Failed to notify admin' });
  }
});

module.exports = router;
