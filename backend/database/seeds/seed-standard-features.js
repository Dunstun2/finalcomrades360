'use strict';

const { sequelize } = require('../database');
const { Feature } = require('../models.registry');

const STANDARD_FEATURES = [
  // MEAL
  {
    code: 'free_meals',
    name: 'Free Meals Included',
    category: 'Meal',
    description: 'Set number of completely free meals per period',
    allowedTypes: ['meal']
  },
  {
    code: 'meal_discount',
    name: 'Meal Discount',
    category: 'Meal',
    description: 'Percentage discount on scheduled meal orders',
    allowedTypes: ['meal']
  },
  {
    code: 'skip_meals',
    name: 'Skip Meals',
    category: 'Meal',
    description: 'Allow skipping scheduled deliveries without being charged',
    allowedTypes: ['meal']
  },
  {
    code: 'meal_slots_included',
    name: 'Meal Slots Included',
    category: 'Meal',
    description: 'Number of meal schedule slots included in the plan',
    allowedTypes: ['meal']
  },
  {
    code: 'dietary_customization',
    name: 'Dietary Customization',
    category: 'Meal',
    description: 'Custom dietary and ingredient preparation preferences',
    allowedTypes: ['meal']
  },
  {
    code: 'bonus_weekend_meal',
    name: 'Bonus Weekend Meal',
    category: 'Meal',
    description: 'Complimentary special dish on weekends',
    allowedTypes: ['meal']
  },

  // DELIVERY
  {
    code: 'free_delivery',
    name: 'Free Delivery',
    category: 'Delivery',
    description: 'Free delivery on orders / inventory transit',
    allowedTypes: ['meal', 'laundry', 'delivery', 'seller']
  },
  {
    code: 'reduced_delivery_fee',
    name: 'Reduced Delivery Fee',
    category: 'Delivery',
    description: 'Percentage discount on delivery fees',
    allowedTypes: ['meal', 'laundry', 'delivery']
  },
  {
    code: 'delivery_tracking',
    name: 'Advanced Delivery Tracking',
    category: 'Delivery',
    description: 'Live real-time rider tracking with SMS status updates',
    allowedTypes: ['seller', 'meal', 'delivery']
  },
  {
    code: 'express_delivery_slots',
    name: 'Express Delivery Priority',
    category: 'Delivery',
    description: 'Priority delivery queue and expedited transit times',
    allowedTypes: ['meal', 'delivery']
  },
  {
    code: 'scheduled_delivery_window',
    name: 'Scheduled Delivery Window',
    category: 'Delivery',
    description: 'Custom specific delivery hour windows',
    allowedTypes: ['meal', 'delivery']
  },

  // LAUNDRY
  {
    code: 'free_laundry_kg',
    name: 'Free Laundry (Kg)',
    category: 'Laundry',
    description: 'Free laundry allowance in kilograms per period',
    allowedTypes: ['laundry']
  },
  {
    code: 'laundry_discount',
    name: 'Laundry Discount',
    category: 'Laundry',
    description: 'Percentage discount on laundry services',
    allowedTypes: ['laundry']
  },
  {
    code: 'express_laundry',
    name: 'Express Laundry Turnaround',
    category: 'Laundry',
    description: 'Same-day or next-day expedited laundry turnaround',
    allowedTypes: ['laundry']
  },
  {
    code: 'premium_fabric_care',
    name: 'Premium Fabric Care',
    category: 'Laundry',
    description: 'Delicate wash, fabric softener, and premium detergent included',
    allowedTypes: ['laundry']
  },

  // SERVICE
  {
    code: 'free_services',
    name: 'Free Services',
    category: 'Service',
    description: 'Set number of complimentary service bookings per period',
    allowedTypes: ['service']
  },
  {
    code: 'service_discount',
    name: 'Service Discount',
    category: 'Service',
    description: 'Percentage discount on service bookings',
    allowedTypes: ['service']
  },
  {
    code: 'priority_booking',
    name: 'Priority Service Booking',
    category: 'Service',
    description: 'VIP queue priority for booking top-rated service providers',
    allowedTypes: ['service']
  },
  {
    code: 'dedicated_provider',
    name: 'Dedicated Service Provider',
    category: 'Service',
    description: 'Assign repeat preferred service professionals',
    allowedTypes: ['service']
  },

  // VISIBILITY
  {
    code: 'featured_product',
    name: 'Featured Product (Hero Placement)',
    category: 'Visibility',
    description: 'Feature product on homepage hero banner and top reels',
    allowedTypes: ['seller']
  },
  {
    code: 'boosted_products',
    name: 'Boosted Products',
    category: 'Visibility',
    description: 'Number of products boosted to top search positions',
    allowedTypes: ['seller']
  },
  {
    code: 'sponsored_badge',
    name: 'Verified Sponsored Badge',
    category: 'Visibility',
    description: 'Gold/Verified vendor badge displayed on product cards',
    allowedTypes: ['seller']
  },
  {
    code: 'category_highlight',
    name: 'Category Top Placement',
    category: 'Visibility',
    description: 'Pinned placement at top of marketplace category pages',
    allowedTypes: ['seller']
  },

  // LIMITS
  {
    code: 'max_products',
    name: 'Maximum Products Limit',
    category: 'Limits',
    description: 'Maximum active products allowed in catalog',
    allowedTypes: ['seller']
  },
  {
    code: 'max_categories',
    name: 'Maximum Categories Limit',
    category: 'Limits',
    description: 'Maximum product categories vendor can sell in',
    allowedTypes: ['seller']
  },
  {
    code: 'inventory_management',
    name: 'Advanced Inventory Management',
    category: 'Limits',
    description: 'Automated stock management and multi-location tracking',
    allowedTypes: ['seller']
  },
  {
    code: 'daily_order_cap',
    name: 'Daily Orders Capacity',
    category: 'Limits',
    description: 'Maximum daily volume of processed orders allowed',
    allowedTypes: ['seller', 'service']
  },

  // ANALYTICS
  {
    code: 'advanced_analytics',
    name: 'Advanced Analytics Dashboard',
    category: 'Analytics',
    description: 'In-depth sales, customer demographics, and profit tracking',
    allowedTypes: ['seller']
  },
  {
    code: 'realtime_analytics',
    name: 'Real-time Analytics',
    category: 'Analytics',
    description: 'Live order velocity and real-time visitor tracking',
    allowedTypes: ['seller']
  },
  {
    code: 'export_reports',
    name: 'Export Reports',
    category: 'Analytics',
    description: 'Export financial and sales data to PDF and Excel formats',
    allowedTypes: ['seller']
  },
  {
    code: 'analytics_tier',
    name: 'Analytics Data Tier',
    category: 'Analytics',
    description: 'Tiered analytical depth and historical data access',
    allowedTypes: ['seller']
  },

  // MARKETING
  {
    code: 'marketing_items_limit',
    name: 'Marketing Items Limit',
    category: 'Marketing',
    description: 'Number of products enrolled in platform campaigns for free',
    allowedTypes: ['seller']
  },
  {
    code: 'free_delivery_promotions',
    name: 'Free Delivery Promotions',
    category: 'Marketing',
    description: 'Seller-funded free delivery promo campaigns',
    allowedTypes: ['seller']
  },
  {
    code: 'homepage_banner_slot',
    name: 'Homepage Banner Slot',
    category: 'Marketing',
    description: 'Rotational promotional banner slot on marketplace homepage',
    allowedTypes: ['seller']
  },

  // FINANCE
  {
    code: 'seller_commission_discount',
    name: 'Seller Commission Discount',
    category: 'Finance',
    description: 'Percentage waiver on marketplace sales commission',
    allowedTypes: ['seller']
  },
  {
    code: 'custom_finance_discount',
    name: 'Custom Finance Discount',
    category: 'Finance',
    description: 'Custom percentage discount across transactions',
    allowedTypes: ['seller', 'service', 'laundry', 'meal', 'delivery']
  },
  {
    code: 'cashback_orders',
    name: 'Cashback on Orders',
    category: 'Finance',
    description: 'Percentage cashback credited to user wallet on every purchase',
    allowedTypes: ['meal', 'service', 'laundry', 'delivery']
  },
  {
    code: 'double_points',
    name: 'Double Loyalty Points',
    category: 'Finance',
    description: '2x loyalty rewards points earned on platform orders',
    allowedTypes: ['meal', 'service', 'laundry', 'delivery']
  },
  {
    code: 'express_payout',
    name: 'Express Payout Processing',
    category: 'Finance',
    description: 'Instant or same-day wallet withdrawal processing',
    allowedTypes: ['seller', 'service', 'laundry']
  },
  {
    code: 'wallet_credit_grant',
    name: 'Monthly Wallet Credit',
    category: 'Finance',
    description: 'Fixed monthly platform wallet grant in KES',
    allowedTypes: ['meal', 'seller', 'service', 'laundry', 'delivery']
  },
  {
    code: 'invoice_generation',
    name: 'Invoice Generation',
    category: 'Finance',
    description: 'Automated professional PDF tax invoicing',
    allowedTypes: ['seller']
  },
  {
    code: 'monthly_statements',
    name: 'Monthly Statements',
    category: 'Finance',
    description: 'Automated monthly financial statements and reconciliation',
    allowedTypes: ['seller']
  },
  {
    code: 'tax_reports',
    name: 'Tax Reports',
    category: 'Finance',
    description: 'KRA and local tax filing preparation export reports',
    allowedTypes: ['seller', 'service', 'laundry']
  },

  // SUPPORT
  {
    code: 'priority_support',
    name: 'Priority Support',
    category: 'Support',
    description: 'Direct phone & VIP WhatsApp support channel with SLA guarantee',
    allowedTypes: ['seller', 'meal', 'service', 'laundry', 'delivery']
  },
  {
    code: 'dedicated_account_manager',
    name: 'Dedicated Account Manager',
    category: 'Support',
    description: 'Personal store growth and support specialist',
    allowedTypes: ['seller', 'service']
  },
  {
    code: 'support_hours',
    name: '24/7 Extended Support',
    category: 'Support',
    description: 'Round-the-clock weekend and after-hours support',
    allowedTypes: ['seller', 'service', 'delivery']
  },

  // INVENTORY
  {
    code: 'stock_alerts',
    name: 'Automated Stock Alerts',
    category: 'Inventory',
    description: 'Instant SMS & email alerts for depleted inventory levels',
    allowedTypes: ['seller']
  },
  {
    code: 'warehouse_tracking',
    name: 'Warehouse Stock Tracking',
    category: 'Inventory',
    description: 'Multi-hub stock movements and fulfillment center tracking',
    allowedTypes: ['seller']
  },
  {
    code: 'inventory_storage_quota',
    name: 'Warehouse Storage Allowance',
    category: 'Inventory',
    description: 'Storage quota in central warehouse / station lockers',
    allowedTypes: ['seller']
  },

  // COMMUNICATION
  {
    code: 'sms_campaign_credits',
    name: 'SMS Marketing Credits',
    category: 'Communication',
    description: 'Monthly quota of promotional SMS to customer base',
    allowedTypes: ['seller', 'service']
  },
  {
    code: 'email_marketing_quota',
    name: 'Email Newsletter Allowance',
    category: 'Communication',
    description: 'Broadcast email promotional campaigns quota',
    allowedTypes: ['seller', 'service']
  },
  {
    code: 'whatsapp_notifications',
    name: 'WhatsApp Order Notifications',
    category: 'Communication',
    description: 'Direct customer WhatsApp status updates & dispatch alerts',
    allowedTypes: ['seller', 'meal', 'service']
  },

  // INTEGRATION
  {
    code: 'api_access_quota',
    name: 'Developer API Rate Quota',
    category: 'Integration',
    description: 'Monthly API requests quota for external ERP / inventory tools',
    allowedTypes: ['seller']
  },
  {
    code: 'webhooks',
    name: 'Real-time Webhook Events',
    category: 'Integration',
    description: 'Configurable webhook endpoints for order & status events',
    allowedTypes: ['seller']
  },

  // SECURITY
  {
    code: 'fraud_protection',
    name: 'Advanced Fraud Protection',
    category: 'Security',
    description: 'Real-time order verification & fake delivery dispute shielding',
    allowedTypes: ['seller']
  },
  {
    code: 'two_factor_auth',
    name: '2FA & IP Whitelisting',
    category: 'Security',
    description: 'Enhanced account security and restricted IP access controls',
    allowedTypes: ['seller', 'service', 'delivery']
  },

  // COMPLIANCE
  {
    code: 'audit_logs',
    name: 'Staff Audit Log Retention',
    category: 'Compliance',
    description: 'Detailed activity logs of all order changes and account edits',
    allowedTypes: ['seller']
  },

  // TRAINING
  {
    code: 'onboarding_sessions',
    name: 'Store Setup Onboarding Session',
    category: 'Training',
    description: '1-on-1 strategy and catalog setup consultation with an expert',
    allowedTypes: ['seller', 'service']
  },

  // BRANDING
  {
    code: 'custom_branding',
    name: 'Custom Storefront Branding',
    category: 'Branding',
    description: 'Custom banners, brand colors, and logo prominence on catalog',
    allowedTypes: ['seller']
  },

  // DATA
  {
    code: 'data_retention_period',
    name: 'Historical Data Retention',
    category: 'Data',
    description: 'Archive and query customer and order history for up to 3 years',
    allowedTypes: ['seller']
  },

  // PERFORMANCE
  {
    code: 'priority_order_dispatch',
    name: 'Priority Order Dispatching',
    category: 'Performance',
    description: 'Smart auto-dispatch algorithm assigns top-rated nearest riders first',
    allowedTypes: ['seller', 'meal', 'delivery']
  },

  // CUSTOMIZATION
  {
    code: 'custom_checkout_fields',
    name: 'Custom Checkout Fields',
    category: 'Customization',
    description: 'Request custom customer notes or instructions at order checkout',
    allowedTypes: ['seller', 'service']
  },

  // ORDERS
  {
    code: 'bulk_order_tools',
    name: 'Bulk Order Management',
    category: 'Orders',
    description: 'Batch status updates, batch label print, and bulk fulfillment',
    allowedTypes: ['seller', 'meal']
  }
];

async function seedStandardFeatures() {
  console.log(`[SeedFeatures] Syncing ${STANDARD_FEATURES.length} standard features into database...`);
  let createdCount = 0;
  let updatedCount = 0;

  for (const item of STANDARD_FEATURES) {
    const [feature, created] = await Feature.findOrCreate({
      where: { code: item.code },
      defaults: {
        name: item.name,
        category: item.category,
        description: item.description,
        allowedTypes: item.allowedTypes
      }
    });

    if (created) {
      createdCount++;
    } else {
      await feature.update({
        name: item.name,
        category: item.category,
        description: item.description,
        allowedTypes: item.allowedTypes
      });
      updatedCount++;
    }
  }

  console.log(`✅ [SeedFeatures] Finished. Created: ${createdCount}, Updated: ${updatedCount}, Total: ${STANDARD_FEATURES.length}`);
}

module.exports = { seedStandardFeatures, STANDARD_FEATURES };

if (require.main === module) {
  seedStandardFeatures()
    .then(() => process.exit(0))
    .catch(err => {
      console.error('❌ Failed seeding features:', err);
      process.exit(1);
    });
}
