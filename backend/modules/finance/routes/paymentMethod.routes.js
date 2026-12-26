const express = require('express');
const router = express.Router();
const paymentMethodController = require('../controllers/paymentMethod.controller');
const { auth, adminOnly } = require('../../../middleware/auth');
const jwt = require('jsonwebtoken');

/**
 * Lightweight optional token parser for /available: avoids an extra User.findByPk
 * MySQL query on every checkout load while still recognizing logged-in user roles.
 */
const parseOptionalRoleOnly = (req, _res, next) => {
  const token = req.header('Authorization')?.replace('Bearer ', '') ||
    req.header('x-access-token') ||
    req.header('X-Access-Token') ||
    req.query.token;

  if (token && process.env.JWT_SECRET) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      if (decoded?.id) {
        req.user = {
          id: decoded.id,
          role: decoded.role || 'customer',
          roles: decoded.roles || [decoded.role || 'customer']
        };
      }
    } catch (_) {
      // Invalid/expired token — proceed as guest
    }
  }
  next();
};

/**
 * Public Route:
 * Fetch active, eligible payment methods for storefront (Marketplace, FastFood, Vouchers, Subscriptions)
 */
router.get('/available', parseOptionalRoleOnly, (req, res) => paymentMethodController.getAvailablePaymentMethods(req, res));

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
