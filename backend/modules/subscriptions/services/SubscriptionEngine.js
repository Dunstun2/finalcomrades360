const { Subscription, Plan, SubscriptionInvoice, SubscriptionEvent, MealSchedule, sequelize } = require('../../../database/models.registry');
const BillingService = require('./BillingService');
const SellerSubscriptionService = require('./SellerSubscriptionService');
const subscriptionEventBus = require('../events/subscriptionEvents');
const crypto = require('crypto');
const { generateCostProjection } = require('../utils/costProjectionCalculator');

class SubscriptionEngine {
  /**
   * Calculate the total weekly price for a custom meal schedule.
   * Looks up the actual FastFood item price for each scheduled meal.
   * @param {Array} customSchedule - Array of schedule entries with fastFoodItemIds[] or fastFoodItemId
   * @returns {number} total weekly price
   */
  async calculateCustomPrice(customSchedule) {
    if (!customSchedule || customSchedule.length === 0) return 0;

    // Dynamically require FastFood model
    const { FastFood } = require('../../../database/models.registry');
    const { getCustomerPrice } = require('../utils/costProjectionCalculator');

    let total = 0;
    for (const entry of customSchedule) {
      // Support both new multi-select array and legacy single id
      const ids = entry.fastFoodItemIds?.length
        ? entry.fastFoodItemIds
        : entry.fastFoodItemId ? [entry.fastFoodItemId] : [];

      for (const id of ids) {
        const item = await FastFood.findByPk(id, {
          attributes: ['id', 'basePrice', 'displayPrice', 'discountPrice', 'name']
        });
        if (!item) throw new Error(`Fast food item #${id} not found`);
        total += getCustomerPrice(item);
      }
    }
    return parseFloat(total.toFixed(2));
  }

