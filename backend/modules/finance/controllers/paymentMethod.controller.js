const { PaymentMethod, Op, sequelize } = require('../../../database/models.registry');

// Short-lived in-memory cache for active payment methods so Checkout / Wallet / Vouchers
// don't hit MySQL repeatedly when total changes or concurrent requests arrive.
const ENABLED_METHODS_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
let enabledMethodsCache = {
  data: null,
  expiresAt: 0,
  inFlight: null
};

const getEnabledPaymentMethodsCached = async () => {
  const now = Date.now();
  if (Array.isArray(enabledMethodsCache.data) && enabledMethodsCache.expiresAt > now) {
    return enabledMethodsCache.data;
  }
  if (enabledMethodsCache.inFlight) {
    return enabledMethodsCache.inFlight;
  }

  enabledMethodsCache.inFlight = PaymentMethod.findAll({
    where: {
      isEnabled: true,
      isLocked: false
    },
    order: [['displayOrder', 'ASC']],
    raw: true
  })
    .then((rows) => {
      enabledMethodsCache = {
        data: rows,
        expiresAt: Date.now() + ENABLED_METHODS_CACHE_TTL_MS,
        inFlight: null
      };
      return rows;
    })
    .catch((err) => {
      enabledMethodsCache.inFlight = null;
      throw err;
    });

  return enabledMethodsCache.inFlight;
};

const invalidatePaymentMethodsCache = () => {
  enabledMethodsCache = {
    data: null,
    expiresAt: 0,
    inFlight: null
  };
};

class PaymentMethodController {
  /**
   * Public: Get all active payment methods matching the current scope, cart amount, and context
   * GET /api/payment-methods/available
   */
  async getAvailablePaymentMethods(req, res) {
    try {
      const {
        scope = 'marketplace',
        amount = 0,
        categoryIds = ''
      } = req.query;

      const userRole = req.user?.role || (req.user ? 'customer' : 'guest');
      const numAmount = Number(amount) || 0;

      let parsedCatIds = [];
      if (categoryIds) {
        if (Array.isArray(categoryIds)) {
          parsedCatIds = categoryIds.map(Number);
        } else if (typeof categoryIds === 'string') {
          parsedCatIds = categoryIds.split(',').map(s => Number(s.trim())).filter(n => !isNaN(n));
        }
      }

      // Serve enabled payment methods from cache (sub-millisecond in production)
      const allEnabled = await getEnabledPaymentMethodsCached();

      const filtered = allEnabled.filter(method => {
        // For wallet_deposit scope: exclude internal/non-fundable methods
        const DEPOSIT_EXCLUDED = ['wallet', 'voucher', 'loyalty_points', 'cash_on_delivery'];
        if (scope === 'wallet_deposit') {
          if (DEPOSIT_EXCLUDED.includes(method.code)) return false;
          // Allow if method explicitly supports wallet_deposit or supports marketplace
          let scopes = [];
          try {
            let _s = method.allowedScopes;
            if (typeof _s === 'string') _s = JSON.parse(_s);
            if (typeof _s === 'string') _s = JSON.parse(_s);
            scopes = Array.isArray(_s) ? _s : [];
          } catch (e) { scopes = []; }
          // If it has wallet_deposit explicitly, allow. If scopes includes marketplace/fastfood (general), allow.
          if (scopes.includes('wallet_deposit')) return true;
          if (scopes.length === 0 || scopes.some(s => ['marketplace', 'fastfood'].includes(s))) return true;
          return false;
        }
        // 1. Check Scope
        let scopes = [];
        try {
          let _s = method.allowedScopes;
          if (typeof _s === 'string') _s = JSON.parse(_s);
          if (typeof _s === 'string') _s = JSON.parse(_s); // double-encode guard
          scopes = Array.isArray(_s) ? _s : ['marketplace', 'fastfood', 'vouchers', 'subscriptions'];
        } catch (e) {
          scopes = ['marketplace', 'fastfood', 'vouchers', 'subscriptions'];
        }

        if (scope && scopes.length > 0 && !scopes.includes(scope)) {
          return false;
        }

        // 2. Check Min Amount
        if (numAmount > 0 && method.minOrderAmount && numAmount < method.minOrderAmount) {
          return false;
        }

        // 3. Check Max Amount
        if (numAmount > 0 && method.maxOrderAmount !== null && method.maxOrderAmount !== undefined && numAmount > method.maxOrderAmount) {
          return false;
        }

        // 4. Check Restricted Categories
        let restrictedCats = [];
        try {
          let _r = method.restrictedCategoryIds;
          if (typeof _r === 'string') _r = JSON.parse(_r);
          if (typeof _r === 'string') _r = JSON.parse(_r); // double-encode guard
          restrictedCats = Array.isArray(_r) ? _r : [];
        } catch (e) {
          restrictedCats = [];
        }

        if (parsedCatIds.length > 0 && restrictedCats.length > 0) {
          const hasRestricted = parsedCatIds.some(catId => restrictedCats.includes(catId));
          if (hasRestricted) return false;
        }

        // 5. Check Allowed Roles
        if (userRole === 'admin' || userRole === 'superadmin') {
          // Admins can view and test all active payment methods
        } else {
          let roles = [];
          try {
            let _r = method.allowedRoles;
            if (typeof _r === 'string') _r = JSON.parse(_r);
            if (typeof _r === 'string') _r = JSON.parse(_r); // double-encode guard
            roles = Array.isArray(_r) ? _r : ['customer', 'guest', 'student', 'seller', 'marketer', 'admin', 'superadmin'];
          } catch (e) {
            roles = ['customer', 'guest', 'student', 'seller', 'marketer', 'admin', 'superadmin'];
          }

          if (roles.length > 0 && !roles.includes(userRole) && !roles.includes('all')) {
            return false;
          }
        }

        return true;
      });

      return res.json({
        success: true,
        scope,
        count: filtered.length,
        data: filtered.map(m => ({
          id: m.id,
          code: m.code,
          name: m.name,
          description: m.description,
          icon: m.icon,
          type: m.type,
          paybillOrTill: m.paybillOrTill,
          accountNumber: m.accountNumber,
          accountName: m.accountName,
          instructions: m.instructions,
          requireProofUpload: m.requireProofUpload,
          badgeText: m.badgeText,
          minOrderAmount: m.minOrderAmount,
          maxOrderAmount: m.maxOrderAmount
        }))
      });
    } catch (err) {
      console.error('[PaymentMethodController.getAvailablePaymentMethods] Error:', err);
      return res.status(500).json({ success: false, message: 'Failed to fetch payment methods.' });
    }
  }

