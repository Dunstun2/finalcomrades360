const cron = require('node-cron');
const RenewalService = require('../services/RenewalService');
const MealSubscriptionService = require('../services/MealSubscriptionService');
const { Subscription, Plan, MealOccurrence, MealSchedule, User, PlatformConfig, sequelize, Op } = require('../../../database/models.registry');
const subscriptionEventBus = require('../events/subscriptionEvents');

// ─────────────────────────────────────────────────────────────────────────────
// Distributed cron lock
// ─────────────────────────────────────────────────────────────────────────────
// We use the PlatformConfig table as a lightweight advisory-lock store.
// Each cron job has a unique lock key. The value is a JSON object:
//   { lockedAt: ISO timestamp, lockedBy: process.pid }
//
// A lock is considered stale (and therefore stolen) when its age exceeds
// LOCK_TTL_MS. This protects against a crashed process holding the lock forever.
//
// Design rationale: PlatformConfig is already in the DB and accessible from
// every Node process instance. Using it avoids introducing a Redis / in-memory
// dependency just for locking.

const LOCK_TTL_MS = 10 * 60 * 1000; // 10 minutes

/**
 * Attempt to acquire a named cron lock.
 * Returns true when this process acquired (or renewed) the lock, false otherwise.
 *
 * @param {string} lockKey   - unique PlatformConfig key for this cron job
 * @returns {Promise<boolean>}
 */
async function acquireCronLock(lockKey) {
  return await sequelize.transaction(async (t) => {
    const existing = await PlatformConfig.findOne({
      where: { key: lockKey },
      transaction: t,
      lock: t.LOCK ? t.LOCK.UPDATE : true
    });

    const now = Date.now();

    if (existing) {
      let lockData = {};
      try {
        lockData = JSON.parse(existing.value);
      } catch (_) {
        // Corrupt value — treat as expired
      }

      const lockedAt = lockData.lockedAt ? new Date(lockData.lockedAt).getTime() : 0;
      const age = now - lockedAt;

      if (age < LOCK_TTL_MS && lockData.lockedBy !== process.pid) {
        // Lock is still fresh and held by another process
        console.log(
          `[CronLock] '${lockKey}' is held by PID ${lockData.lockedBy} ` +
          `(${Math.round(age / 1000)}s ago). Skipping.`
        );
        return false;
      }

      // Stale lock or held by this PID — steal / renew it
      existing.value = JSON.stringify({ lockedAt: new Date(now).toISOString(), lockedBy: process.pid });
      existing.returnPeriod = existing.returnPeriod || { days: 7, hours: 0 }; // preserve required field
      await existing.save({ transaction: t });
    } else {
      // First time this lock key is used — create it
      await PlatformConfig.create({
        key: lockKey,
        value: JSON.stringify({ lockedAt: new Date(now).toISOString(), lockedBy: process.pid }),
        returnPeriod: { days: 7, hours: 0 } // required field default
      }, { transaction: t });
    }

    return true;
  });
}

/**
 * Release the cron lock by clearing the lockedAt so any other instance
 * can pick it up immediately if needed.
 *
 * @param {string} lockKey
 */
