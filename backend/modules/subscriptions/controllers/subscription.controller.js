const {
  Plan,
  Subscription,
  MealOccurrence,
  MealSchedule,
  BenefitPackage,
  PackageBenefit,
  User,
  PlanBenefit,
  Feature,
  FastFood,
  SubscriptionInvoice,
  SubscriptionUsage,
  SubscriptionEvent,
  Order,
  AdminAuditLog,
  sequelize
} = require('../../../database/models.registry');
const { Op } = require('sequelize');
const SubscriptionEngine = require('../services/SubscriptionEngine');
const MealSubscriptionService = require('../services/MealSubscriptionService');

class SubscriptionController {
  constructor() {
    // Bind all methods to ensure 'this' is available in Express route callbacks
    const methods = Object.getOwnPropertyNames(Object.getPrototypeOf(this));
    for (const method of methods) {
      if (method !== 'constructor' && typeof this[method] === 'function') {
        this[method] = this[method].bind(this);
      }
    }
  }

  normalizePlanPayload(payload) {
    const normalized = { ...payload };
    if (normalized.type === 'meal') {
      normalized.gracePeriodDays = 0;
      // Meal plans are always one-time payments — billingCycle has no meaning.
      // Force to null so the DB and UI never show a misleading cycle label.
      normalized.billingCycle = null;
    }
    return normalized;
  }

  validatePlanBenefits(type, benefits = []) {
    const TYPE_ALLOWED_CATEGORIES = {
      meal: ['Meal', 'Delivery', 'Finance', 'Support', 'Communication', 'Orders'],
      seller: [
        'Visibility', 'Finance', 'Support', 'Limits', 'Analytics', 'Marketing',
        'Delivery', 'Inventory', 'Integration', 'Security', 'Compliance',
        'Branding', 'Data', 'Performance', 'Customization', 'Orders'
      ],
      service: ['Service', 'Support', 'Finance', 'Communication', 'Orders', 'Training'],
      laundry: ['Laundry', 'Delivery', 'Support', 'Finance', 'Communication', 'Orders'],
      delivery: ['Delivery', 'Support', 'Finance', 'Performance', 'Orders'],
      premium_customer: ['Meal', 'Delivery', 'Finance', 'Support', 'Communication', 'Orders', 'Service', 'Laundry']
    };

    const FEATURE_ALLOWED_TYPES = {
      free_delivery: ['meal', 'laundry', 'delivery', 'seller', 'premium_customer'],
      reduced_delivery_fee: ['meal', 'laundry', 'delivery', 'premium_customer'],
      free_meals: ['meal', 'premium_customer'],
      meal_discount: ['meal', 'premium_customer'],
      skip_meals: ['meal'],
      meal_slots_included: ['meal'],
      dietary_customization: ['meal'],
      bonus_weekend_meal: ['meal'],
      seller_commission_discount: ['seller'],
      free_laundry_kg: ['laundry'],
      laundry_discount: ['laundry'],
      express_laundry: ['laundry'],
      premium_fabric_care: ['laundry'],
      free_services: ['service'],
      service_discount: ['service'],
      priority_booking: ['service'],
      dedicated_provider: ['service'],
      featured_product: ['seller'],
      boosted_products: ['seller'],
      sponsored_badge: ['seller'],
      category_highlight: ['seller'],
      advanced_analytics: ['seller'],
      analytics_tier: ['seller'],
      priority_support: ['seller', 'meal', 'service', 'laundry', 'delivery', 'premium_customer'],
      dedicated_account_manager: ['seller', 'service'],
      support_hours: ['seller', 'service', 'delivery'],
      cashback_orders: ['meal', 'service', 'laundry', 'delivery', 'premium_customer'],
      double_points: ['meal', 'service', 'laundry', 'delivery', 'premium_customer'],
      wallet_credit_grant: ['meal', 'seller', 'service', 'laundry', 'delivery', 'premium_customer'],
      custom_finance_discount: ['seller', 'service', 'laundry', 'meal', 'delivery', 'premium_customer'],
      // Limits / Inventory Management
      max_products: ['seller'],
      max_categories: ['seller'],
      inventory_management: ['seller'],
      daily_order_cap: ['seller', 'service'],
      stock_alerts: ['seller'],
      warehouse_tracking: ['seller'],
      inventory_storage_quota: ['seller'],
      // Analytics & Reporting
      export_reports: ['seller'],
      realtime_analytics: ['seller'],
      // Delivery & Marketing
      delivery_tracking: ['seller', 'meal', 'delivery'],
      express_delivery_slots: ['meal', 'delivery'],
      scheduled_delivery_window: ['meal', 'delivery'],
      free_delivery_promotions: ['seller'],
      marketing_items_limit: ['seller'],
      homepage_banner_slot: ['seller'],
      // Communication & Integration
      sms_campaign_credits: ['seller', 'service'],
      email_marketing_quota: ['seller', 'service'],
      whatsapp_notifications: ['seller', 'meal', 'service'],
      api_access_quota: ['seller'],
      webhooks: ['seller'],
      // Financial Tools
      express_payout: ['seller', 'service', 'laundry'],
      invoice_generation: ['seller'],
      monthly_statements: ['seller'],
      tax_reports: ['seller', 'service', 'laundry']
    };

    const allowedCategories = TYPE_ALLOWED_CATEGORIES[type] || [];
    for (const benefit of benefits) {
      if (!benefit) continue;
      if (benefit.category && !allowedCategories.includes(benefit.category)) {
        throw new Error(`Category "${benefit.category}" is not allowed for plan/package type "${type}"`);
      }
      const allowedTypes = FEATURE_ALLOWED_TYPES[benefit.featureCode];
      if (allowedTypes && !allowedTypes.includes(type)) {
        throw new Error(`Feature "${benefit.featureCode}" is not allowed for plan/package type "${type}"`);
      }
    }
  }

  async syncPlanBenefits(planId, benefits = [], transaction) {
    await PlanBenefit.destroy({ where: { planId }, transaction });

    for (const benefit of benefits) {
      if (!benefit || !benefit.featureCode) continue;
      let feat = await Feature.findOne({ where: { code: benefit.featureCode }, transaction });
      if (!feat) {
        await Feature.create({
          code: benefit.featureCode,
          name: benefit.featureName || benefit.featureCode,
          description: benefit.description || '',
          category: benefit.category || 'Support'
        }, { transaction });
      }

      await PlanBenefit.create({
        planId,
        featureCode: benefit.featureCode,
        limitType: benefit.limitType,
        value: benefit.value,
        startDate: benefit.startDate || null,
        endDate: benefit.endDate || null
      }, { transaction });
    }
  }

  // 1. Create a Plan (Admin Only)
  async createPlan(req, res) {
    try {
      const payload = this.normalizePlanPayload(req.body);
      try {
        this.validatePlanBenefits(payload.type, payload.benefits);
      } catch (err) {
        return res.status(400).json({ error: err.message });
      }
      payload.creatorId = req.user?.id || null;
      const plan = await sequelize.transaction(async (t) => {
        const createdPlan = await Plan.create(payload, { transaction: t });
        // If benefitPackageId is provided, we just link it.
        // But if they provided manual benefits (custom overrides), we still sync those to PlanBenefit
        if (payload.benefits && payload.benefits.length > 0) {
          await this.syncPlanBenefits(createdPlan.id, payload.benefits, t);
        }
        return createdPlan;
      });

      const planWithBenefits = await Plan.findByPk(plan.id, {
        include: [
          { model: PlanBenefit, as: 'benefits', include: [{ model: Feature, as: 'feature' }] },
          { model: BenefitPackage, as: 'benefitPackage' }
        ]
      });
      return res.status(201).json({ message: 'Plan created successfully', plan: planWithBenefits || plan });
    } catch (err) {
      console.error('❌ Error creating plan:', err);
      return res.status(500).json({ error: err.message || 'Internal server error' });
    }
  }

  // 2. Get Plans
  async getPlans(req, res) {
    try {
      console.log('🔍 [getPlans] request:', {
        query: req.query,
        user: req.user ? { id: req.user.id, role: req.user.role } : 'null',
        headers: { authorization: req.headers?.authorization ? 'present' : 'missing' }
      });

      const { type, all, benefitPackageId } = req.query;
      const where = {};
      if (type) where.type = type;
      if (benefitPackageId) where.benefitPackageId = benefitPackageId;

      // Determine if user is admin
      const isAdmin = req.user && (req.user.role === 'admin' || req.user.role === 'superadmin' || req.user.role === 'super_admin');

      if (!all) {
        if (isAdmin) {
          // Admins can see all plans
        } else if (req.user?.id) {
          // Standard users see published visible catalog plans OR any plans they created (including drafts)
          where[Op.or] = [
            { status: 'Published', isVisible: true },
            { creatorId: req.user.id }
          ];
        } else {
          where.status = 'Published';
          where.isVisible = true;
        }
      } else if (!isAdmin) {
        const userId = req.user?.id;
        if (userId) {
          where[Op.or] = [
            { isVisible: true },
            { creatorId: userId }
          ];
        } else {
          where.isVisible = true;
        }
      }

      console.log('🔍 [getPlans] built where clause:', JSON.stringify(where));

      const { User } = require('../../../database/models.registry');

      const plans = await Plan.findAll({
        where,
        include: [
          { model: User, as: 'creator', attributes: ['id', 'name', 'email', 'role', 'roles'] },
          { model: PlanBenefit, as: 'benefits', include: [{ model: Feature, as: 'feature' }] },
          {
            model: BenefitPackage,
            as: 'benefitPackage',
            include: [
              {
                model: PackageBenefit,
                as: 'benefits',
                include: [{ model: Feature, as: 'feature' }]
              }
            ]
          }
        ]
      });

      console.log('🔍 [getPlans] returning plan count:', plans.length, 'Plans:', plans.map(p => ({ id: p.id, name: p.name, isVisible: p.isVisible, creatorId: p.creatorId })));

      // Hydrate templateSchedule entries with food item details
      const plansJson = plans.map(p => {
        const json = p.toJSON();
        if (typeof json.templateSchedule === 'string') {
          try {
            json.templateSchedule = JSON.parse(json.templateSchedule);
          } catch (_) {
            json.templateSchedule = [];
          }
        }
        return json;
      });

      const foodIdSet = new Set();
      plansJson.forEach(plan => {
        if (Array.isArray(plan.templateSchedule)) {
          plan.templateSchedule.forEach(entry => {
            // Support both fastFoodItemId (single) and fastFoodItemIds (array)
            if (entry.fastFoodItemId) foodIdSet.add(entry.fastFoodItemId);
            if (Array.isArray(entry.fastFoodItemIds)) {
              entry.fastFoodItemIds.forEach(id => foodIdSet.add(id));
            }
          });
        }
      });

      if (foodIdSet.size > 0) {
        const foodItems = await FastFood.findAll({
          where: { id: Array.from(foodIdSet) },
          attributes: [
            'id',
            'name',
            'basePrice',
            'displayPrice',
            'discountPrice',
            'deliveryFeeType',
            'prepareOnOrderDeliveryFee',
            'readyToOrderDeliveryFee',
            'vendor',
            'category',
            'mainImage'
          ]
        });
        const foodMap = Object.fromEntries(foodItems.map(f => {
          const item = f.toJSON();
          item.deliveryFee = item.readyToOrderDeliveryFee ?? item.prepareOnOrderDeliveryFee ?? null;
          return [item.id, item];
        }));

        plansJson.forEach(plan => {
          if (Array.isArray(plan.templateSchedule)) {
            plan.templateSchedule = plan.templateSchedule.map(entry => {
              // Single item format
              if (entry.fastFoodItemId) {
                return { ...entry, fastFoodItem: foodMap[entry.fastFoodItemId] || null };
              }
              // Array format - embed full items array
              if (Array.isArray(entry.fastFoodItemIds)) {
                return {
                  ...entry,
                  fastFoodItems: entry.fastFoodItemIds.map(id => foodMap[id]).filter(Boolean)
                };
              }
              return entry;
            });
          }
        });
      }

      return res.status(200).json(plansJson);
    } catch (err) {
      console.error('❌ Error fetching plans:', err);
      return res.status(500).json({ error: err.message || 'Internal server error' });
    }
  }

