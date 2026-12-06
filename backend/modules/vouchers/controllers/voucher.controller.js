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

      const userId = req.user?.id || null;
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

      // Check max purchase per user if logged in
      if (pkg.maxPurchasePerUser && userId) {
        const userPurchases = await Voucher.count({
          where: {
            voucherPackageId: pkg.id,
            userId,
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
        if (!userId) {
          return res.status(401).json({ success: false, message: 'You must be logged in to pay with wallet credit.' });
        }

        const t = await sequelize.transaction();
        try {
          const userWallet = await Wallet.findOne({ where: { userId }, transaction: t });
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

          // Create active voucher
          const voucher = await Voucher.create({
            code,
            voucherPackageId: pkg.id,
            userId,
            buyerName: buyerName.trim(),
            buyerEmail: buyerEmail ? buyerEmail.trim().toLowerCase() : (req.user?.email || null),
            buyerPhone: cleanBuyerPhone,
            isGift: !!isGift,
            recipientName: isGift && recipientName ? recipientName.trim() : null,
            recipientEmail: isGift && recipientEmail ? recipientEmail.trim().toLowerCase() : null,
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
            performedBy: `User#${userId}`,
            notes: `Purchased package "${pkg.name}" for KES ${pkg.purchasePrice} via Wallet`
          }, { transaction: t });

          // Increment package soldCount
          await pkg.increment('soldCount', { by: 1, transaction: t });

          await t.commit();

          // Send async notification (don't block response)
          voucherService.sendVoucherNotifications(voucher, 'purchase').catch(() => { });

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
      if (['mpesa_manual', 'mpesa_till', 'mpesa_paybill'].includes(paymentMethod) || paymentMethod !== 'wallet') {
        const { paymentProofUrl = null } = req.body;

        const voucher = await Voucher.create({
          code,
          voucherPackageId: pkg.id,
          userId: userId || null,
          buyerName: buyerName.trim(),
          buyerEmail: buyerEmail ? buyerEmail.trim().toLowerCase() : (req.user?.email || null),
          buyerPhone: cleanBuyerPhone,
          isGift: !!isGift,
          recipientName: isGift && recipientName ? recipientName.trim() : null,
          recipientEmail: isGift && recipientEmail ? recipientEmail.trim().toLowerCase() : null,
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

        // Notify admin via WhatsApp/SMS about pending manual payment
        try {
          const adminPhone = process.env.ADMIN_WHATSAPP_NUMBER || process.env.ADMIN_PHONE;
          if (adminPhone) {
            const { sendMessage } = require('../../../utils/messageService');
            await sendMessage({
              to: adminPhone,
              channel: 'whatsapp',
              message: `🔔 *New Manual Payment Voucher*\n\nVoucher: ${voucher.code}\nBuyer: ${buyerName} (${cleanBuyerPhone})\nPackage: ${pkg.name}\nAmount: KES ${pkg.purchasePrice}\n${paymentProofUrl ? '📎 Payment screenshot uploaded' : '⚠️ No screenshot uploaded yet'}\n\nPlease verify in Admin → Voucher Management → Pending Verification.`
            }).catch(() => { });
          }
        } catch (notifErr) { /* non-blocking */ }

        // Notify buyer about pending verification
        try {
          const { sendMessage } = require('../../../utils/messageService');
          await sendMessage({
            to: cleanBuyerPhone,
            channel: 'whatsapp',
            message: `✅ *Voucher Purchase Received*\n\nHi ${buyerName},\n\nYour payment for voucher *${voucher.code}* (KES ${pkg.purchasePrice}) has been received and is pending admin verification.\n\nYour voucher will be activated within 24 hours once payment is confirmed. You'll receive a notification.\n\n_Comrades360_`
          }).catch(() => { });
        } catch (notifErr) { /* non-blocking */ }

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
          userId: userId || null,
          buyerName: buyerName.trim(),
          buyerEmail: buyerEmail ? buyerEmail.trim().toLowerCase() : (req.user?.email || null),
          buyerPhone: cleanBuyerPhone,
          isGift: !!isGift,
          recipientName: isGift && recipientName ? recipientName.trim() : null,
          recipientEmail: isGift && recipientEmail ? recipientEmail.trim().toLowerCase() : null,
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

              voucherService.sendVoucherNotifications(voucher, 'purchase').catch(() => { });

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
      const user = await User.findByPk(userId);
      const userPhoneNorm = user?.phone ? user.phone.replace(/\D/g, '').slice(-9) : null;

      const whereConditions = [{ userId }];
      if (userPhoneNorm) {
        whereConditions.push({ recipientPhone: { [Op.like]: `%${userPhoneNorm}` } });
        whereConditions.push({ buyerPhone: { [Op.like]: `%${userPhoneNorm}` } });
      }

      const vouchers = await Voucher.findAll({
        where: {
          [Op.and]: [
            { [Op.or]: whereConditions },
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

      const orderIds = [];
      const orderNumbers = [];
      const voucherCodes = [];
      vouchers.forEach(v => {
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

      const hydratedVouchers = vouchers.map(v => {
        const plain = v.get({ plain: true });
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
   * Public guest lookup portal: Code + Phone lookup
   * POST /api/vouchers/lookup
   */
  async lookupVoucher(req, res) {
    try {
      const { code, phone } = req.body;
      if (!code || !phone) {
        return res.status(400).json({ success: false, message: 'Both voucher code and phone number are required.' });
      }

      const cleanCode = code.trim().toUpperCase();
      const phoneNorm = phone.replace(/\D/g, '').slice(-9);

      const voucher = await Voucher.findOne({
        where: { code: cleanCode, paymentStatus: 'completed' },
        include: [
          { model: VoucherPackage, as: 'package', required: false },
          { model: VoucherRedemption, as: 'redemptions', required: false }
        ]
      });

      if (!voucher) {
        return res.status(404).json({ success: false, message: 'Voucher not found or payment not completed.' });
      }

      // Check phone match against buyer or recipient
      const buyerNorm = voucher.buyerPhone ? voucher.buyerPhone.replace(/\D/g, '').slice(-9) : '';
      const recNorm = voucher.recipientPhone ? voucher.recipientPhone.replace(/\D/g, '').slice(-9) : '';

      if (phoneNorm !== buyerNorm && phoneNorm !== recNorm) {
        return res.status(403).json({
          success: false,
          message: 'Phone number does not match this voucher. Please verify your phone number.'
        });
      }

      const redemptionOrderIds = (voucher.redemptions || []).map(r => r.orderId).filter(Boolean);
      const redemptionOrderNumbers = (voucher.redemptions || []).map(r => r.orderNumber).filter(Boolean);
      const { byId, byNumber, allOrders } = await fetchRichVoucherOrders({
        orderIds: redemptionOrderIds,
        orderNumbers: redemptionOrderNumbers,
        voucherCodes: [cleanCode]
      });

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

      // Full My Orders-equivalent data for the verified voucher holder
      return res.json({
        success: true,
        data: {
          code: voucher.code,
          initialValue: voucher.initialValue,
          currentBalance: voucher.currentBalance,
          applicableScope: voucher.applicableScope,
          status: voucher.status,
          expiresAt: voucher.expiresAt,
          isGift: voucher.isGift,
          recipientName: voucher.recipientName,
          giftMessage: voucher.giftMessage,
          redemptions,
          associatedOrders: allOrders
        }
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
      const { status, scope, search, paymentVerificationStatus, page = 1, limit = 20 } = req.query;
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

      const offset = (Number(page) - 1) * Number(limit);
      const { count, rows } = await Voucher.findAndCountAll({
        where,
        include: [
          { model: VoucherPackage, as: 'package', required: false },
          { model: VoucherRedemption, as: 'redemptions', required: false }
        ],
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
          totalPages: Math.ceil(count / Number(limit)),
          limit: Number(limit)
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
          buyerEmail: 'admin@comrades360.shop',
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
        voucherService.sendVoucherNotifications(voucher, 'purchase').catch(() => { });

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

      const updates = { expiresAt: targetDate };
      // Reactivate if it was expired and now future date and has balance
      if (voucher.status === 'expired' && targetDate > new Date() && Number(voucher.currentBalance) > 0) {
        updates.status = voucher.currentBalance < voucher.initialValue ? 'partially_redeemed' : 'active';
      }

      await voucher.update(updates);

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

      // Send notification
      await voucherService.sendVoucherNotifications(voucher, 'purchase');
      console.log(`[VoucherController.resendNotification] Notification sent successfully for ${voucher.code}`);

      return res.json({
        success: true,
        message: `Notification resent to ${targetPhone}`,
        voucherCode: voucher.code,
        targetPhone: targetPhone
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

      const voucher = await Voucher.findByPk(id, {
        include: [{ model: VoucherPackage, as: 'package', required: false }]
      });

      if (!voucher) {
        return res.status(404).json({ success: false, message: 'Voucher not found.' });
      }

      if (voucher.paymentVerificationStatus !== 'pending') {
        return res.status(400).json({
          success: false,
          message: `Voucher payment verification status is already: ${voucher.paymentVerificationStatus}`
        });
      }

      const t = await sequelize.transaction();
      try {
        await voucher.update({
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

        // Increment sold count
        if (voucher.voucherPackageId) {
          await VoucherPackage.increment('soldCount', { by: 1, where: { id: voucher.voucherPackageId }, transaction: t });
        }

        await t.commit();

        // Notify buyer/recipient
        try {
          const { sendMessage } = require('../../../utils/messageService');
          const recipientPhone = voucher.isGift ? voucher.recipientPhone : voucher.buyerPhone;
          const recipientName = voucher.isGift ? voucher.recipientName : voucher.buyerName;
          const targetPhone = recipientPhone || voucher.buyerPhone;
          const targetName = recipientName || voucher.buyerName;

          await sendMessage({
            to: targetPhone,
            channel: 'whatsapp',
            message: `🎉 *Voucher Activated!*\n\nHi ${targetName},\n\nYour voucher *${voucher.code}* is now active!\n\n💰 Balance: KES ${Number(voucher.initialValue).toLocaleString()}\n📅 Valid Until: ${new Date(voucher.expiresAt).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' })}\n\nUse it at checkout on comrades360.shop 🛒\n\n_Comrades360_`
          }).catch(() => { });

          // Also notify buyer if gift
          if (voucher.isGift && voucher.buyerPhone && voucher.buyerPhone !== targetPhone) {
            await sendMessage({
              to: voucher.buyerPhone,
              channel: 'whatsapp',
              message: `✅ *Gift Voucher Activated!*\n\nHi ${voucher.buyerName}, your gift voucher *${voucher.code}* for ${voucher.recipientName} has been activated and sent to them!\n\n_Comrades360_`
            }).catch(() => { });
          }
        } catch (notifErr) { /* non-blocking */ }

        return res.json({
          success: true,
          message: `Voucher ${voucher.code} approved and activated successfully.`,
          data: voucher
        });
      } catch (err) {
        await t.rollback();
        throw err;
      }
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

      // Notify buyer
      try {
        const { sendMessage } = require('../../../utils/messageService');
        await sendMessage({
          to: voucher.buyerPhone,
          channel: 'whatsapp',
          message: `❌ *Voucher Payment Rejected*\n\nHi ${voucher.buyerName},\n\nUnfortunately, we could not verify your payment for voucher *${voucher.code}*.\n\nReason: ${reason}\n\nPlease contact support if you believe this is an error or try purchasing again at comrades360.shop\n\n_Comrades360_`
        }).catch(() => { });
      } catch (notifErr) { /* non-blocking */ }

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

