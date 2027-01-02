const crypto = require('crypto');
const { Voucher, VoucherPackage, VoucherRedemption, Order, User, Otp, sequelize, Op } = require('../../../database/models.registry');
const { sendMessage } = require('../../../utils/messageService');
const { sendEmail } = require('../../../utils/mailer');
const { getDynamicMessage, getEnabledChannels } = require('../../../utils/templateUtils');
const { createNotification, logNotify } = require('../../../utils/notificationHelpers');
const { normalizeKenyanPhone } = require('../../../middleware/validators');

const VOUCHER_NOTIFICATION_DEFAULTS = {
  voucherPurchasePending:
    `✅ *Voucher Purchase Received*\n\nHi {name},\n\nYour payment for voucher *{voucherCode}* (KES {amount}) for "{packageName}" has been received and is pending admin verification.\n\n{proofStatus}\n\nYour voucher will be activated within 24 hours once payment is confirmed. You'll receive a notification.\n\n_Comrades360_`,
  voucherPurchaseReady:
    `🎉 *Your Comrades360 Voucher is Ready!*\n\nHi {name},\n\nYour voucher is active and ready to use!\n\n💰 Value: *KES {value}*\n💳 Balance: *KES {balance}*\n📅 Expires: *{expiresAt}*\n🎯 Valid for: *{scope}*\n\n🛍️ *Ready to Shop?*\n👉 Tap here to redeem:\n{redeemUrl}\n\nOr manually enter code: *{voucherCode}*\n\n📌 _Save this message for future use_`,
  voucherGiftReceived:
    `🎁 *You received a Gift Voucher!*\n\nHi {recipientName},\n{buyerName} sent you a Comrades360 voucher worth *KES {value}*!\n\n💰 Balance: *KES {balance}*\n📅 Expires: *{expiresAt}*\n{giftMessage}\n🛍️ *Ready to Shop?*\n👉 Tap here to redeem:\n{redeemUrl}\n\nOr manually enter code: *{voucherCode}*\n\n📌 _Save this message for future use_`,
  voucherGiftBuyerActivated:
    `✅ *Gift Voucher Activated!*\n\nHi {buyerName},\n\nYour gift voucher *{voucherCode}* (KES {value}) for {recipientName} has been activated and sent to them!\n\n📅 Valid Until: {expiresAt}\n\n_Comrades360_`,
  voucherPaymentRejected:
    `❌ *Voucher Payment Rejected*\n\nHi {name},\n\nUnfortunately, we could not verify your payment for voucher *{voucherCode}*.\n\nReason: {reason}\n\nPlease contact support if you believe this is an error or try purchasing again at comrades360.co.ke\n\n_Comrades360_`,
  voucherAdminPendingAlert:
    `🔔 *New Manual Payment Voucher*\n\nVoucher: {voucherCode}\nBuyer: {buyerName} ({buyerPhone})\nPackage: {packageName}\nAmount: KES {amount}\n{proofStatus}\n\nPlease verify in Admin → Voucher Management → Pending Verification.`,
  voucherBalanceAdjusted:
    `💳 *Voucher Balance Updated*\n\nHi {name},\n\nThe balance on your voucher *{voucherCode}* has been updated by an administrator.\n\nPrevious Balance: KES {previousBalance}\nNew Balance: *KES {newBalance}*\nReason: {reason}\n\n📅 Expires: {expiresAt}\n👉 Redeem here: {redeemUrl}\n\n_Comrades360_`,
  voucherExpiryExtended:
    `📅 *Voucher Expiry Extended*\n\nHi {name},\n\nGood news! The expiry date for your voucher *{voucherCode}* has been updated.\n\nPrevious Expiry: {previousExpiry}\nNew Expiry: *{expiresAt}*\n💳 Available Balance: *KES {balance}*\n👉 Redeem here: {redeemUrl}\n\n_Comrades360_`,
  voucherRevoked:
    `🚫 *Voucher Revoked*\n\nHi {name},\n\nYour voucher *{voucherCode}* has been revoked by an administrator and can no longer be used.\n\nReason: {reason}\n\nIf you believe this is an error, please contact Comrades360 support.\n\n_Comrades360_`,
  voucherRestored:
    `✅ *Voucher Restored*\n\nHi {name},\n\nGood news! Your voucher *{voucherCode}* has been restored and its status is now *{status}*.\n\n💳 Balance: *KES {balance}*\n📅 Expires: *{expiresAt}*\nReason: {reason}\n👉 Redeem here: {redeemUrl}\n\n_Comrades360_`
};

const resolveSafePhoneLast9 = (phone) => {
  if (!phone) return null;
  const digits = String(phone).replace(/\D/g, '');
  return digits.length >= 9 ? digits.slice(-9) : null;
};

