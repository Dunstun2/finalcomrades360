/**
 * Migration: Add subscription notification templates to whatsapp_config
 * Run once: node scripts/add-subscription-notification-templates.js
 */
require('dotenv').config({ path: '../.env' });
const { PlatformConfig, sequelize } = require('../database/models.registry');

const NEW_TEMPLATES = {
  subscriptionCreated: `Hello {name}, your "{planName}" subscription is now ACTIVE! 🎉\n\n✅ Your meals are being scheduled and you're all set.\n\n📋 Subscription ID: #{subscriptionId}\n💰 Amount: KES {amount}\n\n📱 Manage your subscription:\n{manageUrl}\n\nWelcome to Comrades360 meal plans! 🍽️`,
  subscriptionPaymentPending: `Hello {name}, your "{planName}" subscription has been received! ⏳\n\nWe've received your payment proof and our team will verify it shortly (usually within a few hours). You'll be notified once your subscription is activated.\n\n📋 Subscription ID: #{subscriptionId}\n💰 Amount: KES {amount}\n\n🔗 Track your subscription:\n{manageUrl}\n\nThank you for choosing Comrades360!`,
  subscriptionPaymentApproved: `Hello {name}, great news! 🎉\n\nYour payment for the "{planName}" subscription plan has been verified and approved!\n\nYour subscription is now ACTIVE and you can start enjoying all the benefits immediately.\n\nThank you for choosing Comrades360!`,
  subscriptionPaymentRejected: `Hello {name}, we regret to inform you that your payment for the "{planName}" subscription plan could not be verified. ❌\n\nReason: {reason}\n\nPlease re-submit a valid payment proof or try a different payment method. If you believe this is an error, contact our support team.\n\n— Comrades360 Team`,
  mealScheduledTomorrow: `Hello {name}, your {mealType} delivery has been scheduled! 🍽️\n\n📅 Date: {date}\n⏰ Time: {time}\n📍 Address: {address}\n\nNeed to change something?\n🔄 Reschedule: {rescheduleUrl}\n⏭️ Skip this meal: {skipUrl}\n\nYou can make changes up to 40 minutes before delivery.`,
  mealDeliveryReminderSoon: `Hello {name}, your {mealType} delivery is arriving in about 4 hours! 🚚\n\n⏰ Scheduled for: {time}\n📍 Address: {address}\n\nNeed to change something?\n🔄 Reschedule: {rescheduleUrl}\n⏭️ Skip this meal: {skipUrl}\n\n⚠️ Changes must be made at least 40 minutes before delivery.`,
  mealSkipped: `Hello {name}, your meal delivery has been skipped. ✅\n\nKES {refundAmount} has been credited back to your wallet.\n\nYou won't receive a delivery for that slot.`,
  mealRescheduled: `Hello {name}, your meal delivery has been rescheduled. 🔄\n\n📅 New Date: {newDate}\n⏰ New Time: {newTime}\n\nWe'll send you a reminder before delivery.`,
  subscriptionRenewed: `Hello {name}, your "{planName}" subscription has been automatically renewed! ✅\n\nKES {amount} has been deducted from your wallet.\n\nYour subscription is active and your meal deliveries continue as scheduled.`,
  subscriptionExpired: `Hello {name}, your meal plan subscription has expired. ⚠️\n\nReason: {reason}\n\nTo continue receiving meal deliveries, please renew or subscribe to a new plan on Comrades360.`,
  subscriptionExpiryWarning: `Hello {name}, your "{planName}" subscription is expiring on {expiryDate}. ⏳\n\nRenew now to continue enjoying uninterrupted meal deliveries.\n\n📱 Manage here:\n{manageUrl}`
};

// Always overwrite — ensures latest template content is in DB
const FORCE_UPDATE = true;

async function run() {
  try {
    await sequelize.authenticate();
    console.log('✅ Connected to database');

    const record = await PlatformConfig.findOne({ where: { key: 'whatsapp_config' } });
    if (!record) {
      console.error('❌ whatsapp_config not found in PlatformConfig table');
      process.exit(1);
    }

    const config = typeof record.value === 'string' ? JSON.parse(record.value) : record.value;
    const templates = config.templates || {};

    let added = 0;
    let updated = 0;
    for (const [key, value] of Object.entries(NEW_TEMPLATES)) {
      if (!templates[key]) {
        templates[key] = value;
        console.log(`  ➕ Added template: ${key}`);
        added++;
      } else if (FORCE_UPDATE) {
        templates[key] = value;
        console.log(`  🔄 Updated template: ${key}`);
        updated++;
      } else {
        console.log(`  ✓  Already exists: ${key}`);
      }
    }

    if (added > 0 || updated > 0) {
      config.templates = templates;
      await record.update({ value: JSON.stringify(config) });
      console.log(`\n✅ Updated whatsapp_config — ${added} added, ${updated} updated`);
    } else {
      console.log('\n✅ All templates already up to date — no changes needed');
    }

    process.exit(0);
  } catch (err) {
    console.error('❌ Migration failed:', err.message);
    process.exit(1);
  }
}

run();
