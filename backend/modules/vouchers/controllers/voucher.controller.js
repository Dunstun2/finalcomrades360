const {
  Voucher,
  VoucherPackage,
  VoucherRedemption,
  User,
  Wallet,
  Order,
  OrderItem,
  Product,
  FastFood,
  Service,
  PickupStation,
  Warehouse,
  DeliveryTask,
  Batch,
  Subscription,
  Plan,
  Payment,
  sequelize,
  Op
} = require('../../../database/models.registry');
const voucherService = require('../services/voucherService');
const mpesaService = require('../../../scripts/services/mpesaService');
const { normalizeKenyanPhone } = require('../../../middleware/validators');

const extractPhoneLast9 = (raw) => {
  if (!raw) return null;
  const str = String(raw).trim();
  if (!str || str.startsWith('nophone_') || str.startsWith('placeholder-') || str === 'System') return null;
  const digits = str.replace(/\D/g, '');
  return digits.length >= 9 ? digits.slice(-9) : null;
};

const normalizeRealEmail = (raw) => {
  if (!raw) return null;
  const str = String(raw).trim().toLowerCase();
  if (!str || str.startsWith('noemail_') || str.startsWith('placeholder-') || !str.includes('@')) return null;
  return str;
};

const findExistingUserForVoucher = async ({ phone, email }) => {
  const orConditions = [];
  const phoneLast9 = extractPhoneLast9(phone);
  const cleanEmail = normalizeRealEmail(email);

  if (phoneLast9) {
    orConditions.push({ phone: { [Op.like]: `%${phoneLast9}` } });
    orConditions.push({ businessPhone: { [Op.like]: `%${phoneLast9}` } });
  }
  if (cleanEmail) {
    orConditions.push({ email: cleanEmail });
  }

  if (orConditions.length === 0) return null;
  return User.findOne({
    where: { [Op.or]: orConditions },
    attributes: ['id', 'phone', 'businessPhone', 'email']
  });
};

const SAFE_ORDER_ATTRIBUTES = [
  'id', 'orderNumber', 'checkoutGroupId', 'checkoutOrderNumber', 'trackingNumber',
  'status', 'returnStatus', 'total', 'voucherCode', 'voucherAmount', 'deliveryFee',
  'discountAmount', 'promoCode', 'paymentMethod', 'paymentType', 'paymentSubType',
  'paymentConfirmed', 'deliveryMethod', 'deliveryAddress', 'addressDetails', 'pickStation',
  'estimatedDelivery', 'actualDelivery', 'deliveryTimePreference', 'deliveryNotes',
  'customerName', 'customerPhone', 'customerEmail', 'isMarketingOrder', 'marketerId',
  'subscriptionId', 'sellerId', 'createdAt', 'updatedAt'
];

/**
 * Fetch and hydrate orders linked to voucher redemptions with the same full
 * customer-facing structure returned by My Orders (`controller.myOrders`).
 */
const fetchRichVoucherOrders = async ({ orderIds = [], orderNumbers = [], voucherCodes = [] }) => {
  const cleanIds = [...new Set(orderIds.filter(Boolean))];
  const cleanNumbers = [...new Set(orderNumbers.filter(Boolean))];
  const cleanCodes = [...new Set(voucherCodes.filter(Boolean))];

  const orConditions = [];
  if (cleanIds.length > 0) orConditions.push({ id: { [Op.in]: cleanIds } });
  if (cleanNumbers.length > 0) orConditions.push({ orderNumber: { [Op.in]: cleanNumbers } });
  if (cleanCodes.length > 0) orConditions.push({ voucherCode: { [Op.in]: cleanCodes } });

  if (orConditions.length === 0) {
    return { byId: new Map(), byNumber: new Map(), byVoucherCode: new Map(), allOrders: [] };
  }

  const orders = await Order.unscoped().findAll({
    where: { [Op.or]: orConditions },
    attributes: SAFE_ORDER_ATTRIBUTES,
    include: [
      { model: User, as: 'seller', attributes: ['id', 'name', 'businessName'], required: false },
      { model: Warehouse, as: 'Warehouse', attributes: ['id', 'name', 'address'], required: false },
      { model: PickupStation, as: 'PickupStation', attributes: ['id', 'name', 'location'], required: false },
      {
        model: DeliveryTask,
        as: 'deliveryTasks',
        attributes: ['id', 'deliveryType', 'status', 'createdAt'],
        required: false,
        include: [{ model: User, as: 'deliveryAgent', attributes: ['id', 'name', 'phone', 'businessName'], required: false }]
      },
      { model: Batch, as: 'batch', attributes: ['id', 'name', 'expectedDelivery'], required: false },
      { model: User, as: 'marketer', attributes: ['id', 'name', 'phone', 'email'], required: false },
      {
        model: Subscription,
        as: 'subscription',
        attributes: ['id', 'planId'],
        required: false,
        include: [{ model: Plan, as: 'plan', attributes: ['id', 'name', 'type'] }]
      }
    ],
    order: [
      ['createdAt', 'DESC'],
      [{ model: DeliveryTask, as: 'deliveryTasks' }, 'createdAt', 'DESC']
    ]
  });

  if (orders.length === 0) {
    return { byId: new Map(), byNumber: new Map(), byVoucherCode: new Map(), allOrders: [] };
  }

  const fetchedIds = orders.map(o => o.id);
  const checkoutGroupIds = [...new Set(orders.map(o => o.checkoutGroupId).filter(Boolean))];

  const paymentOr = [{ orderId: { [Op.in]: fetchedIds } }];
  if (checkoutGroupIds.length > 0) {
    paymentOr.push({ checkoutGroupId: { [Op.in]: checkoutGroupIds } });
  }

  const completedPayments = await Payment.findAll({
    where: { status: 'completed', [Op.or]: paymentOr },
    attributes: ['orderId', 'checkoutGroupId']
  });
  const paidOrderIds = new Set(completedPayments.map(p => p.orderId).filter(Boolean));
  const paidGroupIds = new Set(completedPayments.map(p => p.checkoutGroupId).filter(Boolean));

  const orderItems = await OrderItem.findAll({
    where: { orderId: { [Op.in]: fetchedIds } },
    attributes: [
      'id', 'orderId', 'productId', 'fastFoodId', 'serviceId', 'name',
      'itemLabel', 'price', 'quantity', 'total', 'deliveryFee', 'itemType', 'returnStatus'
    ],
    include: [
      {
        model: Product,
        required: false,
        attributes: ['id', 'name', 'images', 'coverImage', 'sellerId'],
        include: [{ model: User, as: 'seller', attributes: ['id', 'name', 'businessName'], required: false }]
      },
      {
        model: FastFood,
        required: false,
        attributes: ['id', 'name', 'mainImage', 'vendor'],
        include: [{ model: User, as: 'vendorDetail', attributes: ['id', 'name', 'businessName'], required: false }]
      },
      {
        model: Service,
        required: false,
        attributes: ['id', 'title', 'coverImage']
      }
    ]
  });

  const itemsByOrderId = orderItems.reduce((acc, item) => {
    const plainItem = item.get({ plain: true });
    plainItem.itemLabel = plainItem.itemLabel || plainItem.name;
    if (!acc[plainItem.orderId]) acc[plainItem.orderId] = [];
    acc[plainItem.orderId].push(plainItem);
    return acc;
  }, {});

  const byId = new Map();
  const byNumber = new Map();
  const byVoucherCode = new Map();

  const allOrders = orders.map(ord => {
    const plain = ord.get({ plain: true });
    const items = itemsByOrderId[plain.id] || [];
    const codDelivered =
      plain.paymentType === 'cash_on_delivery' &&
      ['delivered', 'completed'].includes(String(plain.status || '').toLowerCase());
    const paymentCompleted =
      paidOrderIds.has(plain.id) ||
      (plain.checkoutGroupId && paidGroupIds.has(plain.checkoutGroupId));

    plain.paymentConfirmed = Boolean(plain.paymentConfirmed || codDelivered || paymentCompleted);
    plain.OrderItems = items;
    plain.items = items;

    byId.set(plain.id, plain);
    if (plain.orderNumber) byNumber.set(plain.orderNumber, plain);
    if (plain.voucherCode) {
      const codeKey = String(plain.voucherCode).trim().toUpperCase();
      if (!byVoucherCode.has(codeKey)) byVoucherCode.set(codeKey, []);
      byVoucherCode.get(codeKey).push(plain);
    }

    return plain;
  });

  return { byId, byNumber, byVoucherCode, allOrders };
};