  /**
   * Admin: List all payment methods with management details
   * GET /api/payment-methods/admin
   */
  async getAllPaymentMethods(req, res) {
    try {
      const parseJsonArray = (val, fallback = []) => {
        if (Array.isArray(val)) return val;
        if (typeof val === 'string') {
          try {
            const parsed = JSON.parse(val);
            if (Array.isArray(parsed)) return parsed;
          } catch { }
        }
        return fallback;
      };

      const methods = await PaymentMethod.findAll({
        order: [['displayOrder', 'ASC'], ['id', 'ASC']]
      });

      const normalized = methods.map((m) => {
        const plain = typeof m.toJSON === 'function' ? m.toJSON() : { ...m };
        return {
          ...plain,
          allowedScopes: parseJsonArray(plain.allowedScopes, []),
          allowedRoles: parseJsonArray(plain.allowedRoles, []),
          restrictedCategoryIds: parseJsonArray(plain.restrictedCategoryIds, [])
        };
      });

      return res.json({
        success: true,
        data: normalized
      });
    } catch (err) {
      console.error('[PaymentMethodController.getAllPaymentMethods] Error:', err);
      return res.status(500).json({ success: false, message: 'Failed to fetch payment methods.' });
    }
  }

  /**
   * Admin: Create a new custom payment method
   * POST /api/payment-methods/admin
   */
  async createPaymentMethod(req, res) {
    try {
      const {
        code,
        name,
        description,
        icon = 'Smartphone',
        type = 'manual_verification',
        isEnabled = true,
        displayOrder = 0,
        allowedScopes = ['marketplace', 'fastfood', 'vouchers', 'subscriptions'],
        minOrderAmount = 0,
        maxOrderAmount = null,
        restrictedCategoryIds = [],
        allowedRoles = ['customer', 'guest', 'student', 'seller', 'marketer'],
        paybillOrTill,
        accountNumber,
        accountName,
        instructions,
        requireProofUpload = false,
        badgeText = null
      } = req.body;

      if (!name || !name.trim()) {
        return res.status(400).json({ success: false, message: 'Payment method name is required.' });
      }

      // Generate or clean code
      const cleanCode = (code || name)
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '_')
        .replace(/_+/g, '_')
        .slice(0, 50);

      const existing = await PaymentMethod.findOne({ where: { code: cleanCode } });
      if (existing) {
        return res.status(400).json({
          success: false,
          message: `A payment method with code "${cleanCode}" already exists.`
        });
      }

      const method = await PaymentMethod.create({
        code: cleanCode,
        name: name.trim(),
        description: description ? description.trim() : null,
        icon,
        type,
        isEnabled: !!isEnabled,
        displayOrder: Number(displayOrder) || 0,
        allowedScopes: Array.isArray(allowedScopes) ? allowedScopes : ['marketplace'],
        minOrderAmount: Number(minOrderAmount) || 0,
        maxOrderAmount: maxOrderAmount !== null && maxOrderAmount !== undefined && maxOrderAmount !== '' ? Number(maxOrderAmount) : null,
        restrictedCategoryIds: Array.isArray(restrictedCategoryIds) ? restrictedCategoryIds : [],
        allowedRoles: Array.isArray(allowedRoles) ? allowedRoles : ['customer', 'guest'],
        paybillOrTill: paybillOrTill ? String(paybillOrTill).trim() : null,
        accountNumber: accountNumber ? String(accountNumber).trim() : null,
        accountName: accountName ? String(accountName).trim() : null,
        instructions: instructions ? instructions.trim() : null,
        requireProofUpload: !!requireProofUpload,
        badgeText: badgeText ? badgeText.trim() : null,
        isLocked: false,
        lockedReason: null
      });

      invalidatePaymentMethodsCache();

      return res.status(201).json({
        success: true,
        message: `Payment method "${method.name}" created successfully.`,
        data: method
      });
    } catch (err) {
      console.error('[PaymentMethodController.createPaymentMethod] Error:', err);
      return res.status(500).json({ success: false, message: err.message || 'Failed to create payment method.' });
    }
  }

  /**
   * Admin: Update an existing payment method
   * PUT /api/payment-methods/admin/:id
   */
  async updatePaymentMethod(req, res) {
    try {
      const { id } = req.params;
      const method = await PaymentMethod.findByPk(id);

      if (!method) {
        return res.status(404).json({ success: false, message: 'Payment method not found.' });
      }

      const {
        name,
        description,
        icon,
        type,
        isEnabled,
        displayOrder,
        allowedScopes,
        minOrderAmount,
        maxOrderAmount,
        restrictedCategoryIds,
        allowedRoles,
        paybillOrTill,
        accountNumber,
        accountName,
        instructions,
        requireProofUpload,
        badgeText
      } = req.body;

      if (method.isLocked && isEnabled === true) {
        return res.status(400).json({
          success: false,
          message: `Cannot enable this payment method: ${method.lockedReason || 'Locked platform-wide.'}`
        });
      }

      const updates = {};
      if (name !== undefined) updates.name = name.trim();
      if (description !== undefined) updates.description = description ? description.trim() : null;
      if (icon !== undefined) updates.icon = icon;
      if (type !== undefined) updates.type = type;
      if (isEnabled !== undefined && !method.isLocked) updates.isEnabled = !!isEnabled;
      if (displayOrder !== undefined) updates.displayOrder = Number(displayOrder);
      if (allowedScopes !== undefined) updates.allowedScopes = Array.isArray(allowedScopes) ? allowedScopes : [];
      if (minOrderAmount !== undefined) updates.minOrderAmount = Number(minOrderAmount) || 0;
      if (maxOrderAmount !== undefined) updates.maxOrderAmount = maxOrderAmount !== null && maxOrderAmount !== '' ? Number(maxOrderAmount) : null;
      if (restrictedCategoryIds !== undefined) updates.restrictedCategoryIds = Array.isArray(restrictedCategoryIds) ? restrictedCategoryIds : [];
      if (allowedRoles !== undefined) updates.allowedRoles = Array.isArray(allowedRoles) ? allowedRoles : [];
      if (paybillOrTill !== undefined) updates.paybillOrTill = paybillOrTill ? String(paybillOrTill).trim() : null;
      if (accountNumber !== undefined) updates.accountNumber = accountNumber ? String(accountNumber).trim() : null;
      if (accountName !== undefined) updates.accountName = accountName ? String(accountName).trim() : null;
      if (instructions !== undefined) updates.instructions = instructions ? instructions.trim() : null;
      if (requireProofUpload !== undefined) updates.requireProofUpload = !!requireProofUpload;
      if (badgeText !== undefined) updates.badgeText = badgeText ? badgeText.trim() : null;

      await method.update(updates);
      invalidatePaymentMethodsCache();

      return res.json({
        success: true,
        message: `Payment method "${method.name}" updated successfully.`,
        data: method
      });
    } catch (err) {
      console.error('[PaymentMethodController.updatePaymentMethod] Error:', err);
      return res.status(500).json({ success: false, message: err.message || 'Failed to update payment method.' });
    }
  }

  /**
   * Admin: Quick Toggle Enable/Disable
   * PATCH /api/payment-methods/admin/:id/toggle
   */
  async togglePaymentMethod(req, res) {
    try {
      const { id } = req.params;
      const method = await PaymentMethod.findByPk(id);

      if (!method) {
        return res.status(404).json({ success: false, message: 'Payment method not found.' });
      }

      if (method.isLocked) {
        return res.status(400).json({
          success: false,
          message: `Cannot enable this payment method: ${method.lockedReason || 'This mode is locked platform-wide.'}`
        });
      }

      const newStatus = !method.isEnabled;
      await method.update({ isEnabled: newStatus });
      invalidatePaymentMethodsCache();

      return res.json({
        success: true,
        message: `Payment method "${method.name}" is now ${newStatus ? 'ENABLED' : 'DISABLED'}.`,
        data: { id: method.id, isEnabled: newStatus }
      });
    } catch (err) {
      console.error('[PaymentMethodController.togglePaymentMethod] Error:', err);
      return res.status(500).json({ success: false, message: 'Failed to toggle payment method.' });
    }
  }

  /**
   * Admin: Reorder methods for display order
   * PUT /api/payment-methods/admin/reorder
   */
  async reorderPaymentMethods(req, res) {
    try {
      const { orders } = req.body; // Array of { id, displayOrder }
      if (!Array.isArray(orders)) {
        return res.status(400).json({ success: false, message: 'Expected array of { id, displayOrder }' });
      }

      const t = await sequelize.transaction();
      try {
        for (const item of orders) {
          await PaymentMethod.update(
            { displayOrder: Number(item.displayOrder) },
            { where: { id: item.id }, transaction: t }
          );
        }
        await t.commit();
        invalidatePaymentMethodsCache();
        return res.json({ success: true, message: 'Payment methods display order updated.' });
      } catch (e) {
        await t.rollback();
        throw e;
      }
    } catch (err) {
      console.error('[PaymentMethodController.reorderPaymentMethods] Error:', err);
      return res.status(500).json({ success: false, message: 'Failed to reorder payment methods.' });
    }
  }

  /**
   * Admin: Delete custom payment method
   * DELETE /api/payment-methods/admin/:id
   */
  async deletePaymentMethod(req, res) {
    try {
      const { id } = req.params;
      const method = await PaymentMethod.findByPk(id);

      if (!method) {
        return res.status(404).json({ success: false, message: 'Payment method not found.' });
      }

      // Safeguard core methods
      const protectedCodes = ['mpesa_till', 'cash_on_delivery', 'wallet', 'voucher', 'stk_push'];
      if (protectedCodes.includes(method.code)) {
        return res.status(400).json({
          success: false,
          message: `Cannot delete default system payment method "${method.name}". You can disable it instead.`
        });
      }

      await method.destroy();
      invalidatePaymentMethodsCache();

      return res.json({
        success: true,
        message: `Payment method "${method.name}" deleted successfully.`
      });
    } catch (err) {
      console.error('[PaymentMethodController.deletePaymentMethod] Error:', err);
      return res.status(500).json({ success: false, message: 'Failed to delete payment method.' });
    }
  }
}

module.exports = new PaymentMethodController();
