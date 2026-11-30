const express = require('express');
const router = express.Router();
const { auth, adminOnly, optionalAuth } = require('../../../middleware/auth');
const { validate } = require('../../../middleware/validation');
const SubscriptionController = require('../controllers/subscription.controller');
const DeletionController = require('../controllers/deletionController');
const {
  planSchema,
  updatePlanSchema,
  subscribeSchema,
  scheduleSchema,
  updateAddressSchema,
  userPlanSchema,
  updateUserPlanSchema
} = require('../validators/subscription.validator');

// ==========================================
// BENEFIT PACKAGES
// NOTE: Static paths MUST come before /:id param routes to avoid being captured
// ==========================================

// Customer-facing: get available packages (no auth required — public)
router.get('/benefit-packages/available', SubscriptionController.getAvailablePackages);

// Admin bulk import (static path, must be before /:id)
router.post('/benefit-packages/import', auth, adminOnly, SubscriptionController.importBenefitPackage);

// Admin CRUD
router.get('/benefit-packages', auth, adminOnly, SubscriptionController.getBenefitPackages);
router.post('/benefit-packages', auth, adminOnly, SubscriptionController.createBenefitPackage);
router.put('/benefit-packages/:id', auth, adminOnly, SubscriptionController.updateBenefitPackage);
router.delete('/benefit-packages/:id', auth, adminOnly, DeletionController.deleteBenefitPackage);
router.get('/benefit-packages/:id/check-deletion', auth, adminOnly, DeletionController.checkPackageDeletion);

// Benefit Package Bulk Operations (Admin)
router.post('/benefit-packages/:id/duplicate', auth, adminOnly, SubscriptionController.duplicateBenefitPackage);
router.get('/benefit-packages/:id/export', auth, adminOnly, SubscriptionController.exportBenefitPackage);

// Benefit Templates & Validation
router.get('/benefit-templates', auth, adminOnly, SubscriptionController.getBenefitTemplates);
router.post('/benefit-templates/apply', auth, adminOnly, SubscriptionController.applyBenefitTemplate);
router.post('/benefits/validate', auth, adminOnly, SubscriptionController.validateBenefits);

// Plan Management (Admin)
router.post('/plans', auth, adminOnly, validate(planSchema), SubscriptionController.createPlan);
router.put('/plans/:id', auth, adminOnly, validate(updatePlanSchema), SubscriptionController.updatePlan);
router.delete('/plans/:id', auth, adminOnly, DeletionController.deletePlan);
router.get('/plans/:id/check-deletion', auth, adminOnly, DeletionController.checkPlanDeletion);
router.get('/plans', optionalAuth, SubscriptionController.getPlans);

// User Subscription Lifecycles
router.post('/subscribe', optionalAuth, validate(subscribeSchema), SubscriptionController.subscribe);
router.post('/upgrade', auth, validate(subscribeSchema), SubscriptionController.upgrade);
router.post('/:id/cancel', auth, SubscriptionController.cancel);
router.get('/my', auth, SubscriptionController.getMySubscriptions);
router.get('/all', auth, adminOnly, SubscriptionController.getAllSubscriptions);

// Admin Subscription Operations (Gaps #8, #9, #11, #12)
router.put('/admin/:id/status', auth, adminOnly, SubscriptionController.updateAdminSubscriptionStatus);
router.post('/admin/:id/migrate', auth, adminOnly, SubscriptionController.adminMigrateSubscription);
router.put('/admin/occurrences/:occurrenceId', auth, adminOnly, SubscriptionController.adminManageOccurrence);
router.post('/admin/occurrences/generate', auth, adminOnly, SubscriptionController.adminGenerateOccurrences);
router.post('/admin/bulk-status', auth, adminOnly, SubscriptionController.adminBulkSubscriptionAction);

// Meal Schedule & Occurrences
router.post('/:id/schedule', auth, validate(scheduleSchema), SubscriptionController.saveMealSchedule);
router.get('/:id/schedule', auth, SubscriptionController.getMealSchedule);
router.get('/:id/occurrences', optionalAuth, (req, res, next) => {
  console.log('🔥 [Route] /subscriptions/:id/occurrences hit!', {
    subscriptionId: req.params.id,
    userId: req.user?.id,
    userRole: req.user?.role
  });
  next();
}, SubscriptionController.getMealOccurrences);
router.post('/occurrences/:occurrenceId/skip', auth, SubscriptionController.skipOccurrence);
router.put('/occurrences/:occurrenceId/reschedule', auth, SubscriptionController.rescheduleOccurrence);
router.put('/occurrences/:occurrenceId/address', auth, validate(updateAddressSchema), SubscriptionController.updateOccurrenceAddress);

// Guest Manage Routes (No auth — token-based, like order tracking links)
router.get('/guest/:token', SubscriptionController.getGuestSubscription);
router.post('/guest/:token/cancel', SubscriptionController.cancelGuest);
// Guest occurrences, invoices, messages, address change, and skip
router.get('/guest/:token/occurrences', SubscriptionController.getGuestOccurrences);
router.get('/guest/:token/invoices', SubscriptionController.getGuestInvoices);
router.get('/guest/:token/messages', SubscriptionController.getGuestMessages);
router.post('/guest/:token/occurrences/:occurrenceId/skip', SubscriptionController.guestSkipOccurrence);
router.put('/guest/:token/occurrences/:occurrenceId/address', SubscriptionController.guestUpdateOccurrenceAddress);

// ==========================================
// CUSTOMER-FACING ENDPOINTS
// ==========================================

// Create personal meal plan (customer can only select from existing packages)
router.post('/my/plans', auth, validate(userPlanSchema), SubscriptionController.createUserPlan);
router.put('/my/plans/:id', auth, validate(updateUserPlanSchema), SubscriptionController.updateUserPlan);

// Two-step subscription payment flow
router.post('/create-payment', auth, SubscriptionController.createSubscriptionPayment);
router.post('/confirm-payment', auth, SubscriptionController.confirmSubscriptionPayment);
router.post('/confirm-payment/:id', auth, SubscriptionController.confirmSubscriptionPayment);

// View benefits for a specific subscription
router.get('/:id/benefits', auth, SubscriptionController.getSubscriptionBenefits);

// Get cashback summary for authenticated user
router.get('/my/cashback-summary', auth, SubscriptionController.getCashbackSummary);

// Customer appeal for admin-cancelled subscriptions
router.post('/appeal', auth, SubscriptionController.submitAppeal);

// Customer resubmit payment proof for rejected / pending subscriptions
router.post('/:id/resubmit-payment', auth, SubscriptionController.resubmitPayment);
router.post('/guest/:token/resubmit-payment', SubscriptionController.resubmitPaymentGuest);

// Customer: view messages thread for their subscription
router.get('/:id/messages', auth, SubscriptionController.getSubscriptionMessages);

// Admin: view all events for a subscription
router.get('/admin/:id/events', auth, adminOnly, SubscriptionController.getSubscriptionEvents);

// Admin: get invoices for a subscription
router.get('/admin/:id/invoices', auth, adminOnly, SubscriptionController.getSubscriptionInvoices);

// Admin: send a message/reply on a subscription
router.post('/admin/:id/message', auth, adminOnly, SubscriptionController.adminSendMessage);

module.exports = router;