  // 2.5 Update Plan (Admin Only)
  async updatePlan(req, res) {
    try {
      const plan = await Plan.findByPk(req.params.id);
      if (!plan) return res.status(404).json({ error: 'Plan not found' });

      const payload = this.normalizePlanPayload(req.body);

      // Guard: once a plan has been published, Draft is no longer a valid status.
      // Admins must use Archived or Disabled to retire it instead.
      if (payload.status === 'Draft' && plan.firstPublishedAt) {
        return res.status(400).json({
          error: 'This plan has already been published and cannot be reverted to Draft. Use Archived or Disabled to retire it.'
        });
      }

      // Stamp firstPublishedAt the first time status becomes Published
      if (payload.status === 'Published' && !plan.firstPublishedAt) {
        payload.firstPublishedAt = new Date();
      }

      try {
        const type = payload.type || plan.type;
        this.validatePlanBenefits(type, payload.benefits);
      } catch (err) {
        return res.status(400).json({ error: err.message });
      }
      await plan.update(payload);

      if (payload.benefits) {
        await sequelize.transaction(async (t) => {
          await this.syncPlanBenefits(plan.id, payload.benefits, t);
        });
      }

      return res.status(200).json({ message: 'Plan updated successfully', plan });
    } catch (err) {
      console.error('❌ Error updating plan:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  // 3. Purchase a Subscription
  // Auth optional — guests can build custom meal plans without creating an account
  async subscribe(req, res) {
    try {
      const {
        planId, customSchedule, billingCycle,
        guestName, guestEmail, guestPhone, guestDeliveryAddress,
        paymentProofUrl, paymentMethod, paymentSubType
      } = req.body;

      const userId = req.user ? req.user.id : null;

      // Delegate everything to the engine — it handles guests vs. registered users
      const result = await SubscriptionEngine.subscribe(userId, {
        planId, customSchedule, billingCycle,
        guestName, guestEmail, guestPhone, guestDeliveryAddress,
        paymentProofUrl, paymentMethod, paymentSubType
      });

      const response = {
        message: result.subscription.userId
          ? 'Subscribed successfully!'
          : 'Meal plan created! We\'ll contact you to confirm delivery.',
        subscription: result.subscription
      };

      // If this was a guest, return the manage token
      if (result.guestManageToken) {
        response.guestManageToken = result.guestManageToken;
        response.manageUrl = `/guest/subscriptions/${result.guestManageToken}`;
        response.notice = 'Use the link in your SMS/email to manage your meal plan — skip meals, view your calendar, and more. No account needed!';
      }

      if (result.customPrice != null) {
        response.customPrice = result.customPrice;
      }

      // If payment verification is needed, inform the user
      if (result.needsPaymentVerification) {
        response.message = 'Subscription created! Your payment is being verified. You will be notified once approved.';
        response.paymentStatus = 'pending_verification';
      }

      return res.status(201).json(response);
    } catch (err) {
      console.error('❌ Subscription purchase failed:', err);
      return res.status(400).json({ error: err.message });
    }
  }

  // 3.5 Create Subscription Payment (Two-Step Flow - Step 1)
  async createSubscriptionPayment(req, res) {
    try {
      const { planId, paymentMethod, guestData } = req.body;
      const userId = req.user ? req.user.id : null;

      // We pass paymentProofUrl = 'pending_stk_push' to force the engine to create an Order for verification
      const result = await SubscriptionEngine.subscribe(userId, {
        planId,
        paymentMethod: paymentMethod || 'mpesa',
        paymentSubType: 'mpesa_prepay',
        paymentProofUrl: 'pending_stk_push',
        allowPendingStkPush: true,
        guestName: guestData?.name,
        guestEmail: guestData?.email,
        guestPhone: guestData?.phone,
        guestDeliveryAddress: guestData?.address
      });

      // The Order is created by the engine. Find it.
      const { Order } = require('../../../database/models.registry');
      const order = await Order.findOne({
        where: { subscriptionId: result.subscription.id },
        order: [['createdAt', 'DESC']]
      });

      if (!order) {
        throw new Error('Failed to create payment order for subscription');
      }

      return res.status(200).json({
        id: order.id,
        orderId: order.id,
        amount: order.total,
        subscriptionId: result.subscription.id
      });
    } catch (err) {
      console.error('❌ Error creating subscription payment:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  // 3.6 Confirm Subscription Payment (Two-Step Flow - Step 2)
  async confirmSubscriptionPayment(req, res) {
    try {
      const explicitSubId = req.body.subscriptionId;
      const explicitOrderId = req.body.orderId;
      const paramId = req.params.id || req.body.id;
      const paymentId = req.body.paymentProofUrl || req.body.paymentId || (paramId && paramId !== req.body.subscriptionId && paramId !== req.body.orderId ? paramId : null);
      const userId = req.user ? req.user.id : null;
      const userRole = String(req.user?.role || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const isAdmin = userRole === 'admin' || userRole === 'superadmin';

      const { Order, Subscription, SubscriptionInvoice, Plan, MealSchedule } = require('../../../database/models.registry');

      let sub = null;
      let order = null;

      // 1. Try resolving Subscription first (especially if subscriptionId was sent, or paramId matches a subscription)
      if (explicitSubId) {
        sub = await Subscription.findByPk(explicitSubId);
      }
      if (!sub && paramId) {
        sub = await Subscription.findByPk(paramId);
      }

      // 2. Resolve or locate Order linked to this subscription (or explicitly by orderId)
      if (sub) {
        order = await Order.findOne({ where: { subscriptionId: sub.id } });
      }

      if (!order && explicitOrderId) {
        const potentialOrder = await Order.findByPk(explicitOrderId);
        // Only accept if this order is linked to this subscription or is a prepay subscription order
        if (potentialOrder && (potentialOrder.subscriptionId || String(potentialOrder.orderNumber || '').startsWith('SUB-'))) {
          order = potentialOrder;
          if (!sub && order.subscriptionId) {
            sub = await Subscription.findByPk(order.subscriptionId);
          }
        }
      }

      if (!sub && !order && paramId) {
        const potentialOrder = await Order.findByPk(paramId);
        if (potentialOrder && (potentialOrder.subscriptionId || String(potentialOrder.orderNumber || '').startsWith('SUB-'))) {
          order = potentialOrder;
          if (order.subscriptionId) {
            sub = await Subscription.findByPk(order.subscriptionId);
          }
        }
      }

      if (!order && !sub) return res.status(404).json({ error: 'Order or subscription not found' });

      // Ownership check: non-admin can only confirm their own order/subscription
      const ownerId = sub?.userId || order?.userId;
      if (!isAdmin && ownerId && ownerId !== userId) {
        return res.status(403).json({ error: 'Unauthorized: you can only confirm payment for your own subscription' });
      }

      const cleanProofId = typeof paymentId === 'string' ? paymentId.trim() : '';
      const validProofExtensions = /\.(jpg|jpeg|png|webp|pdf)$/i;
      if (cleanProofId && !validProofExtensions.test(cleanProofId.split('?')[0].split('#')[0])) {
        return res.status(400).json({ error: 'Invalid payment proof format. Must be an uploaded image (JPG, PNG, WEBP) or PDF receipt document.' });
      }
      if (!isAdmin && !cleanProofId && (!order || !order.paymentProofUrl || order.paymentProofUrl === 'pending_stk_push')) {
        return res.status(400).json({ error: 'Payment proof screenshot is required before submitting payment confirmation.' });
      }

      // If subscription has a plan with templateSchedule, ensure MealSchedule rows exist
      if (sub && sub.planId) {
        const existingSchedules = await MealSchedule.findAll({ where: { subscriptionId: sub.id } });
        if (existingSchedules.length === 0) {
          const plan = await Plan.findByPk(sub.planId);
          if (plan?.templateSchedule?.length > 0) {
            for (const entry of plan.templateSchedule) {
              const ids = entry.fastFoodItemIds?.length
                ? entry.fastFoodItemIds
                : entry.fastFoodItemId ? [entry.fastFoodItemId] : [null];

              for (const foodId of ids) {
                await MealSchedule.create({
                  subscriptionId: sub.id,
                  dayOfWeek: entry.dayOfWeek,
                  mealTimeType: entry.mealTimeType,
                  preferredTime: entry.preferredTime,
                  pickupStationId: entry.pickupStationId || null,
                  deliveryAddress: entry.deliveryAddress || null,
                  preferredFastFoodItemId: foodId || null
                });
              }
            }
          }
        }
      }

      if (!order && sub) {
        const { User } = require('../../../database/models.registry');
        const customerUser = sub.userId ? await User.findByPk(sub.userId, { attributes: ['id', 'name', 'email', 'phone'] }) : null;
        const subTotal = sub.customPrice || sub.price || 0;
        order = await Order.create({
          userId: sub.userId,
          orderNumber: `SUB-${Date.now()}`,
          subscriptionId: sub.id,
          total: subTotal,
          status: 'order_placed',
          paymentMethod: req.body.paymentMethod || 'Mobile Money',
          paymentType: 'prepay',
          paymentSubType: req.body.paymentSubType || 'mpesa_prepay',
          paymentConfirmed: false,
          items: 1,
          paymentProofUrl: paymentId || null,
          needsPaymentVerification: true,
          paymentVerificationStatus: 'pending',
          guestData: customerUser ? {
            name: customerUser.name,
            email: customerUser.email,
            phone: customerUser.phone,
            userId: customerUser.id
          } : null
        });
      }

      if (order) {
        if (paymentId) {
          order.paymentProofUrl = paymentId;
          order.paymentVerificationStatus = 'pending';
          await order.save();
        }

        // If manual verification is required, user cannot self-approve without admin verification
        if (order.needsPaymentVerification && !isAdmin) {
          return res.status(200).json({
            message: 'Payment reference recorded and awaiting administrative verification.',
            status: 'pending_verification'
          });
        }

        // Mark order as paid
        order.status = 'processing';
        order.paymentConfirmed = true;
        if (paymentId) order.paymentProofUrl = paymentId;
        await order.save();
      }

      // Activate the subscription
      if (sub && sub.status === 'Pending') {
        const plan = await Plan.findByPk(sub.planId);
        const trialDays = plan?.trialPeriodDays || 0;
        sub.status = trialDays > 0 ? 'Trial' : 'Active';
        sub.activatedAt = new Date();
        await sub.save();

        // Mark invoice as paid
        const invoice = await SubscriptionInvoice.findOne({ where: { subscriptionId: sub.id, status: 'pending' } });
        if (invoice) {
          invoice.status = 'paid';
          invoice.paidAt = new Date();
          invoice.paymentReference = paymentId || order?.orderNumber;
          await invoice.save();
        }

        // Trigger same-day meal generation if this is a meal subscription
        if (!plan || plan.type === 'meal') {
          const MealSubscriptionService = require('../services/MealSubscriptionService');
          const todayDateStr = new Date().toISOString().split('T')[0];
          MealSubscriptionService.generateDailyOccurrences(todayDateStr, {
            isSameDay: true,
            subscriptionId: sub.id
          }).catch(err => console.error(`[ConfirmPayment] Failed same-day meal generation for Sub #${sub.id}:`, err));
        }

        // Reactivate seller benefits if it's a seller plan
        if (plan?.type === 'seller' && sub.userId) {
          const SellerSubscriptionService = require('../services/SellerSubscriptionService');
          await SellerSubscriptionService.reactivateSellerBenefits(sub.userId);
        }
      }

      return res.status(200).json({ message: 'Subscription confirmed successfully', subscription: sub });
    } catch (err) {
      console.error('❌ Error confirming subscription payment:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  // 4. Upgrade / Downgrade Subscription (Prorated)
  async upgrade(req, res) {
    try {
      const userId = req.user.id;
      const { newPlanId } = req.body;

      const sub = await SubscriptionEngine.upgrade(userId, newPlanId);
      return res.status(200).json({ message: 'Subscription transitioned successfully', subscription: sub });
    } catch (err) {
      console.error('❌ Subscription upgrade failed:', err);
      return res.status(400).json({ error: err.message });
    }
  }

  // 5. Cancel Subscription (Immediate or autoRenew = false depending on plan)
  async cancel(req, res) {
    try {
      const userId = req.user.id;
      const userRole = String(req.user.role || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const isAdmin = userRole === 'admin' || userRole === 'superadmin';
      const { id } = req.params;
      const { reason, issueRefund, password } = req.body;

      if (!password) {
        return res.status(400).json({ error: 'Password is required to cancel a subscription.' });
      }

      const { User } = require('../../../database/models.registry');
      const bcrypt = require('bcryptjs');

      const user = await User.findByPk(req.user.id);
      if (!user) {
        return res.status(404).json({ error: 'User not found.' });
      }

      const isMatch = await bcrypt.compare(password, user.password);
      if (!isMatch) {
        return res.status(401).json({ error: 'Invalid password. Cancellation aborted.' });
      }

      const sub = await SubscriptionEngine.cancel(id, userId, null, reason, issueRefund, isAdmin);
      return res.status(200).json({ message: 'Subscription cancelled successfully', subscription: sub });
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  }

  // 6. Fetch User Subscriptions
  async getMySubscriptions(req, res) {
    try {
      const userId = req.user.id;
      const { type } = req.query; // 'seller' or 'meal'

      const includeClause = {
        model: Plan,
        as: 'plan',
        include: [
          { model: PlanBenefit, as: 'benefits', include: [{ model: Feature, as: 'feature' }] },
          { model: BenefitPackage, as: 'benefitPackage' }
        ]
      };

      const where = { userId };

      if (type) {
        if (type === 'meal') {
          // For meal type, include both plan-based meal subscriptions AND custom meal plans (planId is null)
          const { Op } = require('sequelize');
          includeClause.required = false; // Left join so custom plans (planId=null) are not excluded
          where[Op.or] = [
            { planId: null },  // Custom meal plans
            { '$plan.type$': type }  // Plan-based meal subscriptions
          ];
        } else {
          includeClause.where = { type };
          includeClause.required = true;
        }
      }

      const { Order, SubscriptionEvent } = require('../../../database/models.registry');
      const includes = [includeClause];
      if (Order) {
        includes.push({
          model: Order,
          as: 'orders',
          attributes: ['id', 'orderNumber', 'status', 'paymentVerificationStatus', 'paymentRejectionReason', 'needsPaymentVerification', 'paymentProofUrl', 'createdAt'],
          required: false
        });
      }
      if (SubscriptionEvent) {
        includes.push({
          model: SubscriptionEvent,
          as: 'events',
          attributes: ['id', 'eventType', 'reason', 'metadata', 'createdAt', 'performedBy'],
          required: false
        });
      }

      const subs = await Subscription.findAll({
        where,
        include: includes,
        order: [['createdAt', 'DESC']]
      });
      return res.status(200).json(subs);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  // 6a. Guest: View subscription by manage token (no auth required)
  async getGuestSubscription(req, res) {
    try {
      const { token } = req.params;
      const sub = await SubscriptionEngine.getByGuestToken(token);
      return res.status(200).json(sub);
    } catch (err) {
      return res.status(404).json({ error: err.message });
    }
  }

  // 6b. Guest: Cancel subscription by manage token
  async cancelGuest(req, res) {
    try {
      const { token } = req.params;
      const reason = req.body?.reason || 'Guest requested cancellation';
      const subRecord = await SubscriptionEngine.getByGuestToken(token);
      const sub = await SubscriptionEngine.cancel(subRecord.id, null, token, reason, false, false);
      return res.status(200).json({ message: 'Subscription cancelled', subscription: sub });
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  }

  // 6c. Guest: Get meal occurrences by manage token
  async getGuestOccurrences(req, res) {
    try {
      const { token } = req.params;
      const sub = await SubscriptionEngine.getByGuestToken(token);
      const occurrences = await MealOccurrence.findAll({
        where: { subscriptionId: sub.id },
        include: [
          { model: MealSchedule, as: 'schedule' },
          { model: Order, as: 'order', attributes: ['id', 'orderNumber', 'status'], required: false }
        ],
        order: [['date', 'ASC']]
      });
      return res.status(200).json(occurrences);
    } catch (err) {
      return res.status(404).json({ error: err.message });
    }
  }

  // 6d. Guest: Get invoices by manage token
  async getGuestInvoices(req, res) {
    try {
      const { token } = req.params;
      const sub = await SubscriptionEngine.getByGuestToken(token);
      const invoices = await SubscriptionInvoice.findAll({
        where: { subscriptionId: sub.id },
        order: [['createdAt', 'DESC']]
      });
      return res.status(200).json(invoices);
    } catch (err) {
      return res.status(404).json({ error: err.message });
    }
  }

  // 6e. Guest: Get messages by manage token
  async getGuestMessages(req, res) {
    try {
      const { token } = req.params;
      const sub = await SubscriptionEngine.getByGuestToken(token);
      const events = await SubscriptionEvent.findAll({
        where: { subscriptionId: sub.id },
        include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email'], required: false }],
        order: [['createdAt', 'ASC']]
      });
      return res.status(200).json(events);
    } catch (err) {
      return res.status(404).json({ error: err.message });
    }
  }

  // 6f. Guest: Skip a specific meal occurrence by manage token
  async guestSkipOccurrence(req, res) {
    try {
      const { token, occurrenceId } = req.params;
      // Validate the token first (throws if invalid/expired)
      await SubscriptionEngine.getByGuestToken(token);
      const result = await MealSubscriptionService.skipMeal(occurrenceId, null, token);
      return res.status(200).json({ message: 'Meal skipped successfully', ...result });
    } catch (err) {
      console.error('❌ Failed guest skipping occurrence:', err);
      return res.status(400).json({ error: err.message });
    }
  }

  // 6g. Guest: Update delivery address for an occurrence by manage token
  async guestUpdateOccurrenceAddress(req, res) {
    try {
      const { token, occurrenceId } = req.params;
      const { deliveryAddress, pickupStationId } = req.body;
      if (!deliveryAddress && !pickupStationId) {
        return res.status(400).json({ error: 'deliveryAddress or pickupStationId is required' });
      }
      // Validate token and get sub
      const sub = await SubscriptionEngine.getByGuestToken(token);
      // Verify the occurrence belongs to this subscription
      const occurrence = await MealOccurrence.findOne({
        where: { id: occurrenceId, subscriptionId: sub.id }
      });
      if (!occurrence) {
        return res.status(404).json({ error: 'Meal occurrence not found for this subscription' });
      }
      if (occurrence.status !== 'scheduled') {
        return res.status(400).json({ error: `Cannot update address for a meal in '${occurrence.status}' status` });
      }
      await occurrence.update({
        deliveryAddress: deliveryAddress || occurrence.deliveryAddress,
        pickupStationId: pickupStationId !== undefined ? (pickupStationId || null) : occurrence.pickupStationId
      });
      // Sync with linked order if exists
      if (occurrence.orderId) {
        const linkedOrder = await Order.findByPk(occurrence.orderId);
        if (linkedOrder) {
          await linkedOrder.update({
            deliveryAddress: deliveryAddress || linkedOrder.deliveryAddress,
            deliveryMethod: pickupStationId ? 'pick_station' : 'direct_delivery'
          });
        }
      }
      return res.status(200).json({ message: 'Delivery address updated', occurrence });
    } catch (err) {
      console.error('❌ Failed guest updating occurrence address:', err);
      return res.status(400).json({ error: err.message });
    }
  }

  // 6.5 Fetch All Subscriptions (Admin Only) - with Filtering, Search, Pagination & Full Relations (Gaps #6, #13, #15, #19)
  async getAllSubscriptions(req, res) {
    try {
      const {
        page = 1,
        limit,
        status,
        search,
        planType,
        startDate,
        endDate
      } = req.query;

      const where = {};

      // Filter by status
      if (status && status !== 'all') {
        where.status = status;
      }

      // Filter by date range
      if (startDate || endDate) {
        where.createdAt = {};
        if (startDate) where.createdAt[Op.gte] = new Date(startDate);
        if (endDate) {
          const end = new Date(endDate);
          end.setHours(23, 59, 59, 999);
          where.createdAt[Op.lte] = end;
        }
      }

      // Plan include
      const planInclude = {
        model: Plan,
        as: 'plan'
      };
      if (planType && planType !== 'all') {
        planInclude.where = { type: planType };
      }

      // User include
      const userInclude = {
        model: User,
        as: 'user',
        attributes: ['id', 'name', 'email', 'phone', 'createdAt'],
        required: false
      };

      // Search across user name/email/phone or guest info or subscription ID
      if (search && search.trim()) {
        const term = `%${search.trim()}%`;
        const numId = parseInt(search.trim(), 10);
        const searchConditions = [
          { guestName: { [Op.like]: term } },
          { guestEmail: { [Op.like]: term } },
          { guestPhone: { [Op.like]: term } },
          { '$user.name$': { [Op.like]: term } },
          { '$user.email$': { [Op.like]: term } },
          { '$user.phone$': { [Op.like]: term } },
          { '$plan.name$': { [Op.like]: term } }
        ];
        if (!isNaN(numId)) {
          searchConditions.push({ id: numId });
          searchConditions.push({ userId: numId });
        }
        where[Op.or] = searchConditions;
      }

      const includes = [
        planInclude,
        userInclude,
        {
          model: SubscriptionInvoice,
          as: 'invoices',
          required: false
        },
        {
          model: SubscriptionUsage,
          as: 'usages',
          required: false
        },
        {
          model: Order,
          as: 'orders',
          attributes: ['id', 'orderNumber', 'status', 'paymentVerificationStatus', 'paymentRejectionReason', 'needsPaymentVerification', 'paymentProofUrl', 'createdAt'],
          required: false
        }
      ];

      // Calculate status counts for UI badges
      const [
        totalCount,
        activeCount,
        trialCount,
        pendingCount,
        graceCount,
        pastDueCount,
        cancelledCount,
        expiredCount,
        pausedCount
      ] = await Promise.all([
        Subscription.count(),
        Subscription.count({ where: { status: 'Active' } }),
        Subscription.count({ where: { status: 'Trial' } }),
        Subscription.count({ where: { status: 'Pending' } }),
        Subscription.count({ where: { status: 'Grace' } }),
        Subscription.count({ where: { status: 'Past Due' } }),
        Subscription.count({ where: { status: 'Cancelled' } }),
        Subscription.count({ where: { status: 'Expired' } }),
        Subscription.count({ where: { status: 'Paused' } })
      ]);

      const statusCounts = {
        total: totalCount,
        active: activeCount,
        trial: trialCount,
        pending: pendingCount,
        grace: graceCount,
        pastDue: pastDueCount,
        cancelled: cancelledCount,
        expired: expiredCount,
        paused: pausedCount
      };

      // Handle pagination
      const pageNum = parseInt(page, 10) || 1;
      const parsedLimit = limit && limit !== 'all' ? parseInt(limit, 10) : null;

      const queryOptions = {
        where,
        include: includes,
        order: [['createdAt', 'DESC']],
        distinct: true
      };

      if (parsedLimit && parsedLimit > 0) {
        queryOptions.limit = parsedLimit;
        queryOptions.offset = (pageNum - 1) * parsedLimit;
      }

      const { count, rows } = await Subscription.findAndCountAll(queryOptions);

      return res.status(200).json({
        subscriptions: rows,
        total: count,
        page: pageNum,
        limit: parsedLimit || count,
        totalPages: parsedLimit ? Math.ceil(count / parsedLimit) : 1,
        statusCounts
      });
    } catch (err) {
      console.error('❌ Error fetching all subscriptions:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  // Admin manual status override (Gap #9, Gap #21)
  async updateAdminSubscriptionStatus(req, res) {
    try {
      const { id } = req.params;
      const { status, reason, extendDays, expiryDate } = req.body;
      const adminId = req.user.id;

      const sub = await Subscription.findByPk(id, {
        include: [
          { model: Plan, as: 'plan' },
          { model: User, as: 'user' }
        ]
      });
      if (!sub) return res.status(404).json({ error: 'Subscription not found' });

      const oldStatus = sub.status;
      const updateData = {};

      if (status) {
        updateData.status = status;
        if (status === 'Cancelled') {
          updateData.cancelledAt = new Date();
          updateData.cancellationReason = reason || 'Cancelled by admin';
          updateData.cancelledBy = 'admin';
        } else if (status === 'Active' && !sub.activatedAt) {
          updateData.activatedAt = new Date();
        } else if (status === 'Paused') {
          updateData.pausedAt = new Date();
        }
      }

      if (expiryDate) {
        updateData.expiryDate = new Date(expiryDate);
        updateData.renewalDate = new Date(expiryDate);
      } else if (extendDays && parseInt(extendDays) > 0) {
        const currentExp = new Date(sub.expiryDate || Date.now());
        const newExp = new Date(currentExp.getTime() + parseInt(extendDays) * 24 * 60 * 60 * 1000);
        updateData.expiryDate = newExp;
        updateData.renewalDate = newExp;
      }

      await sub.update(updateData);

      // Reactivate seller benefits if set to Active
      if (status === 'Active' && sub.plan?.type === 'seller' && sub.userId) {
        try {
          const SellerSubscriptionService = require('../services/SellerSubscriptionService');
          await SellerSubscriptionService.reactivateSellerBenefits(sub.userId);
        } catch (e) {
          console.error('Failed to reactivate seller benefits:', e);
        }
      }

      // Record in AdminAuditLog
      try {
        await AdminAuditLog.create({
          adminId,
          adminName: req.user.name || req.user.email,
          action: 'UPDATE_SUBSCRIPTION_STATUS',
          targetType: 'Subscription',
          targetId: String(sub.id),
          targetName: `Subscription #${sub.id} (${sub.user?.name || sub.guestName || 'Guest'})`,
          details: {
            oldStatus,
            newStatus: status || oldStatus,
            reason: reason || 'Manual override by admin',
            extendedDays: extendDays || null,
            newExpiryDate: updateData.expiryDate || null
          }
        });
      } catch (auditErr) {
        console.error('Audit log error:', auditErr);
      }

      return res.status(200).json({
        message: `Subscription status updated to ${status || oldStatus}`,
        subscription: sub
      });
    } catch (err) {
      console.error('Error updating subscription status:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  // Admin migrate subscriber to a different plan (Gap #11)
  async adminMigrateSubscription(req, res) {
    try {
      const { id } = req.params;
      const { newPlanId, reason } = req.body;
      const adminId = req.user.id;

      if (!newPlanId) return res.status(400).json({ error: 'New plan ID is required' });

      const sub = await Subscription.findByPk(id, {
        include: [{ model: Plan, as: 'plan' }, { model: User, as: 'user' }]
      });
      if (!sub) return res.status(404).json({ error: 'Subscription not found' });

      const newPlan = await Plan.findByPk(newPlanId);
      if (!newPlan) return res.status(404).json({ error: 'Target plan not found' });

      const oldPlanId = sub.planId;
      const oldPlanName = sub.plan?.name || `Plan #${oldPlanId}`;

      // Update subscription plan (fastfood/meal plans are never auto-renewed)
      const migrationUpdate = {
        planId: newPlan.id,
        customPrice: newPlan.price
      };
      if (newPlan.type === 'meal') {
        migrationUpdate.autoRenew = false;
      }
      await sub.update(migrationUpdate);

      if (newPlan.type === 'seller' && sub.userId && ['Active', 'Trial'].includes(sub.status)) {
        const SellerSubscriptionService = require('../services/SellerSubscriptionService');
        await SellerSubscriptionService.reactivateSellerBenefits(sub.userId);
      }

      // Audit log
      try {
        await AdminAuditLog.create({
          adminId,
          adminName: req.user.name || req.user.email,
          action: 'MIGRATE_SUBSCRIPTION_PLAN',
          targetType: 'Subscription',
          targetId: String(sub.id),
          targetName: `Subscription #${sub.id}`,
          details: {
            fromPlanId: oldPlanId,
            fromPlanName: oldPlanName,
            toPlanId: newPlan.id,
            toPlanName: newPlan.name,
            reason: reason || 'Admin migrated subscriber plan'
          }
        });
      } catch (auditErr) {
        console.error('Audit log error:', auditErr);
      }

      return res.status(200).json({
        message: `Successfully migrated subscriber from ${oldPlanName} to ${newPlan.name}`,
        subscription: sub
      });
    } catch (err) {
      console.error('Error migrating subscription:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  // Admin meal occurrence management: update status, reschedule, skip (Gap #8)
  async adminManageOccurrence(req, res) {
    try {
      const { occurrenceId } = req.params;
      const { status, date, deliveryAddress, pickupStationId, reason } = req.body;
      const adminId = req.user.id;

      const occurrence = await MealOccurrence.findByPk(occurrenceId, {
        include: [{ model: Subscription, as: 'subscription' }]
      });
      if (!occurrence) return res.status(404).json({ error: 'Meal occurrence not found' });

      const updates = {};
      if (status) updates.status = status;
      if (date) updates.date = date;
      if (deliveryAddress !== undefined) updates.deliveryAddress = deliveryAddress;
      if (pickupStationId !== undefined) updates.pickupStationId = pickupStationId || null;

      await occurrence.update(updates);

      // If marked as delivered, also update linked Order if exists
      if (status === 'delivered' && occurrence.orderId) {
        const order = await Order.findByPk(occurrence.orderId);
        if (order) {
          order.status = 'delivered';
          order.deliveredAt = new Date();
          await order.save();
        }
      }

      // Audit log
      try {
        await AdminAuditLog.create({
          adminId,
          adminName: req.user.name || req.user.email,
          action: 'MANAGE_MEAL_OCCURRENCE',
          targetType: 'MealOccurrence',
          targetId: String(occurrenceId),
          targetName: `Meal Occurrence #${occurrenceId} (Sub #${occurrence.subscriptionId})`,
          details: { updates, reason: reason || 'Admin occurrence modification' }
        });
      } catch (auditErr) {
        console.error('Audit log error:', auditErr);
      }

      return res.status(200).json({
        message: 'Meal occurrence updated successfully',
        occurrence
      });
    } catch (err) {
      console.error('Error managing meal occurrence:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  // Admin trigger to generate daily delivery occurrences on demand
  async adminGenerateOccurrences(req, res) {
    try {
      const { date, subscriptionId, startDate, endDate } = req.body;
      const MealSubscriptionService = require('../services/MealSubscriptionService');

      let dates = [];
      if (startDate && endDate) {
        let cur = new Date(startDate);
        const end = new Date(endDate);
        while (cur <= end) {
          dates.push(cur.toISOString().split('T')[0]);
          cur.setDate(cur.getDate() + 1);
        }
      } else if (date) {
        dates = [date];
      } else {
        const today = new Date();
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        dates = [today.toISOString().split('T')[0], tomorrow.toISOString().split('T')[0]];
      }

      let totalGenerated = 0;
      const opts = subscriptionId ? { subscriptionId } : {};

      for (const d of dates) {
        const results = await MealSubscriptionService.generateDailyOccurrences(d, opts);
        totalGenerated += results.length;
      }

      return res.status(200).json({
        message: `Successfully generated ${totalGenerated} meal delivery orders across ${dates.length} days`,
        dates,
        totalGenerated
      });
    } catch (err) {
      console.error('Error in adminGenerateOccurrences:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  // Bulk actions on subscribers (Gap #12)
  async adminBulkSubscriptionAction(req, res) {
    try {
      const { subscriptionIds, action, reason } = req.body;
      const adminId = req.user.id;

      if (!Array.isArray(subscriptionIds) || subscriptionIds.length === 0) {
        return res.status(400).json({ error: 'Please provide an array of subscriptionIds' });
      }

      let updateData = {};
      if (action === 'cancel') {
        updateData = {
          status: 'Cancelled',
          cancelledAt: new Date(),
          cancellationReason: reason || 'Bulk cancelled by admin'
        };
      } else if (action === 'pause') {
        updateData = { status: 'Paused', pausedAt: new Date() };
      } else if (action === 'activate') {
        updateData = { status: 'Active', activatedAt: new Date() };
      } else {
        return res.status(400).json({ error: 'Unsupported bulk action. Use cancel, pause, or activate.' });
      }

      const [affectedRows] = await Subscription.update(updateData, {
        where: { id: { [Op.in]: subscriptionIds } }
      });

      // Audit log
      try {
        await AdminAuditLog.create({
          adminId,
          adminName: req.user.name || req.user.email,
          action: `BULK_${action.toUpperCase()}_SUBSCRIPTIONS`,
          targetType: 'Subscription',
          targetId: subscriptionIds.join(','),
          targetName: `${affectedRows} subscriptions`,
          details: { subscriptionIds, action, reason }
        });
      } catch (auditErr) {
        console.error('Audit log error:', auditErr);
      }

      return res.status(200).json({
        message: `Successfully performed ${action} on ${affectedRows} subscriptions`,
        affectedCount: affectedRows
      });
    } catch (err) {
      console.error('Error in bulk action:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  // 7. Save Meal Schedule (Weekly default template)
  async saveMealSchedule(req, res) {
    try {
      const userId = req.user.id;
      const { id } = req.params; // subscriptionId
      const { schedule } = req.body;

      const created = await MealSubscriptionService.saveSchedule(id, userId, schedule);
      return res.status(200).json({ message: 'Weekly meal schedule updated successfully', schedule: created });
    } catch (err) {
      console.error('❌ Failed saving meal schedule:', err);
      return res.status(400).json({ error: err.message });
    }
  }

  // 8. Get Meal Schedule
  async getMealSchedule(req, res) {
    try {
      const userId = req.user.id;
      const { id } = req.params; // subscriptionId
      const isAdmin = req.user.role === 'superadmin' || req.user.role === 'super_admin' || req.user.role === 'admin';

      const where = { id };
      if (!isAdmin) {
        where.userId = userId;
      }

      const sub = await Subscription.findOne({ where });
      if (!sub) return res.status(404).json({ error: 'Subscription not found' });

      let schedule = await MealSchedule.findAll({
        where: { subscriptionId: id },
        include: [{
          model: FastFood,
          as: 'preferredFastFoodItem'
        }]
      });

      // If no MealSchedule rows exist yet, but subscription has a plan with templateSchedule, auto-populate them
      if (schedule.length === 0 && sub.planId) {
        const plan = await Plan.findByPk(sub.planId);
        if (plan?.templateSchedule?.length > 0) {
          for (const entry of plan.templateSchedule) {
            const ids = entry.fastFoodItemIds?.length
              ? entry.fastFoodItemIds
              : entry.fastFoodItemId ? [entry.fastFoodItemId] : [null];

            for (const foodId of ids) {
              await MealSchedule.create({
                subscriptionId: sub.id,
                dayOfWeek: entry.dayOfWeek,
                mealTimeType: entry.mealTimeType,
                preferredTime: entry.preferredTime,
                pickupStationId: entry.pickupStationId || null,
                deliveryAddress: entry.deliveryAddress || null,
                preferredFastFoodItemId: foodId || null
              });
            }
          }
          // Reload with FastFood model associations
          schedule = await MealSchedule.findAll({
            where: { subscriptionId: id },
            include: [{
              model: FastFood,
              as: 'preferredFastFoodItem'
            }]
          });
        }
      }

      return res.status(200).json(schedule);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  // 9. Fetch Generated Meal Occurrences (for User Calendar Dashboard)
  async getMealOccurrences(req, res) {
    console.log('🔍 [getMealOccurrences] Request received:', {
      subscriptionId: req.params.id,
      userId: req.user?.id,
      userRole: req.user?.role,
      timestamp: new Date().toISOString()
    });

    try {
      const userId = req.user ? req.user.id : null;
      // Check for admin role - handle both 'superadmin' and 'admin' 
      const isAdmin = req.user && (req.user.role === 'superadmin' || req.user.role === 'super_admin' || req.user.role === 'admin');

      console.log('🔍 [getMealOccurrences] Auth check:', { userId, userRole: req.user?.role, isAdmin });

      const { id } = req.params; // subscriptionId
      const { startDate, endDate } = req.query;

      // Admin can view any subscription; registered users see their own;
      // guests (no userId) can only view if the subscription has no userId (guest sub)
      const where = { id };
      if (isAdmin) {
        // no filter — admin sees all
      } else if (userId) {
        where.userId = userId;
      } else {
        // Unauthenticated request on optionalAuth route — only allow guest subs (userId IS NULL)
        where.userId = null;
      }

      console.log('🔍 [getMealOccurrences] Looking for subscription with where:', where);

      const sub = await Subscription.findOne({ where });

      console.log('🔍 [getMealOccurrences] Subscription found:', sub ? `ID: ${sub.id}, userId: ${sub.userId}` : 'NOT FOUND');

      if (!sub) return res.status(404).json({ error: 'Subscription not found' });

      // Real-time self-healing: ensure all occurrences from startDate up to tomorrow
      // are generated even if the server was powered off or the 11:30 PM cron was missed.
      if (['Active', 'Trial'].includes(sub.status)) {
        try {
          const MealSubscriptionService = require('../services/MealSubscriptionService');
          await MealSubscriptionService.ensureOccurrencesUpToDate(sub);
        } catch (healErr) {
          console.warn('[getMealOccurrences] Real-time occurrence heal warning:', healErr.message);
        }
      }

      const occurrenceWhere = { subscriptionId: id };
      if (startDate && endDate) {
        occurrenceWhere.date = {
          [Op.between]: [startDate, endDate]
        };
      }

      const occurrences = await MealOccurrence.findAll({
        where: occurrenceWhere,
        include: [
          {
            model: MealSchedule,
            as: 'schedule',
            attributes: ['mealTimeType', 'preferredTime', 'dayOfWeek'],
            include: [
              {
                model: FastFood,
                as: 'preferredFastFoodItem',
                attributes: ['id', 'name', 'basePrice']
              }
            ]
          },
          {
            model: Order,
            as: 'order',
            attributes: ['id', 'orderNumber', 'status', 'paymentConfirmed', 'total']
          }
        ],
        order: [['date', 'ASC']]
      });

      console.log('🔍 [getMealOccurrences] Found occurrences:', {
        count: occurrences.length,
        subscriptionId: id,
        sample: occurrences.length > 0 ? {
          id: occurrences[0].id,
          date: occurrences[0].date,
          status: occurrences[0].status,
          hasSchedule: !!occurrences[0].schedule,
          hasFastFood: !!occurrences[0].schedule?.preferredFastFoodItem
        } : null
      });

      return res.status(200).json(occurrences);
    } catch (err) {
      console.error('Error fetching meal occurrences:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  // 10. Skip a Single Meal Occurrence (Process Refund)
  async skipOccurrence(req, res) {
    try {
      const userId = req.user.id;
      const { occurrenceId } = req.params;

      const result = await MealSubscriptionService.skipMeal(occurrenceId, userId);
      return res.status(200).json({ message: 'Meal skipped and refunded successfully', ...result });
    } catch (err) {
      console.error('❌ Failed skipping occurrence:', err);
      return res.status(400).json({ error: err.message });
    }
  }

  // Reschedule a Single Meal Occurrence (Date / Time / Meal Slot)
  async rescheduleOccurrence(req, res) {
    try {
      const userId = req.user.id;
      const { occurrenceId } = req.params;
      const { date, time, mealTimeType } = req.body;

      const updatedOccurrence = await MealSubscriptionService.rescheduleMeal(occurrenceId, userId, {
        date,
        time,
        mealTimeType
      });

      return res.status(200).json({
        message: 'Meal rescheduled successfully',
        occurrence: updatedOccurrence
      });
    } catch (err) {
      console.error('❌ Failed rescheduling occurrence:', err);
      return res.status(400).json({ error: err.message });
    }
  }

  // 11. Override Address for a Single Meal Occurrence
  async updateOccurrenceAddress(req, res) {
    try {
      const userId = req.user.id;
      const { occurrenceId } = req.params;
      const { deliveryAddress, pickupStationId } = req.body;

      const occurrence = await MealSubscriptionService.updateOccurrenceAddress(
        occurrenceId,
        userId,
        deliveryAddress,
        pickupStationId
      );
      return res.status(200).json({ message: 'Meal occurrence routing updated successfully', occurrence });
    } catch (err) {
      console.error('❌ Failed updating occurrence address:', err);
      return res.status(400).json({ error: err.message });
    }
  }

  // ==========================================
  // BENEFIT PACKAGES CRUD (Admin Only)
  // ==========================================

  async getBenefitPackages(req, res) {
    try {
      const packages = await BenefitPackage.findAll({
        include: [
          { model: PackageBenefit, as: 'benefits', include: [{ model: Feature, as: 'feature' }] },
          { model: User, as: 'creator', attributes: ['id', 'name', 'email'] },
          { model: User, as: 'updater', attributes: ['id', 'name', 'email'] },
          {
            model: Plan,
            as: 'plans',
            attributes: ['id', 'name', 'status', 'price', 'billingCycle', 'templateSchedule'],
            include: [{
              model: Subscription,
              as: 'subscriptions',
              attributes: ['id', 'status'],
              where: { status: ['Active', 'Trial'] },
              required: false
            }]
          }
        ]
      });

      const packagesWithUsage = packages.map(pkg => {
        const pkgJson = pkg.toJSON();
        const plans = pkgJson.plans || [];
        const publishedPlans = plans.filter(p => p.status === 'Published');
        const draftPlans = plans.filter(p => p.status === 'Draft');

        let activeSubsCount = 0;
        plans.forEach(p => {
          if (p.subscriptions && Array.isArray(p.subscriptions)) {
            activeSubsCount += p.subscriptions.length;
          }
        });

        pkgJson.usageStats = {
          totalPlans: plans.length,
          publishedPlans: publishedPlans.length,
          draftPlans: draftPlans.length,
          activeSubscribers: activeSubsCount,
          planNames: (publishedPlans.length > 0 ? publishedPlans : plans).map(p => p.name)
        };

        return pkgJson;
      });

      return res.status(200).json(packagesWithUsage);
    } catch (err) {
      console.error('❌ Error fetching benefit packages:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  async syncPackageBenefits(packageId, benefits = [], transaction) {
    await PackageBenefit.destroy({ where: { packageId }, transaction });

    for (const benefit of benefits) {
      if (!benefit || !benefit.featureCode) continue;
      let feat = await Feature.findOne({ where: { code: benefit.featureCode }, transaction });
      if (!feat) {
        await Feature.create({
          code: benefit.featureCode,
          name: benefit.featureName || benefit.featureCode,
          description: benefit.description || '',
          category: benefit.category || 'Support'
        }, { transaction });
      }

      await PackageBenefit.create({
        packageId,
        featureCode: benefit.featureCode,
        limitType: benefit.limitType,
        value: benefit.value,
        startDate: benefit.startDate || null,
        endDate: benefit.endDate || null
      }, { transaction });
    }
  }

  async createBenefitPackage(req, res) {
    try {
      const { name, description, type, isActive, benefits } = req.body;
      try {
        this.validatePlanBenefits(type, benefits);
      } catch (err) {
        return res.status(400).json({ error: err.message });
      }
      const pkg = await sequelize.transaction(async (t) => {
        const createdPkg = await BenefitPackage.create({
          name,
          description,
          type,
          ...(isActive !== undefined ? { isActive } : {}),
          createdBy: req.user?.id || null,
          updatedBy: req.user?.id || null
        }, { transaction: t });
        if (benefits && benefits.length > 0) {
          await this.syncPackageBenefits(createdPkg.id, benefits, t);
        }
        return createdPkg;
      });

      const packageWithBenefits = await BenefitPackage.findByPk(pkg.id, {
        include: [{ model: PackageBenefit, as: 'benefits', include: [{ model: Feature, as: 'feature' }] }]
      });
      return res.status(201).json({ message: 'Benefit package created successfully', package: packageWithBenefits || pkg });
    } catch (err) {
      console.error('❌ Error creating benefit package:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  async updateBenefitPackage(req, res) {
    try {
      const pkg = await BenefitPackage.findByPk(req.params.id);
      if (!pkg) return res.status(404).json({ error: 'Package not found' });

      const { name, description, type, isActive, benefits } = req.body;
      try {
        const pkgType = type || pkg.type;
        this.validatePlanBenefits(pkgType, benefits);
      } catch (err) {
        return res.status(400).json({ error: err.message });
      }

      await sequelize.transaction(async (t) => {
        await pkg.update({
          ...(name !== undefined ? { name } : {}),
          ...(description !== undefined ? { description } : {}),
          ...(type !== undefined ? { type } : {}),
          ...(isActive !== undefined ? { isActive } : {}),
          updatedBy: req.user?.id || null
        }, { transaction: t });
        if (benefits) {
          await this.syncPackageBenefits(pkg.id, benefits, t);
        }
      });

      const updatedPkg = await BenefitPackage.findByPk(pkg.id, {
        include: [{ model: PackageBenefit, as: 'benefits', include: [{ model: Feature, as: 'feature' }] }]
      });
      return res.status(200).json({ message: 'Benefit package updated successfully', package: updatedPkg });
    } catch (err) {
      console.error('❌ Error updating benefit package:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  async deleteBenefitPackage(req, res) {
    const DeletionController = require('./deletionController');
    return DeletionController.deleteBenefitPackage(req, res);
  }

  // ==========================================
  // CUSTOMER-FACING: Create Personal Plan
  // ==========================================

  /**
   * Allows authenticated users to create their own meal plan.
   * Users can only select from existing benefit packages (no custom benefits).
   * The created plan is automatically subscribed to.
   */
  async createUserPlan(req, res) {
    try {
      const userId = req.user.id;
      const { name, description, billingCycle, benefitPackageId, templateSchedule, status } = req.body;

      // Validate required fields (billingCycle is optional/one_time for personal meal plans)
      if (!templateSchedule || templateSchedule.length === 0) {
        return res.status(400).json({ error: 'A meal schedule (templateSchedule) is required' });
      }

      const planName = (name && String(name).trim()) || 'My Personal Meal Plan';
      const normalizedBillingCycle = billingCycle || 'one_time';

      // Validate benefit package exists and is active (if provided)
      if (benefitPackageId) {
        const pkg = await BenefitPackage.findByPk(benefitPackageId);
        if (!pkg || pkg.isActive === false) {
          return res.status(400).json({ error: 'Selected benefit package not found or inactive' });
        }
      }

      // Create the plan
      const result = await sequelize.transaction(async (t) => {
        // Calculate projected net price (including delivery fees & selected benefit package)
        const customPrice = await this.calculateCustomPriceFromSchedule(
          templateSchedule,
          t,
          benefitPackageId || null,
          normalizedBillingCycle
        );

        // Create user's personal plan
        const userPlan = await Plan.create({
          name: planName,
          description: description || '',
          type: 'meal',
          status: status || 'Draft',
          price: customPrice,
          billingCycle: normalizedBillingCycle,
          gracePeriodDays: 0,
          isVisible: false, // Hide personal plans from global catalog
          creatorId: req.user?.id || null,
          benefitPackageId: benefitPackageId || null,
          templateSchedule: templateSchedule || []
        }, { transaction: t });

        return { plan: userPlan, customPrice };
      });

      // Return with benefits included
      const planWithBenefits = await Plan.findByPk(result.plan.id, {
        include: [
          { model: PlanBenefit, as: 'benefits', include: [{ model: Feature, as: 'feature' }] },
          {
            model: BenefitPackage,
            as: 'benefitPackage',
            include: [{ model: PackageBenefit, as: 'benefits', include: [{ model: Feature, as: 'feature' }] }]
          }
        ]
      });

      return res.status(201).json({
        message: 'Your personal meal plan has been saved!',
        plan: planWithBenefits
      });
    } catch (err) {
      console.error('❌ Error creating user plan:', err);
      return res.status(500).json({ error: err.message || 'Internal server error' });
    }
  }

  // Update a personal meal plan (Customer only - can only edit plans they created)
  async updateUserPlan(req, res) {
    try {
      const { id } = req.params;
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({ error: 'Authentication required' });
      }

      // Find the plan and verify ownership
      const plan = await Plan.findByPk(id);
      if (!plan) {
        return res.status(404).json({ error: 'Plan not found' });
      }
      if (plan.creatorId !== userId) {
        return res.status(403).json({ error: 'You can only edit plans you created' });
      }

      // Check if plan has active subscription
      const activeSubs = await Subscription.findAll({
        where: { planId: plan.id, status: 'Active' }
      });
      if (activeSubs.length > 0) {
        return res.status(400).json({ error: 'This plan has an active subscription and cannot be edited. Please cancel the subscription first.' });
      }

      const { name, description, billingCycle, benefitPackageId, templateSchedule, status } = req.body;

      // Validate benefit package if provided
      if (benefitPackageId) {
        const pkg = await BenefitPackage.findByPk(benefitPackageId);
        if (!pkg || pkg.isActive === false) {
          return res.status(400).json({ error: 'Benefit package not found or inactive' });
        }
      }

      const nextSchedule = templateSchedule || plan.templateSchedule;
      const nextPkgId = benefitPackageId !== undefined ? (benefitPackageId || null) : plan.benefitPackageId;
      const nextBillingCycle = billingCycle !== undefined ? (billingCycle || 'one_time') : (plan.billingCycle || 'one_time');

      // Recalculate projected price (food + delivery - benefits) from the updated schedule
      const customPrice = await this.calculateCustomPriceFromSchedule(
        nextSchedule,
        null,
        nextPkgId,
        nextBillingCycle
      );

      // Update the plan
      await plan.update({
        name: name || plan.name,
        description: description !== undefined ? description : plan.description,
        status: status || plan.status,
        billingCycle: nextBillingCycle,
        price: customPrice,
        benefitPackageId: nextPkgId,
        templateSchedule: nextSchedule
      });

      // Return updated plan with benefits
      const updatedPlan = await Plan.findByPk(plan.id, {
        include: [
          { model: PlanBenefit, as: 'benefits', include: [{ model: Feature, as: 'feature' }] },
          {
            model: BenefitPackage,
            as: 'benefitPackage',
            include: [{ model: PackageBenefit, as: 'benefits', include: [{ model: Feature, as: 'feature' }] }]
          }
        ]
      });

      return res.json({
        message: 'Your personal meal plan has been updated!',
        plan: updatedPlan
      });
    } catch (err) {
      console.error('❌ Error updating user plan:', err);
      return res.status(500).json({ error: err.message || 'Internal server error' });
    }
  }

  /**
   * Helper to calculate projected custom price (food + delivery - package benefits) from schedule items.
   * Each entry may carry fastFoodItemIds[] (multi, new) or fastFoodItemId (legacy single).
   */
  async calculateCustomPriceFromSchedule(schedule, transaction, benefitPackageId = null, billingCycle = 'one_time') {
    if (!schedule || schedule.length === 0) return 0;
    const { FastFood } = require('../../../database/models.registry');
    const { generateCostProjection, getCustomerPrice } = require('../utils/costProjectionCalculator');

    const foodIds = new Set();
    for (const entry of schedule) {
      if (entry.fastFoodItemIds?.length) {
        entry.fastFoodItemIds.forEach(id => { if (id) foodIds.add(Number(id)); });
      } else if (entry.fastFoodItemId) {
        foodIds.add(Number(entry.fastFoodItemId));
      }
    }

    if (foodIds.size === 0) return 0;

    const foodItems = await FastFood.findAll({
      where: { id: Array.from(foodIds) },
      attributes: [
        'id', 'name', 'vendor', 'basePrice', 'displayPrice', 'discountPrice',
        'deliveryFee', 'readyToOrderDeliveryFee', 'prepareOnOrderDeliveryFee'
      ],
      transaction
    });

    let activeBenefits = [];
    if (benefitPackageId) {
      activeBenefits = await PackageBenefit.findAll({
        where: { packageId: benefitPackageId },
        include: [{ model: Feature, as: 'feature' }],
        transaction
      });
    }

    const projection = await generateCostProjection(schedule, foodItems, activeBenefits, billingCycle || 'one_time');
    if (projection && projection.totals) {
      return parseFloat((projection.totals.finalTotal || 0).toFixed(2));
    }

    const foodMap = Object.fromEntries(foodItems.map(f => [f.id, f]));
    let total = 0;
    for (const entry of schedule) {
      const ids = entry.fastFoodItemIds?.length
        ? entry.fastFoodItemIds
        : entry.fastFoodItemId ? [entry.fastFoodItemId] : [];
      for (const id of ids) {
        if (foodMap[id]) total += getCustomerPrice(foodMap[id]);
      }
    }
    return parseFloat(total.toFixed(2));
  }

  // ==========================================
  // CUSTOMER-FACING: View Subscription Benefits
  // ==========================================

  /**
   * Returns all benefits for a user's subscription with usage information.
   */
  async getSubscriptionBenefits(req, res) {
    try {
      const userId = req.user.id;
      const { id } = req.params; // subscriptionId
      const isAdmin = req.user.role === 'superadmin' || req.user.role === 'super_admin' || req.user.role === 'admin';

      const where = { id };
      if (!isAdmin) {
        where.userId = userId;
      }

      const sub = await Subscription.findOne({
        where,
        include: [
          {
            model: Plan,
            as: 'plan',
            include: [
              { model: PlanBenefit, as: 'benefits', include: [{ model: Feature, as: 'feature' }] },
              {
                model: BenefitPackage,
                as: 'benefitPackage',
                include: [{ model: PackageBenefit, as: 'benefits', include: [{ model: Feature, as: 'feature' }] }]
              }
            ]
          }
        ]
      });

      if (!sub) {
        return res.status(404).json({ error: 'Subscription not found' });
      }

      const benefits = [];
      const now = new Date();

      // Get benefits from plan (custom overrides)
      if (sub.plan && sub.plan.benefits) {
        for (const planBenefit of sub.plan.benefits) {
          const usageStats = await this.getBenefitUsageStats(sub.id, planBenefit.featureCode, planBenefit);
          benefits.push({
            source: 'plan',
            featureCode: planBenefit.featureCode,
            featureName: planBenefit.feature?.name || planBenefit.featureCode,
            description: planBenefit.description || planBenefit.feature?.description || '',
            category: planBenefit.feature?.category || 'Support',
            limitType: planBenefit.limitType,
            value: planBenefit.value,
            used: usageStats.used,
            limit: usageStats.limit,
            remaining: usageStats.remaining,
            isActive: true
          });
        }
      }

      // Get benefits from package (if no plan-specific benefits or as fallback)
      if (sub.plan && sub.plan.benefitPackageId && sub.plan.benefitPackage) {
        for (const pkgBenefit of sub.plan.benefitPackage.benefits || []) {
          // Skip if already added from plan
          if (benefits.some(b => b.featureCode === pkgBenefit.featureCode)) continue;

          const usageStats = await this.getBenefitUsageStats(sub.id, pkgBenefit.featureCode, pkgBenefit);
          benefits.push({
            source: 'package',
            featureCode: pkgBenefit.featureCode,
            featureName: pkgBenefit.feature?.name || pkgBenefit.featureCode,
            description: pkgBenefit.description || pkgBenefit.feature?.description || '',
            category: pkgBenefit.feature?.category || 'Support',
            limitType: pkgBenefit.limitType,
            value: pkgBenefit.value,
            used: usageStats.used,
            limit: usageStats.limit,
            remaining: usageStats.remaining,
            isActive: true
          });
        }
      }

      return res.status(200).json({
        subscriptionId: sub.id,
        planName: sub.plan?.name,
        status: sub.status,
        benefits
      });
    } catch (err) {
      console.error('❌ Error fetching subscription benefits:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  /**
   * Helper to get usage statistics (used, limit, remaining) for a benefit
   */
  async getBenefitUsageStats(subscriptionId, featureCode, benefitRecord = null) {
    const { SubscriptionUsage } = require('../../../database/models.registry');
    const usage = await SubscriptionUsage.findOne({
      where: { subscriptionId, featureCode }
    });

    const configuredLimit = benefitRecord?.value?.limit ?? benefitRecord?.value?.maxFreeDeliveries ?? null;
    if (!usage) {
      return {
        used: 0,
        limit: configuredLimit && Number(configuredLimit) > 0 ? Number(configuredLimit) : null,
        remaining: configuredLimit && Number(configuredLimit) > 0 ? Number(configuredLimit) : null
      };
    }
    if (usage.quantityLimit === -1) {
      return { used: usage.quantityUsed || 0, limit: -1, remaining: Infinity };
    }
    return {
      used: usage.quantityUsed || 0,
      limit: usage.quantityLimit,
      remaining: Math.max(0, usage.quantityLimit - usage.quantityUsed)
    };
  }

  async getBenefitRemaining(subscriptionId, featureCode) {
    const stats = await this.getBenefitUsageStats(subscriptionId, featureCode);
    return stats.remaining;
  }

  // ==========================================
  // CUSTOMER-FACING: Get Available Packages
  // ==========================================

  /**
   * Returns benefit packages available for customer use.
   */
  async getAvailablePackages(req, res) {
    try {
      const packages = await BenefitPackage.findAll({
        where: { type: 'meal', isActive: true },
        include: [
          { model: PackageBenefit, as: 'benefits', include: [{ model: Feature, as: 'feature' }] }
        ]
      });
      return res.status(200).json(packages);
    } catch (err) {
      console.error('❌ Error fetching available packages:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  /**
   * Get cashback summary for the authenticated user
   */
  async getCashbackSummary(req, res) {
    try {
      const userId = req.user.id;
      const CashbackService = require('../services/CashbackService');
      const summary = await CashbackService.getCashbackSummary(userId);
      return res.status(200).json(summary);
    } catch (err) {
      console.error('❌ Error fetching cashback summary:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  // ==========================================
  // ADMIN: Benefit Package Advanced Operations
  // ==========================================

  async duplicateBenefitPackage(req, res) {
    try {
      const pkg = await BenefitPackage.findByPk(req.params.id, {
        include: [{ model: PackageBenefit, as: 'benefits' }]
      });
      if (!pkg) return res.status(404).json({ error: 'Benefit package not found' });

      const duplicate = await sequelize.transaction(async (t) => {
        const newPkg = await BenefitPackage.create({
          name: `${pkg.name} (Copy)`,
          description: pkg.description,
          type: pkg.type
        }, { transaction: t });

        if (pkg.benefits && pkg.benefits.length > 0) {
          await this.syncPackageBenefits(newPkg.id, pkg.benefits.map(b => b.toJSON()), t);
        }
        return newPkg;
      });

      const result = await BenefitPackage.findByPk(duplicate.id, {
        include: [{ model: PackageBenefit, as: 'benefits', include: [{ model: Feature, as: 'feature' }] }]
      });
      return res.status(201).json({ message: 'Benefit package duplicated', package: result });
    } catch (err) {
      console.error('❌ Error duplicating benefit package:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  async exportBenefitPackage(req, res) {
    try {
      const pkg = await BenefitPackage.findByPk(req.params.id, {
        include: [
          { model: PackageBenefit, as: 'benefits', include: [{ model: Feature, as: 'feature' }] },
          { model: User, as: 'creator', attributes: ['id', 'name', 'email'] },
          { model: User, as: 'updater', attributes: ['id', 'name', 'email'] },
          {
            model: Plan,
            as: 'plans',
            attributes: ['id', 'name', 'status', 'price', 'billingCycle', 'templateSchedule'],
            include: [{
              model: Subscription,
              as: 'subscriptions',
              attributes: ['id', 'status'],
              where: { status: ['Active', 'Trial'] },
              required: false
            }]
          }
        ]
      });
      if (!pkg) return res.status(404).json({ error: 'Benefit package not found' });

      const pkgJson = pkg.toJSON();
      const plans = pkgJson.plans || [];
      const publishedPlans = plans.filter(p => p.status === 'Published');
      const draftPlans = plans.filter(p => p.status === 'Draft');

      let activeSubs = 0;
      plans.forEach(p => {
        if (p.subscriptions && Array.isArray(p.subscriptions)) {
          activeSubs += p.subscriptions.length;
        }
      });

      const exportData = {
        metadata: {
          exportedAt: new Date().toISOString(),
          platform: 'Comrades360',
          exportType: 'BenefitPackage',
          schemaVersion: '2.0'
        },
        package: {
          id: pkgJson.id,
          name: pkgJson.name,
          description: pkgJson.description,
          type: pkgJson.type,
          isActive: pkgJson.isActive,
          benefits: (pkgJson.benefits || []).map(b => ({
            featureCode: b.featureCode,
            featureName: b.feature?.name || b.featureCode,
            category: b.feature?.category || 'General',
            description: b.feature?.description || '',
            limitType: b.limitType,
            value: b.value,
            startDate: b.startDate,
            endDate: b.endDate
          })),
          createdBy: pkgJson.creator ? { id: pkgJson.creator.id, name: pkgJson.creator.name, email: pkgJson.creator.email } : null,
          updatedBy: pkgJson.updater ? { id: pkgJson.updater.id, name: pkgJson.updater.name, email: pkgJson.updater.email } : null,
          createdAt: pkgJson.createdAt,
          updatedAt: pkgJson.updatedAt
        },
        usageAnalytics: {
          totalLinkedPlans: plans.length,
          publishedPlansCount: publishedPlans.length,
          draftPlansCount: draftPlans.length,
          activeSubscribersCount: activeSubs,
          linkedPlans: plans.map(p => ({
            id: p.id,
            name: p.name,
            status: p.status,
            price: p.price,
            billingCycle: p.billingCycle,
            activeSubscribers: (p.subscriptions || []).length
          }))
        }
      };

      return res.status(200).json(exportData);
    } catch (err) {
      console.error('❌ Error exporting benefit package:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  async importBenefitPackage(req, res) {
    try {
      const raw = req.body.package || req.body.packageData?.package || req.body.packageData;
      const pkgData = raw?.package || raw;
      if (!pkgData || !pkgData.name || !pkgData.type) {
        return res.status(400).json({ error: 'Invalid package data: name and type are required' });
      }

      try {
        this.validatePlanBenefits(pkgData.type, pkgData.benefits);
      } catch (err) {
        return res.status(400).json({ error: err.message });
      }

      const pkg = await sequelize.transaction(async (t) => {
        const createdPkg = await BenefitPackage.create({
          name: pkgData.name,
          description: pkgData.description || '',
          type: pkgData.type
        }, { transaction: t });

        if (pkgData.benefits && pkgData.benefits.length > 0) {
          await this.syncPackageBenefits(createdPkg.id, pkgData.benefits, t);
        }
        return createdPkg;
      });

      const result = await BenefitPackage.findByPk(pkg.id, {
        include: [{ model: PackageBenefit, as: 'benefits', include: [{ model: Feature, as: 'feature' }] }]
      });
      return res.status(201).json({ message: 'Benefit package imported successfully', package: result });
    } catch (err) {
      console.error('❌ Error importing benefit package:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  async getBenefitTemplates(req, res) {
    try {
      const { BenefitTemplates } = require('../services/BenefitTemplates');
      const templates = BenefitTemplates ? Object.entries(BenefitTemplates).map(([key, tpl]) => ({
        key,
        ...tpl
      })) : [];
      return res.status(200).json(templates);
    } catch (err) {
      console.error('❌ Error fetching benefit templates:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  async applyBenefitTemplate(req, res) {
    try {
      const templateKey = req.body.templateKey || req.body.templateId;
      const packageId = req.body.packageId;
      if (!templateKey || !packageId) {
        return res.status(400).json({ error: 'templateKey and packageId are required' });
      }

      const { BenefitTemplates } = require('../services/BenefitTemplates');
      const template = BenefitTemplates && BenefitTemplates[templateKey];
      if (!template) {
        return res.status(404).json({ error: `Template "${templateKey}" not found` });
      }

      const pkg = await BenefitPackage.findByPk(packageId);
      if (!pkg) return res.status(404).json({ error: 'Benefit package not found' });

      await sequelize.transaction(async (t) => {
        await this.syncPackageBenefits(packageId, template.benefits || [], t);
      });

      const result = await BenefitPackage.findByPk(packageId, {
        include: [{ model: PackageBenefit, as: 'benefits', include: [{ model: Feature, as: 'feature' }] }]
      });
      return res.status(200).json({ message: 'Template applied successfully', package: result });
    } catch (err) {
      console.error('❌ Error applying benefit template:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  async validateBenefits(req, res) {
    try {
      const { type, benefits } = req.body;
      if (!type) return res.status(400).json({ error: 'Plan/package type is required' });

      try {
        this.validatePlanBenefits(type, benefits || []);
        return res.status(200).json({ valid: true, message: 'All benefits are valid for this plan type' });
      } catch (validationErr) {
        return res.status(200).json({ valid: false, message: validationErr.message });
      }
    } catch (err) {
      console.error('❌ Error validating benefits:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  async submitAppeal(req, res) {
    try {
      const userId = req.user.id;
      const { subscriptionId, message, attachmentUrl, attachmentType } = req.body;
      if (!subscriptionId || !message || !String(message).trim()) {
        return res.status(400).json({ error: 'subscriptionId and message are required' });
      }
      const sub = await Subscription.findOne({ where: { id: subscriptionId, userId } });
      if (!sub) return res.status(404).json({ error: 'Subscription not found' });
      if (sub.status !== 'Cancelled') {
        return res.status(400).json({ error: 'Only cancelled subscriptions can be appealed' });
      }
      const metadata = attachmentUrl
        ? { attachmentUrl, attachmentType: attachmentType || 'image', sentAt: new Date() }
        : { sentAt: new Date() };
      await SubscriptionEvent.create({
        subscriptionId: sub.id,
        userId,
        eventType: 'AppealSubmitted',
        performedBy: userId,
        reason: String(message).trim(),
        metadata
      });
      console.log(`[Appeal] User ${userId} appealed cancellation of Sub #${sub.id}: ${message}`);
      return res.status(200).json({ success: true, message: 'Appeal submitted. Our team will review within 24 hours.' });
    } catch (err) {
      console.error('Error submitting appeal:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  async resubmitPayment(req, res) {
    try {
      const subscriptionId = req.params.id;
      const userId = req.user ? req.user.id : null;
      const userRole = String(req.user?.role || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const isAdmin = userRole === 'admin' || userRole === 'superadmin';
      const { paymentProofUrl, paymentMethod, paymentSubType, note } = req.body;
      const cleanProof = typeof paymentProofUrl === 'string' ? paymentProofUrl.trim() : '';
      const validProofExtensions = /\.(jpg|jpeg|png|webp|pdf)$/i;

      if (cleanProof && !validProofExtensions.test(cleanProof.split('?')[0].split('#')[0])) {
        return res.status(400).json({ error: 'Invalid payment proof format. Must be an uploaded image (JPG, PNG, WEBP) or PDF receipt document.' });
      }

      const sub = await Subscription.findByPk(subscriptionId, {
        include: [{ model: Plan, as: 'plan' }]
      });

      if (!sub) {
        return res.status(404).json({ error: 'Subscription not found' });
      }

      // Check authorization: must be owner or admin
      if (!isAdmin && sub.userId && sub.userId !== userId) {
        return res.status(403).json({ error: 'Unauthorized: you can only resubmit payment for your own subscription' });
      }

      // Allowed statuses for resubmission: Cancelled or Pending
      if (sub.status !== 'Cancelled' && sub.status !== 'Pending') {
        return res.status(400).json({ error: `Cannot resubmit payment for subscription with status '${sub.status}'` });
      }

      // Find existing prepay order linked to this subscription
      let order = await Order.findOne({
        where: { subscriptionId: sub.id },
        order: [['createdAt', 'DESC']]
      });

      if (!cleanProof && (!order || !order.paymentProofUrl || order.paymentProofUrl === 'pending_stk_push')) {
        return res.status(400).json({ error: 'Please upload a payment proof screenshot (JPG, PNG, WEBP, or PDF).' });
      }

      // Prevent redundant resubmissions if already pending verification
      if (sub.status === 'Pending' && order && order.paymentVerificationStatus === 'pending') {
        return res.status(400).json({
          error: 'Payment proof has already been resubmitted and is currently pending review by our team. Please wait for verification.'
        });
      }

      if (order) {
        const updateData = {
          paymentVerificationStatus: 'pending',
          needsPaymentVerification: true,
          paymentConfirmed: true,
          paymentVerifiedAt: null,
          paymentVerifiedBy: null,
          status: 'processing'
        };
        if (paymentProofUrl) updateData.paymentProofUrl = paymentProofUrl;
        if (paymentMethod) updateData.paymentMethod = paymentMethod;
        if (paymentSubType) updateData.paymentSubType = paymentSubType;
        if (note) {
          updateData.customerNotes = order.customerNotes
            ? `${order.customerNotes}\n[Customer Resubmission]: ${note}`
            : `[Customer Resubmission]: ${note}`;
        }
        await order.update(updateData);
      } else {
        // Create new prepay order if none existed
        const { User } = require('../../../database/models.registry');
        const customerUser = sub.userId ? await User.findByPk(sub.userId, { attributes: ['id', 'name', 'email', 'phone'] }) : null;
        const subTotal = sub.customPrice || sub.plan?.price || 0;

        order = await Order.create({
          userId: sub.userId,
          orderNumber: `SUB-${Date.now()}`,
          subscriptionId: sub.id,
          total: subTotal,
          status: 'processing',
          paymentMethod: paymentMethod || 'Prepay - Mpesa',
          paymentType: 'prepay',
          paymentSubType: paymentSubType || 'mpesa_prepay',
          paymentConfirmed: true,
          items: 1,
          paymentProofUrl: paymentProofUrl || null,
          needsPaymentVerification: true,
          paymentVerificationStatus: 'pending',
          paymentRejectionReason: sub.cancellationReason ? sub.cancellationReason.replace(/^Payment rejected:\s*/i, '') : null,
          customerNotes: note ? `[Customer Resubmission]: ${note}` : null,
          guestData: customerUser ? {
            name: customerUser.name,
            email: customerUser.email,
            phone: customerUser.phone,
            userId: customerUser.id
          } : null
        });
      }

      // Restore Subscription to Pending status
      await sub.update({
        status: 'Pending',
        cancelledAt: null,
        cancelledBy: null,
        cancellationReason: null
      });

      // Record lifecycle event
      await SubscriptionEvent.create({
        subscriptionId: sub.id,
        userId: userId || sub.userId,
        eventType: 'PaymentResubmitted',
        performedBy: userId || sub.userId,
        reason: note ? `Customer resubmitted payment proof: ${note}` : 'Customer resubmitted payment proof for verification'
      });

      // Realtime notification to admin queue
      try {
        const { getIO } = require('../../../realtime/socket');
        const io = getIO();
        if (io) {
          io.emit('payment_resubmitted', {
            subscriptionId: sub.id,
            orderId: order?.id,
            userId: userId || sub.userId
          });
        }
      } catch (e) {
        // Socket offline/mocked
      }

      console.log(`[SUBSCRIPTION] Payment resubmitted for Subscription #${sub.id}, Order #${order?.id} by User #${userId}`);

      return res.status(200).json({
        success: true,
        message: 'Payment proof resubmitted successfully. Our team will verify and activate your subscription.',
        subscription: sub,
        order
      });
    } catch (err) {
      console.error('Error in resubmitPayment:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  async resubmitPaymentGuest(req, res) {
    try {
      const { token } = req.params;
      const { paymentProofUrl, paymentMethod, paymentSubType, note } = req.body;
      const cleanProof = typeof paymentProofUrl === 'string' ? paymentProofUrl.trim() : '';
      const validProofExtensions = /\.(jpg|jpeg|png|webp|pdf)$/i;

      if (!token) {
        return res.status(400).json({ error: 'Guest token is required' });
      }

      if (cleanProof && !validProofExtensions.test(cleanProof.split('?')[0].split('#')[0])) {
        return res.status(400).json({ error: 'Invalid payment proof format. Must be an uploaded image (JPG, PNG, WEBP) or PDF receipt document.' });
      }

      const sub = await Subscription.findOne({
        where: { guestManageToken: token },
        include: [{ model: Plan, as: 'plan' }]
      });

      if (!sub) {
        return res.status(404).json({ error: 'Guest subscription not found or link expired' });
      }

      if (sub.status !== 'Cancelled' && sub.status !== 'Pending') {
        return res.status(400).json({ error: `Cannot resubmit payment for subscription with status '${sub.status}'` });
      }

      let order = await Order.findOne({
        where: { subscriptionId: sub.id },
        order: [['createdAt', 'DESC']]
      });

      if (!cleanProof && (!order || !order.paymentProofUrl || order.paymentProofUrl === 'pending_stk_push')) {
        return res.status(400).json({ error: 'Please upload a payment proof screenshot (JPG, PNG, WEBP, or PDF).' });
      }

      if (order) {
        const updateData = {
          paymentVerificationStatus: 'pending',
          needsPaymentVerification: true,
          paymentConfirmed: true,
          paymentVerifiedAt: null,
          paymentVerifiedBy: null,
          status: 'processing'
        };
        if (paymentProofUrl) updateData.paymentProofUrl = paymentProofUrl;
        if (paymentMethod) updateData.paymentMethod = paymentMethod;
        if (paymentSubType) updateData.paymentSubType = paymentSubType;
        if (note) {
          updateData.customerNotes = order.customerNotes
            ? `${order.customerNotes}\n[Guest Resubmission]: ${note}`
            : `[Guest Resubmission]: ${note}`;
        }
        await order.update(updateData);
      } else {
        const subTotal = sub.customPrice || sub.plan?.price || 0;
        order = await Order.create({
          userId: null,
          orderNumber: `SUB-${Date.now()}`,
          subscriptionId: sub.id,
          total: subTotal,
          status: 'processing',
          paymentMethod: paymentMethod || 'Prepay - Mpesa',
          paymentType: 'prepay',
          paymentSubType: paymentSubType || 'mpesa_prepay',
          paymentConfirmed: true,
          items: 1,
          paymentProofUrl: paymentProofUrl || null,
          needsPaymentVerification: true,
          paymentVerificationStatus: 'pending',
          paymentRejectionReason: sub.cancellationReason ? sub.cancellationReason.replace(/^Payment rejected:\s*/i, '') : null,
          customerNotes: note ? `[Guest Resubmission]: ${note}` : null,
          guestData: {
            name: sub.guestName,
            email: sub.guestEmail,
            phone: sub.guestPhone
          }
        });
      }

      await sub.update({
        status: 'Pending',
        cancelledAt: null,
        cancelledBy: null,
        cancellationReason: null
      });

      await SubscriptionEvent.create({
        subscriptionId: sub.id,
        userId: null,
        eventType: 'PaymentResubmitted',
        performedBy: null,
        reason: note ? `Guest resubmitted payment proof: ${note}` : 'Guest resubmitted payment proof for verification'
      });

      try {
        const { getIO } = require('../../../realtime/socket');
        const io = getIO();
        if (io) {
          io.emit('payment_resubmitted', {
            subscriptionId: sub.id,
            orderId: order?.id,
            guest: true
          });
        }
      } catch (e) { }

      return res.status(200).json({
        success: true,
        message: 'Payment proof resubmitted successfully. Our team will verify and activate your subscription.',
        subscription: sub,
        order
      });
    } catch (err) {
      console.error('Error in resubmitPaymentGuest:', err);
      return res.status(500).json({ error: err.message });
    }
  }


  /**
   * GET /subscriptions/admin/:id/events — Admin: fetch all events for a subscription
   */
  async getSubscriptionEvents(req, res) {
    try {
      const { id } = req.params;
      const sub = await Subscription.findByPk(id);
      if (!sub) return res.status(404).json({ error: 'Subscription not found' });

      const events = await SubscriptionEvent.findAll({
        where: { subscriptionId: id },
        include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email', 'phone'] }],
        order: [['createdAt', 'ASC']]
      });
      return res.status(200).json(events);
    } catch (err) {
      console.error('Error in getSubscriptionEvents:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  /**
   * GET /subscriptions/admin/:id/invoices — Admin: fetch all invoices for a subscription
   */
  async getSubscriptionInvoices(req, res) {
    try {
      const { id } = req.params;
      const sub = await Subscription.findByPk(id);
      if (!sub) return res.status(404).json({ error: 'Subscription not found' });

      const invoices = await SubscriptionInvoice.findAll({
        where: { subscriptionId: id },
        order: [['createdAt', 'DESC']]
      });
      return res.status(200).json(invoices);
    } catch (err) {
      console.error('Error in getSubscriptionInvoices:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  /**
   * POST /subscriptions/admin/:id/message — Admin: send a message/reply on a subscription
   */
  async adminSendMessage(req, res) {
    try {
      const { id } = req.params;
      const { message, attachmentUrl, attachmentType } = req.body;
      if (!message || !String(message).trim()) {
        return res.status(400).json({ error: 'message is required' });
      }
      const sub = await Subscription.findByPk(id);
      if (!sub) return res.status(404).json({ error: 'Subscription not found' });

      const metadata = {
        adminName: req.user.name || req.user.email,
        sentAt: new Date(),
        ...(attachmentUrl ? { attachmentUrl, attachmentType: attachmentType || 'image' } : {})
      };

      const event = await SubscriptionEvent.create({
        subscriptionId: id,
        userId: req.user.id,
        eventType: 'AdminMessage',
        performedBy: req.user.id,
        reason: String(message).trim(),
        metadata
      });

      // Notify customer via socket if available
      try {
        const { getIO } = require('../../../realtime/socket');
        const io = getIO();
        if (io && sub.userId) {
          io.to(`user_${sub.userId}`).emit('subscription_message', {
            subscriptionId: sub.id,
            eventType: 'AdminMessage',
            message: String(message).trim(),
            adminName: metadata.adminName,
            createdAt: event.createdAt
          });
        }
      } catch (e) { }

      return res.status(200).json({ success: true, event });
    } catch (err) {
      console.error('Error in adminSendMessage:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  /**
   * GET /subscriptions/:id/messages — Customer or Admin: fetch AppealSubmitted + AdminMessage events
   */
  async getSubscriptionMessages(req, res) {
    try {
      const { id } = req.params;
      const userId = req.user.id;
      const sub = await Subscription.findOne({ where: { id } });
      if (!sub) return res.status(404).json({ error: 'Subscription not found' });
      const userRole = String(req.user?.role || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const isAdmin = userRole === 'admin' || userRole === 'superadmin';
      if (!isAdmin && sub.userId !== userId) {
        return res.status(403).json({ error: 'Forbidden' });
      }
      const { Op } = require('sequelize');
      const events = await SubscriptionEvent.findAll({
        where: {
          subscriptionId: id,
          eventType: { [Op.in]: ['AppealSubmitted', 'AdminMessage'] }
        },
        include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email'] }],
        order: [['createdAt', 'ASC']]
      });
      return res.status(200).json(events);
    } catch (err) {
      console.error('Error in getSubscriptionMessages:', err);
      return res.status(500).json({ error: err.message });
    }
  }

}

module.exports = new SubscriptionController();
