import React, { useState, useEffect } from 'react';
import subscriptionService from '@/shared/services/subscriptionService';
import { toast } from 'react-toastify';
import useScrollLock from '@/hooks/useScrollLock';
import BenefitPreviewSimulator from './BenefitPreviewSimulator';

const STANDARD_FEATURES = [
  // ── MEAL ──
  {
    code: 'free_meals', name: 'Free Meals Included', category: 'Meal', limitType: 'counter', description: 'Set amount of free meals per period', counterLabel: 'Number of Free Meals', counterPlaceholder: 'e.g. 5', allowedTypes: ['meal'],
    summary: 'The subscriber receives a set number of completely free meals each period. Once the count is used up, they pay the normal price.'
  },
  {
    code: 'meal_discount', name: 'Meal Discount', category: 'Meal', limitType: 'rate', description: 'Discount percentage on meal orders', rateLabel: 'Meal Discount %', ratePlaceholder: 'e.g. 15', allowedTypes: ['meal'],
    summary: 'The subscriber gets a percentage discount on every meal order. For example, 15% off means a KES 1,000 meal costs them KES 850.'
  },
  {
    code: 'skip_meals', name: 'Skip Meals', category: 'Meal', limitType: 'boolean', description: 'Allow skipping scheduled deliveries without penalty', allowedTypes: ['meal'],
    summary: 'The subscriber can skip upcoming scheduled meal deliveries without being charged. You can limit how many skips are allowed per month.'
  },
  {
    code: 'meal_slots_included', name: 'Meal Slots Included', category: 'Meal', limitType: 'counter', description: 'Number of meal schedule slots included in the plan', counterLabel: 'Included Slots', counterPlaceholder: 'e.g. 14', allowedTypes: ['meal'],
    summary: 'The subscriber can configure up to this number of regular meal slots across the week.'
  },
  {
    code: 'dietary_customization', name: 'Dietary Customization', category: 'Meal', limitType: 'boolean', description: 'Custom dietary and ingredient preparation preferences', allowedTypes: ['meal'],
    summary: 'Enables custom dietary flags (e.g. vegan, halal, gluten-free, allergy alerts) with every meal.'
  },
  {
    code: 'bonus_weekend_meal', name: 'Bonus Weekend Meal', category: 'Meal', limitType: 'counter', description: 'Complimentary special dish on weekends', counterLabel: 'Bonus Weekend Dishes', counterPlaceholder: 'e.g. 1', allowedTypes: ['meal'],
    summary: 'Subscriber receives complimentary chef special treats on weekend orders.'
  },

  // ── DELIVERY ──
  {
    code: 'free_delivery', name: 'Free Delivery', category: 'Delivery', limitType: 'boolean', description: 'Free delivery on orders / inventory transit', allowedTypes: ['meal', 'laundry', 'delivery', 'seller'],
    summary: 'For customers: free delivery on orders. For sellers: free delivery when transporting inventory to the warehouse or pickup stations.'
  },
  {
    code: 'reduced_delivery_fee', name: 'Reduced Delivery Fee', category: 'Delivery', limitType: 'rate', description: 'Percentage waiver on delivery fee', rateLabel: 'Delivery Fee Discount %', ratePlaceholder: 'e.g. 30', allowedTypes: ['meal', 'laundry', 'delivery'],
    summary: 'The subscriber gets a percentage discount on the delivery fee. For example, 30% means they pay only 70% of normal delivery charge.'
  },
  {
    code: 'delivery_tracking', name: 'Advanced Delivery Tracking', category: 'Delivery', limitType: 'boolean', description: 'Live real-time rider tracking with SMS status updates', allowedTypes: ['seller', 'meal', 'delivery'],
    summary: 'Unlocks high-frequency GPS tracking and instant WhatsApp/SMS dispatch notifications.'
  },
  {
    code: 'express_delivery_slots', name: 'Express Delivery Priority', category: 'Delivery', limitType: 'priority', description: 'Priority delivery queue and expedited transit times', allowedTypes: ['meal', 'delivery'],
    summary: 'Pushes rider dispatch to top queue priority for fastest delivery turnaround.'
  },
  {
    code: 'scheduled_delivery_window', name: 'Scheduled Delivery Window', category: 'Delivery', limitType: 'timebound', description: 'Custom specific delivery hour windows', allowedTypes: ['meal', 'delivery'],
    summary: 'Restricts or guarantees delivery within agreed preferred time-of-day slots.'
  },

  // ── LAUNDRY ──
  {
    code: 'free_laundry_kg', name: 'Free Laundry (Kg)', category: 'Laundry', limitType: 'counter', description: 'Free laundry allowance in kilograms', counterLabel: 'Free Laundry (Kg)', counterPlaceholder: 'e.g. 10', allowedTypes: ['laundry'],
    summary: 'The subscriber gets a set amount of free laundry (measured in kg) each period. Once used, normal per-kg rates apply.'
  },
  {
    code: 'laundry_discount', name: 'Laundry Discount', category: 'Laundry', limitType: 'rate', description: 'Discount percentage on laundry requests', rateLabel: 'Laundry Discount %', ratePlaceholder: 'e.g. 15', allowedTypes: ['laundry'],
    summary: 'The subscriber gets a percentage discount on all laundry cleaning and ironing fees.'
  },
  {
    code: 'express_laundry', name: 'Express Laundry Turnaround', category: 'Laundry', limitType: 'priority', description: 'Expedited same-day or 24h laundry turnaround', allowedTypes: ['laundry'],
    summary: 'Dispatches subscriber laundry into express VIP priority queue.'
  },
  {
    code: 'premium_fabric_care', name: 'Premium Fabric Care', category: 'Laundry', limitType: 'boolean', description: 'Delicate wash, fabric softener, and premium detergent included', allowedTypes: ['laundry'],
    summary: 'Subscribers get complimentary premium detergent, softener, and specialized garment care.'
  },

  // ── SERVICE ──
  {
    code: 'free_services', name: 'Free Services', category: 'Service', limitType: 'counter', description: 'Number of free service bookings per period', counterLabel: 'Free Bookings', counterPlaceholder: 'e.g. 2', allowedTypes: ['service'],
    summary: 'The subscriber receives a set number of completely free service bookings (like cleaning or errands) per period.'
  },
  {
    code: 'service_discount', name: 'Service Discount', category: 'Service', limitType: 'rate', description: 'Discount percentage on service requests', rateLabel: 'Service Discount %', ratePlaceholder: 'e.g. 10', allowedTypes: ['service'],
    summary: 'The subscriber gets a percentage discount on all service booking fees.'
  },
  {
    code: 'priority_booking', name: 'Priority Service Booking', category: 'Service', limitType: 'priority', description: 'VIP queue priority for booking top-rated professionals', allowedTypes: ['service'],
    summary: 'Ensures subscriber bookings are matched and accepted by certified top-tier specialists first.'
  },
  {
    code: 'dedicated_provider', name: 'Dedicated Service Provider', category: 'Service', limitType: 'boolean', description: 'Assign repeat preferred service professionals', allowedTypes: ['service'],
    summary: 'Locks in favorite verified service providers for consistency on every recurring booking.'
  },

  // ── VISIBILITY ──
  {
    code: 'featured_product', name: 'Featured Product (Hero Placement)', category: 'Visibility', limitType: 'boolean', description: 'Feature product on homepage hero banner and top reels', allowedTypes: ['seller'],
    summary: 'The seller can select one of their products to be featured on the main homepage hero banner for maximum exposure.'
  },
  {
    code: 'boosted_products', name: 'Boosted Products', category: 'Visibility', limitType: 'counter', description: 'Number of products a seller can boost', counterLabel: 'Max Boosted Products', counterPlaceholder: 'e.g. 5', allowedTypes: ['seller'],
    summary: 'The seller can select a certain number of products to be boosted to the top of catalog search results.'
  },
  {
    code: 'sponsored_badge', name: 'Verified Sponsored Badge', category: 'Visibility', limitType: 'boolean', description: 'Gold/Verified vendor badge displayed on product cards', allowedTypes: ['seller'],
    summary: 'Displays a distinctive verified trust badge on all products in marketplace and search results.'
  },
  {
    code: 'category_highlight', name: 'Category Top Placement', category: 'Visibility', limitType: 'tier', description: 'Pinned placement at top of marketplace category pages', allowedTypes: ['seller'],
    summary: 'Provides top-tier banner or pinned placement on specific category listing screens.'
  },

  // ── LIMITS ──
  {
    code: 'max_products', name: 'Maximum Products Limit', category: 'Limits', limitType: 'counter', description: 'Maximum active products allowed in catalog', counterLabel: 'Max Products', counterPlaceholder: 'e.g. 100', allowedTypes: ['seller'],
    summary: 'Limits the total number of active products the seller can publish on the marketplace.'
  },
  {
    code: 'max_categories', name: 'Maximum Categories Limit', category: 'Limits', limitType: 'counter', description: 'Maximum product categories vendor can sell in', counterLabel: 'Max Categories', counterPlaceholder: 'e.g. 5', allowedTypes: ['seller'],
    summary: 'Limits the number of unique product categories the seller can list items under.'
  },
  {
    code: 'inventory_management', name: 'Advanced Stock Management', category: 'Limits', limitType: 'boolean', description: 'Unlocks stock logs, low-stock threshold alerts, and batch edits', allowedTypes: ['seller'],
    summary: 'Provides the seller with advanced inventory tools like low stock alerts and multi-variant stock control.'
  },
  {
    code: 'daily_order_cap', name: 'Daily Orders Capacity', category: 'Limits', limitType: 'counter', description: 'Maximum daily volume of processed orders allowed', counterLabel: 'Max Daily Orders', counterPlaceholder: 'e.g. 50', allowedTypes: ['seller', 'service'],
    summary: 'Guarantees capacity management by capping active daily incoming order queue volume.'
  },

  // ── ANALYTICS ──
  {
    code: 'advanced_analytics', name: 'Advanced Analytics Dashboard', category: 'Analytics', limitType: 'boolean', description: 'In-depth sales, customer demographics, and profit tracking', allowedTypes: ['seller'],
    summary: 'Unlocks detailed sales breakdown, average order value, conversion trends, and profit margins.'
  },
  {
    code: 'realtime_analytics', name: 'Real-time Analytics', category: 'Analytics', limitType: 'boolean', description: 'Live order velocity and real-time visitor tracking', allowedTypes: ['seller'],
    summary: 'Live real-time feed of storefront visitor traffic and active cart additions.'
  },
  {
    code: 'export_reports', name: 'Export Reports', category: 'Analytics', limitType: 'boolean', description: 'Export financial and sales data to PDF and Excel formats', allowedTypes: ['seller'],
    summary: 'One-click spreadsheet and PDF report generation for bookkeeping and sales audit.'
  },
  {
    code: 'analytics_tier', name: 'Analytics Data Tier', category: 'Analytics', limitType: 'tier', description: 'Tiered analytical depth and historical data access', allowedTypes: ['seller'],
    summary: 'Determines access level (Silver, Gold, Platinum) to granular customer behavior insights.'
  },

  // ── MARKETING ──
  {
    code: 'marketing_items_limit', name: 'Marketing Items Limit', category: 'Marketing', limitType: 'counter', description: 'Number of specific items a seller can promote for free', counterLabel: 'Max Promoted Items', counterPlaceholder: 'e.g. 5', allowedTypes: ['seller'],
    summary: 'Allows seller to enroll products in seasonal platform promotional campaigns at zero listing charge.'
  },
  {
    code: 'free_delivery_promotions', name: 'Free Delivery Promotions', category: 'Marketing', limitType: 'boolean', description: 'Allows running seller-funded free delivery promo campaigns', allowedTypes: ['seller'],
    summary: 'Seller can configure custom free shipping thresholds to encourage higher basket size.'
  },
  {
    code: 'homepage_banner_slot', name: 'Homepage Banner Slot', category: 'Marketing', limitType: 'counter', description: 'Rotational promotional banner slot on marketplace homepage', counterLabel: 'Monthly Banner Slots', counterPlaceholder: 'e.g. 2', allowedTypes: ['seller'],
    summary: 'Subscriber receives dedicated banner placements on the main marketplace index.'
  },

  // ── FINANCE ──
  {
    code: 'seller_commission_discount', name: 'Seller Commission Discount', category: 'Finance', limitType: 'rate', description: 'Percentage waiver on marketplace sales commission', rateLabel: 'Commission Discount %', ratePlaceholder: 'e.g. 10', allowedTypes: ['seller'],
    summary: 'The vendor gets a percentage reduction on the commission charged per completed order.'
  },
  {
    code: 'custom_finance_discount', name: 'Custom Finance Discount', category: 'Finance', limitType: 'rate', description: 'Custom percentage discount across transactions', rateLabel: 'Discount %', ratePlaceholder: 'e.g. 10', allowedTypes: ['seller', 'service', 'laundry', 'meal', 'delivery'],
    summary: 'Customizable financial discount percentage applied on qualified customer payments.'
  },
  {
    code: 'cashback_orders', name: 'Cashback on Orders', category: 'Finance', limitType: 'rate', description: 'Percentage cashback credited to user wallet on every purchase', rateLabel: 'Cashback %', ratePlaceholder: 'e.g. 5', allowedTypes: ['meal', 'service', 'laundry', 'delivery'],
    summary: 'A portion of each order value is refunded directly back into the customer wallet for future spends.'
  },
  {
    code: 'double_points', name: 'Double Loyalty Points', category: 'Finance', limitType: 'boolean', description: '2x loyalty rewards points earned on platform orders', allowedTypes: ['meal', 'service', 'laundry', 'delivery'],
    summary: 'The subscriber automatically earns 2x reward loyalty points on every transaction.'
  },
  {
    code: 'express_payout', name: 'Express Payout Processing', category: 'Finance', limitType: 'boolean', description: 'Instant or same-day wallet withdrawal processing', allowedTypes: ['seller', 'service', 'laundry'],
    summary: 'Withdrawal requests from this subscriber bypass standard holding delays.'
  },
  {
    code: 'wallet_credit_grant', name: 'Monthly Wallet Credit', category: 'Finance', limitType: 'value', description: 'Fixed monthly platform wallet grant in KES', allowedTypes: ['meal', 'seller', 'service', 'laundry', 'delivery'],
    summary: 'Grants a monthly stipend deposited directly into the user platform wallet balance.'
  },
  {
    code: 'invoice_generation', name: 'Invoice Generation', category: 'Finance', limitType: 'boolean', description: 'Automated professional PDF tax invoicing', allowedTypes: ['seller'],
    summary: 'Generates branded PDF invoices with vendor tax PIN and breakdown on every sale.'
  },
  {
    code: 'monthly_statements', name: 'Monthly Statements', category: 'Finance', limitType: 'boolean', description: 'Automated monthly financial statements and reconciliation', allowedTypes: ['seller'],
    summary: 'Monthly summary statement dispatched to vendor email for financial accounting.'
  },
  {
    code: 'tax_reports', name: 'Tax Reports', category: 'Finance', limitType: 'boolean', description: 'Specialized reports for filing taxes', allowedTypes: ['seller', 'service', 'laundry'],
    summary: 'Exports itemized revenue, VAT, and commission breakdown formatted for tax filing.'
  },

  // ── SUPPORT ──
  {
    code: 'priority_support', name: 'Priority Support', category: 'Support', limitType: 'boolean', description: 'Faster response times and direct channels', allowedTypes: ['seller', 'meal', 'service', 'laundry', 'delivery'],
    summary: 'The subscriber gets priority customer support with direct phone, live chat, or WhatsApp routing.'
  },
  {
    code: 'dedicated_account_manager', name: 'Dedicated Account Manager', category: 'Support', limitType: 'boolean', description: 'Personal store growth and support specialist', allowedTypes: ['seller', 'service'],
    summary: 'Direct direct line to a dedicated Comrades360 merchant advisor.'
  },
  {
    code: 'support_hours', name: '24/7 Extended Support', category: 'Support', limitType: 'timebound', description: 'Round-the-clock weekend and after-hours support', allowedTypes: ['seller', 'service', 'delivery'],
    summary: 'Unlocks late night and weekend direct customer care coverage.'
  },

  // ── INVENTORY ──
  {
    code: 'stock_alerts', name: 'Automated Stock Alerts', category: 'Inventory', limitType: 'boolean', description: 'Instant SMS & email alerts for depleted inventory levels', allowedTypes: ['seller'],
    summary: 'Sends automated notifications when any product inventory dips below designated restock limits.'
  },
  {
    code: 'warehouse_tracking', name: 'Warehouse Stock Tracking', category: 'Inventory', limitType: 'boolean', description: 'Multi-hub stock movements and fulfillment center tracking', allowedTypes: ['seller'],
    summary: 'Tracks inventory staged across university pickup station lockers and distribution nodes.'
  },
  {
    code: 'inventory_storage_quota', name: 'Warehouse Storage Allowance', category: 'Inventory', limitType: 'quota', description: 'Storage quota in central warehouse / station lockers', allowedTypes: ['seller'],
    summary: 'Defines volumetric or unit storage allowance inside central distribution hubs.'
  },

  // ── COMMUNICATION ──
  {
    code: 'sms_campaign_credits', name: 'SMS Marketing Credits', category: 'Communication', limitType: 'quota', description: 'Monthly quota of promotional SMS to customer base', allowedTypes: ['seller', 'service'],
    summary: 'Monthly credits allowance to broadcast promotional SMS to past store customers.'
  },
  {
    code: 'email_marketing_quota', name: 'Email Newsletter Allowance', category: 'Communication', limitType: 'quota', description: 'Broadcast email promotional campaigns quota', allowedTypes: ['seller', 'service'],
    summary: 'Allows scheduled email marketing broadcasts to subscriber opt-in contact list.'
  },
  {
    code: 'whatsapp_notifications', name: 'WhatsApp Order Notifications', category: 'Communication', limitType: 'boolean', description: 'Direct customer WhatsApp status updates & dispatch alerts', allowedTypes: ['seller', 'meal', 'service'],
    summary: 'Dispatches automated WhatsApp confirmation and tracking links to buyers.'
  },

  // ── INTEGRATION ──
  {
    code: 'api_access_quota', name: 'Developer API Rate Quota', category: 'Integration', limitType: 'quota', description: 'Monthly API requests quota for external ERP / inventory tools', allowedTypes: ['seller'],
    summary: 'Permits programmatic access to store catalog, orders, and fulfillment webhooks.'
  },
  {
    code: 'webhooks', name: 'Real-time Webhook Events', category: 'Integration', limitType: 'boolean', description: 'Configurable webhook endpoints for order & status events', allowedTypes: ['seller'],
    summary: 'Real-time HTTPS event hooks fired on order payment, preparation, and completion.'
  },

  // ── SECURITY ──
  {
    code: 'fraud_protection', name: 'Advanced Fraud Protection', category: 'Security', limitType: 'boolean', description: 'Real-time order verification & fake delivery dispute shielding', allowedTypes: ['seller'],
    summary: 'Provides fraud screening and platform coverage on dispute resolutions.'
  },
  {
    code: 'two_factor_auth', name: '2FA & IP Whitelisting', category: 'Security', limitType: 'boolean', description: 'Enhanced account security and restricted IP access controls', allowedTypes: ['seller', 'service', 'delivery'],
    summary: 'Enforces biometric or OTP 2-factor authentication for team staff logins.'
  },

  // ── COMPLIANCE ──
  {
    code: 'audit_logs', name: 'Staff Audit Log Retention', category: 'Compliance', limitType: 'boolean', description: 'Detailed activity logs of all order changes and account edits', allowedTypes: ['seller'],
    summary: 'Unlocks full timestamped audit logs for all employee actions on the seller dashboard.'
  },

  // ── TRAINING ──
  {
    code: 'onboarding_sessions', name: 'Store Setup Onboarding Session', category: 'Training', limitType: 'counter', description: '1-on-1 strategy and catalog setup consultation with an expert', counterLabel: 'Onboarding Sessions', counterPlaceholder: 'e.g. 1', allowedTypes: ['seller', 'service'],
    summary: 'Personalized onboarding workshop to optimize menu photos, pricing, and packaging.'
  },

  // ── BRANDING ──
  {
    code: 'custom_branding', name: 'Custom Storefront Branding', category: 'Branding', limitType: 'boolean', description: 'Custom banners, brand colors, and logo prominence on catalog', allowedTypes: ['seller'],
    summary: 'Custom storefront theming, hero logos, and brand color accents.'
  },

  // ── DATA ──
  {
    code: 'data_retention_period', name: 'Historical Data Retention', category: 'Data', limitType: 'quota', description: 'Archive and query customer and order history for up to 3 years', allowedTypes: ['seller'],
    summary: 'Preserves raw order, buyer, and revenue records beyond the standard 90-day archive.'
  },

  // ── PERFORMANCE ──
  {
    code: 'priority_order_dispatch', name: 'Priority Order Dispatching', category: 'Performance', limitType: 'priority', description: 'Smart auto-dispatch algorithm assigns top-rated nearest riders first', allowedTypes: ['seller', 'meal', 'delivery'],
    summary: 'Prioritizes orders in the dispatch queue to minimize customer wait times.'
  },

  // ── CUSTOMIZATION ──
  {
    code: 'custom_checkout_fields', name: 'Custom Checkout Fields', category: 'Customization', limitType: 'boolean', description: 'Request custom customer notes or instructions at order checkout', allowedTypes: ['seller', 'service'],
    summary: 'Allows adding custom intake questions and file uploads at buyer checkout.'
  },

  // ── ORDERS ──
  {
    code: 'bulk_order_tools', name: 'Bulk Order Management', category: 'Orders', limitType: 'boolean', description: 'Batch status updates, batch label print, and bulk fulfillment', allowedTypes: ['seller', 'meal'],
    summary: 'Streamlines large-volume dispatch with batch invoice printing and one-click status transitions.'
  }
];

