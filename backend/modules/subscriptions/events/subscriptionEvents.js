const EventEmitter = require('events');

class SubscriptionEventsBus extends EventEmitter { }

const subscriptionEventBus = new SubscriptionEventsBus();

// Log events to console for debugging/audit trails in development
subscriptionEventBus.on('error', (err) => {
  console.error('🔥 [Subscription Event Bus Error]:', err);
});

// We register dynamic logger for all standard events
const eventTypes = [
  'SubscriptionCreated',
  'SubscriptionRenewed',
  'SubscriptionExpired',
  'SubscriptionPaused',
  'SubscriptionResumed',
  'MealSkipped',
  'MealRedeemed',
  'SellerQualified',
  'TrialStarted',
  'TrialEnded'
];

// Import Notification model dynamically to avoid circular dependencies
const getNotificationModel = () => {
  return require('../../../database/models.registry').Notification;
};

// ─── Helper: resolve the customer contact (registered user or guest) ─────────
async function resolveCustomerForSub(subscriptionId) {
  const { Subscription, User } = require('../../../database/models.registry');
  const sub = await Subscription.findByPk(subscriptionId, {
    include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email', 'phone'], required: false }]
  });
  if (!sub) return null;
  if (sub.user) return { userId: sub.user.id, name: sub.user.name, email: sub.user.email, phone: sub.user.phone, isGuest: false };
  if (sub.guestPhone || sub.guestEmail) return { userId: null, name: sub.guestName || 'Customer', email: sub.guestEmail || null, phone: sub.guestPhone || null, isGuest: true };
  return null;
}

// ─── Helper: send via all channels (WhatsApp/SMS/email/in-app) ────────────────
async function notifyCustomer(templateKey, data, customer) {
  try {
    const { sendCustomerNotificationAcrossChannels } = require('../../../utils/notificationHelpers');
    await sendCustomerNotificationAcrossChannels(templateKey, data, customer);
  } catch (err) {
    console.error(`[SubEvent] Failed to notify customer via ${templateKey}:`, err.message);
  }
}

// ─── Handle Subscription Cancellation notification ────────────────────────────
subscriptionEventBus.on('SubscriptionCancelled', async (data) => {
  console.log(`📣 [Subscription Event: SubscriptionCancelled]`, JSON.stringify(data));
  try {
    const Notification = getNotificationModel();
    if (Notification && data.userId) {
      const { getDynamicMessage } = require('../../../utils/templateUtils');
      const refundMessage = (data.refundAmount && data.refundAmount > 0)
        ? `A prorated refund of KES ${data.refundAmount} has been credited to your Wallet for unfulfilled meals.\n`
        : '';
      const defaultTemplate = `Your subscription #{subscriptionId} has been successfully cancelled.\n\n{refundMessage}Reason: {reason}.`;
      const message = await getDynamicMessage('subscriptionCancelled', defaultTemplate, {
        subscriptionId: data.subscriptionId,
        refundMessage,
        reason: data.reason || 'Not specified'
      });
      await Notification.create({ userId: data.userId, title: 'Subscription Cancelled', message, read: false });
    }

    // Also fire multi-channel for guests (no userId)
    const customer = await resolveCustomerForSub(data.subscriptionId);
    if (customer && customer.isGuest) {
      await notifyCustomer('subscriptionCancelled', {
        name: customer.name,
        subscriptionId: data.subscriptionId,
        reason: data.reason || 'Not specified',
        title: 'Subscription Cancelled',
        type: 'alert',
        defaultTemplate: `Hello {name}, your subscription #{subscriptionId} has been cancelled.\n\nReason: {reason}\n\nThank you for being a Comrades360 customer.`
      }, customer);
    }
  } catch (err) {
    console.error('🔥 [Subscription Event Bus] Error on SubscriptionCancelled:', err);
  }
});

// ─── MealRedeemed — fires per occurrence when tomorrow's meal is scheduled ────
subscriptionEventBus.on('MealRedeemed', async (data) => {
  console.log(`📣 [Subscription Event: MealRedeemed]`, JSON.stringify(data));
  try {
    const { MealOccurrence, MealSchedule, Subscription } = require('../../../database/models.registry');
    const occ = await MealOccurrence.findByPk(data.occurrenceId, {
      include: [{ model: MealSchedule, as: 'schedule', required: false }]
    });
    if (!occ) return;

    const customer = await resolveCustomerForSub(data.subscriptionId);
    if (!customer) return;

    const sub = await Subscription.findByPk(data.subscriptionId);
    const BASE = process.env.FRONTEND_URL || 'https://comrades360.co.ke';

    const deliveryTime = occ.preferredTime || occ.schedule?.preferredTime || '';
    const mealType = (occ.mealTimeType || occ.schedule?.mealTimeType || 'meal');
    const dateFormatted = new Date(occ.date + 'T12:00:00').toLocaleDateString('en-KE', { weekday: 'long', day: 'numeric', month: 'long' });
    const address = occ.deliveryAddress || 'your registered delivery address';

    // Build specific links per user type
    const manageUrl = customer.isGuest
      ? `${BASE}/guest/subscriptions/${sub?.guestManageToken || ''}`
      : `${BASE}/customer/meal-plans`;

    // Direct deep-link to the Schedule tab with the occurrence highlighted
    const rescheduleUrl = customer.isGuest
      ? `${BASE}/guest/subscriptions/${sub?.guestManageToken || ''}?tab=schedule&occ=${occ.id}`
      : `${BASE}/customer/meal-plans?tab=schedule&occ=${occ.id}`;

    const skipUrl = customer.isGuest
      ? `${BASE}/guest/subscriptions/${sub?.guestManageToken || ''}?tab=schedule&action=skip&occ=${occ.id}`
      : `${BASE}/customer/meal-plans?tab=schedule&action=skip&occ=${occ.id}`;

    const defaultTemplate = `Hello {name}, your {mealType} delivery has been scheduled! 🍽️\n\n📅 Date: {date}\n⏰ Time: {time}\n📍 Address: {address}\n\nNeed to change something?\n🔄 Reschedule: {rescheduleUrl}\n⏭️ Skip this meal: {skipUrl}\n\nYou can make changes up to 40 minutes before delivery.`;

    await notifyCustomer('mealScheduledTomorrow', {
      name: customer.name,
      mealType: mealType.charAt(0).toUpperCase() + mealType.slice(1),
      date: dateFormatted,
      time: deliveryTime || 'your scheduled time',
      address,
      manageUrl,
      rescheduleUrl,
      skipUrl,
      title: `${mealType.charAt(0).toUpperCase() + mealType.slice(1)} Delivery Scheduled 🍽️`,
      type: 'info',
      defaultTemplate
    }, customer);
  } catch (err) {
    console.error('🔥 [Subscription Event Bus] Error on MealRedeemed:', err);
  }
});