/**
 * Hydrate an array of Voucher model instances with full Order objects
 * for each redemption and any associatedOrders matched by voucherCode.
 */
const hydrateVouchersWithOrders = async (vouchers = []) => {
  if (!Array.isArray(vouchers) || vouchers.length === 0) return [];

  const orderIds = [];
  const orderNumbers = [];
  const voucherCodes = [];

  vouchers.forEach(v => {
    if (v.code) voucherCodes.push(String(v.code).trim().toUpperCase());
    (v.redemptions || []).forEach(r => {
      if (r.orderId) orderIds.push(r.orderId);
      if (r.orderNumber) orderNumbers.push(r.orderNumber);
    });
  });

  const { byId, byNumber, byVoucherCode } = await fetchRichVoucherOrders({
    orderIds,
    orderNumbers,
    voucherCodes
  });

  return vouchers.map(v => {
    const plain = typeof v.get === 'function' ? v.get({ plain: true }) : { ...v };
    plain.redemptions = (plain.redemptions || []).map(r => {
      const matchedOrder =
        (r.orderId && byId.get(r.orderId)) ||
        (r.orderNumber && byNumber.get(r.orderNumber)) ||
        null;
      return {
        ...r,
        order: matchedOrder
      };
    });
    plain.associatedOrders = byVoucherCode.get(String(plain.code || '').trim().toUpperCase()) || [];
    return plain;
  });
};

class VoucherController {
  /**
   * Initiate purchase of a voucher package (registered or guest user)
   * POST /api/vouchers/purchase
   */
  async initiatePurchase(req, res) {
    try {
      const {
        packageId,
        buyerName,
        buyerEmail,
        buyerPhone,
        isGift,
        recipientName,
        recipientEmail,
        recipientPhone,
        giftMessage,
        paymentMethod = 'mpesa_manual'
      } = req.body;

      if (!packageId) {
        return res.status(400).json({ success: false, message: 'Voucher package ID is required.' });
      }

      if (!buyerName || !buyerPhone) {
        return res.status(400).json({ success: false, message: 'Buyer name and phone number are required.' });
      }

      const pkg = await VoucherPackage.findByPk(packageId);
      if (!pkg || !pkg.isActive) {
        return res.status(404).json({ success: false, message: 'Voucher package not found or no longer active.' });
      }

      // Check quota
      if (pkg.totalQuota !== null && pkg.soldCount >= pkg.totalQuota) {
        return res.status(400).json({ success: false, message: 'This voucher package is sold out.' });
      }

      const authUserId = req.user?.id || null;
      let cleanBuyerPhone = buyerPhone;
      try {
        cleanBuyerPhone = normalizeKenyanPhone(buyerPhone);
      } catch (e) {
        // Fallback keep raw if validation throws
      }

      let cleanRecPhone = recipientPhone;
      if (isGift && recipientPhone) {
        try {
          cleanRecPhone = normalizeKenyanPhone(recipientPhone);
        } catch (e) { }
      }

      const normalizedBuyerEmail = normalizeRealEmail(buyerEmail) || normalizeRealEmail(req.user?.email) || null;
      const normalizedRecipientEmail = isGift ? normalizeRealEmail(recipientEmail) : null;

      if (isGift && (!recipientName || !cleanRecPhone)) {
        return res.status(400).json({
          success: false,
          message: 'Recipient name and phone number are required when gifting a voucher.'
        });
      }

      // Resolve buyer account (for purchase limits & wallet billing only)
      let buyerUserId = authUserId;
      if (!buyerUserId) {
        const matchedBuyer = await findExistingUserForVoucher({
          phone: cleanBuyerPhone,
          email: normalizedBuyerEmail
        });
        if (matchedBuyer) {
          buyerUserId = matchedBuyer.id;
        }
      }

      // Resolve VOUCHER OWNER userId:
      // - For a gift voucher, the owner is ONLY the recipient (never the buyer/admin).
      // - For a self-purchase, the owner is the buyer.
      let voucherOwnerUserId = null;
      if (isGift) {
        const matchedRecipient = await findExistingUserForVoucher({
          phone: cleanRecPhone,
          email: normalizedRecipientEmail
        });
        voucherOwnerUserId = matchedRecipient ? matchedRecipient.id : null;
      } else {
        voucherOwnerUserId = buyerUserId || null;
      }

      // Check max purchase per buyer if configured
      if (pkg.maxPurchasePerUser && (buyerUserId || cleanBuyerPhone)) {
        const buyerMatchers = [];
        if (buyerUserId) buyerMatchers.push({ userId: buyerUserId, isGift: false });
        if (cleanBuyerPhone) buyerMatchers.push({ buyerPhone: cleanBuyerPhone });
        const userPurchases = await Voucher.count({
          where: {
            voucherPackageId: pkg.id,
            [Op.or]: buyerMatchers,
            paymentStatus: 'completed'
          }
        });
        if (userPurchases >= pkg.maxPurchasePerUser) {
          return res.status(400).json({
            success: false,
            message: `You have reached the purchase limit of ${pkg.maxPurchasePerUser} for this voucher package.`
          });
        }
      }

      const code = await voucherService.generateUniqueCode('COM');
      const expiresAt = voucherService.calculateExpiry(pkg.validityDays, pkg.fixedExpiryDate);

      // ── Handle Wallet Payment ───────────────────────────────────────────────
      if (paymentMethod === 'wallet') {
        if (!authUserId) {
          return res.status(401).json({ success: false, message: 'You must be logged in to pay with wallet credit.' });
        }

        const t = await sequelize.transaction();
        try {
          const userWallet = await Wallet.findOne({ where: { userId: authUserId }, transaction: t });
          if (!userWallet || Number(userWallet.balance) < Number(pkg.purchasePrice)) {
            await t.rollback();
            return res.status(400).json({
              success: false,
              message: `Insufficient wallet balance. Price: KES ${pkg.purchasePrice}, Wallet: KES ${userWallet ? userWallet.balance : 0}`
            });
          }

          // Deduct wallet
          const newWalletBal = Number((userWallet.balance - pkg.purchasePrice).toFixed(2));
          await userWallet.update({ balance: newWalletBal }, { transaction: t });

          // Create active voucher (owned by recipient when gifted)
          const voucher = await Voucher.create({
            code,
            voucherPackageId: pkg.id,
            userId: voucherOwnerUserId,
            buyerName: buyerName.trim(),
            buyerEmail: normalizedBuyerEmail,
            buyerPhone: cleanBuyerPhone,
            isGift: !!isGift,
            recipientName: isGift && recipientName ? recipientName.trim() : null,
            recipientEmail: normalizedRecipientEmail,
            recipientPhone: isGift ? cleanRecPhone : null,
            giftMessage: isGift ? (giftMessage || null) : null,
            purchasePrice: pkg.purchasePrice,
            initialValue: pkg.spendingValue,
            currentBalance: pkg.spendingValue,
            currency: 'KES',
            applicableScope: pkg.applicableScope || 'all',
            minOrderValue: pkg.minOrderValue || 0,
            purchasedAt: new Date(),
            expiresAt,
            status: 'active',
            paymentStatus: 'completed',
            paymentMethod: 'wallet',
            paymentReference: `WALLET-TX-${Date.now()}`
          }, { transaction: t });

          // Initial purchase entry in ledger
          await VoucherRedemption.create({
            voucherId: voucher.id,
            type: 'purchase',
            amount: pkg.spendingValue,
            previousBalance: 0,
            newBalance: pkg.spendingValue,
            performedBy: `User#${authUserId}`,
            notes: `Purchased package "${pkg.name}" for KES ${pkg.purchasePrice} via Wallet`
          }, { transaction: t });

          // Increment package soldCount
          await pkg.increment('soldCount', { by: 1, transaction: t });

          await t.commit();

          // Send async notification (don't block response)
          voucherService.sendVoucherNotifications(voucher, 'purchase', { packageName: pkg.name })
            .catch(err => console.error('[VoucherController.initiatePurchase] Wallet notification failed:', err.message));

          return res.status(201).json({
            success: true,
            message: 'Voucher purchased successfully via wallet!',
            data: voucher
          });
        } catch (err) {
          await t.rollback();
          throw err;
        }
      }

      // ── Handle M-Pesa Manual / Till / Paybill Payment ───────────────────────
      if (['mpesa_manual', 'mpesa_till', 'mpesa_paybill'].includes(paymentMethod)) {
        const { paymentProofUrl = null } = req.body;

        const voucher = await Voucher.create({
          code,
          voucherPackageId: pkg.id,
          userId: voucherOwnerUserId,
          buyerName: buyerName.trim(),
          buyerEmail: normalizedBuyerEmail,
          buyerPhone: cleanBuyerPhone,
          isGift: !!isGift,
          recipientName: isGift && recipientName ? recipientName.trim() : null,
          recipientEmail: normalizedRecipientEmail,
          recipientPhone: isGift ? cleanRecPhone : null,
          giftMessage: isGift ? (giftMessage || null) : null,
          purchasePrice: pkg.purchasePrice,
          initialValue: pkg.spendingValue,
          currentBalance: pkg.spendingValue,
          currency: 'KES',
          applicableScope: pkg.applicableScope || 'all',
          minOrderValue: pkg.minOrderValue || 0,
          purchasedAt: new Date(),
          expiresAt,
          status: 'active',
          paymentStatus: 'pending',
          paymentMethod: paymentMethod || 'mpesa_till',
          paymentReference: null,
          paymentProofUrl: paymentProofUrl || null,
          paymentVerificationStatus: 'pending'
        });

        // Notify admin about pending manual payment (non-blocking)
        voucherService.sendVoucherAdminPendingAlert(voucher, pkg)
          .catch(err => console.error('[VoucherController.initiatePurchase] Admin alert failed:', err.message));

        // Notify buyer about pending verification (non-blocking)
        voucherService.sendVoucherNotifications(voucher, 'pending', { packageName: pkg.name })
          .catch(err => console.error('[VoucherController.initiatePurchase] Buyer pending notification failed:', err.message));

        return res.status(201).json({
          success: true,
          message: 'Payment proof submitted. Your voucher will be activated after admin verification (within 24 hours).',
          data: {
            voucherId: voucher.id,
            code: voucher.code,
            status: 'pending_verification',
            paymentVerificationStatus: 'pending',
            purchasePrice: pkg.purchasePrice,
            spendingValue: pkg.spendingValue
          }
        });
      }

      // ── Handle M-Pesa STK Push Payment ─────────────────────────────────────
      if (paymentMethod === 'mpesa_stk' || paymentMethod === 'stk_push') {
        const { PaymentMethod } = require('../../../database/models.registry');
        const activeStk = await PaymentMethod.findOne({ where: { code: 'stk_push', isEnabled: true } });
        if (!activeStk) {
          return res.status(400).json({
            success: false,
            message: 'M-Pesa STK Push is currently disabled by administrator. Please use manual payment.'
          });
        }

        const mpesaService = require('../../../scripts/services/mpesaService');
        const mpesaRes = await mpesaService.initiateSTKPush(cleanBuyerPhone, pkg.purchasePrice, `VOUCH-${code}`);
        if (!mpesaRes.success) {
          return res.status(400).json({
            success: false,
            message: mpesaRes.error || 'Failed to initiate M-Pesa STK Push payment.'
          });
        }

        const voucher = await Voucher.create({
          code,
          voucherPackageId: pkg.id,
          userId: voucherOwnerUserId,
          buyerName: buyerName.trim(),
          buyerEmail: normalizedBuyerEmail,
          buyerPhone: cleanBuyerPhone,
          isGift: !!isGift,
          recipientName: isGift && recipientName ? recipientName.trim() : null,
          recipientEmail: normalizedRecipientEmail,
          recipientPhone: isGift ? cleanRecPhone : null,
          giftMessage: isGift ? (giftMessage || null) : null,
          purchasePrice: pkg.purchasePrice,
          initialValue: pkg.spendingValue,
          currentBalance: pkg.spendingValue,
          currency: 'KES',
          applicableScope: pkg.applicableScope || 'all',
          minOrderValue: pkg.minOrderValue || 0,
          purchasedAt: new Date(),
          expiresAt,
          status: 'pending',
          paymentStatus: 'pending',
          paymentMethod: 'mpesa_stk',
          paymentReference: mpesaRes.CheckoutRequestID || null,
          paymentVerificationStatus: 'pending'
        });

        return res.status(200).json({
          success: true,
          message: 'STK Push sent to your phone. Enter M-Pesa PIN to complete.',
          data: {
            voucherId: voucher.id,
            checkoutRequestId: mpesaRes.CheckoutRequestID
          }
        });
      }

      return res.status(400).json({
        success: false,
        message: 'Invalid payment method selected.'
      });
    } catch (err) {
      console.error('[VoucherController.initiatePurchase] Error:', err);
      return res.status(500).json({ success: false, message: err.message || 'Failed to process purchase.' });
    }
  }