// Helper to get the matched standard feature for a benefit
const getMatchedFeature = (featureCode) => STANDARD_FEATURES.find(f => f.code === featureCode);

const generateDynamicSummary = (benefit, packageType) => {
  const name = benefit.featureName || 'This feature';
  const val = benefit.value || {};

  if (benefit.limitType === 'counter') {
    const limit = val.limit ?? 0;
    const period = val.resetPeriod || 'monthly';
    const periodText = period === 'daily' ? 'day' : period === 'weekly' ? 'week' : 'month';
    return `The subscriber gets ${limit} ${name} every ${periodText}.`;
  }

  if (benefit.limitType === 'value') {
    const amount = val.amount ?? 0;
    const unit = val.unit || 'KES';
    return `The subscriber receives ${amount} ${unit} as ${name}.`;
  }

  if (benefit.limitType === 'rate') {
    const pct = val.discountPercent ?? 0;
    const minOrder = val.conditions?.minOrderValue;
    const maxLimit = val.maxDiscount;
    const limit = val.limit;
    const period = val.resetPeriod || 'monthly';
    const periodText = period === 'daily' ? 'day' : period === 'weekly' ? 'week' : 'month';

    let parts = [`The subscriber receives a ${pct}% ${name}`];
    if (minOrder > 0) parts.push(`on orders over ${minOrder} KES`);
    if (maxLimit > 0) parts.push(`up to a maximum discount of ${maxLimit} KES`);
    if (limit > 0) parts.push(`, limited to ${limit} times per ${periodText}`);
    else parts.push(`, with unlimited usage`);
    return parts.join(' ') + '.';
  }

  if (benefit.limitType === 'quota') {
    const quota = val.quota ?? 0;
    const unit = val.unit || 'units';
    const period = val.resetPeriod || 'monthly';
    return `The subscriber is allocated a quota of ${quota} ${unit} every ${period}.`;
  }

  if (benefit.limitType === 'tier') {
    const tier = val.tier || 'Gold';
    return `The subscriber is enrolled in the "${tier}" tier for ${name}.`;
  }

  if (benefit.limitType === 'timebound') {
    if (val.access247) return `${name} is accessible 24/7 without restriction.`;
    const w = val.timeWindows?.[0];
    if (w?.start && w?.end) {
      return `${name} is active between ${w.start} and ${w.end} (${val.timezone || 'EAT'}).`;
    }
    return `${name} has scheduled active windows.`;
  }

  if (benefit.limitType === 'priority') {
    const lvl = val.level ?? 5;
    const q = val.queuePosition || 'priority';
    return `${name} is granted Priority Level ${lvl}/10 in the ${q.toUpperCase()} queue.`;
  }

  if (benefit.limitType === 'boolean') {
    const enabled = val.enabled ?? true;
    if (!enabled) return `${name} is currently disabled.`;

    if (benefit.category === 'Delivery' && benefit.featureCode === 'free_delivery') {
      const minOrder = val.conditions?.minOrderValue;
      const maxDeliveries = val.maxFreeDeliveries;
      const period = val.resetPeriod || 'monthly';

      if (packageType === 'seller') {
        let msg = `The seller gets free delivery when transporting inventory to the warehouse or pickup station`;
        if (maxDeliveries > 0) msg += `, limited to ${maxDeliveries} times per ${period === 'daily' ? 'day' : period === 'weekly' ? 'week' : 'month'}`;
        else msg += `, with unlimited usage`;
        return msg + '.';
      }

      let msg = `The subscriber gets free delivery`;
      if (minOrder > 0) msg += ` on orders over ${minOrder} KES`;
      if (maxDeliveries > 0) msg += `, limited to ${maxDeliveries} times per ${period === 'daily' ? 'day' : period === 'weekly' ? 'week' : 'month'}`;
      else msg += `, with unlimited usage`;
      return msg + '.';
    }

    if (benefit.category === 'Support') {
      const rt = val.responseTime;
      const ch = Array.isArray(val.supportChannels) ? val.supportChannels.join(', ') : val.supportChannels;
      let msg = `The subscriber has Priority Support enabled`;
      if (rt || ch) msg += ` (`;
      if (rt) msg += `Response time: ${rt}`;
      if (rt && ch) msg += `, `;
      if (ch) msg += `Channels: ${ch}`;
      if (rt || ch) msg += `)`;
      return msg + '.';
    }

    if (benefit.category === 'Meal' && benefit.featureCode?.includes('skip')) {
      const skips = val.skipsPerMonth;
      if (skips > 0) return `The subscriber is allowed to skip ${skips} meals per month.`;
      return `The subscriber is allowed to skip meals (unlimited skips).`;
    }

    return `${name} is enabled for this subscriber.`;
  }

  return 'Configure the exact values below.';
};