async function releaseCronLock(lockKey) {
  try {
    const record = await PlatformConfig.findOne({ where: { key: lockKey } });
    if (record) {
      record.value = JSON.stringify({ lockedAt: null, lockedBy: null });
      await record.save();
    }
  } catch (err) {
    // Non-fatal: lock will naturally expire after TTL
    console.warn(`[CronLock] Could not release lock '${lockKey}':`, err.message);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Dead-letter error handler
// ─────────────────────────────────────────────────────────────────────────────
/**
 * Wraps a cron handler with:
 *  - DB-backed distributed lock acquisition / release
 *  - Structured error logging
 *  - Admin event emission on unexpected failures
 *
 * @param {string}   jobName  - human-readable name for logging
 * @param {string}   lockKey  - PlatformConfig lock key
 * @param {Function} handler  - async () => void
 */
async function runWithLock(jobName, lockKey, handler) {
  let acquired = false;
  try {
    acquired = await acquireCronLock(lockKey);
    if (!acquired) return;

    console.log(`[Cron] ▶ ${jobName} starting (PID ${process.pid})`);
    await handler();
    console.log(`[Cron] ✓ ${jobName} completed`);
  } catch (err) {
    console.error(`[Cron] ✗ ${jobName} FAILED:`, {
      message: err.message,
      stack: err.stack,
      pid: process.pid,
      timestamp: new Date().toISOString()
    });

    // Emit admin alert so the notification system can page on-call staff
    try {
      subscriptionEventBus.emit('CronJobFailed', {
        jobName,
        error: err.message,
        pid: process.pid,
        timestamp: new Date().toISOString()
      });
    } catch (_) {
      // Swallow — event bus must never crash the process
    }
  } finally {
    if (acquired) {
      await releaseCronLock(lockKey);
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Cron job definitions
// ─────────────────────────────────────────────────────────────────────────────
const initSubscriptionCrons = () => {
  console.log('⏰ Initializing Subscription module background workers...');

  // 1. Process Subscription Renewals & Dunning (Daily at 12:05 AM)
  cron.schedule('5 0 * * *', async () => {
    await runWithLock(
      'Subscription Renewal & Dunning',
      'cron_lock_renewal_dunning',
      async () => {
        const results = await RenewalService.processDunningCycle();
        console.log(`[Subscription Cron] Renewal cycle completed:`, results);
      }
    );
  });

  // 2. Generate Next Day's Meal Occurrences & Placed Orders + Reconcile Any Missed Days (Daily at 11:30 PM)
  // This runs at 11:30 PM to prepare orders for tomorrow and catch up any missed downtime days
  cron.schedule('30 23 * * *', async () => {
    await runWithLock(
      'Meal Occurrence Daily Generation & Catch-up',
      'cron_lock_meal_occurrence_generation',
      async () => {
        const results = await MealSubscriptionService.reconcileAllActiveSubscriptions();
        console.log(`[Subscription Cron] Meal occurrence sweep completed: ${results} occurrences reconciled.`);
      }
    );
  });

  // 3. Clean up and Expire past due & non-renewing (e.g. fastfood/meal) subscriptions (Every hour)
  cron.schedule('0 * * * *', async () => {
    await runWithLock(
      'Grace & Non-Renewing Expiry Sweep',
      'cron_lock_grace_expiry_sweep',
      async () => {
        const now = new Date();

        // 3a. Non-renewing subscriptions (including FastFood/Meal plans which do NOT renew):
        // Transition directly from Active/Trial -> Expired once expiryDate has passed
        // and no future MealOccurrence deliveries remain pending/scheduled.
        const expiredNonRenewingSubs = await Subscription.findAll({
          where: {
            status: { [Op.in]: ['Active', 'Trial'] },
            autoRenew: false,
            expiryDate: { [Op.lt]: now }
          },
          include: [{ model: Plan, as: 'plan', required: false }]
        });

        const todayStr = now.toISOString().split('T')[0];
        for (const sub of expiredNonRenewingSubs) {
          const isMeal = !sub.planId || sub.plan?.type === 'meal';
          if (isMeal) {
            const futureOccCount = await MealOccurrence.count({
              where: {
                subscriptionId: sub.id,
                status: 'scheduled',
                date: { [Op.gte]: todayStr }
              }
            });
            if (futureOccCount > 0) continue; // Wait until remaining future scheduled deliveries finish
          }

          await sequelize.transaction(async (t) => {
            sub.status = 'Expired';
            await sub.save({ transaction: t });

            if (sub.plan?.type === 'seller' && sub.userId) {
              const SellerSubscriptionService = require('../services/SellerSubscriptionService');
              await SellerSubscriptionService.suspendSellerBenefits(sub.userId);
            }
          });
          console.log(`[Subscription Cron] Non-renewing Sub #${sub.id} expired cleanly at ${sub.expiryDate?.toISOString?.() || sub.expiryDate}.`);
        }

        // 3b. Recurring subscriptions in Grace that have exceeded gracePeriodDays
        const expiredGraceSubs = await Subscription.findAll({
          where: {
            status: 'Grace',
            expiryDate: { [Op.lt]: now } // Expiry date has passed
          },
          include: [{ model: Plan, as: 'plan' }]
        });

        for (const sub of expiredGraceSubs) {
          if (!sub.planId || sub.plan?.type === 'meal') {
            console.log(`[Subscription Cron] Meal subscription #${sub.id} is non-renewing; expiring cleanly.`);
            await sequelize.transaction(async (t) => {
              sub.status = 'Expired';
              await sub.save({ transaction: t });
            });
            continue;
          }

          const graceLimit = new Date(sub.expiryDate);
          graceLimit.setDate(graceLimit.getDate() + ((sub.plan?.gracePeriodDays || 3)));

          if (now >= graceLimit) {
            console.log(`[Subscription Cron] Expiry date + grace period passed for Sub #${sub.id}. Suspending benefits.`);
            await sequelize.transaction(async (t) => {
              sub.status = 'Past Due';
              await sub.save({ transaction: t });

              if (sub.plan?.type === 'seller') {
                const SellerSubscriptionService = require('../services/SellerSubscriptionService');
                await SellerSubscriptionService.suspendSellerBenefits(sub.userId);
              }
            });
          }
        }
      }
    );
  });

  // 4. Server Startup Catch-Up: Sweep all active subscriptions and generate any missed orders
  // Uses the same distributed lock as the nightly cron to prevent double-generation if the
  // server restarts near 11:30 PM when the cron is also running.
  setTimeout(async () => {
    await runWithLock(
      'Startup Meal Occurrence Catch-Up',
      'cron_lock_meal_occurrence_generation', // same key as nightly cron — prevents race
      async () => {
        console.log('[Subscription Cron] Running startup system-wide meal occurrence reconciliation...');
        const caughtUp = await MealSubscriptionService.reconcileAllActiveSubscriptions();
        console.log(`[Subscription Cron] Startup reconciliation completed. ${caughtUp} occurrences processed.`);
      }
    );
  }, 5000); // 5 second delay to let DB connections stabilise

  // 5. 4-Hour Delivery Reminder — runs every hour, finds meals due in ~4 hours
  cron.schedule('15 * * * *', async () => {
    await runWithLock(
      '4-Hour Meal Delivery Reminder',
      'cron_lock_meal_4h_reminder',
      async () => {
        const { sendCustomerNotificationAcrossChannels } = require('../../../utils/notificationHelpers');
        const now = new Date();
        const todayStr = now.toISOString().split('T')[0];

        // Fetch all scheduled occurrences for today
        const occurrences = await MealOccurrence.findAll({
          where: { date: todayStr, status: 'scheduled' },
          include: [
            { model: MealSchedule, as: 'schedule', required: false },
            {
              model: Subscription,
              as: 'subscription',
              required: true,
              include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email', 'phone'], required: false }]
            }
          ]
        });

        let sent = 0;
        for (const occ of occurrences) {
          const timeStr = occ.preferredTime || occ.schedule?.preferredTime;
          if (!timeStr) continue;

          const [hh, mm] = timeStr.split(':').map(Number);
          const deliveryTime = new Date(todayStr + 'T00:00:00');
          deliveryTime.setHours(hh, mm, 0, 0);

          const diffMinutes = (deliveryTime.getTime() - now.getTime()) / 60000;
          // Fire if delivery is 3h45m–4h15m away (30-min window to avoid double-firing)
          if (diffMinutes < 225 || diffMinutes > 255) continue;

          const sub = occ.subscription;
          const customer = sub.user
            ? { userId: sub.user.id, name: sub.user.name, email: sub.user.email, phone: sub.user.phone }
            : (sub.guestPhone || sub.guestEmail)
              ? { userId: null, name: sub.guestName || 'Customer', email: sub.guestEmail || null, phone: sub.guestPhone || null }
              : null;

          if (!customer) continue;

          const mealType = (occ.mealTimeType || occ.schedule?.mealTimeType || 'meal');
          const address = occ.deliveryAddress || sub.guestDeliveryAddress || 'your delivery address';

          const BASE = process.env.FRONTEND_URL || 'https://comrades360.co.ke';
          const rescheduleUrl = customer.userId
            ? `${BASE}/customer/meal-plans?tab=schedule&occ=${occ.id}`
            : `${BASE}/guest/subscriptions/${sub.guestManageToken || ''}?tab=schedule&occ=${occ.id}`;
          const skipUrl = customer.userId
            ? `${BASE}/customer/meal-plans?tab=schedule&action=skip&occ=${occ.id}`
            : `${BASE}/guest/subscriptions/${sub.guestManageToken || ''}?tab=schedule&action=skip&occ=${occ.id}`;

          try {
            await sendCustomerNotificationAcrossChannels('mealDeliveryReminderSoon', {
              name: customer.name,
              mealType: mealType.charAt(0).toUpperCase() + mealType.slice(1),
              time: timeStr,
              address,
              rescheduleUrl,
              skipUrl,
              title: `${mealType.charAt(0).toUpperCase() + mealType.slice(1)} Delivery in ~4 Hours 🚚`,
              type: 'info',
              defaultTemplate: `Hello {name}, your {mealType} delivery is arriving in about 4 hours! 🚚\n\n⏰ Scheduled for: {time}\n📍 Address: {address}\n\nNeed to change something?\n🔄 Reschedule: {rescheduleUrl}\n⏭️ Skip this meal: {skipUrl}\n\n⚠️ Changes must be made at least 40 minutes before delivery.`
            }, customer);
            sent++;
          } catch (err) {
            console.warn(`[4h Reminder] Failed for Sub #${sub.id}:`, err.message);
          }
        }
        if (sent > 0) console.log(`[4h Reminder] Sent ${sent} delivery reminders.`);
      }
    );
  });

  // 6. Subscription Expiry Warning — daily at 8:00 AM, warns 3 days before expiry
  cron.schedule('0 8 * * *', async () => {
    await runWithLock(
      'Subscription Expiry Warning',
      'cron_lock_expiry_warning',
      async () => {
        const { sendCustomerNotificationAcrossChannels } = require('../../../utils/notificationHelpers');
        const now = new Date();
        const in3Days = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
        const in3DaysStr = in3Days.toISOString().split('T')[0];

        // Find subscriptions expiring within the next 3 days (not already expired/cancelled)
        const expiringSubs = await Subscription.findAll({
          where: {
            status: { [Op.in]: ['Active', 'Trial'] },
            expiryDate: {
              [Op.gte]: now,
              [Op.lte]: in3Days
            }
          },
          include: [
            { model: Plan, as: 'plan', required: false },
            { model: User, as: 'user', attributes: ['id', 'name', 'email', 'phone'], required: false }
          ]
        });

        let sent = 0;
        for (const sub of expiringSubs) {
          const customer = sub.user
            ? { userId: sub.user.id, name: sub.user.name, email: sub.user.email, phone: sub.user.phone }
            : (sub.guestPhone || sub.guestEmail)
              ? { userId: null, name: sub.guestName || 'Customer', email: sub.guestEmail || null, phone: sub.guestPhone || null }
              : null;

          if (!customer) continue;

          const planName = sub.plan?.name || 'your subscription';
          const expiryFormatted = new Date(sub.expiryDate).toLocaleDateString('en-KE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
          const manageUrl = customer.userId
            ? `${process.env.FRONTEND_URL || 'https://comrades360.co.ke'}/customer/subscriptions`
            : `${process.env.FRONTEND_URL || 'https://comrades360.co.ke'}/guest/subscriptions/${sub.guestManageToken || ''}`;

          try {
            await sendCustomerNotificationAcrossChannels('subscriptionExpiryWarning', {
              name: customer.name,
              planName,
              expiryDate: expiryFormatted,
              manageUrl,
              title: 'Subscription Expiring Soon ⏳',
              type: 'alert',
              defaultTemplate: `Hello {name}, your "{planName}" subscription is expiring on {expiryDate}. ⏳\n\n${sub.autoRenew ? 'Your subscription is set to auto-renew. Please ensure your wallet has sufficient balance.' : 'Renew now to continue enjoying uninterrupted meal deliveries.'}\n\n📱 ${customer.userId ? 'Manage here' : 'View your subscription'}:\n{manageUrl}`
            }, customer);
            sent++;
          } catch (err) {
            console.warn(`[Expiry Warning] Failed for Sub #${sub.id}:`, err.message);
          }
        }
        if (sent > 0) console.log(`[Expiry Warning] Sent ${sent} expiry warnings.`);
      }
    );
  });
};

module.exports = { initSubscriptionCrons };