  /**
   * Poll/check payment status for STK Push purchase
   * GET /api/vouchers/status/:voucherId
   */
  async checkPaymentStatus(req, res) {
    try {
      const { voucherId } = req.params;
      const voucher = await Voucher.findByPk(voucherId, {
        include: [{ model: VoucherPackage, as: 'package' }]
      });

      if (!voucher) {
        return res.status(404).json({ success: false, message: 'Voucher not found.' });
      }

      if (voucher.paymentStatus === 'completed') {
        return res.json({
          success: true,
          status: 'completed',
          voucher
        });
      }

      if (voucher.paymentStatus === 'failed') {
        return res.json({
          success: true,
          status: 'failed',
          message: 'Payment failed or was cancelled.'
        });
      }

      // If pending and has reference, query M-Pesa
      if (voucher.paymentReference) {
        try {
          const queryRes = await mpesaService.querySTKPushStatus(voucher.paymentReference);
          if (queryRes.success && queryRes.resultCode === '0') {
            // Success! Complete voucher
            const t = await sequelize.transaction();
            try {
              await voucher.update({
                paymentStatus: 'completed',
                purchasedAt: new Date()
              }, { transaction: t });

              await VoucherRedemption.create({
                voucherId: voucher.id,
                type: 'purchase',
                amount: voucher.initialValue,
                previousBalance: 0,
                newBalance: voucher.initialValue,
                performedBy: voucher.buyerPhone || 'mpesa',
                notes: `Purchased package for KES ${voucher.purchasePrice} via M-Pesa`
              }, { transaction: t });

              if (voucher.voucherPackageId) {
                await VoucherPackage.increment('soldCount', { by: 1, where: { id: voucher.voucherPackageId }, transaction: t });
              }

              await t.commit();

              voucherService.sendVoucherNotifications(voucher, 'purchase', { packageName: voucher.package?.name })
                .catch(err => console.error('[VoucherController.checkPaymentStatus] Notification failed:', err.message));

              return res.json({
                success: true,
                status: 'completed',
                voucher
              });
            } catch (err) {
              await t.rollback();
              throw err;
            }
          } else if (queryRes.resultCode && queryRes.resultCode !== '0') {
            await voucher.update({ paymentStatus: 'failed' });
            return res.json({
              success: true,
              status: 'failed',
              message: queryRes.resultDesc || 'Payment was cancelled or timed out.'
            });
          }
        } catch (qErr) {
          // If query throws, keep status pending
          console.warn('[VoucherController] Status query error:', qErr.message);
        }
      }

      return res.json({
        success: true,
        status: 'pending',
        message: 'Awaiting M-Pesa confirmation...'
      });
    } catch (err) {
      console.error('[VoucherController.checkPaymentStatus] Error:', err);
      return res.status(500).json({ success: false, message: 'Failed to check status.' });
    }
  }