const TYPE_ALLOWED_CATEGORIES = {
  meal: ['Meal', 'Delivery', 'Finance', 'Support', 'Communication', 'Orders'],
  seller: [
    'Visibility', 'Finance', 'Support', 'Limits', 'Analytics', 'Marketing',
    'Delivery', 'Inventory', 'Integration', 'Security', 'Compliance',
    'Branding', 'Data', 'Performance', 'Customization', 'Orders'
  ],
  service: ['Service', 'Support', 'Finance', 'Communication', 'Orders', 'Training'],
  laundry: ['Laundry', 'Delivery', 'Support', 'Finance', 'Communication', 'Orders'],
  delivery: ['Delivery', 'Support', 'Finance', 'Performance', 'Orders']
};

const ALL_CATEGORIES = [
  { value: 'Meal', label: '🍽️ Meal' },
  { value: 'Delivery', label: '🚚 Delivery' },
  { value: 'Laundry', label: '🧺 Laundry' },
  { value: 'Service', label: '🛠️ Service' },
  { value: 'Finance', label: '💰 Finance' },
  { value: 'Support', label: '🎧 Support' },
  { value: 'Visibility', label: '👁️ Visibility' },
  { value: 'Limits', label: '🔒 Limits' },
  { value: 'Analytics', label: '📈 Analytics' },
  { value: 'Marketing', label: '📢 Marketing' },
  { value: 'Inventory', label: '📦 Inventory' },
  { value: 'Communication', label: '💬 Communication' },
  { value: 'Integration', label: '🔌 Integration' },
  { value: 'Security', label: '🔐 Security' },
  { value: 'Compliance', label: '📋 Compliance' },
  { value: 'Training', label: '🎓 Training' },
  { value: 'Branding', label: '🎨 Branding' },
  { value: 'Data', label: '💾 Data' },
  { value: 'Performance', label: '⚡ Performance' },
  { value: 'Customization', label: '⚙️ Customization' },
  { value: 'Orders', label: '🛒 Orders' }
];