// ─── MealSkipped — notify customer that meal was skipped + refund credited ────
subscriptionEventBus.on('MealSkipped', async (data) => {
  console.log(`📣 [Subscription Event: MealSkipped]`, JSON.stringify(data));
  try {
    const customer = await resolveCustomerForSub(data.subscriptionId);
    if (!customer) return;

    const defaultTemplate = `Hello {name}, your meal delivery has been skipped. ✅\n\n${data.refundAmount > 0 ? `💰 KES {refundAmount} has been credited back to your wallet.\n\n` : ''}You won't receive a delivery for that slot.`;

    await notifyCustomer('mealSkipped', {
      name: customer.name,
      refundAmount: data.refundAmount || 0,
      title: 'Meal Skipped',
      type: 'info',
      defaultTemplate
    }, customer);
  } catch (err) {
    console.error('🔥 [Subscription Event Bus] Error on MealSkipped:', err);
  }
});

// ─── MealRescheduled — notify customer of new delivery time ──────────────────
subscriptionEventBus.on('MealRescheduled', async (data) => {
  console.log(`📣 [Subscription Event: MealRescheduled]`, JSON.stringify(data));
  try {
    const customer = await resolveCustomerForSub(data.subscriptionId);
    if (!customer) return;

    const dateFormatted = new Date(data.newDate + 'T12:00:00').toLocaleDateString('en-KE', { weekday: 'long', day: 'numeric', month: 'long' });

    await notifyCustomer('mealRescheduled', {
      name: customer.name,
      newDate: dateFormatted,
      newTime: data.newTime || 'your selected time',
      title: 'Meal Delivery Rescheduled 🔄',
      type: 'info',
      defaultTemplate: `Hello {name}, your meal delivery has been rescheduled. 🔄\n\n📅 New Date: {newDate}\n⏰ New Time: {newTime}\n\nWe'll send you a reminder before delivery.`
    }, customer);
  } catch (err) {
    console.error('🔥 [Subscription Event Bus] Error on MealRescheduled:', err);
  }
});

// ─── SubscriptionRenewed — notify customer their plan was renewed ─────────────
subscriptionEventBus.on('SubscriptionRenewed', async (data) => {
  console.log(`📣 [Subscription Event: SubscriptionRenewed]`, JSON.stringify(data));
  try {
    const customer = await resolveCustomerForSub(data.subscriptionId);
    if (!customer) return;

    const { Plan } = require('../../../database/models.registry');
    const plan = data.planId ? await Plan.findByPk(data.planId, { attributes: ['name'] }) : null;
    const planName = plan?.name || 'your subscription';

    await notifyCustomer('subscriptionRenewed', {
      name: customer.name,
      planName,
      amount: Number(data.amount || 0).toLocaleString(),
      title: 'Subscription Renewed ✅',
      type: 'success',
      defaultTemplate: `Hello {name}, your "{planName}" subscription has been automatically renewed! ✅\n\nKES {amount} has been deducted from your wallet.\n\nYour subscription is active and your meal deliveries continue as scheduled.`
    }, customer);
  } catch (err) {
    console.error('🔥 [Subscription Event Bus] Error on SubscriptionRenewed:', err);
  }
});

// ─── SubscriptionExpired — notify customer their subscription has ended ────────
subscriptionEventBus.on('SubscriptionExpired', async (data) => {
  console.log(`📣 [Subscription Event: SubscriptionExpired]`, JSON.stringify(data));
  try {
    const customer = await resolveCustomerForSub(data.subscriptionId);
    if (!customer) return;

    await notifyCustomer('subscriptionExpired', {
      name: customer.name,
      reason: data.reason || 'Subscription period has ended',
      title: 'Subscription Expired ⚠️',
      type: 'alert',
      defaultTemplate: `Hello {name}, your meal plan subscription has expired. ⚠️\n\nReason: {reason}\n\nTo continue receiving meal deliveries, please renew or subscribe to a new plan on Comrades360.`
    }, customer);
  } catch (err) {
    console.error('🔥 [Subscription Event Bus] Error on SubscriptionExpired:', err);
  }
});

eventTypes.forEach(event => {
  subscriptionEventBus.on(event, (data) => {
    console.log(`📣 [Subscription Event: ${event}]`, JSON.stringify(data));
  });
});

module.exports = subscriptionEventBus;