  /**
   * Validate voucher code for checkout preview
   * POST /api/vouchers/validate
   */
  async validateForCheckout(req, res) {
    try {
      const { code, orderTotal = 0, orderScope = 'all', customerPhone = null } = req.body;
      const userId = req.user?.id || null;

      const result = await voucherService.validateVoucherForCheckout(
        code,
        Number(orderTotal),
        orderScope,
        userId,
        customerPhone
      );

      if (!result.isValid) {
        return res.status(400).json({
          success: false,
          message: result.error
        });
      }

      return res.json({
        success: true,
        data: {
          code: result.voucher.code,
          balance: result.balance,
          applicableAmount: result.applicableAmount,
          remainingBalance: result.remainingBalance,
          isFullCoverage: result.isFullCoverage,
          scope: result.scope,
          expiresAt: result.expiresAt,
          holderName: result.holderName || null,
          holderPhone: result.holderPhone || null
        }
      });
    } catch (err) {
      console.error('[VoucherController.validateForCheckout] Error:', err);
      return res.status(500).json({ success: false, message: 'Failed to validate voucher.' });
    }
  }

  /**
   * Request OTP verification code to apply voucher at checkout
   * POST /api/vouchers/request-otp
   */
  async requestRedemptionOtp(req, res) {
    try {
      const { code, method = 'whatsapp', orderTotal = 0, orderScope = 'all', customerPhone = null } = req.body;
      const userId = req.user?.id || null;

      if (!code) {
        return res.status(400).json({ success: false, message: 'Voucher code is required.' });
      }

      const result = await voucherService.sendRedemptionOtp(
        code,
        method,
        Number(orderTotal),
        orderScope,
        userId,
        customerPhone
      );

      if (!result.success) {
        return res.status(400).json({
          success: false,
          message: result.error || 'Failed to send verification code.'
        });
      }

      return res.json({
        success: true,
        message: result.message,
        maskedPhone: result.maskedPhone,
        method: result.method,
        expiresIn: result.expiresIn
      });
    } catch (err) {
      console.error('[VoucherController.requestRedemptionOtp] Error:', err);
      return res.status(500).json({ success: false, message: 'Failed to request verification code.' });
    }
  }

  /**
   * Verify redemption OTP and apply voucher to checkout
   * POST /api/vouchers/verify-otp
   */
  async verifyRedemptionOtp(req, res) {
    try {
      const { code, otp, orderTotal = 0, orderScope = 'all', customerPhone = null } = req.body;
      const userId = req.user?.id || null;

      if (!code || !otp) {
        return res.status(400).json({ success: false, message: 'Voucher code and verification code are required.' });
      }

      const result = await voucherService.verifyRedemptionOtp(
        code,
        otp,
        Number(orderTotal),
        orderScope,
        userId,
        customerPhone
      );

      if (!result.isValid) {
        return res.status(400).json({
          success: false,
          message: result.error || 'Invalid verification code.'
        });
      }

      return res.json({
        success: true,
        data: {
          code: result.voucher.code,
          balance: result.balance,
          applicableAmount: result.applicableAmount,
          remainingBalance: result.remainingBalance,
          isFullCoverage: result.isFullCoverage,
          scope: result.scope,
          expiresAt: result.expiresAt,
          holderName: result.holderName || null,
          holderPhone: result.holderPhone || null
        }
      });
    } catch (err) {
      console.error('[VoucherController.verifyRedemptionOtp] Error:', err);
      return res.status(500).json({ success: false, message: 'Failed to verify voucher code.' });
    }
  }

  /**
   * Get all vouchers belonging to the authenticated user
   * GET /api/vouchers/my
   */
  async myVouchers(req, res) {
    try {
      const userId = req.user.id;
      const user = await User.findByPk(userId, {
        attributes: ['id', 'phone', 'businessPhone', 'email']
      });

      const phoneLast9Set = new Set(
        [extractPhoneLast9(user?.phone), extractPhoneLast9(user?.businessPhone)].filter(Boolean)
      );
      const userEmail = normalizeRealEmail(user?.email);

      // Non-gift vouchers: match by userId, buyer phone/email, or recipient phone/email.
      // Gift vouchers: belong STRICTLY to the recipient (never to the buyer/sender).
      const nonGiftOwnerConditions = [{ userId }];
      const giftRecipientConditions = [];
      for (const phoneNorm of phoneLast9Set) {
        nonGiftOwnerConditions.push({ buyerPhone: { [Op.like]: `%${phoneNorm}` } });
        nonGiftOwnerConditions.push({ recipientPhone: { [Op.like]: `%${phoneNorm}` } });
        giftRecipientConditions.push({ recipientPhone: { [Op.like]: `%${phoneNorm}` } });
      }
      if (userEmail) {
        nonGiftOwnerConditions.push({ buyerEmail: userEmail });
        nonGiftOwnerConditions.push({ recipientEmail: userEmail });
        giftRecipientConditions.push({ recipientEmail: userEmail });
      }

      const ownershipFilters = [
        {
          [Op.and]: [
            { [Op.or]: [{ isGift: false }, { isGift: null }] },
            { [Op.or]: nonGiftOwnerConditions }
          ]
        }
      ];
      if (giftRecipientConditions.length > 0) {
        ownershipFilters.push({
          isGift: true,
          [Op.or]: giftRecipientConditions
        });
      }
      // Fallback for gift vouchers with no recipient contact recorded (legacy only)
      ownershipFilters.push({
        isGift: true,
        userId,
        recipientPhone: null,
        recipientEmail: null
      });

      const vouchers = await Voucher.findAll({
        where: {
          [Op.and]: [
            { [Op.or]: ownershipFilters },
            {
              [Op.or]: [
                { paymentStatus: 'completed' },
                { paymentVerificationStatus: 'pending' }
              ]
            }
          ]
        },
        include: [
          { model: VoucherPackage, as: 'package', required: false },
          { model: VoucherRedemption, as: 'redemptions', required: false }
        ],
        order: [['createdAt', 'DESC']]
      });

      // Backfill userId strictly for true owners:
      // non-gifts matching buyer/recipient OR gifts matching recipient (never link gift to buyer)
      const unlinkedIdsToClaim = vouchers
        .filter(v => {
          if (v.userId) return false;
          const recPhoneNorm = extractPhoneLast9(v.recipientPhone);
          const recEmailNorm = normalizeRealEmail(v.recipientEmail);
          const matchesRec = Boolean(
            (recPhoneNorm && phoneLast9Set.has(recPhoneNorm)) ||
            (recEmailNorm && userEmail && recEmailNorm === userEmail)
          );
          if (v.isGift) {
            return matchesRec;
          }
          const buyerPhoneNorm = extractPhoneLast9(v.buyerPhone);
          const buyerEmailNorm = normalizeRealEmail(v.buyerEmail);
          const matchesBuyer = Boolean(
            (buyerPhoneNorm && phoneLast9Set.has(buyerPhoneNorm)) ||
            (buyerEmailNorm && userEmail && buyerEmailNorm === userEmail)
          );
          return matchesRec || matchesBuyer;
        })
        .map(v => v.id);

      if (unlinkedIdsToClaim.length > 0) {
        Voucher.update({ userId }, { where: { id: { [Op.in]: unlinkedIdsToClaim }, userId: null } })
          .catch(err => console.warn('[VoucherController.myVouchers] Auto-link backfill failed:', err.message));
      }

      const hydratedVouchers = await hydrateVouchersWithOrders(vouchers);

      return res.json({
        success: true,
        data: hydratedVouchers
      });
    } catch (err) {
      console.error('[VoucherController.myVouchers] Error:', err);
      return res.status(500).json({ success: false, message: 'Failed to load user vouchers.' });
    }
  }

