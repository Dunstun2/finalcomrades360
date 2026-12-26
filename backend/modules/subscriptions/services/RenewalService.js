const { Subscription, Plan, SubscriptionInvoice, SubscriptionEvent, sequelize, Op } = require('../../../database/models.registry');
const BillingService = require('./BillingService');
const SellerSubscriptionService = require('./SellerSubscriptionService');
const subscriptionEventBus = require('../events/subscriptionEvents');

/** Maximum consecutive billing failures before a subscription is hard-expired. */
const MAX_RENEWAL_RETRIES = 3;

/**
 * Returns the minimum hours that must elapse between renewal attempts for a
 * given retry count (exponential back-off capped at 48 h).
 * retry 0 → 12 h,  retry 1 → 24 h,  retry 2+ → 48 h
 */
function backoffHours(retryCount) {
  return Math.min(48, 12 * Math.pow(2, retryCount));
}

class RenewalService {
  /**
   * Main auto-renewal logic for a single subscription.
   * Executed by the Renewal Scheduler daily.
   */
  async renewSubscription(subscriptionId) {
    const sub = await Subscription.findByPk(subscriptionId, {
      include: [{ model: Plan, as: 'plan' }]
    });

    if (!sub) throw new Error('Subscription not found');
    
    // Ignore terminal states
    if (['Cancelled', 'Expired'].includes(sub.status)) {
      return { success: false, reason: 'Subscription is cancelled or expired' };
    }

    // Guest subscriptions are upfront-paid only — no auto-renewal
    if (!sub.userId) {
      return { success: false, reason: 'Guest subscriptions are not auto-renewed' };
    }

    // Use customPrice if set (custom meal plan), else fall back to plan price
    const planPrice = parseFloat(sub.customPrice ?? sub.plan?.price ?? 0);
    const now = new Date();

    return await sequelize.transaction(async (t) => {
      // 1. Create Invoice record in Pending state
      const invoice = await SubscriptionInvoice.create({
        subscriptionId: sub.id,
        amount: planPrice,
        status: 'pending',
        paymentMethod: 'wallet',
        dueDate: now
      }, { transaction: t });

      try {
        // 2. Attempt to debit the wallet
        await BillingService.chargeWallet(
          sub.userId,
          planPrice,
          sub.customPrice
            ? `Renewal: Custom meal plan (${planPrice} KES)`
            : `Renewal fee for plan: ${sub.plan?.name}`,
          { transaction: t }
        );

        // 3. Update Invoice to Paid
        invoice.status = 'paid';
        invoice.paidAt = now;
        invoice.paymentReference = `REN-${Date.now()}`;
        await invoice.save({ transaction: t });

        // 4. Update Subscription dates
        // For custom meal plans (no planId), default to weekly renewal
        const billingCycle = sub.plan?.billingCycle || sub.billingCycle || 'weekly';
        const cycleDays = billingCycle === 'weekly' ? 7 : (billingCycle === 'monthly' ? 30 : 1);
        const newExpiryDate = new Date();
        newExpiryDate.setDate(newExpiryDate.getDate() + cycleDays);

        const oldStatus = sub.status;
        sub.status = 'Active';
        sub.startDate = now;
        sub.expiryDate = newExpiryDate;
        sub.renewalDate = newExpiryDate;
        sub.pausedAt = null;
        // Reset dunning counters on successful payment
        sub.renewalRetryCount = 0;
        sub.lastRenewalAttemptAt = now;
        await sub.save({ transaction: t });

        // If transitioning back from Past Due / Grace, reactivate listings (seller plans only)
        if (['Past Due', 'Grace'].includes(oldStatus) && sub.plan?.type === 'seller') {
          await SellerSubscriptionService.reactivateSellerBenefits(sub.userId);
        }

        // Emit success event
        subscriptionEventBus.emit('SubscriptionRenewed', {
          subscriptionId: sub.id,
          userId: sub.userId,
          planId: sub.planId,
          amount: planPrice
        });

        return { success: true, invoiceId: invoice.id };

      } catch (err) {
        // 4. Handle Insufficient Funds / Payment failure (Dunning flow)
        invoice.status = 'failed';
        await invoice.save({ transaction: t });

        // Increment retry counter and record attempt timestamp
        const newRetryCount = (sub.renewalRetryCount || 0) + 1;
        sub.renewalRetryCount = newRetryCount;
        sub.lastRenewalAttemptAt = now;

        const oldStatus = sub.status;
        const isMealPlan = sub.plan?.type === 'meal';

        // Hard-expire if max retries exceeded (all plan types)
        if (newRetryCount >= MAX_RENEWAL_RETRIES) {
          sub.status = 'Expired';
          await sub.save({ transaction: t });

          if (sub.plan?.type === 'seller') {
            await SellerSubscriptionService.suspendSellerBenefits(sub.userId);
          }

          subscriptionEventBus.emit('SubscriptionExpired', {
            subscriptionId: sub.id,
            userId: sub.userId,
            reason: `Max renewal retries (${MAX_RENEWAL_RETRIES}) exceeded. Subscription hard-expired.`
          });

          return {
            success: false,
            reason: `Payment failed ${newRetryCount}× — subscription hard-expired.`,
            invoiceId: invoice.id
          };
        }

        if (isMealPlan) {
          sub.status = 'Past Due';
          await sub.save({ transaction: t });

          subscriptionEventBus.emit('SubscriptionExpired', {
            subscriptionId: sub.id,
            userId: sub.userId,
            reason: 'Payment failed, meal subscription requires immediate payment.'
          });

        } else if (sub.status === 'Active' || sub.status === 'Trial') {
          // Transition to Grace (standard plans only)
          sub.status = 'Grace';
          await sub.save({ transaction: t });
          
          subscriptionEventBus.emit('SubscriptionPaused', {
            subscriptionId: sub.id,
            userId: sub.userId,
            reason: 'Payment failed, entering grace period.'
          });

        } else if (sub.status === 'Grace') {
          // Transition to Past Due (suspend benefits)
          sub.status = 'Past Due';
          await sub.save({ transaction: t });

          if (sub.plan?.type === 'seller') {
            await SellerSubscriptionService.suspendSellerBenefits(sub.userId);
          }

          subscriptionEventBus.emit('SubscriptionExpired', {
            subscriptionId: sub.id,
            userId: sub.userId,
            reason: 'Grace period expired, benefits suspended.'
          });
        } else {
          // Any other status: just persist the counter update
          await sub.save({ transaction: t });
        }

        return { 
          success: false, 
          reason: `Payment failed. Transitioned from ${oldStatus} to ${sub.status}`,
          invoiceId: invoice.id 
        };
      }
    });
  }