  /**
   * Main subscribe handler. Supports:
   * 1. Registered users with predefined plans (seller, service plans)
   * 2. Registered users building a custom meal plan
   * 3. Stateless guest checkout for custom meal plans (no account created)
   */
  async subscribe(userId, payload = {}) {
    const {
      planId, customSchedule, billingCycle = 'weekly',
      benefitPackageId = null,
      guestName, guestEmail, guestPhone, guestDeliveryAddress,
      paymentProofUrl, paymentMethod, paymentSubType,
      allowPendingStkPush = false
    } = payload;

    const isGuest = !userId;
    const isCustomMeal = !planId && customSchedule && customSchedule.length > 0;
    const cleanProofUrl = typeof paymentProofUrl === 'string' ? paymentProofUrl.trim() : '';
    const isInternalStkToken = allowPendingStkPush && cleanProofUrl === 'pending_stk_push';
    const isManualOrPrepay = Boolean(
      (paymentMethod && /prepay|mpesa|airtel|bank/i.test(String(paymentMethod))) ||
      (paymentSubType && /prepay|mpesa|airtel|bank/i.test(String(paymentSubType)))
    );
    const isExplicitWallet = !isGuest && (
      String(paymentMethod || '').toLowerCase() === 'wallet' ||
      String(paymentSubType || '').toLowerCase() === 'wallet'
    );

    if (!planId && !isCustomMeal) {
      throw new Error('Either planId or a customSchedule with food items is required');
    }

    // Guests can subscribe to any plan EXCEPT seller plans (which require a registered seller account)
    if (isGuest && planId) {
      const checkPlan = await Plan.findByPk(planId, { attributes: ['id', 'type', 'status'] });
      if (!checkPlan) throw new Error('Subscription plan not found');
      if (checkPlan.type === 'seller') {
        throw new Error('Seller plans require a registered seller account. Please log in or create an account.');
      }
    }
    if (isGuest && !planId && !isCustomMeal) {
      throw new Error('Please select a plan or build a custom meal schedule.');
    }
    if (isGuest && (!guestName || !guestPhone)) {
      throw new Error('Your name and phone number are required to subscribe without an account');
    }

    let plan = null;
    let price = 0;
    let cycleDays = 7;
    let scheduleToCreate = null; // Will hold the final schedule entries
    let precomputedCostProjection = null;
    const { Benefit, Feature, FastFood, BenefitPackage } = require('../../../database/models.registry');

    if (planId) {
      // Standard plan subscription
      plan = await Plan.findByPk(planId, {
        include: [{ model: Benefit, as: 'benefits', include: [{ model: Feature, as: 'feature' }] }]
      });
      if (!plan) throw new Error('Subscription plan not found');
      if (plan.status !== 'Published' && (!plan.creatorId || plan.creatorId !== userId)) {
        throw new Error('This plan is not available for purchase');
      }
      if (plan.status === 'Draft' && plan.creatorId === userId) {
        plan.status = 'Published';
        if (!plan.firstPublishedAt) plan.firstPublishedAt = new Date();
        await plan.save();
      }
      price = parseFloat(plan.price) || 0;
      // Meal plans are one-time payments � expiry is derived from the schedule, not a billing cycle.
      // For recurring types (seller, service, laundry, delivery) use the plan billingCycle.
      if (plan.type === 'meal') {
        cycleDays = 7; // Fallback; actual expiry overridden below from schedule dates
      } else {
        cycleDays = plan.billingCycle === 'monthly' ? 30 : (plan.billingCycle === 'daily' ? 1 : 7);
      }

      // If this plan has a pre-configured template schedule, use it automatically.
      // Each slot may carry fastFoodItemIds[] (multi) or legacy fastFoodItemId — expand
      // to one entry per dish so MealSchedule rows stay one-item-per-row.
      // Filter out any past-date entries so a subscriber only gets future meals.
      if (plan.templateSchedule && plan.templateSchedule.length > 0) {
        const todayStr = new Date().toISOString().split('T')[0];
        const validEntries = plan.templateSchedule.filter(entry => {
          const dVal = entry.dayOfWeek || entry.scheduledDate;
          // If it's a specific date string, skip past dates
          if (dVal && /^\d{4}-\d{2}-\d{2}/.test(dVal)) {
            return dVal >= todayStr;
          }
          // Weekday-name entries (recurring) are always valid
          return true;
        });
        if (validEntries.length === 0) {
          throw new Error('All scheduled meal dates for this plan have already passed. Please contact support or choose a different plan.');
        }
        scheduleToCreate = validEntries.flatMap(entry => {
          const ids = entry.fastFoodItemIds?.length
            ? entry.fastFoodItemIds
            : entry.fastFoodItemId ? [entry.fastFoodItemId] : [null];
          return ids.map(id => ({
            dayOfWeek: entry.dayOfWeek,
            mealTimeType: entry.mealTimeType,
            preferredTime: entry.preferredTime,
            fastFoodItemId: id,
            pickupStationId: null,
            deliveryAddress: guestDeliveryAddress || null
          }));
        });
      }
    } else {
      // Custom meal plan — price dynamically computed from food items + delivery + optional benefit package
      price = await this.calculateCustomPrice(customSchedule);
      cycleDays = billingCycle === 'monthly' ? 30 : (billingCycle === 'daily' ? 1 : 7);
      scheduleToCreate = customSchedule;
    }

    // Compute exact cost projection (food + delivery - package benefits) up front for meal subscriptions
    // so price, Order.total, and SubscriptionInvoice.amount always match the confirmed payable amount.
    const isMealSubscription = plan?.type === 'meal' || isCustomMeal;
    if (isMealSubscription && scheduleToCreate && scheduleToCreate.length > 0) {
      try {
        const foodIds = new Set();
        scheduleToCreate.forEach(entry => {
          if (entry.fastFoodItemIds?.length) {
            entry.fastFoodItemIds.forEach(id => { if (id) foodIds.add(Number(id)); });
          } else if (entry.fastFoodItemId) {
            foodIds.add(Number(entry.fastFoodItemId));
          }
        });

        if (foodIds.size > 0) {
          const foodItems = await FastFood.findAll({
            where: { id: Array.from(foodIds) }
          });

          const targetPkgId = plan?.benefitPackageId || benefitPackageId || null;
          let activeBenefits = [];
          if (targetPkgId) {
            const pkg = await BenefitPackage.findByPk(targetPkgId);
            if (pkg && pkg.isActive !== false) {
              activeBenefits = await Benefit.findAll({
                where: { packageId: targetPkgId },
                include: [{ model: Feature, as: 'feature' }]
              });
            }
          }
          if (plan?.benefits?.length) {
            activeBenefits = [...activeBenefits, ...plan.benefits];
          }

          precomputedCostProjection = await generateCostProjection(
            scheduleToCreate,
            foodItems,
            activeBenefits,
            plan?.billingCycle || billingCycle || 'one_time'
          );

          if (precomputedCostProjection?.totals && typeof precomputedCostProjection.totals.finalTotal === 'number') {
            price = parseFloat(precomputedCostProjection.totals.finalTotal.toFixed(2));
          }
        }
      } catch (projErr) {
        console.error('⚠️ Failed to precompute meal cost projection:', projErr.message);
      }
    }

    // Require valid payment proof upfront before creating any subscription records:
    // - Guests have no internal wallet, so paid guest subscriptions always require proof (or internal STK flow)
    // - Registered users choosing manual/prepay methods (not wallet) also require proof
    if (price > 0) {
      if (isGuest && !cleanProofUrl) {
        throw new Error('Payment proof screenshot is required to subscribe as a guest.');
      }
      if (!isGuest && isManualOrPrepay && !isExplicitWallet && !cleanProofUrl) {
        throw new Error('Payment proof screenshot is required for manual/prepay subscription payments.');
      }
      if (cleanProofUrl) {
        const validExtensions = /\.(jpg|jpeg|png|webp|pdf)$/i;
        const pathWithoutQuery = cleanProofUrl.split('?')[0].split('#')[0];
        if (!isInternalStkToken && !validExtensions.test(pathWithoutQuery)) {
          throw new Error('Invalid payment proof format. Must be an uploaded image (JPG, PNG, WEBP) or PDF receipt document.');
        }
      }
    }

    const now = new Date();
    let expiryDate = new Date();
    expiryDate.setDate(expiryDate.getDate() + cycleDays);

    // For meal plans with date-based schedules, derive expiry from the latest
    // scheduled date so the subscription covers the entire meal plan window.
    const rawSchedule = scheduleToCreate || (plan?.templateSchedule) || [];
    if (rawSchedule.length > 0) {
      let latestDate = null;
      for (const entry of rawSchedule) {
        const dVal = entry.dayOfWeek || entry.scheduledDate;
        if (dVal && /^\d{4}-\d{2}-\d{2}/.test(dVal)) {
          const d = new Date(dVal);
          if (!isNaN(d) && (!latestDate || d > latestDate)) {
            latestDate = d;
          }
        }
      }
      if (latestDate) {
        // Set expiry to the end of the latest scheduled day (+ 1 day buffer)
        const scheduleExpiry = new Date(latestDate);
        scheduleExpiry.setDate(scheduleExpiry.getDate() + 1);
        if (scheduleExpiry > expiryDate) {
          expiryDate = scheduleExpiry;
        }
      }
    }

    const result = await sequelize.transaction(async (t) => {
      // Create the Subscription record
      // Determine effective billing model for this subscription
      const isMealType = plan?.type === 'meal' || isCustomMeal;
      const effectiveBillingCycle = isMealType ? null : (plan?.billingCycle || null);

      const subData = {
        status: 'Pending',
        startDate: now,
        expiryDate,
        renewalDate: expiryDate,
        // Meal plans are one-time payments — no auto-renewal. Recurring plans (seller, service) auto-renew.
        autoRenew: (isGuest || isMealType) ? false : true,
        customPrice: isCustomMeal ? price : null,
        planId: planId || null
      };

      if (isGuest) {
        // Stateless guest — store contact details on the subscription itself
        subData.guestName = guestName;
        subData.guestEmail = guestEmail || null;
        subData.guestPhone = guestPhone;
        subData.guestDeliveryAddress = guestDeliveryAddress || null;
        subData.guestManageToken = crypto.randomBytes(32).toString('hex');

        // Token valid until subscription expiry + 90-day buffer (minimum 90 days from now)
        const minTokenExpiry = new Date();
        minTokenExpiry.setDate(minTokenExpiry.getDate() + 90);
        const tokenExpiry = new Date(expiryDate > minTokenExpiry ? expiryDate : minTokenExpiry);
        tokenExpiry.setDate(tokenExpiry.getDate() + 90);
        subData.guestManageTokenExpiresAt = tokenExpiry;

        subData.userId = null;
      } else {
        subData.userId = userId;
      }

      const sub = await Subscription.create(subData, { transaction: t });

      // Persist precomputed cost projection snapshot (or generate fallback if not yet built)
      if (precomputedCostProjection) {
        sub.costProjectionSnapshot = precomputedCostProjection;
        await sub.save({ transaction: t });
        console.log(`✅ Cost projection snapshot saved for subscription #${sub.id}`);
      } else if (scheduleToCreate && scheduleToCreate.length > 0 && (plan?.type === 'meal' || isCustomMeal)) {
        try {
          const foodIds = new Set();
          scheduleToCreate.forEach(entry => {
            if (entry.fastFoodItemIds?.length) {
              entry.fastFoodItemIds.forEach(id => { if (id) foodIds.add(id); });
            } else if (entry.fastFoodItemId) {
              foodIds.add(entry.fastFoodItemId);
            }
          });

          const foodItems = await FastFood.findAll({
            where: { id: Array.from(foodIds) },
            transaction: t
          });

          let benefits = [];
          const targetPkgId = plan?.benefitPackageId || benefitPackageId || null;
          if (targetPkgId) {
            const packageBenefits = await Benefit.findAll({
              where: { packageId: targetPkgId },
              include: [{ model: Feature, as: 'feature' }],
              transaction: t
            });
            benefits = packageBenefits;
          }
          if (plan?.benefits?.length) {
            benefits = [...benefits, ...plan.benefits];
          }

          const costProjection = await generateCostProjection(
            scheduleToCreate,
            foodItems,
            benefits,
            plan?.billingCycle || billingCycle || 'one_time'
          );

          if (costProjection) {
            sub.costProjectionSnapshot = costProjection;
            await sub.save({ transaction: t });
            console.log(`✅ Cost projection snapshot saved for subscription #${sub.id}`);
          }
        } catch (err) {
          console.error(`⚠️ Failed to generate cost projection snapshot for subscription #${sub.id}:`, err.message);
        }
      }

      // SubscriptionInvoice.paymentMethod ENUM strictly accepts ('wallet', 'mpesa')
      const invoicePaymentMethod = (cleanProofUrl && price > 0)
        ? (String(paymentSubType || paymentMethod || '').toLowerCase().includes('wallet') ? 'wallet' : 'mpesa')
        : (isGuest ? 'mpesa' : 'wallet');

      // Create pending invoice (SubscriptionInvoice.status ENUM strictly accepts 'pending', 'paid', 'failed')
      const invoice = await SubscriptionInvoice.create({
        subscriptionId: sub.id,
        amount: price,
        status: 'pending',
        paymentMethod: invoicePaymentMethod,
        dueDate: now
      }, { transaction: t });

      let customerData = isGuest
        ? { name: guestName, email: guestEmail || null, phone: guestPhone }
        : null;

      if (isGuest) {
        // For guests: paid subscriptions require payment proof and create an Order immediately
        // so they appear in the admin payment verification queue.
        if (cleanProofUrl && price > 0) {
          let resolvedSubType = paymentSubType || 'mpesa_prepay';
          if (resolvedSubType === 'mpesa') resolvedSubType = 'mpesa_prepay';
          else if (resolvedSubType === 'airtel_money') resolvedSubType = 'airtel_money_prepay';
          else if (resolvedSubType === 'bank_transfer') resolvedSubType = 'bank_transfer_prepay';

          const { Order: GuestOrder } = require('../../../database/models.registry');
          await GuestOrder.create({
            userId: null,
            orderNumber: `SUB-${Date.now()}`,
            subscriptionId: sub.id,
            total: price,
            status: 'order_placed',
            paymentMethod: paymentMethod || 'Mobile Money',
            paymentType: 'prepay',
            paymentSubType: resolvedSubType,
            paymentConfirmed: false,
            items: 1,
            paymentProofUrl: cleanProofUrl,
            needsPaymentVerification: true,
            paymentVerificationStatus: 'pending',
            guestData: { name: guestName, phone: guestPhone, email: guestEmail || null }
          }, { transaction: t });
        } else if (price <= 0) {
          invoice.status = 'paid';
          invoice.paidAt = now;
          invoice.paymentReference = `FREE-${Date.now()}`;
          await invoice.save({ transaction: t });
          sub.status = 'Active';
          sub.activatedAt = now;
          await sub.save({ transaction: t });
        }

        console.log(`[Guest Subscription] Created for ${guestName} (${guestPhone}). Token: ${sub.guestManageToken}${cleanProofUrl ? ' — payment proof submitted, order created for admin review' : ''}`);

      } else {
        // Registered user: for prepay subscriptions with payment verification
        if (cleanProofUrl && price > 0) {
          const { Order, User } = require('../../../database/models.registry');

          if (userId) {
            const user = await User.findByPk(userId, {
              attributes: ['id', 'name', 'email', 'phone'],
              transaction: t
            });

            if (user) {
              customerData = {
                name: user.name,
                email: user.email,
                phone: user.phone,
                userId: user.id
              };
            }
          }

          let resolvedSubType = paymentSubType || 'mpesa_prepay';
          if (resolvedSubType === 'mpesa') resolvedSubType = 'mpesa_prepay';
          else if (resolvedSubType === 'airtel_money') resolvedSubType = 'airtel_money_prepay';
          else if (resolvedSubType === 'bank_transfer') resolvedSubType = 'bank_transfer_prepay';

          const orderData = {
            userId: userId,
            orderNumber: `SUB-${Date.now()}`,
            subscriptionId: sub.id,
            total: price,
            status: 'order_placed',
            paymentMethod: paymentMethod || 'Mobile Money',
            paymentType: 'prepay',
            paymentSubType: resolvedSubType,
            paymentConfirmed: false,
            items: 1,
            paymentProofUrl: cleanProofUrl,
            needsPaymentVerification: true,
            paymentVerificationStatus: 'pending',
            guestData: customerData // Store user info for admin visibility
          };

          await Order.create(orderData, { transaction: t });

          // Keep subscription as Pending until payment is verified (invoice stays 'pending')
          sub.status = 'Pending';
          await sub.save({ transaction: t });

        } else {
          // Free plan (100% benefit-covered) or internal wallet charge
          if (price > 0) {
            await BillingService.chargeWallet(
              userId,
              price,
              planId
                ? `Subscription purchase: ${plan.name}`
                : `Custom meal plan subscription (${customSchedule.length} meals/cycle)`,
              { transaction: t }
            );

            invoice.status = 'paid';
            invoice.paidAt = now;
            invoice.paymentReference = `SUB-${Date.now()}`;
            await invoice.save({ transaction: t });
          } else {
            invoice.status = 'paid';
            invoice.paidAt = now;
            invoice.paymentReference = `FREE-${Date.now()}`;
            await invoice.save({ transaction: t });
          }

          // Set Active status
          const trialDays = plan?.trialPeriodDays || 0;
          sub.status = trialDays > 0 ? 'Trial' : 'Active';
          sub.activatedAt = now;
          if (trialDays > 0) {
            const trialExpiry = new Date();
            trialExpiry.setDate(trialExpiry.getDate() + trialDays);
            sub.expiryDate = trialExpiry;
            sub.renewalDate = trialExpiry;
          }
          await sub.save({ transaction: t });

          if (plan?.type === 'seller') {
            await SellerSubscriptionService.reactivateSellerBenefits(userId);
          }
        }
      }

      // Create meal schedule entries if provided.
      // For the custom-schedule path entries may still carry fastFoodItemIds[],
      // so we expand them to one MealSchedule row per dish here too.
      if (scheduleToCreate && scheduleToCreate.length > 0 && sub.id) {
        for (const entry of scheduleToCreate) {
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
              deliveryAddress: entry.deliveryAddress || guestDeliveryAddress || null,
              preferredFastFoodItemId: foodId || null
            }, { transaction: t });
          }
        }
      }