  /**
   * Public guest lookup portal: Code and/or Phone lookup
   * Supports looking up by voucher code only, phone number only, or both.
   * Includes pending-verification vouchers so buyers can track approval status.
   * POST /api/vouchers/lookup
   */
  async lookupVoucher(req, res) {
    try {
      const { code, phone } = req.body || {};
      const cleanCode = typeof code === 'string' ? code.trim().toUpperCase() : '';
      const rawPhoneDigits = typeof phone === 'string' ? phone.replace(/\D/g, '') : '';
      const phoneNorm = rawPhoneDigits.length >= 9 ? rawPhoneDigits.slice(-9) : '';

      if (!cleanCode && !rawPhoneDigits) {
        return res.status(400).json({
          success: false,
          message: 'Please enter either a voucher code or a phone number.'
        });
      }

      if (rawPhoneDigits && !phoneNorm) {
        return res.status(400).json({
          success: false,
          message: 'Please enter a valid phone number (at least 9 digits).'
        });
      }

      // Allow both completed vouchers and those pending manual payment verification
      const visibilityFilter = {
        [Op.or]: [
          { paymentStatus: 'completed' },
          { paymentVerificationStatus: 'pending' }
        ]
      };

      let matchedVouchers = [];

      if (cleanCode) {
        const voucher = await Voucher.findOne({
          where: {
            [Op.and]: [
              { code: cleanCode },
              visibilityFilter
            ]
          },
          include: [
            { model: VoucherPackage, as: 'package', required: false },
            { model: VoucherRedemption, as: 'redemptions', required: false }
          ]
        });

        if (!voucher) {
          return res.status(404).json({
            success: false,
            message: 'Voucher not found. Please check the code and try again.'
          });
        }

        // If phone was ALSO provided, verify it matches buyer or recipient
        if (phoneNorm) {
          const buyerNorm = voucher.buyerPhone ? voucher.buyerPhone.replace(/\D/g, '').slice(-9) : '';
          const recNorm = voucher.recipientPhone ? voucher.recipientPhone.replace(/\D/g, '').slice(-9) : '';
          if (phoneNorm !== buyerNorm && phoneNorm !== recNorm) {
            return res.status(403).json({
              success: false,
              message: 'Phone number does not match this voucher. Please verify your phone number or search with only the voucher code.'
            });
          }
        }

        matchedVouchers = [voucher];
      } else {
        // Phone-only lookup: return all matching vouchers for buyer or recipient
        matchedVouchers = await Voucher.findAll({
          where: {
            [Op.and]: [
              {
                [Op.or]: [
                  { buyerPhone: { [Op.like]: `%${phoneNorm}` } },
                  { recipientPhone: { [Op.like]: `%${phoneNorm}` } }
                ]
              },
              visibilityFilter
            ]
          },
          include: [
            { model: VoucherPackage, as: 'package', required: false },
            { model: VoucherRedemption, as: 'redemptions', required: false }
          ],
          order: [['createdAt', 'DESC']]
        });

        if (matchedVouchers.length === 0) {
          return res.status(404).json({
            success: false,
            message: 'No vouchers found for this phone number.'
          });
        }
      }

      const orderIds = [];
      const orderNumbers = [];
      const voucherCodes = [];
      matchedVouchers.forEach(v => {
        if (v.code) voucherCodes.push(v.code.trim().toUpperCase());
        (v.redemptions || []).forEach(r => {
          if (r.orderId) orderIds.push(r.orderId);
          if (r.orderNumber) orderNumbers.push(r.orderNumber);
        });
      });

      const { byId, byNumber, byVoucherCode } = await fetchRichVoucherOrders({
        orderIds,
        orderNumbers,
        voucherCodes
      });

      const formattedVouchers = matchedVouchers.map(voucher => {
        const codeUpper = String(voucher.code || '').trim().toUpperCase();
        const associatedOrders = byVoucherCode.get(codeUpper) || [];

        const redemptions = (voucher.redemptions || []).map(r => {
          const matchedOrder =
            (r.orderId && byId.get(r.orderId)) ||
            (r.orderNumber && byNumber.get(r.orderNumber)) ||
            null;

          return {
            id: r.id,
            type: r.type,
            amount: r.amount,
            previousBalance: r.previousBalance,
            newBalance: r.newBalance,
            orderId: r.orderId || matchedOrder?.id || null,
            orderNumber: r.orderNumber || matchedOrder?.orderNumber || null,
            notes: r.notes || null,
            createdAt: r.createdAt,
            order: matchedOrder
          };
        });

        return {
          code: voucher.code,
          initialValue: voucher.initialValue,
          currentBalance: voucher.currentBalance,
          applicableScope: voucher.applicableScope,
          status: voucher.status,
          paymentStatus: voucher.paymentStatus,
          paymentVerificationStatus: voucher.paymentVerificationStatus,
          paymentRejectionReason: voucher.paymentRejectionReason || null,
          expiresAt: voucher.expiresAt,
          createdAt: voucher.createdAt,
          isGift: voucher.isGift,
          recipientName: voucher.recipientName,
          giftMessage: voucher.giftMessage,
          redemptions,
          associatedOrders
        };
      });

      // Backwards-compatible: `data` holds the first/most recent match, `vouchers` holds all matches
      return res.json({
        success: true,
        data: formattedVouchers[0],
        vouchers: formattedVouchers
      });
    } catch (err) {
      console.error('[VoucherController.lookupVoucher] Error:', err);
      return res.status(500).json({ success: false, message: 'Failed to lookup voucher.' });
    }
  }

  /**
   * Claim an existing guest voucher to current user's account
   * POST /api/vouchers/claim
   */
  async claimGuestVoucher(req, res) {
    try {
      const userId = req.user.id;
      const { code } = req.body;

      if (!code) {
        return res.status(400).json({ success: false, message: 'Voucher code is required.' });
      }

      const cleanCode = code.trim().toUpperCase();
      const voucher = await Voucher.findOne({ where: { code: cleanCode } });

      if (!voucher) {
        return res.status(404).json({ success: false, message: 'Voucher not found.' });
      }

      if (voucher.isGift) {
        const claimingUser = await User.findByPk(userId, { attributes: ['id', 'phone', 'businessPhone', 'email'] });
        const userPhones = new Set([extractPhoneLast9(claimingUser?.phone), extractPhoneLast9(claimingUser?.businessPhone)].filter(Boolean));
        const userEmail = normalizeRealEmail(claimingUser?.email);
        const recPhoneNorm = extractPhoneLast9(voucher.recipientPhone);
        const recEmailNorm = normalizeRealEmail(voucher.recipientEmail);
        const isRecipient = Boolean(
          (recPhoneNorm && userPhones.has(recPhoneNorm)) ||
          (recEmailNorm && userEmail && recEmailNorm === userEmail)
        );
        if (!isRecipient) {
          return res.status(403).json({
            success: false,
            message: `This voucher was gifted to ${voucher.recipientName || 'another recipient'} and can only be claimed by the recipient.`
          });
        }
      }

      if (voucher.userId && Number(voucher.userId) === Number(userId)) {
        return res.json({ success: true, message: 'Voucher is already linked to your account.', data: voucher });
      }

      if (voucher.userId && Number(voucher.userId) !== Number(userId)) {
        return res.status(400).json({ success: false, message: 'This voucher is already linked to another user account.' });
      }

      await voucher.update({ userId });

      return res.json({
        success: true,
        message: 'Voucher successfully linked to your account!',
        data: voucher
      });
    } catch (err) {
      console.error('[VoucherController.claimGuestVoucher] Error:', err);
      return res.status(500).json({ success: false, message: 'Failed to claim voucher.' });
    }
  }

