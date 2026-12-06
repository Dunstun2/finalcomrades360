const crypto = require('crypto');
const { Voucher, VoucherPackage, VoucherRedemption, Order, User, Otp, sequelize, Op } = require('../../../database/models.registry');
const { sendMessage } = require('../../../utils/messageService');
const { normalizeKenyanPhone } = require('../../../middleware/validators');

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

    // Optional ownership / phone verification if assigned
    if (voucher.userId && userId && Number(voucher.userId) !== Number(userId)) {
      const recPhoneNorm = resolveSafePhoneLast9(voucher.recipientPhone);
      const buyerPhoneNorm = resolveSafePhoneLast9(voucher.buyerPhone);
      const phoneCandidates = [resolveSafePhoneLast9(customerPhone)].filter(Boolean);

      const authUser = await User.findByPk(userId, { attributes: ['id', 'phone'] });
      const userPhoneNorm = resolveSafePhoneLast9(authUser?.phone);
      if (userPhoneNorm) phoneCandidates.push(userPhoneNorm);

      const matchesPhone = phoneCandidates.some(
        p => (recPhoneNorm && p === recPhoneNorm) || (buyerPhoneNorm && p === buyerPhoneNorm)
      );

      let hasVerifiedVoucherOtp = false;
      if (!matchesPhone) {
        const targetPhone = voucher.isGift && voucher.recipientPhone ? voucher.recipientPhone : voucher.buyerPhone;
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
    const deductAmount = Number(amount);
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
    const restoreAmount = Number(amount);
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
   * Multi-channel notifications for voucher events
   */
  async sendVoucherNotifications(voucher, eventType = 'purchase') {
    console.log(`[VoucherService.sendVoucherNotifications] Starting notification for voucher: ${voucher.code}, eventType: ${eventType}`);

    try {
      const targetPhone = voucher.isGift && voucher.recipientPhone ? voucher.recipientPhone : voucher.buyerPhone;

      console.log(`[VoucherService] Target phone: ${targetPhone}, isGift: ${voucher.isGift}`);

      if (!targetPhone) {
        console.warn('[VoucherService] No target phone number found for voucher:', voucher.code);
        return;
      }

      const formattedExpiry = voucher.expiresAt ? new Date(voucher.expiresAt).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Never';

      // Get the base URL from environment or use production URL
      const baseUrl = process.env.FRONTEND_URL || 'https://comrades360.shop';
      const redeemUrl = `${baseUrl}/vouchers/redeem?code=${voucher.code}`;

      let msg = '';
      if (voucher.isGift && voucher.recipientPhone) {
        // Gift notification
        msg = `🎁 *You received a Gift Voucher!*\n\n` +
          `Hi ${voucher.recipientName || 'Friend'},\n` +
          `${voucher.buyerName || 'A friend'} sent you a Comrades360 voucher worth *KES ${Number(voucher.initialValue).toLocaleString()}*!\n\n` +
          `💰 Balance: *KES ${Number(voucher.currentBalance).toLocaleString()}*\n` +
          `📅 Expires: *${formattedExpiry}*\n` +
          (voucher.giftMessage ? `💬 Message: _"${voucher.giftMessage}"_\n\n` : '\n') +
          `🛍️ *Ready to Shop?*\n` +
          `👉 Tap here to redeem:\n` +
          `${redeemUrl}\n\n` +
          `Or manually enter code: *${voucher.code}*\n\n` +
          `📌 _Save this message for future use_`;
      } else {
        // Buyer notification
        msg = `🎉 *Your Comrades360 Voucher is Ready!*\n\n` +
          `Hi ${voucher.buyerName || 'Valued Customer'},\n` +
          `Your payment of KES ${Number(voucher.purchasePrice).toLocaleString()} was successful!\n\n` +
          `💰 Value: *KES ${Number(voucher.initialValue).toLocaleString()}*\n` +
          `📅 Expires: *${formattedExpiry}*\n` +
          `🎯 Valid for: *${voucher.applicableScope ? voucher.applicableScope.toUpperCase() : 'ALL PRODUCTS'}*\n\n` +
          `🛍️ *Ready to Shop?*\n` +
          `👉 Tap here to redeem:\n` +
          `${redeemUrl}\n\n` +
          `Or manually enter code: *${voucher.code}*\n\n` +
          `📌 _Save this message for future use_`;
      }

      console.log(`[VoucherService] Message prepared, length: ${msg.length} chars`);
      console.log(`[VoucherService] Attempting to send via WhatsApp to: ${targetPhone}`);

      await sendMessage(targetPhone, msg, 'whatsapp').catch(err => {
        console.warn('[VoucherService] WhatsApp notification failed, trying SMS:', err.message);
        return sendMessage(targetPhone, msg, 'sms').catch(e => {
          console.error('[VoucherService] SMS failed too:', e.message);
          throw e;
        });
      });

      console.log(`[VoucherService] ✅ Notification sent successfully to ${targetPhone}`);
    } catch (err) {
      console.error('[VoucherService] sendVoucherNotifications error:', err.message);
      console.error('[VoucherService] Error stack:', err.stack);
      throw err; // Re-throw so the controller can handle it
    }
  }
}

module.exports = new VoucherService();