const PACKAGE_TEMPLATES = [
  // ── MEAL TEMPLATES ──
  {
    id: 'basic_meal_plan',
    name: 'Basic Meal Plan',
    type: 'meal',
    description: 'Simple meal plan with free delivery and meal discounts',
    benefits: [
      {
        featureCode: 'free_delivery',
        featureName: 'Free Delivery',
        category: 'Delivery',
        limitType: 'boolean',
        description: 'Free delivery on all meal orders',
        value: { enabled: true, conditions: { minOrderValue: 0 }, maxFreeDeliveries: 0, resetPeriod: 'monthly' }
      },
      {
        featureCode: 'meal_discount',
        featureName: 'Meal Discount',
        category: 'Meal',
        limitType: 'rate',
        description: '10% discount on all meals',
        value: { discountPercent: 10, conditions: { minOrderValue: 0 }, maxDiscount: 0, limit: 0, resetPeriod: 'monthly' }
      }
    ]
  },
  {
    id: 'premium_meal_plan',
    name: 'Premium Meal VIP Package',
    type: 'meal',
    description: 'Comprehensive meal plan with free meals, delivery, and priority support',
    benefits: [
      {
        featureCode: 'free_meals',
        featureName: 'Free Meals Included',
        category: 'Meal',
        limitType: 'counter',
        description: '5 free meals per month',
        value: { limit: 5, resetPeriod: 'monthly', maxMealValue: 1000 }
      },
      {
        featureCode: 'free_delivery',
        featureName: 'Free Delivery',
        category: 'Delivery',
        limitType: 'boolean',
        description: 'Unlimited free delivery',
        value: { enabled: true, conditions: { minOrderValue: 0 }, maxFreeDeliveries: 0, resetPeriod: 'monthly' }
      },
      {
        featureCode: 'skip_meals',
        featureName: 'Skip Meals',
        category: 'Meal',
        limitType: 'boolean',
        description: 'Skip up to 2 meals per month without penalty',
        value: { enabled: true, skipsPerMonth: 2 }
      },
      {
        featureCode: 'priority_support',
        featureName: 'Priority Support',
        category: 'Support',
        limitType: 'boolean',
        description: 'Fast response support',
        value: { enabled: true, responseTime: '2 hours', supportChannels: ['chat', 'phone'] }
      }
    ]
  },
  // ── SELLER TEMPLATES ──
  {
    id: 'starter_seller',
    name: 'Starter Seller Package',
    type: 'seller',
    description: 'Essential package for new campus sellers',
    benefits: [
      {
        featureCode: 'max_products',
        featureName: 'Maximum Products Listed',
        category: 'Limits',
        limitType: 'counter',
        description: 'List up to 50 active products',
        value: { limit: 50, resetPeriod: 'monthly' }
      },
      {
        featureCode: 'seller_commission_discount',
        featureName: 'Seller Commission Discount',
        category: 'Finance',
        limitType: 'rate',
        description: '5% commission discount',
        value: { discountPercent: 5, conditions: { minOrderValue: 0 }, maxDiscount: 0, limit: 0, resetPeriod: 'monthly' }
      },
      {
        featureCode: 'priority_support',
        featureName: 'Standard Merchant Support',
        category: 'Support',
        limitType: 'boolean',
        description: 'Email and live chat seller support',
        value: { enabled: true, responseTime: '24 hours', supportChannels: ['email', 'chat'] }
      }
    ]
  },
  {
    id: 'professional_seller',
    name: 'Professional Seller Package',
    type: 'seller',
    description: 'Advanced seller tools with analytics, visibility boosts, and free warehouse transit',
    benefits: [
      {
        featureCode: 'max_products',
        featureName: 'Maximum Products Listed',
        category: 'Limits',
        limitType: 'counter',
        description: 'List up to 200 active products',
        value: { limit: 200, resetPeriod: 'monthly' }
      },
      {
        featureCode: 'seller_commission_discount',
        featureName: 'Seller Commission Discount',
        category: 'Finance',
        limitType: 'rate',
        description: '15% commission discount',
        value: { discountPercent: 15, conditions: { minOrderValue: 0 }, maxDiscount: 0, limit: 0, resetPeriod: 'monthly' }
      },
      {
        featureCode: 'featured_product',
        featureName: 'Featured Product (Hero Placement)',
        category: 'Visibility',
        limitType: 'boolean',
        description: 'Feature product on homepage hero banner and top reels',
        value: { enabled: true }
      },
      {
        featureCode: 'boosted_products',
        featureName: 'Boosted Products',
        category: 'Visibility',
        limitType: 'counter',
        description: 'Boost up to 10 products',
        value: { limit: 10, resetPeriod: 'monthly' }
      },
      {
        featureCode: 'advanced_analytics',
        featureName: 'Advanced Analytics Dashboard',
        category: 'Analytics',
        limitType: 'boolean',
        description: 'Full sales funnel, customer retention, and traffic metrics',
        value: { enabled: true }
      },
      {
        featureCode: 'free_delivery',
        featureName: 'Free Delivery',
        category: 'Delivery',
        limitType: 'boolean',
        description: 'Free delivery on inventory transit',
        value: { enabled: true, conditions: { minOrderValue: 0 }, maxFreeDeliveries: 5, resetPeriod: 'monthly' }
      }
    ]
  },
  // ── LAUNDRY TEMPLATES ──
  {
    id: 'basic_laundry',
    name: 'Basic Laundry Package',
    type: 'laundry',
    description: 'Essential student laundry allowance with discounted deliveries',
    benefits: [
      {
        featureCode: 'free_laundry_kg',
        featureName: 'Free Laundry (Kg)',
        category: 'Laundry',
        limitType: 'counter',
        description: '10kg free laundry per month',
        value: { limit: 10, resetPeriod: 'monthly' }
      },
      {
        featureCode: 'reduced_delivery_fee',
        featureName: 'Reduced Delivery Fee',
        category: 'Delivery',
        limitType: 'rate',
        description: '30% delivery fee discount',
        value: { discountPercent: 30, conditions: { minOrderValue: 0 }, maxDiscount: 0, limit: 0, resetPeriod: 'monthly' }
      }
    ]
  },
  // ── SERVICE TEMPLATES ──
  {
    id: 'home_services',
    name: 'Home Services Package',
    type: 'service',
    description: 'Home cleaning, repairs, and service bookings package',
    benefits: [
      {
        featureCode: 'free_services',
        featureName: 'Free Services',
        category: 'Service',
        limitType: 'counter',
        description: '2 free service bookings per month',
        value: { limit: 2, resetPeriod: 'monthly' }
      },
      {
        featureCode: 'service_discount',
        featureName: 'Service Discount',
        category: 'Service',
        limitType: 'rate',
        description: '20% discount on all service requests',
        value: { discountPercent: 20, conditions: { minOrderValue: 0 }, maxDiscount: 500, limit: 0, resetPeriod: 'monthly' }
      },
      {
        featureCode: 'priority_support',
        featureName: 'Priority Support',
        category: 'Support',
        limitType: 'boolean',
        description: 'Priority booking and customer support',
        value: { enabled: true, responseTime: '4 hours', supportChannels: ['chat', 'phone'] }
      }
    ]
  },
  // ── DELIVERY TEMPLATES ──
  {
    id: 'express_delivery_pass',
    name: 'Express Delivery Pass',
    type: 'delivery',
    description: 'VIP Delivery priority pass for all orders',
    benefits: [
      {
        featureCode: 'free_delivery',
        featureName: 'Free Delivery',
        category: 'Delivery',
        limitType: 'boolean',
        description: 'Unlimited free delivery on all orders',
        value: { enabled: true, conditions: { minOrderValue: 0 }, maxFreeDeliveries: 0, resetPeriod: 'monthly' }
      },
      {
        featureCode: 'express_delivery_slots',
        featureName: 'Express Delivery Priority',
        category: 'Delivery',
        limitType: 'priority',
        description: 'Top dispatch priority queue for urgent orders',
        value: { level: 10, queuePosition: 'vip' }
      },
      {
        featureCode: 'delivery_tracking',
        featureName: 'Advanced Delivery Tracking',
        category: 'Delivery',
        limitType: 'boolean',
        description: 'Live GPS rider tracking with SMS updates',
        value: { enabled: true }
      }
    ]
  }
];