  // ══════════════════════════════════════════════════════════════════════════════
  // ADMIN ENDPOINTS
  // ══════════════════════════════════════════════════════════════════════════════

  /**
   * Admin: List all vouchers with filters & pagination
   * GET /api/vouchers/admin/all
   */
  async getAllVouchers(req, res) {
    try {
      const { status, scope, search, paymentVerificationStatus, skipOrders, page = 1, limit = 20 } = req.query;
      const where = {};

      if (status && status !== 'all') {
        where.status = status;
      }

      if (paymentVerificationStatus && paymentVerificationStatus !== 'all') {
        where.paymentVerificationStatus = paymentVerificationStatus;
      }

      if (scope && scope !== 'all') {
        where.applicableScope = scope;
      }

      if (search) {
        const s = `%${search.trim()}%`;
        where[Op.or] = [
          { code: { [Op.like]: s } },
          { buyerName: { [Op.like]: s } },
          { buyerPhone: { [Op.like]: s } },
          { buyerEmail: { [Op.like]: s } },
          { recipientName: { [Op.like]: s } },
          { recipientPhone: { [Op.like]: s } }
        ];
      }

      const numericLimit = Number(limit) || 20;
      const shouldSkipOrders =
        skipOrders === '1' ||
        skipOrders === 'true' ||
        paymentVerificationStatus === 'pending' ||
        numericLimit <= 1;

      const offset = (Number(page) - 1) * numericLimit;
      const includes = [{ model: VoucherPackage, as: 'package', required: false }];
      const order = [['createdAt', 'DESC']];

      if (!shouldSkipOrders) {
        includes.push({ model: VoucherRedemption, as: 'redemptions', required: false });
        order.push([{ model: VoucherRedemption, as: 'redemptions' }, 'createdAt', 'DESC']);
      }

      const { count, rows } = await Voucher.findAndCountAll({
        where,
        include: includes,
        order,
        distinct: true,
        limit: numericLimit,
        offset
      });

      const data = shouldSkipOrders
        ? rows.map(v => (typeof v.get === 'function' ? v.get({ plain: true }) : v))
        : await hydrateVouchersWithOrders(rows);

      return res.json({
        success: true,
        data,
        pagination: {
          total: count,
          page: Number(page),
          totalPages: Math.ceil(count / numericLimit),
          limit: numericLimit
        }
      });
    } catch (err) {
      console.error('[VoucherController.getAllVouchers] Error:', err);
      return res.status(500).json({ success: false, message: 'Failed to fetch vouchers.' });
    }
  }

  /**
   * Admin: Direct issue complimentary or custom voucher
   * POST /api/vouchers/admin/issue
   * Enhanced: Phone number is mandatory, optional date range for usage
   */
  async directIssue(req, res) {
    try {
      const {
        recipientName,
        recipientEmail,
        recipientPhone, // MANDATORY
        initialValue,
        applicableScope = 'all',
        validityDays = 90,
        fixedExpiryDate,
        validFrom, // NEW: Optional start date when voucher can be used
        minOrderValue = 0,
        notes = 'Complimentary admin issue'
      } = req.body;

      const numVal = Number(initialValue);

      // Validate required fields - PHONE IS MANDATORY
      if (!recipientName || !recipientPhone) {
        return res.status(400).json({
          success: false,
          message: 'Recipient name and phone number are required. Phone number is mandatory for voucher awards.'
        });
      }

      if (isNaN(numVal) || numVal <= 0) {
        return res.status(400).json({
          success: false,
          message: 'A positive voucher value is required.'
        });
      }

      // Normalize and validate phone
      let cleanPhone;
      try {
        cleanPhone = normalizeKenyanPhone(recipientPhone);
      } catch (phoneErr) {
        return res.status(400).json({
          success: false,
          message: `Invalid phone number format: ${phoneErr.message}. Please use format 07XXXXXXXX or +254XXXXXXXXX`
        });
      }

      // Calculate expiry date
      const expiresAt = voucherService.calculateExpiry(validityDays, fixedExpiryDate);

      // Calculate valid-from date (when voucher becomes usable)
      let validFromDate = null;
      if (validFrom) {
        validFromDate = new Date(validFrom);
        if (isNaN(validFromDate.getTime())) {
          return res.status(400).json({
            success: false,
            message: 'Invalid validFrom date format.'
          });
        }
        // Ensure validFrom is before expiresAt
        if (validFromDate >= expiresAt) {
          return res.status(400).json({
            success: false,
            message: 'Valid-from date must be before expiry date.'
          });
        }
      }

      // Generate unique code
      const code = await voucherService.generateUniqueCode('COM-VIP');

      // Check if user exists by phone or email
      let linkedUserId = null;
      if (cleanPhone || recipientEmail) {
        const existingUser = await User.findOne({
          where: {
            [Op.or]: [
              { phone: cleanPhone },
              recipientEmail ? { email: recipientEmail.trim().toLowerCase() } : null
            ].filter(Boolean)
          }
        });
        if (existingUser) linkedUserId = existingUser.id;
      }

      const t = await sequelize.transaction();
      try {
        // Set initial status based on validFrom date
        let initialStatus = 'active';
        if (validFromDate && validFromDate > new Date()) {
          initialStatus = 'pending'; // Will become active on validFrom date
        }

        const voucher = await Voucher.create({
          code,
          voucherPackageId: null,
          userId: linkedUserId,
          buyerName: 'Comrades360 Administration',
          buyerEmail: 'admin@comrades360.co.ke',
          buyerPhone: 'System',
          isGift: true,
          recipientName: recipientName.trim(),
          recipientEmail: recipientEmail ? recipientEmail.trim().toLowerCase() : null,
          recipientPhone: cleanPhone,
          giftMessage: notes || 'Special gift from Comrades360',
          purchasePrice: 0,
          initialValue: numVal,
          currentBalance: numVal,
          currency: 'KES',
          applicableScope,
          minOrderValue: Number(minOrderValue) || 0,
          validFrom: validFromDate, // NEW: Date when voucher becomes usable
          purchasedAt: new Date(),
          expiresAt,
          status: initialStatus,
          paymentStatus: 'completed',
          paymentMethod: 'admin_issue',
          paymentReference: `ADMIN-ISSUE-${req.user?.id || 'DIRECT'}`
        }, { transaction: t });

        await VoucherRedemption.create({
          voucherId: voucher.id,
          type: 'purchase',
          amount: numVal,
          previousBalance: 0,
          newBalance: numVal,
          performedBy: `Admin#${req.user?.id || 'sys'}`,
          notes: notes || 'Direct admin issuance'
        }, { transaction: t });

        await t.commit();

        // Send notification
        voucherService.sendVoucherNotifications(voucher, 'purchase')
          .catch(err => console.error('[VoucherController.directIssue] Notification failed:', err.message));

        return res.status(201).json({
          success: true,
          message: `Voucher ${code} issued successfully to ${cleanPhone}!`,
          data: {
            ...voucher.toJSON(),
            recipientPhone: cleanPhone,
            validFrom: validFromDate ? validFromDate.toISOString() : null,
            expiresAt: expiresAt.toISOString(),
            status: initialStatus,
            usageNote: validFromDate && validFromDate > new Date()
              ? `This voucher will become usable on ${validFromDate.toLocaleDateString()}`
              : 'This voucher is immediately usable'
          }
        });
      } catch (err) {
        await t.rollback();
        throw err;
      }
    } catch (err) {
      console.error('[VoucherController.directIssue] Error:', err);
      return res.status(500).json({ success: false, message: err.message || 'Failed to issue voucher.' });
    }
  }