  /**
   * Run dunning cycle for all active/grace subscriptions.
   * Runs daily in background.
   *
   * Backoff guard: skip subscriptions that already had a renewal attempt within
   * backoffHours(retryCount) hours to prevent hammering wallets multiple times per day.
   * Max retries guard: skip subscriptions that already hit MAX_RENEWAL_RETRIES (they are
   * already in Expired state or will be on this cycle).
   */
  async processDunningCycle() {
    console.log('[Dunning] Starting daily renewal and dunning cycle...');
    const now = new Date();

    // Find subscriptions that expire today or are in grace / past due
    const subscriptions = await Subscription.findAll({
      where: {
        status: ['Active', 'Grace', 'Past Due'],
        autoRenew: true,
        expiryDate: { [Op.lte]: now },
        // Skip subs that already hit the hard-failure ceiling
        renewalRetryCount: { [Op.lt]: MAX_RENEWAL_RETRIES }
      }
    });

    const results = [];
    for (const sub of subscriptions) {
      // Exponential back-off guard: don't retry too soon
      if (sub.lastRenewalAttemptAt) {
        const hoursSinceLast = (now - new Date(sub.lastRenewalAttemptAt)) / (1000 * 60 * 60);
        const required = backoffHours(sub.renewalRetryCount || 0);
        if (hoursSinceLast < required) {
          console.log(
            `[Dunning] Skipping Sub #${sub.id} — last attempt was ${hoursSinceLast.toFixed(1)}h ago, ` +
            `back-off requires ${required}h (retry #${sub.renewalRetryCount}).`
          );
          results.push({ subscriptionId: sub.id, success: false, skipped: true, reason: 'backoff' });
          continue;
        }
      }

      try {
        const res = await this.renewSubscription(sub.id);
        results.push({ subscriptionId: sub.id, ...res });
      } catch (err) {
        console.error(`[Dunning] Failed renewing Subscription #${sub.id}:`, err);
        results.push({ subscriptionId: sub.id, success: false, error: err.message });
      }
    }

    return results;
  }
}

module.exports = new RenewalService();
