const express = require('express');
const router = express.Router();
const paymentMethodController = require('../controllers/paymentMethod.controller');
const { auth, adminOnly, optionalAuth } = require('../../../middleware/auth');

/**
 * Public Route:
 * Fetch active, eligible payment methods for storefront (Marketplace, FastFood, Vouchers, Subscriptions)
 * Optional auth attaches user info (role) if logged in, but guests can check out too.
 */
router.get('/available', optionalAuth, (req, res) => paymentMethodController.getAvailablePaymentMethods(req, res));

/**
 * Admin Management Routes:
 * Requires authentication and admin privileges.
 */
router.get('/admin', auth, adminOnly, (req, res) => paymentMethodController.getAllPaymentMethods(req, res));
router.post('/admin', auth, adminOnly, (req, res) => paymentMethodController.createPaymentMethod(req, res));
router.put('/admin/reorder', auth, adminOnly, (req, res) => paymentMethodController.reorderPaymentMethods(req, res));
router.put('/admin/:id', auth, adminOnly, (req, res) => paymentMethodController.updatePaymentMethod(req, res));
router.patch('/admin/:id/toggle', auth, adminOnly, (req, res) => paymentMethodController.togglePaymentMethod(req, res));
router.delete('/admin/:id', auth, adminOnly, (req, res) => paymentMethodController.deletePaymentMethod(req, res));

module.exports = router;