  /**
   * Admin: Adjust balance of a voucher with ledger recording
   * POST /api/vouchers/admin/:id/adjust
   */
  async adjustBalance(req, res) {
    try {
      const { id } = req.params;
      const { newBalance, reason } = req.body;

      if (newBalance === undefined || isNaN(Number(newBalance)) || Number(newBalance) < 0) {
        return res.status(400).json({ success: false, message: 'Valid non-negative new balance required.' });
      }

      const result = await voucherService.adjustBalance({
        voucherId: id,
        newBalance: Number(newBalance),
        reason,
        performedBy: `Admin#${req.user?.id || 'sys'}`
      });

      // Notify customer/recipient about balance adjustment (non-blocking)
      voucherService.sendVoucherNotifications(result.voucher, 'balance_adjusted', {
        previousBalance: result.previousBalance,
        newBalance: result.newBalance,
        reason: reason || 'Manual admin balance adjustment'
      }).catch(err => console.error('[VoucherController.adjustBalance] Notification failed:', err.message));

      try {
        const { emitRealtimeUpdate } = require('../../../utils/realtimeEmitter');
        emitRealtimeUpdate('vouchers', { voucherCode: result.voucher?.code, action: 'adjust', newBalance: result.newBalance });
      } catch (_) { }

      return res.json({
        success: true,
        message: `Voucher balance adjusted from KES ${result.previousBalance} to KES ${result.newBalance}`,
        data: result.voucher
      });
    } catch (err) {
      console.error('[VoucherController.adjustBalance] Error:', err);
      return res.status(500).json({ success: false, message: err.message || 'Failed to adjust balance.' });
    }
  }

  /**
   * Admin: Extend voucher expiration date
   * POST /api/vouchers/admin/:id/extend
   */
  async extendExpiry(req, res) {
    try {
      const { id } = req.params;
      const { additionalDays, newExpiryDate } = req.body;

      const voucher = await Voucher.findByPk(id);
      if (!voucher) {
        return res.status(404).json({ success: false, message: 'Voucher not found.' });
      }

      let targetDate;
      if (newExpiryDate) {
        targetDate = new Date(newExpiryDate);
      } else if (additionalDays) {
        const base = voucher.expiresAt ? new Date(voucher.expiresAt) : new Date();
        targetDate = new Date(base.getTime() + Number(additionalDays) * 24 * 60 * 60 * 1000);
      } else {
        return res.status(400).json({ success: false, message: 'additionalDays or newExpiryDate is required.' });
      }

      const previousExpiry = voucher.expiresAt;
      const updates = { expiresAt: targetDate };
      // Reactivate if it was expired and now future date and has balance
      if (voucher.status === 'expired' && targetDate > new Date() && Number(voucher.currentBalance) > 0) {
        updates.status = voucher.currentBalance < voucher.initialValue ? 'partially_redeemed' : 'active';
      }

      await voucher.update(updates);

      // Notify customer/recipient about expiry extension (non-blocking)
      voucherService.sendVoucherNotifications(voucher, 'expiry_extended', {
        previousExpiry
      }).catch(err => console.error('[VoucherController.extendExpiry] Notification failed:', err.message));

      return res.json({
        success: true,
        message: `Voucher expiry updated to ${targetDate.toISOString()}`,
        data: voucher
      });
    } catch (err) {
      console.error('[VoucherController.extendExpiry] Error:', err);
      return res.status(500).json({ success: false, message: 'Failed to extend expiry.' });
    }
  }

  /**
   * Admin: Revoke a voucher
   * POST /api/vouchers/admin/:id/revoke
   */
  async revokeVoucher(req, res) {
    try {
      const { id } = req.params;
      const { reason } = req.body;

      const voucher = await Voucher.findByPk(id);
      if (!voucher) {
        return res.status(404).json({ success: false, message: 'Voucher not found.' });
      }

      await voucher.update({
        status: 'revoked',
        revokedReason: reason || 'Revoked by admin',
        revokedAt: new Date(),
        revokedBy: req.user?.id || null
      });

      // Notify customer/recipient about revocation (non-blocking)
      voucherService.sendVoucherNotifications(voucher, 'revoked', {
        reason: reason || 'Revoked by admin'
      }).catch(err => console.error('[VoucherController.revokeVoucher] Notification failed:', err.message));

      try {
        const { emitRealtimeUpdate } = require('../../../utils/realtimeEmitter');
        emitRealtimeUpdate('vouchers', { voucherCode: voucher.code, action: 'revoke' });
      } catch (_) { }

      return res.json({
        success: true,
        message: `Voucher ${voucher.code} has been revoked.`,
        data: voucher
      });
    } catch (err) {
      console.error('[VoucherController.revokeVoucher] Error:', err);
      return res.status(500).json({ success: false, message: 'Failed to revoke voucher.' });
    }
  }

  /**
   * Admin: Restore a previously revoked voucher
   * POST /api/vouchers/admin/:id/restore
   */
  async restoreVoucher(req, res) {
    try {
      const { id } = req.params;
      const { reason } = req.body;

      const voucher = await Voucher.findByPk(id);
      if (!voucher) {
        return res.status(404).json({ success: false, message: 'Voucher not found.' });
      }
      if (voucher.status !== 'revoked') {
        return res.status(400).json({ success: false, message: `Voucher is not revoked (current status: ${voucher.status}).` });
      }

      // Determine the correct restored status based on balance and expiry
      let restoreStatus = 'active';
      if (voucher.expiresAt && new Date(voucher.expiresAt) < new Date()) {
        restoreStatus = 'expired';
      } else if (Number(voucher.currentBalance) <= 0) {
        restoreStatus = 'fully_redeemed';
      } else if (Number(voucher.currentBalance) < Number(voucher.initialValue)) {
        restoreStatus = 'partially_redeemed';
      }

      const note = `[Restored by admin #${req.user?.id} at ${new Date().toISOString()}]: ${reason || 'Admin verified customer ownership'}`;

      await voucher.update({
        status: restoreStatus,
        revokedReason: null,
        revokedAt: null,
        revokedBy: null,
        adminNotes: voucher.adminNotes ? `${voucher.adminNotes}\n${note}` : note
      });

      // Notify customer/recipient about restoration (non-blocking)
      voucherService.sendVoucherNotifications(voucher, 'restored', {
        reason: reason || 'Admin verified customer ownership'
      }).catch(err => console.error('[VoucherController.restoreVoucher] Notification failed:', err.message));

      try {
        const { emitRealtimeUpdate } = require('../../../utils/realtimeEmitter');
        emitRealtimeUpdate('vouchers', { voucherCode: voucher.code, action: 'restore' });
      } catch (_) { }

      return res.json({
        success: true,
        message: `Voucher ${voucher.code} restored to "${restoreStatus}".`,
        data: voucher
      });
    } catch (err) {
      console.error('[VoucherController.restoreVoucher] Error:', err);
      return res.status(500).json({ success: false, message: 'Failed to restore voucher.' });
    }
  }

  /**
   * Admin: Resend voucher notification via SMS/WhatsApp
   * POST /api/vouchers/admin/:id/resend
   */
  async resendNotification(req, res) {
    try {
      const { id } = req.params;
      console.log(`[VoucherController.resendNotification] Starting resend for voucher ID: ${id}`);

      const voucher = await Voucher.findByPk(id, {
        include: [{ model: VoucherPackage, as: 'package', required: false }]
      });

      if (!voucher) {
        console.log(`[VoucherController.resendNotification] Voucher ID ${id} not found`);
        return res.status(404).json({ success: false, message: 'Voucher not found.' });
      }

      const targetPhone = voucher.isGift && voucher.recipientPhone ? voucher.recipientPhone : voucher.buyerPhone;
      console.log(`[VoucherController.resendNotification] Voucher found: ${voucher.code}, Sending to: ${targetPhone}`);

      // Send notification across enabled channels; throw if all channels fail
      const result = await voucherService.sendVoucherNotifications(voucher, 'resend', { throwOnAllFailed: true });
      console.log(`[VoucherController.resendNotification] Notification sent for ${voucher.code} via [${result.sentChannels.join(', ')}]`);

      return res.json({
        success: true,
        message: `Notification resent via ${result.sentChannels.join(', ')} to ${targetPhone || voucher.buyerEmail}`,
        voucherCode: voucher.code,
        targetPhone: targetPhone,
        sentChannels: result.sentChannels,
        failedChannels: result.failedChannels
      });
    } catch (err) {
      console.error('[VoucherController.resendNotification] Error:', err);
      return res.status(500).json({
        success: false,
        message: `Failed to resend notification: ${err.message}`
      });
    }
  }