const normalizePhoneSafe = (phone) => {
  if (!phone || phone === 'System') return null;
  try {
    return normalizeKenyanPhone(String(phone));
  } catch {
    return null;
  }
};

class VoucherService {
  /**
   * Generates a collision-free human-friendly voucher code: COM-XXXX-YYYY
   * Uses characters that avoid visual confusion (no 0/O, 1/I).
   */
  async generateUniqueCode(prefix = 'COM') {
    const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    const segmentLength = 4;
    let attempts = 0;
    const maxAttempts = 20;

    while (attempts < maxAttempts) {
      attempts++;
      let seg1 = '';
      let seg2 = '';
      const randomBytes = crypto.randomBytes(segmentLength * 2);

      for (let i = 0; i < segmentLength; i++) {
        seg1 += chars[randomBytes[i] % chars.length];
      }
      for (let i = 0; i < segmentLength; i++) {
        seg2 += chars[randomBytes[segmentLength + i] % chars.length];
      }

      const candidateCode = `${prefix}-${seg1}-${seg2}`;
      const existing = await Voucher.findOne({ where: { code: candidateCode } });
      if (!existing) {
        return candidateCode;
      }
    }

    // Fallback if collision loop exhausted
    return `${prefix}-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  }

  /**
   * Calculate bonus rate as percentage: ((spendingValue - purchasePrice) / purchasePrice) * 100
   */
  calculateBonusRate(purchasePrice, spendingValue) {
    const price = Number(purchasePrice) || 0;
    const value = Number(spendingValue) || 0;
    if (price <= 0 || value <= price) return 0;
    const bonus = ((value - price) / price) * 100;
    return Number(bonus.toFixed(2));
  }

  /**
   * Compute expiration date based on validityDays or fixedExpiryDate
   */
  calculateExpiry(validityDays, fixedExpiryDate) {
    if (fixedExpiryDate) {
      const fixed = new Date(fixedExpiryDate);
      if (!isNaN(fixed.getTime())) {
        return fixed;
      }
    }
    const days = Number(validityDays) || 90; // Default 90 days
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  }

  /**
   * Validates voucher for checkout use
   * @param {string} code - Voucher code
   * @param {number} orderTotal - Order total amount
   * @param {string} orderScope - 'all' | 'fastfood' | 'products' | 'services'
   * @param {number|null} userId - Current user ID (optional)
   * @param {string|null} customerPhone - Customer phone for guest verification (optional)
   */
  async validateVoucherForCheckout(code, orderTotal = 0, orderScope = 'all', userId = null, customerPhone = null) {
    if (!code || typeof code !== 'string') {
      return { isValid: false, error: 'Please enter a voucher code.' };
    }

    const cleanCode = code.trim().toUpperCase();
    const voucher = await Voucher.findOne({
      where: { code: cleanCode },
      include: [{ model: VoucherPackage, as: 'package', required: false }]
    });

    if (!voucher) {
      return { isValid: false, error: 'Invalid voucher code. Please check and try again.' };
    }

    // Check payment status
    if (voucher.paymentStatus !== 'completed') {
      if (voucher.paymentVerificationStatus === 'pending') {
        return { isValid: false, error: 'This voucher is pending admin payment verification. It will be activated within 24 hours.' };
      }
      if (voucher.paymentVerificationStatus === 'rejected') {
        return { isValid: false, error: 'This voucher payment was rejected. Please contact support.' };
      }
      return { isValid: false, error: 'This voucher payment has not been confirmed.' };
    }

    // Check revocation
    if (voucher.status === 'revoked') {
      return { isValid: false, error: `This voucher was revoked: ${voucher.revokedReason || 'Contact support'}.` };
    }

    // Check expiration
    const now = new Date();
    if (voucher.expiresAt && new Date(voucher.expiresAt) < now) {
      if (voucher.status !== 'expired') {
        await voucher.update({ status: 'expired' });
      }
      return { isValid: false, error: 'This voucher has expired.' };
    }

    // Check if voucher is not yet valid (validFrom date)
    if (voucher.validFrom && new Date(voucher.validFrom) > now) {
      const validFromDate = new Date(voucher.validFrom).toLocaleDateString('en-KE', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      });
      return {
        isValid: false,
        error: `This voucher will become usable on ${validFromDate}. Please try again on or after that date.`
      };
    }

    // Check redemption status
    if (voucher.status === 'fully_redeemed' || Number(voucher.currentBalance) <= 0) {
      return { isValid: false, error: 'This voucher has already been fully redeemed (zero balance).' };
    }

    // Check allowed scope
    if (voucher.applicableScope && voucher.applicableScope !== 'all') {
      if (orderScope && orderScope !== 'all' && voucher.applicableScope !== orderScope) {
        return {
          isValid: false,
          error: `This voucher is only valid for ${voucher.applicableScope.toUpperCase()} orders.`
        };
      }
    }

    // Check minimum order value
    if (voucher.minOrderValue && Number(orderTotal) < Number(voucher.minOrderValue)) {
      return {
        isValid: false,
        error: `Minimum order total of KES ${Number(voucher.minOrderValue).toLocaleString()} is required to use this voucher.`
      };
    }

    // Gift voucher ownership enforcement: ONLY the recipient may redeem a gifted voucher
    const recPhoneNorm = resolveSafePhoneLast9(voucher.recipientPhone);
    const recEmailNorm = voucher.recipientEmail && String(voucher.recipientEmail).includes('@')
      ? String(voucher.recipientEmail).trim().toLowerCase()
      : null;

    if (voucher.isGift && (recPhoneNorm || recEmailNorm)) {
      const custPhoneNorm = resolveSafePhoneLast9(customerPhone);

      if (userId) {
        const authUser = await User.findByPk(userId, { attributes: ['id', 'phone', 'businessPhone', 'email'] });
        const authPhoneSet = new Set([
          resolveSafePhoneLast9(authUser?.phone),
          resolveSafePhoneLast9(authUser?.businessPhone)
        ].filter(Boolean));
        const authEmail = authUser?.email && String(authUser.email).includes('@')
          ? String(authUser.email).trim().toLowerCase()
          : null;

        const matchesRecipient = Boolean(
          (recPhoneNorm && authPhoneSet.has(recPhoneNorm)) ||
          (recEmailNorm && authEmail && authEmail === recEmailNorm)
        );

        if (!matchesRecipient) {
          return {
            isValid: false,
            error: `This voucher was gifted to ${voucher.recipientName || 'another recipient'} and can only be redeemed by the recipient.`
          };
        }
      } else if (custPhoneNorm && recPhoneNorm && custPhoneNorm !== recPhoneNorm) {
        return {
          isValid: false,
          error: `This voucher was gifted to ${voucher.recipientName || 'another recipient'} and belongs exclusively to the recipient.`
        };
      }
    }

    // Ownership / phone verification for non-gift vouchers
    if (!voucher.isGift && voucher.userId && userId && Number(voucher.userId) !== Number(userId)) {
      const buyerPhoneNorm = resolveSafePhoneLast9(voucher.buyerPhone);
      const phoneCandidates = [resolveSafePhoneLast9(customerPhone)].filter(Boolean);

      const authUser = await User.findByPk(userId, { attributes: ['id', 'phone', 'businessPhone'] });
      const userPhoneNorm = resolveSafePhoneLast9(authUser?.phone);
      const userBizPhoneNorm = resolveSafePhoneLast9(authUser?.businessPhone);
      if (userPhoneNorm) phoneCandidates.push(userPhoneNorm);
      if (userBizPhoneNorm) phoneCandidates.push(userBizPhoneNorm);

      const matchesPhone = phoneCandidates.some(
        p => (recPhoneNorm && p === recPhoneNorm) || (buyerPhoneNorm && p === buyerPhoneNorm)
      );

      let hasVerifiedVoucherOtp = false;
      if (!matchesPhone) {
        const targetPhone = voucher.buyerPhone;
        const normalizedTarget = normalizePhoneSafe(targetPhone);
        if (normalizedTarget) {
          const verifiedOtp = await Otp.findOne({
            where: {
              phone: normalizedTarget,
              isVerified: true,
              expiresAt: { [Op.gt]: new Date() }
            }
          });
          hasVerifiedVoucherOtp = Boolean(verifiedOtp);
        }
      }

      if (!matchesPhone && !hasVerifiedVoucherOtp) {
        return { isValid: false, error: 'This voucher is assigned to another account.' };
      }
    }

    const balance = Number(voucher.currentBalance);
    const total = Number(orderTotal) || 0;
    const applicableAmount = total > 0 ? Math.min(balance, total) : balance;
    const remainingBalance = balance - applicableAmount;

    return {
      isValid: true,
      voucher,
      balance,
      applicableAmount: Number(applicableAmount.toFixed(2)),
      remainingBalance: Number(remainingBalance.toFixed(2)),
      isFullCoverage: balance >= total && total > 0,
      scope: voucher.applicableScope,
      expiresAt: voucher.expiresAt
    };
  }

  /**
   * Helper to mask phone numbers for display, e.g., 0712345678 -> 07****5678
   */
  maskPhone(phone) {
    if (!phone) return '****';
    const str = String(phone).trim();
    if (str.length <= 4) return '****';
    return str.slice(0, 3) + '****' + str.slice(-3);
  }

  /**
   * Generate and send 6-digit OTP to voucher owner / recipient phone
   */
  async sendRedemptionOtp(code, method = 'whatsapp', orderTotal = 0, orderScope = 'all', userId = null, customerPhone = null) {
    const validation = await this.validateVoucherForCheckout(code, orderTotal, orderScope, userId, customerPhone);
    if (!validation.isValid) {
      return { success: false, error: validation.error };
    }

    const voucher = validation.voucher;
    const targetPhone = voucher.isGift && voucher.recipientPhone ? voucher.recipientPhone : voucher.buyerPhone;
    if (!targetPhone) {
      return { success: false, error: 'No phone number is linked with this voucher for OTP verification.' };
    }

    // Generate 6-digit OTP code and set 10 min expiry
    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await voucher.update({
      redemptionOtp: otp,
      redemptionOtpExpiresAt: expiresAt
    });

    const msg = `🔐 *Comrades360 Voucher Verification Code*\n\n` +
      `Your verification code is: *${otp}*\n\n` +
      `Use this code to verify and apply voucher *${voucher.code}* (Available Balance: KES ${Number(voucher.currentBalance).toLocaleString()}) at checkout.\n` +
      `This code will expire in 10 minutes.\n` +
      `If you did not request this, please ignore this message.`;

    console.log(`[VOUCHER-OTP] Code: ${otp} for Voucher: ${voucher.code} to Target Phone: ${targetPhone} via ${method}`);

    let actualMethod = method || 'whatsapp';
    const masked = this.maskPhone(targetPhone);

    // ✅ Send message asynchronously (fire-and-forget) for instant response
    (async () => {
      try {
        await sendMessage(targetPhone, msg, actualMethod);
        console.log(`✅ [VOUCHER-OTP] Successfully sent to ${masked} via ${actualMethod}`);
      } catch (sendErr) {
        console.warn(`⚠️ [VOUCHER-OTP] Failed sending OTP via ${actualMethod}:`, sendErr.message);
        const fallbackMethod = actualMethod === 'whatsapp' ? 'sms' : 'whatsapp';
        try {
          await sendMessage(targetPhone, msg, fallbackMethod);
          actualMethod = fallbackMethod;
          console.log(`✅ [VOUCHER-OTP] Sent successfully via fallback ${fallbackMethod}`);
        } catch (fallbackErr) {
          console.error(`❌ [VOUCHER-OTP] Both methods failed for ${masked}:`, fallbackErr.message);
        }
      }
    })();

    // Return immediately without waiting for message delivery
    return {
      success: true,
      message: `Verification code sent to ${masked}`,
      maskedPhone: masked,
      method: actualMethod,
      expiresIn: 600
    };
  }

  /**
   * Verify the redemption OTP and return checkout validation data
   */
  async verifyRedemptionOtp(code, otp, orderTotal = 0, orderScope = 'all', userId = null, customerPhone = null) {
    if (!code || typeof code !== 'string') {
      return { isValid: false, error: 'Voucher code is required.' };
    }
    if (!otp || typeof otp !== 'string' || !otp.trim()) {
      return { isValid: false, error: 'Please enter the 6-digit verification code.' };
    }

    const cleanCode = code.trim().toUpperCase();
    const cleanOtp = otp.trim();

    const voucher = await Voucher.findOne({
      where: { code: cleanCode },
      include: [{ model: VoucherPackage, as: 'package', required: false }]
    });

    if (!voucher) {
      return { isValid: false, error: 'Invalid voucher code.' };
    }

    if (!voucher.redemptionOtp || !voucher.redemptionOtpExpiresAt) {
      return { isValid: false, error: 'No active verification code found for this voucher. Please request a new code.' };
    }

    const now = new Date();
    if (new Date(voucher.redemptionOtpExpiresAt) < now) {
      return { isValid: false, error: 'Verification code has expired. Please request a new code.' };
    }

    if (String(voucher.redemptionOtp).trim() !== cleanOtp) {
      return { isValid: false, error: 'Invalid verification code. Please check and try again.' };
    }

    // OTP verified! Clear OTP
    await voucher.update({
      redemptionOtp: null,
      redemptionOtpExpiresAt: null
    });

    const targetPhone = voucher.isGift && voucher.recipientPhone ? voucher.recipientPhone : voucher.buyerPhone;
    const normalizedHolderPhone = normalizePhoneSafe(targetPhone);
    const holderName = (voucher.isGift && voucher.recipientName)
      ? voucher.recipientName
      : (voucher.buyerName && voucher.buyerName !== 'Comrades360 Administration' ? voucher.buyerName : null);

    // Record short-lived phone OTP verification so guest voucher checkout needs no duplicate OTP
    if (normalizedHolderPhone) {
      const verifiedExpires = new Date(Date.now() + 2 * 60 * 60 * 1000);
      try {
        const existingOtp = await Otp.findOne({ where: { phone: normalizedHolderPhone } });
        if (existingOtp) {
          await existingOtp.update({ otp: cleanOtp, isVerified: true, expiresAt: verifiedExpires });
        } else {
          await Otp.create({ phone: normalizedHolderPhone, otp: cleanOtp, isVerified: true, expiresAt: verifiedExpires });
        }
      } catch (otpErr) {
        console.warn('[VoucherService.verifyRedemptionOtp] Failed saving verified Otp record:', otpErr.message);
      }
    }

    // Return full checkout validation result
    const validation = await this.validateVoucherForCheckout(cleanCode, orderTotal, orderScope, userId, customerPhone || normalizedHolderPhone);
    if (!validation.isValid) {
      return validation;
    }

    return {
      ...validation,
      holderName: holderName || null,
      holderPhone: normalizedHolderPhone || (targetPhone && targetPhone !== 'System' ? targetPhone : null)
    };
  }

  /**
   * Atomic balance deduction upon successful checkout order creation
   */
  async deductBalance({ voucherId, amount, orderId = null, orderNumber = null, performedBy = 'checkout', transaction = null }) {
    const deductAmount = Number(Number(amount).toFixed(2));
    if (isNaN(deductAmount) || deductAmount <= 0) {
      throw new Error(`Invalid deduction amount: ${amount}`);
    }

    const t = transaction || (await sequelize.transaction());
    try {
      const voucher = await Voucher.findByPk(voucherId, { transaction: t, lock: transaction ? true : false });
      if (!voucher) {
        throw new Error('Voucher not found for deduction');
      }

      const prevBalance = Number(voucher.currentBalance);
      if (prevBalance < deductAmount) {
        throw new Error(`Insufficient voucher balance. Available: KES ${prevBalance}, Requested: KES ${deductAmount}`);
      }

      const newBalance = Number((prevBalance - deductAmount).toFixed(2));
      const newStatus = newBalance <= 0 ? 'fully_redeemed' : 'partially_redeemed';

      // Record in ledger
      const redemption = await VoucherRedemption.create({
        voucherId: voucher.id,
        orderId: orderId || null,
        orderNumber: orderNumber || (orderId ? String(orderId) : null),
        type: 'redemption',
        amount: deductAmount,
        previousBalance: prevBalance,
        newBalance: newBalance,
        performedBy: String(performedBy),
        notes: `Redeemed on Order #${orderNumber || orderId || 'N/A'}`
      }, { transaction: t });

      // Update voucher state
      await voucher.update({
        currentBalance: newBalance,
        status: newStatus,
        lastUsedAt: new Date()
      }, { transaction: t });

      if (!transaction) await t.commit();

      return {
        success: true,
        voucher,
        redemption,
        deducted: deductAmount,
        previousBalance: prevBalance,
        newBalance
      };
    } catch (err) {
      if (!transaction) await t.rollback();
      throw err;
    }
  }

  /**
   * Restores balance on order cancellation or admin refund
   */
  async restoreBalance({ voucherId, amount, orderId = null, orderNumber = null, notes = 'Order cancellation refund', performedBy = 'system', transaction = null }) {
    const restoreAmount = Number(Number(amount).toFixed(2));
    if (isNaN(restoreAmount) || restoreAmount <= 0) {
      return { success: false, message: 'Invalid restore amount' };
    }

    const t = transaction || (await sequelize.transaction());
    try {
      const voucher = await Voucher.findByPk(voucherId, { transaction: t });
      if (!voucher) {
        throw new Error('Voucher not found for restoration');
      }

      const prevBalance = Number(voucher.currentBalance);
      const initialVal = Number(voucher.initialValue);
      const newBalance = Number(Math.min(initialVal, prevBalance + restoreAmount).toFixed(2));
      const newStatus = newBalance >= initialVal ? 'active' : 'partially_redeemed';

      const redemption = await VoucherRedemption.create({
        voucherId: voucher.id,
        orderId: orderId || null,
        orderNumber: orderNumber || (orderId ? String(orderId) : null),
        type: 'refund_restoration',
        amount: restoreAmount,
        previousBalance: prevBalance,
        newBalance: newBalance,
        performedBy: String(performedBy),
        notes: notes || `Restoration from Order #${orderNumber || orderId || 'N/A'}`
      }, { transaction: t });

      await voucher.update({
        currentBalance: newBalance,
        status: newStatus
      }, { transaction: t });

      if (!transaction) await t.commit();

      return { success: true, voucher, redemption, newBalance };
    } catch (err) {
      if (!transaction) await t.rollback();
      throw err;
    }
  }

  /**
   * Admin balance adjustment with full audit ledger
   */
  async adjustBalance({ voucherId, newBalance, reason, performedBy = 'admin' }) {
    const targetBalance = Number(newBalance);
    if (isNaN(targetBalance) || targetBalance < 0) {
      throw new Error('Invalid target balance');
    }

    const t = await sequelize.transaction();
    try {
      const voucher = await Voucher.findByPk(voucherId, { transaction: t });
      if (!voucher) throw new Error('Voucher not found');

      const prevBalance = Number(voucher.currentBalance);
      const diff = Number((targetBalance - prevBalance).toFixed(2));
      const newStatus = targetBalance <= 0 ? 'fully_redeemed' : 'active';

      await VoucherRedemption.create({
        voucherId: voucher.id,
        orderId: null,
        orderNumber: null,
        type: 'admin_adjustment',
        amount: Math.abs(diff),
        previousBalance: prevBalance,
        newBalance: targetBalance,
        performedBy: String(performedBy),
        notes: `Admin adjustment (${diff >= 0 ? '+' : ''}${diff}): ${reason || 'Manual correction'}`
      }, { transaction: t });

      await voucher.update({
        currentBalance: targetBalance,
        status: newStatus
      }, { transaction: t });

      await t.commit();
      return { success: true, voucher, previousBalance: prevBalance, newBalance: targetBalance };
    } catch (err) {
      await t.rollback();
      throw err;
    }
  }

  /**
   * Dispatch a single voucher template across all enabled channels
   * (In-App, WhatsApp, SMS, Email) using PlatformConfig templates & toggles.
   */
  async dispatchVoucherTemplate({ templateKey, title, type = 'info', data = {}, recipient = {}, throwOnAllFailed = false }) {
    const voucherCode = data.voucherCode || 'N/A';
    const [channels, message] = await Promise.all([
      getEnabledChannels(templateKey),
      getDynamicMessage(templateKey, VOUCHER_NOTIFICATION_DEFAULTS[templateKey] || '', data)
    ]);

    const enabledList = Object.entries(channels).filter(([_, v]) => v !== false).map(([k]) => k).join(', ');
    logNotify(`START: Event=${templateKey} | Voucher=${voucherCode} | Enabled=${enabledList || 'NONE'}`);

    const rawPhone = recipient.phone;
    const rawEmail = recipient.email;
    const phone = (!rawPhone || rawPhone === 'System' || String(rawPhone).startsWith('nophone_')) ? null : rawPhone;
    const email = (!rawEmail || String(rawEmail).startsWith('noemail_')) ? null : rawEmail;
    const userId = recipient.userId || null;

    if (!phone && !email && !userId) {
      const msg = `No valid contact details or user ID for voucher notification ${templateKey} (${voucherCode})`;
      logNotify(`ABORT: ${msg}`);
      if (throwOnAllFailed) throw new Error(msg);
      return { success: false, sentChannels: [], failedChannels: [], reason: msg };
    }

    const sentChannels = [];
    const failedChannels = [];

    const runWithTimeout = (promise, channelName) => {
      const timeout = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('TIMEOUT (15s)')), 15000)
      );
      return Promise.race([promise, timeout])
        .then(() => {
          sentChannels.push(channelName);
          logNotify(`SUCCESS: ${channelName} | Event=${templateKey} | Voucher=${voucherCode}`);
        })
        .catch(err => {
          failedChannels.push(`${channelName}: ${err.message}`);
          logNotify(`FAILED: ${channelName} | Event=${templateKey} | Voucher=${voucherCode} -> ${err.message}`);
        });
    };

    const tasks = [];

    if (channels.in_app !== false && userId) {
      tasks.push(runWithTimeout(createNotification(userId, title, message, type), 'in_app'));
    }
    if (channels.whatsapp !== false && phone) {
      tasks.push(runWithTimeout(sendMessage(phone, message, 'whatsapp'), 'whatsapp'));
    }
    if (channels.sms !== false && phone) {
      tasks.push(runWithTimeout(sendMessage(phone, message, 'sms'), 'sms'));
    }
    if (channels.email !== false && email) {
      tasks.push(runWithTimeout(sendEmail(email, title, message), 'email'));
    }

    await Promise.allSettled(tasks);

    // If no channels were configured/eligible at all, or every attempted channel failed
    if (sentChannels.length === 0) {
      const summary = failedChannels.length > 0
        ? failedChannels.join('; ')
        : `No enabled channels with valid contact info for ${templateKey}`;
      console.error(`[VoucherService] Notification delivery failed for ${voucherCode} (${templateKey}): ${summary}`);
      if (throwOnAllFailed) {
        throw new Error(`All notification channels failed: ${summary}`);
      }
      return { success: false, sentChannels, failedChannels, targetPhone: phone, targetEmail: email, templateKey };
    }

    console.log(`[VoucherService] ✅ Sent ${templateKey} for ${voucherCode} via [${sentChannels.join(', ')}]`);
    return { success: true, sentChannels, failedChannels, targetPhone: phone, targetEmail: email, templateKey };
  }

  /**
   * Notify admin when a manual-payment voucher awaits verification
   */
  async sendVoucherAdminPendingAlert(voucher, pkg = null) {
    try {
      const adminPhone = process.env.ADMIN_WHATSAPP_NUMBER || process.env.ADMIN_PHONE;
      const adminEmail = process.env.ADMIN_EMAIL || null;
      if (!adminPhone && !adminEmail) {
        logNotify(`ABORT: No ADMIN_WHATSAPP_NUMBER/ADMIN_PHONE configured for voucher ${voucher.code}`);
        return { success: false, sentChannels: [], failedChannels: [] };
      }

      return await this.dispatchVoucherTemplate({
        templateKey: 'voucherAdminPendingAlert',
        title: `New Manual Payment Voucher (${voucher.code})`,
        type: 'info',
        data: {
          voucherCode: voucher.code,
          buyerName: voucher.buyerName || 'Customer',
          buyerPhone: voucher.buyerPhone || 'N/A',
          packageName: pkg?.name || voucher.package?.name || 'Voucher Package',
          amount: Number(voucher.purchasePrice || 0).toLocaleString(),
          proofStatus: voucher.paymentProofUrl ? '📎 Payment screenshot uploaded' : '⚠️ No screenshot uploaded yet'
        },
        recipient: { userId: null, phone: adminPhone || null, email: adminEmail }
      });
    } catch (err) {
      console.error('[VoucherService] sendVoucherAdminPendingAlert error:', err.message);
      return { success: false, error: err.message };
    }
  }

  /**
   * Multi-channel notifications for voucher events.
   * Supports eventType: 'purchase' | 'activated' | 'pending' | 'rejected' | 'resend'
   *   | 'balance_adjusted' | 'expiry_extended' | 'revoked' | 'restored'
   */
  async sendVoucherNotifications(voucher, eventType = 'purchase', options = {}) {
    const {
      packageName = null,
      reason = null,
      previousBalance = null,
      newBalance = null,
      previousExpiry = null,
      throwOnAllFailed = false
    } = options;
    console.log(`[VoucherService.sendVoucherNotifications] Voucher=${voucher.code} eventType=${eventType}`);

    const formatDate = (d) => d
      ? new Date(d).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' })
      : 'Never';

    const formattedExpiry = formatDate(voucher.expiresAt);
    const formattedPrevExpiry = formatDate(previousExpiry);
    const baseUrl = process.env.FRONTEND_URL || 'https://comrades360.co.ke';
    const redeemUrl = `${baseUrl}/vouchers/redeem?code=${voucher.code}`;
    const pkgName = packageName || voucher.package?.name || 'Voucher Package';

    const commonData = {
      voucherCode: voucher.code,
      packageName: pkgName,
      amount: Number(voucher.purchasePrice || 0).toLocaleString(),
      value: Number(voucher.initialValue || 0).toLocaleString(),
      balance: Number(voucher.currentBalance ?? voucher.initialValue ?? 0).toLocaleString(),
      previousBalance: previousBalance !== null ? Number(previousBalance).toLocaleString() : 'N/A',
      newBalance: newBalance !== null ? Number(newBalance).toLocaleString() : Number(voucher.currentBalance ?? 0).toLocaleString(),
      previousExpiry: formattedPrevExpiry,
      expiresAt: formattedExpiry,
      status: String(voucher.status || 'active').replace(/_/g, ' ').toUpperCase(),
      scope: voucher.applicableScope ? voucher.applicableScope.toUpperCase() : 'ALL PRODUCTS',
      redeemUrl,
      buyerName: voucher.buyerName || 'Valued Customer',
      recipientName: voucher.recipientName || 'Friend',
      giftMessage: voucher.giftMessage ? `💬 Message: _"${voucher.giftMessage}"_\n` : '',
      proofStatus: voucher.paymentProofUrl ? '📎 Payment screenshot received.' : '⚠️ No payment screenshot uploaded yet.',
      reason: reason || voucher.revokedReason || voucher.paymentRejectionReason || 'No reason specified.'
    };

    try {
      // Determine holder contact for post-issuance admin actions
      const isGift = Boolean(voucher.isGift && voucher.recipientPhone);
      const isDirectAdminIssue = voucher.paymentMethod === 'admin_issue';
      const holderName = isGift ? (voucher.recipientName || 'Friend') : (voucher.buyerName || 'Valued Customer');
      const holderRecipient = isGift
        ? {
            userId: isDirectAdminIssue ? (voucher.userId || null) : null,
            phone: voucher.recipientPhone,
            email: voucher.recipientEmail || null
          }
        : {
            userId: voucher.userId || null,
            phone: voucher.buyerPhone,
            email: voucher.buyerEmail || null
          };

      // Admin action events: adjust balance, extend expiry, revoke, restore
      const adminActionMap = {
        balance_adjusted: {
          templateKey: 'voucherBalanceAdjusted',
          title: 'Voucher Balance Updated',
          type: 'info'
        },
        expiry_extended: {
          templateKey: 'voucherExpiryExtended',
          title: 'Voucher Expiry Extended',
          type: 'success'
        },
        revoked: {
          templateKey: 'voucherRevoked',
          title: 'Voucher Revoked',
          type: 'warning'
        },
        restored: {
          templateKey: 'voucherRestored',
          title: 'Voucher Restored',
          type: 'success'
        }
      };

      if (adminActionMap[eventType]) {
        const meta = adminActionMap[eventType];
        return await this.dispatchVoucherTemplate({
          templateKey: meta.templateKey,
          title: meta.title,
          type: meta.type,
          data: { ...commonData, name: holderName },
          recipient: holderRecipient,
          throwOnAllFailed
        });
      }

      // Determine effective event on resend
      let effectiveEvent = eventType;
      if (eventType === 'resend') {
        if (voucher.paymentStatus !== 'completed' && voucher.paymentVerificationStatus === 'pending') {
          effectiveEvent = 'pending';
        } else if (voucher.paymentVerificationStatus === 'rejected') {
          effectiveEvent = 'rejected';
        } else if (voucher.status === 'revoked') {
          return await this.dispatchVoucherTemplate({
            templateKey: 'voucherRevoked',
            title: 'Voucher Revoked',
            type: 'warning',
            data: { ...commonData, name: holderName },
            recipient: holderRecipient,
            throwOnAllFailed
          });
        } else {
          effectiveEvent = 'activated';
        }
      }

      if (effectiveEvent === 'pending') {
        return await this.dispatchVoucherTemplate({
          templateKey: 'voucherPurchasePending',
          title: 'Voucher Purchase Received',
          type: 'info',
          data: { ...commonData, name: voucher.buyerName || 'Valued Customer' },
          recipient: { userId: voucher.userId || null, phone: voucher.buyerPhone, email: voucher.buyerEmail },
          throwOnAllFailed
        });
      }

      if (effectiveEvent === 'rejected') {
        return await this.dispatchVoucherTemplate({
          templateKey: 'voucherPaymentRejected',
          title: 'Voucher Payment Rejected',
          type: 'warning',
          data: { ...commonData, name: voucher.buyerName || 'Valued Customer' },
          recipient: { userId: voucher.userId || null, phone: voucher.buyerPhone, email: voucher.buyerEmail },
          throwOnAllFailed
        });
      }

      // Active/ready notifications: purchase, activated
      if (isGift) {
        const recipientResult = await this.dispatchVoucherTemplate({
          templateKey: 'voucherGiftReceived',
          title: 'You Received a Gift Voucher! 🎁',
          type: 'success',
          data: { ...commonData, name: voucher.recipientName || 'Friend' },
          recipient: {
            // For direct admin issues, voucher.userId belongs to the recipient;
            // for buyer-purchased gifts, voucher.userId belongs to the buyer.
            userId: isDirectAdminIssue ? (voucher.userId || null) : null,
            phone: voucher.recipientPhone,
            email: voucher.recipientEmail || null
          },
          throwOnAllFailed
        });

        // When activated after manual payment, also confirm to the buyer
        if (
          effectiveEvent === 'activated' &&
          !isDirectAdminIssue &&
          voucher.buyerPhone &&
          voucher.buyerPhone !== 'System' &&
          voucher.buyerPhone !== voucher.recipientPhone
        ) {
          await this.dispatchVoucherTemplate({
            templateKey: 'voucherGiftBuyerActivated',
            title: 'Gift Voucher Activated! ✅',
            type: 'success',
            data: { ...commonData, name: voucher.buyerName || 'Valued Customer' },
            recipient: {
              userId: voucher.userId || null,
              phone: voucher.buyerPhone,
              email: voucher.buyerEmail || null
            },
            throwOnAllFailed: false
          });
        }

        return recipientResult;
      }

      // Non-gift voucher ready for buyer
      return await this.dispatchVoucherTemplate({
        templateKey: 'voucherPurchaseReady',
        title: 'Your Voucher is Ready! 🎉',
        type: 'success',
        data: { ...commonData, name: voucher.buyerName || 'Valued Customer' },
        recipient: { userId: voucher.userId || null, phone: voucher.buyerPhone, email: voucher.buyerEmail },
        throwOnAllFailed
      });
    } catch (err) {
      console.error('[VoucherService] sendVoucherNotifications error:', err.message);
      if (throwOnAllFailed) throw err;
      return { success: false, error: err.message };
    }
  }
}

module.exports = new VoucherService();