      subscriptionEventBus.emit('SubscriptionCreated', {
        subscriptionId: sub.id,
        userId: userId || null,
        guestPhone: isGuest ? guestPhone : null,
        planId: planId || null,
        status: sub.status,
        isGuest
      });

      return {
        subscription: sub,
        customerName: customerData?.name || null,
        guestManageToken: isGuest ? sub.guestManageToken : null,
        customPrice: isCustomMeal ? price : null,
        finalPrice: price,
        needsPaymentVerification: Boolean(cleanProofUrl && !isInternalStkToken && price > 0)
      };
    });

    // Check for same-day delivery if the subscription was activated immediately
    if (result.subscription && (result.subscription.status === 'Active' || result.subscription.status === 'Trial')) {
      const MealSubscriptionService = require('./MealSubscriptionService');
      const todayDateStr = new Date().toISOString().split('T')[0];

      // Attempt to generate same-day occurrence if applicable
      // We do this non-blocking to avoid holding up the response
      MealSubscriptionService.generateDailyOccurrences(todayDateStr, {
        isSameDay: true,
        subscriptionId: result.subscription.id
      }).catch(err => {
        console.error(`[SubscriptionEngine] Failed to generate same-day occurrences for Sub #${result.subscription.id}:`, err);
      });
    }

    // Real-time alert to admins for new payment verification submissions (Gap #7)
    if (cleanProofUrl && !isInternalStkToken && price > 0) {
      (async () => {
        try {
          const { User } = require('../../../database/models.registry');
          const { createNotification } = require('../../../utils/notificationHelpers');
          const { Op } = require('sequelize');
          const admins = await User.findAll({
            where: { role: { [Op.in]: ['admin', 'superadmin', 'super_admin'] } },
            attributes: ['id']
          });
          const planName = plan ? plan.name : 'Custom Meal Plan';
          const customerName = result.customerName || (userId ? `User #${userId}` : (guestName || 'Guest Customer'));
          const amountFormatted = `KES ${Number(price).toLocaleString()}`;
          admins.forEach(admin => {
            createNotification(
              admin.id,
              '🔔 New Payment Awaiting Verification',
              `${customerName} submitted a payment proof of ${amountFormatted} for "${planName}". Please review it in the Payment Verification queue.`,
              'subscription_payment_pending',
              { subscriptionId: result.subscription.id, amount: price }
            ).catch(err => console.error(`Failed to notify admin ${admin.id}:`, err));
          });
        } catch (adminNotifyErr) {
          console.error('[SubscriptionEngine] Error notifying admin of payment proof:', adminNotifyErr);
        }
      })();
    }

    // ── Notify the customer about their new subscription ──────────────────────────
    // Runs non-blocking so it never delays the API response.
    (async () => {
      try {
        const { sendCustomerNotificationAcrossChannels } = require('../../../utils/notificationHelpers');
        const { User: UserModel } = require('../../../database/models.registry');

        const planName = plan?.name || 'Custom Meal Plan';
        const manageUrl = isGuest
          ? `${process.env.FRONTEND_URL || 'https://comrades360.co.ke'}/guest/subscriptions/${result.subscription.guestManageToken}`
          : `${process.env.FRONTEND_URL || 'https://comrades360.co.ke'}/customer/subscriptions`;

        // Build customer source — guest uses inline fields, registered user is fetched
        let customerSource;
        if (isGuest) {
          customerSource = {
            name: guestName || 'Customer',
            phone: guestPhone || null,
            email: guestEmail || null
          };
        } else if (userId) {
          customerSource = await UserModel.findByPk(userId, { attributes: ['id', 'name', 'email', 'phone'] });
        }

        if (!customerSource) return;

        const customerName = customerSource.name || 'Customer';
        const isPending = result.subscription.status === 'Pending';

        // Template key — either pending verification or immediately active
        const templateKey = isPending ? 'subscriptionPaymentPending' : 'subscriptionCreated';

        const defaultTemplate = isPending
          ? `Hello {name}, your "{planName}" subscription has been received! 🎉\n\nWe've received your payment proof and our team will verify it shortly. You'll be notified once your subscription is activated.\n\n📋 Subscription ID: #{subscriptionId}\n💰 Amount: KES {amount}\n\n${isGuest ? `🔗 Manage your subscription here:\n{manageUrl}` : `📱 View your subscription:\n{manageUrl}`}\n\nThank you for choosing Comrades360!`
          : `Hello {name}, your "{planName}" subscription is now ACTIVE! 🎉\n\n✅ Your subscription has been activated and your meals are being scheduled.\n\n📋 Subscription ID: #{subscriptionId}\n💰 Amount: KES {amount}\n\n${isGuest ? `🔗 Manage your subscription here:\n{manageUrl}` : `📱 View your subscription:\n{manageUrl}`}\n\nWelcome to Comrades360 meal plans! 🍽️`;

        await sendCustomerNotificationAcrossChannels(
          templateKey,
          {
            name: customerName,
            planName,
            subscriptionId: result.subscription.id,
            amount: Number(price).toLocaleString(),
            manageUrl,
            title: isPending ? 'Subscription Received! ⏳' : 'Subscription Active! 🎉',
            type: isPending ? 'info' : 'success',
            defaultTemplate
          },
          customerSource
        );

        console.log(`[SubscriptionEngine] ✅ Customer notification sent for Sub #${result.subscription.id} (${templateKey})`);
      } catch (notifyErr) {
        console.error('[SubscriptionEngine] ⚠️ Failed to send customer subscription notification:', notifyErr.message);
      }
    })();

    return result;
  }

  /**
   * Upgrades a user from one plan to another with prorated billing.
   * Only for registered users with standard plans.
   */
  async upgrade(userId, newPlanId) {
    const newPlan = await Plan.findByPk(newPlanId);
    if (!newPlan) throw new Error('New plan not found');
    if (newPlan.status !== 'Published') throw new Error('New plan is not available');

    const currentSub = await Subscription.findOne({
      where: {
        userId,
        status: ['Active', 'Trial', 'Grace', 'Past Due']
      },
      include: [{
        model: Plan,
        as: 'plan',
        where: { type: newPlan.type }
      }]
    });

    if (!currentSub) {
      return await this.subscribe(userId, { planId: newPlanId });
    }

    if (currentSub.planId === newPlanId) {
      throw new Error('User is already subscribed to this plan');
    }

    // Anti-churn cooldown check: prevent rapid upgrade/downgrade gaming
    if (currentSub.lastPlanChangeAt) {
      const cooldownHours = 24;
      const msSinceLastChange = Date.now() - new Date(currentSub.lastPlanChangeAt).getTime();
      const hoursSinceLastChange = msSinceLastChange / (1000 * 60 * 60);
      if (hoursSinceLastChange < cooldownHours) {
        const remainingHours = Math.ceil(cooldownHours - hoursSinceLastChange);
        throw new Error(`Plan transition cooldown active. You can change plans again in ${remainingHours} hours.`);
      }
    }

    const currentPlan = currentSub.plan;
    const now = new Date();

    return await sequelize.transaction(async (t) => {
      const proratedCredit = BillingService.calculateProratedCredit(currentSub, currentPlan);
      const newPlanPrice = parseFloat(newPlan.price) || 0.00;
      const difference = newPlanPrice - proratedCredit;

      if (difference > 0) {
        await BillingService.chargeWallet(userId, difference, `Upgrade: ${currentPlan.name} -> ${newPlan.name} (Prorated difference)`, { transaction: t });
      } else {
        // Anti-churn protection: downgrades do not pay cash refunds to user wallet.
        // Instead, the new plan takes effect immediately with 0 additional charge.
        console.log(`[SubscriptionEngine] Downgrade ${currentPlan.name} -> ${newPlan.name}. Difference is ${difference}. No wallet cash refund issued to prevent churn exploitation.`);
      }

      await SubscriptionInvoice.create({
        subscriptionId: currentSub.id,
        amount: Math.max(0, difference),
        status: 'paid',
        paymentMethod: 'wallet',
        dueDate: now,
        paidAt: now,
        paymentReference: `UPG-${Date.now()}`
      }, { transaction: t });

      await SubscriptionEvent.create({
        subscriptionId: currentSub.id,
        userId,
        eventType: 'SubscriptionUpgraded',
        oldPlanId: currentPlan.id,
        newPlanId: newPlan.id,
        performedBy: userId,
        reason: 'User executed plan upgrade',
        metadata: { proratedCredit, difference }
      }, { transaction: t });

      const cycleDays = newPlan.billingCycle === 'weekly' ? 7 : (newPlan.billingCycle === 'monthly' ? 30 : 1);
      const newExpiryDate = new Date();
      newExpiryDate.setDate(newExpiryDate.getDate() + cycleDays);

      currentSub.planId = newPlan.id;
      currentSub.status = newPlan.trialPeriodDays > 0 ? 'Trial' : 'Active';
      currentSub.startDate = now;
      currentSub.expiryDate = newExpiryDate;
      currentSub.renewalDate = newExpiryDate;
      currentSub.lastPlanChangeAt = new Date();
      await currentSub.save({ transaction: t });

      return currentSub;
    });
  }

  /**
   * Cancels a subscription. Supports both user and guest (by token).
   * Now includes an option for automated wallet proration.
   */
  async cancel(subscriptionId, userId = null, guestManageToken = null, reason = 'User requested cancellation', issueRefund = false, isAdmin = false) {
    const where = { id: subscriptionId };

    if (!isAdmin) {
      if (userId) where.userId = userId;
      else if (guestManageToken) where.guestManageToken = guestManageToken.trim();
      else throw new Error('Either userId, guestManageToken, or isAdmin is required to cancel');
    }

    return await sequelize.transaction(async (t) => {
      const sub = await Subscription.findOne({ where, transaction: t });
      if (!sub) throw new Error('Subscription not found');

      // Check if guest token has expired
      if (guestManageToken && sub.guestManageTokenExpiresAt && new Date(sub.guestManageTokenExpiresAt) < new Date()) {
        throw new Error('Guest subscription management link has expired.');
      }

      sub.autoRenew = false;
      sub.status = 'Cancelled';
      sub.cancelledAt = new Date();
      sub.cancellationReason = reason;
      sub.cancelledBy = isAdmin ? 'admin' : (guestManageToken ? 'guest' : 'customer');

      // Keep token valid for 30 days after cancellation so guest can still view their cancelled subscription
      if (sub.guestManageToken) {
        const postCancelExpiry = new Date();
        postCancelExpiry.setDate(postCancelExpiry.getDate() + 30);
        if (!sub.guestManageTokenExpiresAt || sub.guestManageTokenExpiresAt > postCancelExpiry) {
          sub.guestManageTokenExpiresAt = postCancelExpiry;
        }
      }

      await sub.save({ transaction: t });

      if (userId) {
        await SubscriptionEvent.create({
          subscriptionId: sub.id,
          userId: sub.userId || userId,
          eventType: 'SubscriptionCancelled',
          performedBy: userId,
          reason
        }, { transaction: t });
      }

      const plan = sub.planId ? await Plan.findByPk(sub.planId, { transaction: t }) : null;
      if (plan && plan.type === 'seller' && sub.userId) {
        await SellerSubscriptionService.suspendSellerBenefits(sub.userId);
      }

      let processedRefundAmount = 0;

      // Handle Automated Refund
      if (issueRefund && sub.userId && (plan?.type === 'meal' || sub.customPrice)) {
        const { MealOccurrence } = require('../../../database/models.registry');

        // Find unfulfilled occurrences
        const unfulfilled = await MealOccurrence.findAll({
          where: {
            subscriptionId: sub.id,
            status: ['scheduled', 'pending']
          },
          transaction: t
        });

        // Cancel the occurrences
        for (const occ of unfulfilled) {
          occ.status = 'cancelled';
          await occ.save({ transaction: t });
        }

        // Determine total original price paid for this subscription cycle
        let totalPaid = 0;
        if (sub.costProjectionSnapshot?.totals?.finalTotal) {
          totalPaid = parseFloat(sub.costProjectionSnapshot.totals.finalTotal) || 0;
        } else if (sub.customPrice) {
          totalPaid = parseFloat(sub.customPrice) || 0;
        } else if (plan?.price) {
          totalPaid = parseFloat(plan.price) || 0;
        }

        // Anti double-dipping: calculate maximum remaining refundable balance
        const alreadyRefunded = parseFloat(sub.totalRefunded) || 0;
        const maxRefundable = Math.max(0, totalPaid - alreadyRefunded);

        if (maxRefundable > 0 && totalPaid > 0) {
          // Calculate prorated remaining duration
          const now = new Date();
          const expiry = new Date(sub.expiryDate);
          const start = new Date(sub.startDate);
          const totalDuration = expiry.getTime() - start.getTime();
          const remainingDuration = expiry.getTime() - now.getTime();

          let proratedRefund = 0;
          if (totalDuration > 0 && remainingDuration > 0) {
            const fraction = Math.min(1, Math.max(0, remainingDuration / totalDuration));
            proratedRefund = parseFloat((totalPaid * fraction).toFixed(2));
          }

          // Strict cap at max refundable balance to eliminate double-refunds
          const finalRefundAmount = Math.min(proratedRefund, maxRefundable);

          if (finalRefundAmount > 0) {
            await BillingService.creditWallet(
              sub.userId,
              finalRefundAmount,
              `Refund for cancelled subscription #${sub.id} - Reason: ${reason}`,
              { transaction: t }
            );

            sub.totalRefunded = alreadyRefunded + finalRefundAmount;
            await sub.save({ transaction: t });
            processedRefundAmount = finalRefundAmount;
          }
        }
      }

      subscriptionEventBus.emit('SubscriptionCancelled', {
        subscriptionId: sub.id,
        userId: sub.userId || userId || null,
        refundAmount: processedRefundAmount,
        reason
      });

      return sub;
    });
  }

  /**
   * Find a guest's subscription by their manage token (for the guest manager page).
   */
  async getByGuestToken(token) {
    if (!token || typeof token !== 'string' || token.trim().length === 0) {
      throw new Error('Valid guest manage token is required');
    }

    const { Plan, Order } = require('../../../database/models.registry');

    const sub = await Subscription.findOne({
      where: { guestManageToken: token.trim() },
      include: [
        { model: MealSchedule, as: 'schedules' },
        { model: Plan, as: 'plan', required: false },
        {
          model: Order,
          as: 'orders',
          attributes: ['id', 'paymentVerificationStatus', 'paymentRejectionReason', 'total', 'paymentProofUrl', 'createdAt'],
          required: false
        }
      ]
    });
    if (!sub) throw new Error('Subscription not found. Invalid or expired token.');

    if (sub.guestManageTokenExpiresAt && new Date(sub.guestManageTokenExpiresAt) < new Date()) {
      throw new Error('Guest subscription management link has expired. Please contact support.');
    }

    return sub;
  }
}

module.exports = new SubscriptionEngine();