  /**
   * Admin: Get audit redemption ledger
   * GET /api/vouchers/admin/redemptions
   */
  async getRedemptionLedger(req, res) {
    try {
      const { voucherId, type, page = 1, limit = 50 } = req.query;
      const where = {};

      if (voucherId) where.voucherId = voucherId;
      if (type && type !== 'all') where.type = type;

      const offset = (Number(page) - 1) * Number(limit);
      const { count, rows } = await VoucherRedemption.findAndCountAll({
        where,
        include: [{ model: Voucher, as: 'voucher', attributes: ['code', 'buyerName', 'recipientName'] }],
        order: [['createdAt', 'DESC']],
        limit: Number(limit),
        offset
      });

      return res.json({
        success: true,
        data: rows,
        pagination: {
          total: count,
          page: Number(page),
          totalPages: Math.ceil(count / Number(limit))
        }
      });
    } catch (err) {
      console.error('[VoucherController.getRedemptionLedger] Error:', err);
      return res.status(500).json({ success: false, message: 'Failed to load ledger.' });
    }
  }

  /**
   * Admin: Overview Analytics
   * GET /api/vouchers/admin/analytics
   */
  async getAnalytics(req, res) {
    try {
      const vouchers = await Voucher.findAll({ where: { paymentStatus: 'completed' } });

      let totalCashCollected = 0;
      let totalSpendingCreditIssued = 0;
      let totalOutstandingLiability = 0;
      let statusCounts = {
        active: 0,
        partially_redeemed: 0,
        fully_redeemed: 0,
        expired: 0,
        revoked: 0
      };

      vouchers.forEach(v => {
        totalCashCollected += Number(v.purchasePrice || 0);
        totalSpendingCreditIssued += Number(v.initialValue || 0);
        totalOutstandingLiability += Number(v.currentBalance || 0);
        if (statusCounts[v.status] !== undefined) {
          statusCounts[v.status]++;
        }
      });

      const totalRedeemedVolume = totalSpendingCreditIssued - totalOutstandingLiability;

      const redemptionsCount = await VoucherRedemption.count({ where: { type: 'redemption' } });

      return res.json({
        success: true,
        data: {
          totalVouchersSold: vouchers.length,
          totalCashCollected,
          totalSpendingCreditIssued,
          totalRedeemedVolume,
          totalOutstandingLiability,
          redemptionsCount,
          statusDistribution: statusCounts
        }
      });
    } catch (err) {
      console.error('[VoucherController.getAnalytics] Error:', err);
      return res.status(500).json({ success: false, message: 'Failed to load analytics.' });
    }
  }

  /**
   * Admin: Approve a manual payment and activate the voucher
   * POST /api/vouchers/admin/:id/approve-payment
   */
  async approveManualPayment(req, res) {
    try {
      const { id } = req.params;
      const adminId = req.user?.id;
      const t = await sequelize.transaction();
      let pkg = null;
      let voucher = null;

      try {
        const findOpts = { transaction: t };
        if (sequelize.getDialect() !== 'sqlite') {
          findOpts.lock = t.LOCK.UPDATE;
        }
        voucher = await Voucher.findByPk(id, findOpts);

        if (!voucher) {
          await t.rollback();
          return res.status(404).json({ success: false, message: 'Voucher not found.' });
        }

        if (voucher.paymentVerificationStatus !== 'pending') {
          await t.rollback();
          return res.status(400).json({
            success: false,
            message: `Voucher payment verification status is already: ${voucher.paymentVerificationStatus}`
          });
        }

        if (voucher.paymentStatus === 'completed') {
          await t.rollback();
          return res.status(400).json({
            success: false,
            message: 'Voucher payment has already been completed.'
          });
        }

        const isFutureValidFrom = voucher.validFrom && new Date(voucher.validFrom) > new Date();
        const nextStatus = isFutureValidFrom ? (voucher.status || 'active') : 'active';

        await voucher.update({
          status: nextStatus,
          paymentStatus: 'completed',
          paymentVerificationStatus: 'approved',
          paymentVerifiedAt: new Date(),
          paymentVerifiedBy: adminId
        }, { transaction: t });

        // Create ledger entry
        await VoucherRedemption.create({
          voucherId: voucher.id,
          type: 'purchase',
          amount: voucher.initialValue,
          previousBalance: 0,
          newBalance: voucher.initialValue,
          performedBy: `Admin#${adminId}`,
          notes: `Manual payment approved by Admin#${adminId}. Voucher activated.`
        }, { transaction: t });

        // Increment sold count and load package metadata for notification
        if (voucher.voucherPackageId) {
          pkg = await VoucherPackage.findByPk(voucher.voucherPackageId, { transaction: t });
          await VoucherPackage.increment('soldCount', { by: 1, where: { id: voucher.voucherPackageId }, transaction: t });
        }

        await t.commit();
      } catch (err) {
        await t.rollback();
        throw err;
      }

      // Notify buyer / gift recipient across enabled channels (non-blocking)
      voucherService.sendVoucherNotifications(voucher, 'activated', { packageName: pkg?.name })
        .catch(err => console.error('[VoucherController.approveManualPayment] Notification failed:', err.message));

      try {
        const { emitRealtimeUpdate } = require('../../../utils/realtimeEmitter');
        emitRealtimeUpdate('vouchers', { voucherCode: voucher.code, action: 'approved' });
      } catch (_) { }

      return res.json({
        success: true,
        message: `Voucher ${voucher.code} approved and activated successfully.`,
        data: voucher
      });
    } catch (err) {
      console.error('[VoucherController.approveManualPayment] Error:', err);
      return res.status(500).json({ success: false, message: err.message || 'Failed to approve payment.' });
    }
  }

  /**
   * Admin: Reject a manual payment and cancel the voucher
   * POST /api/vouchers/admin/:id/reject-payment
   */
  async rejectManualPayment(req, res) {
    try {
      const { id } = req.params;
      const { reason = 'Payment could not be verified.' } = req.body;
      const adminId = req.user?.id;

      const voucher = await Voucher.findByPk(id);

      if (!voucher) {
        return res.status(404).json({ success: false, message: 'Voucher not found.' });
      }

      if (voucher.paymentVerificationStatus !== 'pending') {
        return res.status(400).json({
          success: false,
          message: `Voucher payment verification status is already: ${voucher.paymentVerificationStatus}`
        });
      }

      await voucher.update({
        paymentStatus: 'failed',
        paymentVerificationStatus: 'rejected',
        paymentVerifiedAt: new Date(),
        paymentVerifiedBy: adminId,
        paymentRejectionReason: reason,
        status: 'revoked',
        revokedReason: `Manual payment rejected: ${reason}`,
        revokedAt: new Date(),
        revokedBy: adminId
      });

      // Notify buyer across enabled channels (non-blocking)
      voucherService.sendVoucherNotifications(voucher, 'rejected', { reason })
        .catch(err => console.error('[VoucherController.rejectManualPayment] Notification failed:', err.message));

      return res.json({
        success: true,
        message: `Voucher ${voucher.code} payment rejected.`,
        data: voucher
      });
    } catch (err) {
      console.error('[VoucherController.rejectManualPayment] Error:', err);
      return res.status(500).json({ success: false, message: err.message || 'Failed to reject payment.' });
    }
  }
}

module.exports = new VoucherController();