export default function AdminBenefitPackageModal({ pkg, onClose, onSave }) {
  useScrollLock(true);
  const isEditing = !!pkg;

  const [showSimulator, setShowSimulator] = useState(false);
  const [formData, setFormData] = useState({
    name: pkg?.name || '',
    description: pkg?.description || '',
    type: pkg?.type || 'seller',
    benefits: (pkg?.benefits || []).map(benefit => {
      const val = benefit.value || { limit: 1, discountPercent: 0, freeDeliveryCount: 0, bonusMeals: 0, enabled: true };
      const isComplex = Object.keys(val).some(k => !['limit', 'discountPercent', 'freeDeliveryCount', 'bonusMeals', 'enabled'].includes(k));
      return {
        featureCode: benefit.featureCode || benefit.feature?.code || '',
        featureName: benefit.featureName || benefit.feature?.name || '',
        description: benefit.description || benefit.feature?.description || '',
        category: benefit.category || benefit.feature?.category || 'Meal',
        limitType: benefit.limitType || 'counter',
        value: val,
        startDate: benefit.startDate || '',
        endDate: benefit.endDate || '',
        id: benefit.id || Math.random().toString(),
        isJsonMode: isComplex,
        rawJsonStr: JSON.stringify(val, null, 2)
      };
    })
  });

  const [isSaving, setIsSaving] = useState(false);

  const handleApplyTemplate = (templateId) => {
    if (!templateId) return;
    const tmpl = PACKAGE_TEMPLATES.find(t => t.id === templateId);
    if (!tmpl) return;

    if (formData.benefits.length > 0 && !window.confirm(`Applying template "${tmpl.name}" will replace your current benefits list. Continue?`)) {
      return;
    }

    setFormData(prev => ({
      ...prev,
      name: prev.name || tmpl.name,
      description: prev.description || tmpl.description,
      type: tmpl.type,
      benefits: tmpl.benefits.map(b => ({
        ...b,
        id: Math.random().toString(),
        isJsonMode: false,
        rawJsonStr: JSON.stringify(b.value, null, 2)
      }))
    }));
    toast.info(`Loaded template: "${tmpl.name}"`);
  };

  const addBenefit = () => {
    const allowed = TYPE_ALLOWED_CATEGORIES[formData.type] || ['Meal'];
    const defaultCategory = allowed[0] || 'Meal';
    setFormData(prev => ({
      ...prev,
      benefits: [
        ...(prev.benefits || []),
        {
          featureCode: '',
          featureName: '',
          description: '',
          category: defaultCategory,
          limitType: 'counter',
          value: { limit: 1, discountPercent: 0, freeDeliveryCount: 0, bonusMeals: 0, enabled: true },
          id: Math.random().toString(),
          isJsonMode: false,
          rawJsonStr: JSON.stringify({ limit: 1, discountPercent: 0, freeDeliveryCount: 0, bonusMeals: 0, enabled: true }, null, 2)
        }
      ]
    }));
  };

  const handleLimitTypeChange = (id, newType) => {
    setFormData(prev => ({
      ...prev,
      benefits: prev.benefits.map(b => {
        if (b.id !== id) return b;
        let defaultValue = { enabled: true };
        if (newType === 'counter') {
          defaultValue = { limit: 1, resetPeriod: 'monthly' };
        } else if (newType === 'rate') {
          defaultValue = { discountPercent: 10, conditions: { minOrderValue: 0 }, maxDiscount: 0, limit: 0, resetPeriod: 'monthly' };
        } else if (newType === 'boolean') {
          defaultValue = { enabled: true };
        } else if (newType === 'value') {
          defaultValue = { amount: 100, unit: 'KES' };
        } else if (newType === 'quota') {
          defaultValue = { quota: 10, unit: 'Orders', resetPeriod: 'monthly', rollover: false };
        } else if (newType === 'tier') {
          defaultValue = { tier: 'Gold', accessLevel: 2 };
        } else if (newType === 'timebound') {
          defaultValue = { access247: true, timeWindows: [{ start: '08:00', end: '18:00' }], timezone: 'Africa/Nairobi' };
        } else if (newType === 'priority') {
          defaultValue = { level: 8, queuePosition: 'vip' };
        }

        return {
          ...b,
          limitType: newType,
          value: defaultValue,
          rawJsonStr: JSON.stringify(defaultValue, null, 2)
        };
      })
    }));
  };

  const handleFeatureCodeChange = (id, code) => {
    const matched = STANDARD_FEATURES.find(f => f.code === code);
    if (matched) {
      setFormData(prev => ({
        ...prev,
        benefits: prev.benefits.map(b => {
          if (b.id !== id) return b;
          let defaultValue = { enabled: true };
          if (matched.limitType === 'counter') {
            defaultValue = { limit: 1, resetPeriod: 'monthly' };
          } else if (matched.limitType === 'rate') {
            defaultValue = { discountPercent: 10, conditions: { minOrderValue: 0 }, maxDiscount: 0, limit: 0, resetPeriod: 'monthly' };
          } else if (matched.limitType === 'boolean') {
            defaultValue = { enabled: true };
          } else if (matched.limitType === 'value') {
            defaultValue = { amount: 100, unit: 'KES' };
          } else if (matched.limitType === 'quota') {
            defaultValue = { quota: 10, unit: 'Orders', resetPeriod: 'monthly', rollover: false };
          } else if (matched.limitType === 'tier') {
            defaultValue = { tier: 'Gold', accessLevel: 2 };
          } else if (matched.limitType === 'timebound') {
            defaultValue = { access247: true, timeWindows: [{ start: '08:00', end: '18:00' }], timezone: 'Africa/Nairobi' };
          } else if (matched.limitType === 'priority') {
            defaultValue = { level: 8, queuePosition: 'vip' };
          }

          return {
            ...b,
            featureCode: matched.code,
            featureName: matched.name,
            category: matched.category,
            limitType: matched.limitType,
            description: matched.description,
            value: defaultValue,
            rawJsonStr: JSON.stringify(defaultValue, null, 2)
          };
        })
      }));
    } else {
      updateBenefit(id, 'featureCode', code);
    }
  };

  const updateBenefit = (id, field, val) => {
    setFormData(prev => ({
      ...prev,
      benefits: prev.benefits.map(benefit => {
        if (benefit.id !== id) return benefit;

        let updated = { ...benefit };
        if (field.startsWith('value.')) {
          const keyPath = field.split('.').slice(1);
          const newValue = { ...benefit.value };

          let current = newValue;
          for (let i = 0; i < keyPath.length - 1; i++) {
            const k = keyPath[i];
            if (!current[k] || typeof current[k] !== 'object') {
              current[k] = {};
            }
            current[k] = { ...current[k] };
            current = current[k];
          }
          current[keyPath[keyPath.length - 1]] = val;

          updated.value = newValue;
          updated.rawJsonStr = JSON.stringify(newValue, null, 2);
        } else {
          updated[field] = val;
        }
        return updated;
      })
    }));
  };

  const updateRawJson = (id, jsonStr) => {
    setFormData(prev => ({
      ...prev,
      benefits: prev.benefits.map(benefit => {
        if (benefit.id !== id) return benefit;
        let parsedVal = benefit.value;
        try {
          parsedVal = JSON.parse(jsonStr);
        } catch (e) {
          // Ignored while typing
        }
        return {
          ...benefit,
          rawJsonStr: jsonStr,
          value: parsedVal
        };
      })
    }));
  };

  const toggleJsonMode = (id) => {
    setFormData(prev => ({
      ...prev,
      benefits: prev.benefits.map(benefit => {
        if (benefit.id !== id) return benefit;

        if (benefit.isJsonMode) {
          try {
            const parsed = JSON.parse(benefit.rawJsonStr);
            return {
              ...benefit,
              value: parsed,
              isJsonMode: false
            };
          } catch (err) {
            toast.error('Invalid JSON format. Please fix the syntax before switching back.');
            return benefit;
          }
        } else {
          return {
            ...benefit,
            rawJsonStr: JSON.stringify(benefit.value, null, 2),
            isJsonMode: true
          };
        }
      })
    }));
  };

  const removeBenefit = (id) => {
    setFormData(prev => ({
      ...prev,
      benefits: prev.benefits.filter(benefit => benefit.id !== id)
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSaving(true);

    try {
      const cleanBenefits = [];
      for (let i = 0; i < formData.benefits.length; i++) {
        const b = formData.benefits[i];
        let finalValue = b.value;
        if (b.isJsonMode) {
          try {
            finalValue = JSON.parse(b.rawJsonStr);
          } catch (e) {
            toast.error(`Invalid JSON configuration in Benefit #${i + 1}`);
            setIsSaving(false);
            return;
          }
        }
        const feat = STANDARD_FEATURES.find(f => f.code === b.featureCode);
        if (feat && feat.allowedTypes && !feat.allowedTypes.includes(formData.type)) {
          toast.error(`Feature "${feat.name}" is not allowed for package type "${formData.type}"`);
          setIsSaving(false);
          return;
        }

        cleanBenefits.push({
          featureCode: b.featureCode,
          featureName: b.featureName,
          description: b.description,
          category: b.category,
          limitType: b.limitType,
          value: finalValue,
          startDate: b.startDate || null,
          endDate: b.endDate || null
        });
      }

      const payload = {
        name: formData.name,
        description: formData.description,
        type: formData.type,
        benefits: cleanBenefits
      };

      if (isEditing) {
        await subscriptionService.updateBenefitPackage(pkg.id, payload);
        toast.success('Benefit package updated successfully');
      } else {
        await subscriptionService.createBenefitPackage(payload);
        toast.success('Benefit package created successfully');
      }
      onSave();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Operation failed');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-start justify-center sm:pt-20 sm:pb-4 sm:px-4 bg-gray-900 bg-opacity-75 overflow-y-auto">
      <div className="bg-white rounded-none sm:rounded-xl shadow-xl max-w-3xl w-full min-h-screen sm:min-h-0 sm:mb-8 flex flex-col">
        <div className="px-4 sm:px-6 py-4 border-b border-gray-200 flex justify-between items-center sticky top-0 bg-white rounded-none sm:rounded-t-xl z-10">
          <h3 className="text-xl font-bold text-gray-900">{isEditing ? 'Edit Benefit Package' : 'Create Benefit Package'}</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-500">
            <span className="sr-only">Close</span>
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4 sm:space-y-6 overflow-y-auto flex-1 max-h-[calc(100vh-120px)] sm:max-h-[80vh]">
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-gray-700">Package Name</label>
              <input type="text" required value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm p-2 border" />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-gray-700">Description</label>
              <textarea rows={2} value={formData.description} onChange={e => setFormData({ ...formData, description: e.target.value })} className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm p-2 border" />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">Type</label>
              <select value={formData.type} onChange={e => {
                const newType = e.target.value;
                const allowed = TYPE_ALLOWED_CATEGORIES[newType] || [];
                setFormData(prev => ({
                  ...prev,
                  type: newType,
                  benefits: prev.benefits.filter(b => {
                    const isCategoryAllowed = allowed.includes(b.category);
                    const feat = STANDARD_FEATURES.find(f => f.code === b.featureCode);
                    const isFeatureAllowed = !feat || !feat.allowedTypes || feat.allowedTypes.includes(newType);
                    return isCategoryAllowed && isFeatureAllowed;
                  })
                }));
              }} className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm p-2 border">
                <option value="seller">Seller</option>
                <option value="meal">Meal</option>
                <option value="service">Service</option>
                <option value="laundry">Laundry</option>
                <option value="delivery">Delivery</option>
              </select>
            </div>
          </div>

          <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-md font-bold text-gray-900">Features / Benefits</h4>
                <p className="text-sm text-gray-600">Define the features, allowances, and limit policies included in this package.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {/* Preset Template Selector */}
                <select
                  className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 shadow-sm hover:border-gray-400 focus:border-blue-500 focus:outline-none"
                  value=""
                  onChange={e => handleApplyTemplate(e.target.value)}
                >
                  <option value="">⚡ Load Preset Template...</option>
                  <optgroup label={`${formData.type.toUpperCase()} Templates`}>
                    {PACKAGE_TEMPLATES.filter(t => t.type === formData.type).map(t => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.benefits.length} benefits)
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Other Plan Templates">
                    {PACKAGE_TEMPLATES.filter(t => t.type !== formData.type).map(t => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.type})
                      </option>
                    ))}
                  </optgroup>
                </select>

                {/* Simulator Toggle */}
                <button
                  type="button"
                  onClick={() => setShowSimulator(!showSimulator)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold shadow-sm transition-colors ${
                    showSimulator
                      ? 'bg-purple-600 text-white hover:bg-purple-700'
                      : 'bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100'
                  }`}
                >
                  {showSimulator ? '✕ Close Simulator' : '🧪 Test Simulator'}
                </button>

                {/* Add Benefit */}
                <button
                  type="button"
                  onClick={addBenefit}
                  className="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
                >
                  + Add Benefit
                </button>
              </div>
            </div>

            {/* Interactive Benefits Simulation Sandbox */}
            {showSimulator && (
              <div className="border border-purple-200 rounded-xl overflow-hidden shadow-sm">
                <BenefitPreviewSimulator
                  benefits={formData.benefits.map(b => ({
                    ...b,
                    value: b.isJsonMode ? (() => { try { return JSON.parse(b.rawJsonStr); } catch { return b.value; } })() : b.value
                  }))}
                  packageType={formData.type}
                />
              </div>
            )}

            {(formData.benefits || []).length === 0 ? (
              <div className="rounded-lg border border-dashed border-blue-200 bg-white p-4 text-sm text-gray-500">No benefits added yet.</div>
            ) : (
              <div className="space-y-4">
                {formData.benefits.map((benefit, index) => (
                  <div key={benefit.id || index} className="rounded-xl border border-blue-100 bg-white p-4 space-y-3 shadow-sm">
                    <div className="flex items-center justify-between gap-3 border-b pb-2">
                      <p className="font-bold text-gray-800">Benefit #{index + 1}</p>
                      <button type="button" onClick={() => removeBenefit(benefit.id)} className="text-sm font-semibold text-red-600 hover:text-red-700">Remove</button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {/* 1. CATEGORY — First, since it drives everything else */}
                      <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1">Category</label>
                        <select className="rounded-md border border-gray-300 p-2 text-sm w-full" value={benefit.category || 'Meal'} onChange={e => {
                          updateBenefit(benefit.id, 'category', e.target.value);
                          // Reset feature code when category changes to avoid mismatches
                          updateBenefit(benefit.id, 'featureCode', '');
                          updateBenefit(benefit.id, 'featureName', '');
                          updateBenefit(benefit.id, 'description', '');
                        }}>
                          {(() => {
                            const allowed = TYPE_ALLOWED_CATEGORIES[formData.type] || [];
                            return ALL_CATEGORIES
                              .filter(c => allowed.includes(c.value))
                              .map(c => (
                                <option key={c.value} value={c.value}>{c.label}</option>
                              ));
                          })()}
                        </select>
                      </div>

                      {/* 2. FEATURE NAME — Dropdown filtered by category, sets code behind the scenes */}
                      <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1">Feature Name</label>
                        <select
                          className="rounded-md border border-gray-300 p-2 text-sm w-full"
                          value={STANDARD_FEATURES.some(f => f.code === benefit.featureCode) ? benefit.featureCode : 'custom'}
                          onChange={e => {
                            if (e.target.value === 'custom') {
                              updateBenefit(benefit.id, 'featureCode', '');
                              updateBenefit(benefit.id, 'featureName', '');
                              updateBenefit(benefit.id, 'description', '');
                            } else if (e.target.value === '') {
                              // placeholder selected
                            } else {
                              handleFeatureCodeChange(benefit.id, e.target.value);
                            }
                          }}
                        >
                          <option value="">-- Select Feature --</option>
                          {STANDARD_FEATURES
                            .filter(f => f.category === benefit.category && (!f.allowedTypes || f.allowedTypes.includes(formData.type)))
                            .map(f => (
                              <option key={f.code} value={f.code}>{f.name}</option>
                            ))}
                          <option value="custom">✏️ Custom Feature</option>
                        </select>
                        {(!STANDARD_FEATURES.some(f => f.code === benefit.featureCode) || benefit.featureCode === '') && (
                          <div className="mt-2 space-y-2">
                            <input
                              className="rounded-md border border-gray-300 p-2 text-sm w-full"
                              placeholder="Custom feature name (e.g., Special Reward)"
                              value={benefit.featureName || ''}
                              onChange={e => updateBenefit(benefit.id, 'featureName', e.target.value)}
                            />
                            <input
                              className="rounded-md border border-gray-300 p-2 text-sm w-full text-gray-500"
                              placeholder="Feature code (e.g., special_reward)"
                              value={benefit.featureCode || ''}
                              onChange={e => updateBenefit(benefit.id, 'featureCode', e.target.value)}
                            />
                          </div>
                        )}
                      </div>

                      {/* 3. LIMIT TYPE — Auto-set and locked for standard features */}
                      <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1">
                          Limit Type
                          {STANDARD_FEATURES.some(f => f.code === benefit.featureCode) && (
                            <span className="ml-2 text-xs text-green-600 font-normal">🔒 Auto-set</span>
                          )}
                        </label>
                        <select
                          className={`rounded-md border p-2 text-sm w-full ${STANDARD_FEATURES.some(f => f.code === benefit.featureCode) ? 'border-gray-200 bg-gray-100 text-gray-500 cursor-not-allowed' : 'border-gray-300'}`}
                          value={benefit.limitType || 'counter'}
                          disabled={STANDARD_FEATURES.some(f => f.code === benefit.featureCode)}
                          onChange={e => handleLimitTypeChange(benefit.id, e.target.value)}
                        >
                          <option value="counter">Counter (Numerical counts / uses)</option>
                          <option value="rate">Rate (Percentage discount / waiver)</option>
                          <option value="boolean">Boolean (Yes/No toggle)</option>
                          <option value="value">Value (Specific Amount / Cash / Points)</option>
                          <option value="quota">Quota (Allowance with period & rollover)</option>
                          <option value="tier">Tier (Badge / Access Level)</option>
                          <option value="timebound">Timebound (Specific delivery/time windows)</option>
                          <option value="priority">Priority (VIP queue & dispatch rank)</option>
                        </select>
                      </div>

                      {/* 4. SHORT DESCRIPTION — Locked for standard features */}
                      <div className="md:col-span-2">
                        <label className="block text-xs font-semibold text-gray-600 mb-1">
                          Short Description
                          {STANDARD_FEATURES.some(f => f.code === benefit.featureCode) && (
                            <span className="ml-2 text-xs text-green-600 font-normal">🔒 Auto-set</span>
                          )}
                        </label>
                        <input
                          className={`rounded-md border p-2 text-sm w-full ${STANDARD_FEATURES.some(f => f.code === benefit.featureCode) ? 'border-gray-200 bg-gray-100 text-gray-500 cursor-not-allowed' : 'border-gray-300'}`}
                          placeholder="Short description of the benefit"
                          value={benefit.description || ''}
                          disabled={STANDARD_FEATURES.some(f => f.code === benefit.featureCode)}
                          onChange={e => updateBenefit(benefit.id, 'description', e.target.value)}
                        />
                      </div>

                      {/* Configurable Benefit Section */}
                      <div className="md:col-span-2 border-t pt-3 mt-2">
                        <div className="mb-2">
                          <label className="text-xs font-bold uppercase tracking-wider text-gray-500">Value Configuration</label>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 bg-gray-50 p-3 rounded-t-lg border border-b-0">

                          {/* Limit Type: Boolean (True/False toggle) */}
                          {benefit.limitType === 'boolean' && (
                            <>
                              <div className="flex items-center space-x-2 py-2 col-span-full">
                                <input
                                  type="checkbox"
                                  id={`enabled-${benefit.id}`}
                                  checked={benefit.value?.enabled ?? true}
                                  onChange={e => updateBenefit(benefit.id, 'value.enabled', e.target.checked)}
                                  className="rounded text-blue-600 focus:ring-blue-500"
                                />
                                <label htmlFor={`enabled-${benefit.id}`} className="text-sm font-semibold text-gray-700">
                                  {benefit.featureCode === 'free_delivery' ? 'Free Delivery Enabled' :
                                    benefit.featureCode === 'skip_meals' ? 'Allow Meal Skipping' :
                                      benefit.featureCode === 'priority_support' ? 'Priority Support Enabled' :
                                        'Feature Enabled'}
                                </label>
                              </div>

                              {/* Delivery-specific: Free Delivery conditions */}
                              {benefit.category === 'Delivery' && (
                                <>
                                  <div>
                                    <label className="block text-xs font-medium text-gray-600">Min Order Value (KES)</label>
                                    <input
                                      type="number"
                                      min="0"
                                      placeholder="0 = no minimum"
                                      value={benefit.value?.conditions?.minOrderValue ?? ''}
                                      onChange={e => updateBenefit(benefit.id, 'value.conditions.minOrderValue', parseInt(e.target.value || '0', 10))}
                                      className="mt-1 block w-full rounded-md border-gray-300 sm:text-xs p-1.5 border"
                                    />
                                    <p className="text-[10px] text-gray-400 mt-0.5">Minimum order amount to qualify for free delivery</p>
                                  </div>
                                  <div>
                                    <label className="block text-xs font-medium text-gray-600">Max Free Deliveries / Period</label>
                                    <input
                                      type="number"
                                      min="0"
                                      placeholder="0 = unlimited"
                                      value={benefit.value?.maxFreeDeliveries ?? ''}
                                      onChange={e => updateBenefit(benefit.id, 'value.maxFreeDeliveries', parseInt(e.target.value || '0', 10))}
                                      className="mt-1 block w-full rounded-md border-gray-300 sm:text-xs p-1.5 border"
                                    />
                                    <p className="text-[10px] text-gray-400 mt-0.5">0 or empty = unlimited free deliveries</p>
                                  </div>
                                  <div>
                                    <label className="block text-xs font-medium text-gray-600">Reset Period</label>
                                    <select
                                      value={benefit.value?.resetPeriod || 'monthly'}
                                      onChange={e => updateBenefit(benefit.id, 'value.resetPeriod', e.target.value)}
                                      className="mt-1 block w-full rounded-md border-gray-300 sm:text-xs p-1.5 border"
                                    >
                                      <option value="daily">Daily</option>
                                      <option value="weekly">Weekly</option>
                                      <option value="monthly">Monthly</option>
                                    </select>
                                    <p className="text-[10px] text-gray-400 mt-0.5">How often the free delivery count resets</p>
                                  </div>
                                </>
                              )}

                              {/* Support-specific fields */}
                              {benefit.category === 'Support' && (
                                <>
                                  <div>
                                    <label className="block text-xs font-medium text-gray-600">Response Time</label>
                                    <input
                                      type="text"
                                      placeholder="e.g. 2 hours"
                                      value={benefit.value?.responseTime ?? ''}
                                      onChange={e => updateBenefit(benefit.id, 'value.responseTime', e.target.value)}
                                      className="mt-1 block w-full rounded-md border-gray-300 sm:text-xs p-1.5 border"
                                    />
                                  </div>
                                  <div className="sm:col-span-2">
                                    <label className="block text-xs font-medium text-gray-600">Support Channels</label>
                                    <input
                                      type="text"
                                      placeholder="e.g. chat, phone"
                                      value={Array.isArray(benefit.value?.supportChannels) ? benefit.value.supportChannels.join(', ') : (benefit.value?.supportChannels ?? '')}
                                      onChange={e => updateBenefit(benefit.id, 'value.supportChannels', e.target.value.split(',').map(s => s.trim()))}
                                      className="mt-1 block w-full rounded-md border-gray-300 sm:text-xs p-1.5 border"
                                    />
                                  </div>
                                </>
                              )}

                              {/* Meal skip-specific fields */}
                              {benefit.category === 'Meal' && benefit.featureCode?.includes('skip') && (
                                <div>
                                  <label className="block text-xs font-medium text-gray-600">Allowed Skips / Month</label>
                                  <input
                                    type="number"
                                    min="0"
                                    placeholder="e.g. 2"
                                    value={benefit.value?.skipsPerMonth ?? ''}
                                    onChange={e => updateBenefit(benefit.id, 'value.skipsPerMonth', parseInt(e.target.value || '0', 10))}
                                    className="mt-1 block w-full rounded-md border-gray-300 sm:text-xs p-1.5 border"
                                  />
                                </div>
                              )}
                            </>
                          )}

                          {/* Limit Type: Rate (Percentage waivers, discounts, conditions) */}
                          {benefit.limitType === 'rate' && (() => {
                            const matched = getMatchedFeature(benefit.featureCode);
                            const rateLabel = matched?.rateLabel || 'Discount % (Waiver)';
                            const ratePlaceholder = matched?.ratePlaceholder || 'e.g. 10';
                            return (
                              <>
                                <div>
                                  <label className="block text-xs font-medium text-gray-600">{rateLabel}</label>
                                  <input
                                    type="number"
                                    min="0"
                                    max="100"
                                    placeholder={ratePlaceholder}
                                    value={benefit.value?.discountPercent ?? ''}
                                    onChange={e => updateBenefit(benefit.id, 'value.discountPercent', parseInt(e.target.value || '0', 10))}
                                    className="mt-1 block w-full rounded-md border-gray-300 sm:text-xs p-1.5 border"
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs font-medium text-gray-600">Min Order Value (KES)</label>
                                  <input
                                    type="number"
                                    min="0"
                                    placeholder="e.g. 500"
                                    value={benefit.value?.conditions?.minOrderValue ?? ''}
                                    onChange={e => updateBenefit(benefit.id, 'value.conditions.minOrderValue', parseInt(e.target.value || '0', 10))}
                                    className="mt-1 block w-full rounded-md border-gray-300 sm:text-xs p-1.5 border"
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs font-medium text-gray-600">Max Discount Limit (KES)</label>
                                  <input
                                    type="number"
                                    min="0"
                                    placeholder="e.g. 150"
                                    value={benefit.value?.maxDiscount ?? ''}
                                    onChange={e => updateBenefit(benefit.id, 'value.maxDiscount', parseInt(e.target.value || '0', 10))}
                                    className="mt-1 block w-full rounded-md border-gray-300 sm:text-xs p-1.5 border"
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs font-medium text-gray-600">Max Usage Limit</label>
                                  <input
                                    type="number"
                                    min="0"
                                    placeholder="0 = unlimited"
                                    value={benefit.value?.limit ?? ''}
                                    onChange={e => updateBenefit(benefit.id, 'value.limit', parseInt(e.target.value || '0', 10))}
                                    className="mt-1 block w-full rounded-md border-gray-300 sm:text-xs p-1.5 border"
                                  />
                                  <p className="text-[10px] text-gray-400 mt-0.5">0 or empty = unlimited usage</p>
                                </div>
                                <div>
                                  <label className="block text-xs font-medium text-gray-600">Reset Period</label>
                                  <select
                                    value={benefit.value?.resetPeriod || 'monthly'}
                                    onChange={e => updateBenefit(benefit.id, 'value.resetPeriod', e.target.value)}
                                    className="mt-1 block w-full rounded-md border-gray-300 sm:text-xs p-1.5 border"
                                  >
                                    <option value="daily">Daily</option>
                                    <option value="weekly">Weekly</option>
                                    <option value="monthly">Monthly</option>
                                  </select>
                                  <p className="text-[10px] text-gray-400 mt-0.5">How often the usage count resets</p>
                                </div>
                              </>
                            );
                          })()}

                          {/* Limit Type: Counter (Numerical counts, usage limits, resets) */}
                          {benefit.limitType === 'counter' && (() => {
                            const matched = getMatchedFeature(benefit.featureCode);
                            const counterLabel = matched?.counterLabel || `Number of ${benefit.featureName || 'Uses'}`;
                            const counterPlaceholder = matched?.counterPlaceholder || 'e.g. 4';
                            return (
                              <>
                                <div>
                                  <label className="block text-xs font-medium text-gray-600">{counterLabel}</label>
                                  <input
                                    type="number"
                                    min="0"
                                    placeholder={counterPlaceholder}
                                    value={benefit.value?.limit ?? ''}
                                    onChange={e => updateBenefit(benefit.id, 'value.limit', parseInt(e.target.value || '0', 10))}
                                    className="mt-1 block w-full rounded-md border-gray-300 sm:text-xs p-1.5 border"
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs font-medium text-gray-600">Reset Period</label>
                                  <select
                                    value={benefit.value?.resetPeriod || 'monthly'}
                                    onChange={e => updateBenefit(benefit.id, 'value.resetPeriod', e.target.value)}
                                    className="mt-1 block w-full rounded-md border-gray-300 sm:text-xs p-1.5 border"
                                  >
                                    <option value="weekly">Weekly</option>
                                    <option value="monthly">Monthly</option>
                                    <option value="daily">Daily</option>
                                  </select>
                                </div>

                                {benefit.category === 'Meal' && (
                                  <div>
                                    <label className="block text-xs font-medium text-gray-600">Max Value per Meal (KES)</label>
                                    <input
                                      type="number"
                                      min="0"
                                      placeholder="e.g. 1000"
                                      value={benefit.value?.maxMealValue ?? ''}
                                      onChange={e => updateBenefit(benefit.id, 'value.maxMealValue', parseInt(e.target.value || '0', 10))}
                                      className="mt-1 block w-full rounded-md border-gray-300 sm:text-xs p-1.5 border"
                                    />
                                  </div>
                                )}
                              </>
                            );
                          })()}

                          {/* Limit Type: Value (Specific amounts, cash, points) */}
                          {benefit.limitType === 'value' && (
                            <>
                              <div>
                                <label className="block text-xs font-medium text-gray-600">Amount</label>
                                <input
                                  type="number"
                                  min="0"
                                  placeholder="e.g. 500"
                                  value={benefit.value?.amount ?? ''}
                                  onChange={e => updateBenefit(benefit.id, 'value.amount', parseInt(e.target.value || '0', 10))}
                                  className="mt-1 block w-full rounded-md border-gray-300 sm:text-xs p-1.5 border"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-medium text-gray-600">Unit / Currency</label>
                                <select
                                  value={benefit.value?.unit || 'KES'}
                                  onChange={e => updateBenefit(benefit.id, 'value.unit', e.target.value)}
                                  className="mt-1 block w-full rounded-md border-gray-300 sm:text-xs p-1.5 border"
                                >
                                  <option value="KES">KES (Cash/Wallet)</option>
                                  <option value="Points">Loyalty Points</option>
                                  <option value="Tokens">Tokens</option>
                                  <option value="Credits">Credits</option>
                                  <option value="USD">USD</option>
                                </select>
                              </div>
                            </>
                          )}

                          {/* Limit Type: Quota (Allowance with period & rollover) */}
                          {benefit.limitType === 'quota' && (
                            <>
                              <div>
                                <label className="block text-xs font-medium text-gray-600">Quota Allowance</label>
                                <input
                                  type="number"
                                  min="1"
                                  placeholder="e.g. 10"
                                  value={benefit.value?.quota ?? ''}
                                  onChange={e => updateBenefit(benefit.id, 'value.quota', parseInt(e.target.value || '1', 10))}
                                  className="mt-1 block w-full rounded-md border-gray-300 sm:text-xs p-1.5 border"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-medium text-gray-600">Unit / Metric</label>
                                <input
                                  type="text"
                                  placeholder="e.g. Orders, Deliveries, SMS, API calls"
                                  value={benefit.value?.unit || 'Orders'}
                                  onChange={e => updateBenefit(benefit.id, 'value.unit', e.target.value)}
                                  className="mt-1 block w-full rounded-md border-gray-300 sm:text-xs p-1.5 border"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-medium text-gray-600">Reset Period</label>
                                <select
                                  value={benefit.value?.resetPeriod || 'monthly'}
                                  onChange={e => updateBenefit(benefit.id, 'value.resetPeriod', e.target.value)}
                                  className="mt-1 block w-full rounded-md border-gray-300 sm:text-xs p-1.5 border"
                                >
                                  <option value="hourly">Hourly</option>
                                  <option value="daily">Daily</option>
                                  <option value="weekly">Weekly</option>
                                  <option value="monthly">Monthly</option>
                                  <option value="yearly">Yearly</option>
                                </select>
                              </div>
                              <div className="flex items-center space-x-2 py-2 col-span-full">
                                <input
                                  type="checkbox"
                                  id={`rollover-${benefit.id}`}
                                  checked={benefit.value?.rollover ?? false}
                                  onChange={e => updateBenefit(benefit.id, 'value.rollover', e.target.checked)}
                                  className="rounded text-blue-600 focus:ring-blue-500"
                                />
                                <label htmlFor={`rollover-${benefit.id}`} className="text-xs font-medium text-gray-700">
                                  Allow unused quota to rollover to the next period
                                </label>
                              </div>
                            </>
                          )}

                          {/* Limit Type: Tier (Badge / Access Level) */}
                          {benefit.limitType === 'tier' && (
                            <>
                              <div>
                                <label className="block text-xs font-medium text-gray-600">Tier Level</label>
                                <select
                                  value={benefit.value?.tier || 'Gold'}
                                  onChange={e => updateBenefit(benefit.id, 'value.tier', e.target.value)}
                                  className="mt-1 block w-full rounded-md border-gray-300 sm:text-xs p-1.5 border"
                                >
                                  <option value="Basic">Basic</option>
                                  <option value="Bronze">Bronze</option>
                                  <option value="Silver">Silver</option>
                                  <option value="Gold">Gold</option>
                                  <option value="Platinum">Platinum</option>
                                  <option value="Diamond">Diamond</option>
                                  <option value="Custom">Custom</option>
                                </select>
                              </div>
                              <div>
                                <label className="block text-xs font-medium text-gray-600">Access Level (1-5)</label>
                                <input
                                  type="number"
                                  min="1"
                                  max="5"
                                  placeholder="e.g. 2"
                                  value={benefit.value?.accessLevel ?? 1}
                                  onChange={e => updateBenefit(benefit.id, 'value.accessLevel', parseInt(e.target.value || '1', 10))}
                                  className="mt-1 block w-full rounded-md border-gray-300 sm:text-xs p-1.5 border"
                                />
                                <p className="text-[10px] text-gray-400 mt-0.5">Rank access tier from 1 (entry) to 5 (highest)</p>
                              </div>
                            </>
                          )}

                          {/* Limit Type: Timebound (Scheduled windows & availability) */}
                          {benefit.limitType === 'timebound' && (
                            <>
                              <div className="flex items-center space-x-2 py-2 col-span-full">
                                <input
                                  type="checkbox"
                                  id={`access247-${benefit.id}`}
                                  checked={benefit.value?.access247 ?? false}
                                  onChange={e => updateBenefit(benefit.id, 'value.access247', e.target.checked)}
                                  className="rounded text-blue-600 focus:ring-blue-500"
                                />
                                <label htmlFor={`access247-${benefit.id}`} className="text-xs font-medium text-gray-700">
                                  24/7 Access (No time restrictions)
                                </label>
                              </div>

                              {!benefit.value?.access247 && (
                                <>
                                  <div>
                                    <label className="block text-xs font-medium text-gray-600">Start Time (HH:MM)</label>
                                    <input
                                      type="text"
                                      placeholder="08:00"
                                      value={benefit.value?.timeWindows?.[0]?.start || '08:00'}
                                      onChange={e => {
                                        const currentWindows = benefit.value?.timeWindows || [{ start: '08:00', end: '18:00' }];
                                        const updatedWindows = [{ ...currentWindows[0], start: e.target.value }];
                                        updateBenefit(benefit.id, 'value.timeWindows', updatedWindows);
                                      }}
                                      className="mt-1 block w-full rounded-md border-gray-300 sm:text-xs p-1.5 border"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-xs font-medium text-gray-600">End Time (HH:MM)</label>
                                    <input
                                      type="text"
                                      placeholder="18:00"
                                      value={benefit.value?.timeWindows?.[0]?.end || '18:00'}
                                      onChange={e => {
                                        const currentWindows = benefit.value?.timeWindows || [{ start: '08:00', end: '18:00' }];
                                        const updatedWindows = [{ ...currentWindows[0], end: e.target.value }];
                                        updateBenefit(benefit.id, 'value.timeWindows', updatedWindows);
                                      }}
                                      className="mt-1 block w-full rounded-md border-gray-300 sm:text-xs p-1.5 border"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-xs font-medium text-gray-600">Timezone</label>
                                    <select
                                      value={benefit.value?.timezone || 'Africa/Nairobi'}
                                      onChange={e => updateBenefit(benefit.id, 'value.timezone', e.target.value)}
                                      className="mt-1 block w-full rounded-md border-gray-300 sm:text-xs p-1.5 border"
                                    >
                                      <option value="Africa/Nairobi">Africa/Nairobi (EAT, UTC+3)</option>
                                      <option value="UTC">UTC</option>
                                    </select>
                                  </div>
                                </>
                              )}
                            </>
                          )}

                          {/* Limit Type: Priority (Queue position & priority level) */}
                          {benefit.limitType === 'priority' && (
                            <>
                              <div>
                                <label className="block text-xs font-medium text-gray-600">Priority Level (1-10)</label>
                                <input
                                  type="number"
                                  min="1"
                                  max="10"
                                  placeholder="e.g. 8"
                                  value={benefit.value?.level ?? benefit.value?.priorityLevel ?? 8}
                                  onChange={e => updateBenefit(benefit.id, 'value.level', parseInt(e.target.value || '1', 10))}
                                  className="mt-1 block w-full rounded-md border-gray-300 sm:text-xs p-1.5 border"
                                />
                                <p className="text-[10px] text-gray-400 mt-0.5">1 (lowest) to 10 (highest VIP priority)</p>
                              </div>
                              <div>
                                <label className="block text-xs font-medium text-gray-600">Queue Position</label>
                                <select
                                  value={benefit.value?.queuePosition || 'vip'}
                                  onChange={e => updateBenefit(benefit.id, 'value.queuePosition', e.target.value)}
                                  className="mt-1 block w-full rounded-md border-gray-300 sm:text-xs p-1.5 border"
                                >
                                  <option value="vip">VIP Queue (Front of queue)</option>
                                  <option value="front">Express Front Line</option>
                                  <option value="priority">Priority Queue</option>
                                  <option value="standard">Standard Queue</option>
                                </select>
                              </div>
                            </>
                          )}
                        </div>

                        {/* Dynamic live summary at the bottom */}
                        <div className="bg-blue-50/50 border border-t-0 rounded-b-lg p-3">
                          <p className="text-[13px] text-blue-900 leading-relaxed flex items-center gap-2">
                            <span>💡</span>
                            <strong>Summary:</strong>
                            <span>{generateDynamicSummary(benefit, formData.type)}</span>
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-4 flex justify-end space-x-3 border-t border-gray-200">
            <button type="button" onClick={onClose} className="bg-white py-2 px-4 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none">
              Cancel
            </button>
            <button type="submit" disabled={isSaving} className="inline-flex justify-center py-2 px-4 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none disabled:opacity-50">
              {isSaving ? 'Saving...' : 'Save Package'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
