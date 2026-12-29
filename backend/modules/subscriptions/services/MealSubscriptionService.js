const {
  MealSchedule,
  MealOccurrence,
  Subscription,
  Plan,
  FastFood,
  Order,
  OrderItem,
  PlatformConfig,
  sequelize
} = require('../../../database/models.registry');
const BillingService = require('./BillingService');
const BenefitService = require('./BenefitService');
const UsageService = require('./UsageService');
const CashbackService = require('./CashbackService');
const subscriptionEventBus = require('../events/subscriptionEvents');
const { Op } = require('sequelize');

class MealSubscriptionService {
  /**
   * Helper to get current Date in Africa/Nairobi wall-clock time
   */
  getNairobiWallClockTime() {
    const now = new Date();
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Africa/Nairobi',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    });
    const parts = formatter.formatToParts(now);
    const m = {};
    parts.forEach(p => m[p.type] = p.value);
    return new Date(`${m.year}-${m.month}-${m.day}T${m.hour}:${m.minute}:${m.second}`);
  }

  /**
   * Overwrites/Saves the weekly schedule for a subscription.
   * Enforces price allowance validation for custom plans and refreshes cost projection snapshot.
   */
  async saveSchedule(subscriptionId, userId, scheduleList) {
    const sub = await Subscription.findOne({
      where: { id: subscriptionId, userId },
      include: [{ model: Plan, as: 'plan' }]
    });
    if (!sub) throw new Error('Subscription not found');

    const { Benefit, Feature } = require('../../../database/models.registry');
    const { generateCostProjection } = require('../utils/costProjectionCalculator');

    // 1. Normalise schedule entries and collect food IDs
    const normalizedEntries = [];
    const foodIds = new Set();
    for (const item of scheduleList) {
      const ids = item.preferredFastFoodItemIds?.length
        ? item.preferredFastFoodItemIds
        : item.preferredFastFoodItemId
          ? [item.preferredFastFoodItemId]
          : [null];

      for (const foodId of ids) {
        if (foodId) foodIds.add(foodId);
        normalizedEntries.push({
          dayOfWeek: item.dayOfWeek.toLowerCase(),
          mealTimeType: item.mealTimeType.toLowerCase(),
          preferredTime: item.preferredTime,
          pickupStationId: item.pickupStationId || null,
          deliveryAddress: item.deliveryAddress || null,
          preferredFastFoodItemId: foodId || null
        });
      }
    }

    const foodItems = await FastFood.findAll({
      where: { id: Array.from(foodIds) }
    });
    const foodPriceMap = {};
    foodItems.forEach(f => {
      foodPriceMap[f.id] = parseFloat(f.basePrice) || 0;
    });

    let newSchedulePrice = 0;
    normalizedEntries.forEach(entry => {
      if (entry.preferredFastFoodItemId && foodPriceMap[entry.preferredFastFoodItemId] !== undefined) {
        newSchedulePrice += foodPriceMap[entry.preferredFastFoodItemId];
      }
    });

    // 2. Custom plan price validation: prevent tampering by expanding schedule beyond paid customPrice
    if (!sub.planId && sub.customPrice != null) {
      const maxAllowed = parseFloat(sub.customPrice) || 0;
      if (newSchedulePrice > maxAllowed) {
        throw new Error(`Updated meal schedule total (KES ${newSchedulePrice.toFixed(2)}) exceeds the paid allowance for this subscription (KES ${maxAllowed.toFixed(2)}). Please adjust your selections.`);
      }
    }

    return await sequelize.transaction(async (t) => {
      // Clear existing schedule
      await MealSchedule.destroy({
        where: { subscriptionId },
        transaction: t
      });

      const created = [];
      for (const schedData of normalizedEntries) {
        const sched = await MealSchedule.create({
          subscriptionId,
          ...schedData
        }, { transaction: t });
        created.push(sched);
      }

      // Update cost projection snapshot to prevent staleness
      try {
        let benefits = [];
        if (sub.plan?.benefitPackageId) {
          benefits = await Benefit.findAll({
            where: { packageId: sub.plan.benefitPackageId },
            include: [{ model: Feature, as: 'feature' }],
            transaction: t
          });
        }
        if (sub.plan?.benefits?.length) {
          benefits = [...benefits, ...sub.plan.benefits];
        }

        const costProjection = await generateCostProjection(
          created.map(c => ({
            dayOfWeek: c.dayOfWeek,
            mealTimeType: c.mealTimeType,
            preferredTime: c.preferredTime,
            fastFoodItemId: c.preferredFastFoodItemId,
            pickupStationId: c.pickupStationId,
            deliveryAddress: c.deliveryAddress
          })),
          foodItems,
          benefits,
          sub.plan?.billingCycle || 'weekly'
        );

        if (costProjection) {
          sub.costProjectionSnapshot = costProjection;
          await sub.save({ transaction: t });
        }
      } catch (snapshotErr) {
        console.warn(`[saveSchedule] Could not refresh cost projection snapshot: ${snapshotErr.message}`);
      }

      return created;
    });
  }

  /**
   * Generates Meal Occurrence records and placing orders for a specific date (e.g., tomorrow)
   */
  async generateDailyOccurrences(dateString, options = {}) {
    const targetDate = new Date(dateString);
    const dayOfWeek = targetDate.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase(); // 'monday', etc.

    console.log(`[MealGen] Generating occurrences for date: ${dateString} (${dayOfWeek}), options:`, options);

    // Build query for active subscriptions.
    // Meal subscriptions require upfront payment — ONLY generate orders for
    // 'Active' and 'Trial' statuses. 'Grace' / 'Past Due' mean payment is
    // overdue; generating orders would create unfunded fulfilment obligations.
    const subWhere = {
      status: ['Active', 'Trial']
    };
    if (options.subscriptionId) {
      subWhere.id = options.subscriptionId;
    }

    // Find all active subscriptions (either meal templates or custom meal subscriptions)
    const activeSubs = await Subscription.findAll({
      where: subWhere,
      include: [{
        model: Plan,
        as: 'plan',
        required: false // Left join: custom plans don't have planId
      }]
    });

    // Filter only those that are meal subscriptions (either custom or explicit meal templates).
    // When a specific subscriptionId was requested (admin retry), allow all statuses through.
    const mealSubs = activeSubs.filter(sub => {
      const isMealType = !sub.planId || sub.plan?.type === 'meal';
      if (!isMealType) return false;
      if (!options.subscriptionId && !['Active', 'Trial'].includes(sub.status)) {
        console.log(`[MealGen] Skipping Sub #${sub.id} — status '${sub.status}' is not eligible for meal generation.`);
        return false;
      }
      return true;
    });


    const results = [];

    // Grab config for standard base delivery fee
    const deliveryFeeConfig = await PlatformConfig.findOne({ where: { key: 'standard_fastfood_delivery_fee' } });
    const fallbackDeliveryFee = deliveryFeeConfig ? parseFloat(deliveryFeeConfig.value) : 50.00;

    // Grab config for same-day cutoff
    const cutoffConfig = await PlatformConfig.findOne({ where: { key: 'meal_subscription_skip_cutoff_minutes' } });
    const cutoffMinutes = cutoffConfig ? parseInt(cutoffConfig.value) : 40;

    for (const sub of mealSubs) {
      // Find matching schedules for this weekday or specific date
      const schedules = await MealSchedule.findAll({
        where: {
          subscriptionId: sub.id,
          dayOfWeek: {
            [Op.in]: [dayOfWeek, dateString]
          }
        }
      });

      if (schedules.length === 0) continue;

      // Group schedules by delivery time & location to merge into single trips
      const groupedSchedules = {};

      for (const sched of schedules) {
        // Prevent duplicate generation
        const existing = await MealOccurrence.findOne({
          where: {
            subscriptionId: sub.id,
            mealScheduleId: sched.id,
            date: dateString
          }
        });

        if (existing) {
          console.log(`[MealGen] Occurrence already exists for Sub #${sub.id}, Sched #${sched.id} on ${dateString}`);
          continue;
        }

        const key = `${sched.preferredTime}_${sched.pickupStationId || 'del'}_${sched.deliveryAddress || 'noaddr'}`;
        if (!groupedSchedules[key]) groupedSchedules[key] = [];
        groupedSchedules[key].push(sched);
      }

      // Process each grouped slot (e.g., Friday 19:00 Delivery to Hostel A)
      for (const key in groupedSchedules) {
        const group = groupedSchedules[key];

        await sequelize.transaction(async (t) => {
          // Double check within transaction with row lock: ensure no occurrence was created concurrently
          const validGroup = [];
          for (const sched of group) {
            const alreadyExists = await MealOccurrence.findOne({
              where: {
                subscriptionId: sub.id,
                mealScheduleId: sched.id,
                date: dateString
              },
              transaction: t,
              lock: t.LOCK ? t.LOCK.UPDATE : true
            });
            if (!alreadyExists) {
              validGroup.push(sched);
            } else {
              console.log(`[MealGen] Occurrence already generated by concurrent task for Sub #${sub.id}, Sched #${sched.id} on ${dateString}`);
            }
          }

          if (validGroup.length === 0) return;

          // Pre-load benefits
          const freeMealsBenefit = await BenefitService.getActiveBenefit(sub, 'free_meals');
          const freeDeliveryBenefit = await BenefitService.getActiveBenefit(sub, 'free_delivery') || await BenefitService.getActiveBenefit(sub, 'reduced_delivery_fee');
          // Check for both 'meal_discount' and 'disc' feature codes
          const mealDiscountBenefit = await BenefitService.getActiveBenefit(sub, 'meal_discount') || await BenefitService.getActiveBenefit(sub, 'disc');

          // Debug logging
          console.log(`[MealGen] Subscription ${sub.id} benefits check:`);
          console.log(`  - Free Meals: ${!!freeMealsBenefit}`);
          console.log(`  - Free Delivery: ${!!freeDeliveryBenefit}`);
          console.log(`  - Meal Discount: ${!!mealDiscountBenefit}`);
          if (mealDiscountBenefit) {
            console.log(`  - Meal Discount Details:`, JSON.stringify(mealDiscountBenefit.value));
          }

          const hasFreeDelivery = !!freeDeliveryBenefit;
          const isFreeDeliveryUnlimited = !freeDeliveryBenefit?.value?.limit && !freeDeliveryBenefit?.value?.maxFreeDeliveries;
          const freeDeliveryCode = freeDeliveryBenefit?.featureCode || freeDeliveryBenefit?.feature?.code || 'free_delivery';
          const mealDiscountPct = mealDiscountBenefit?.value?.discountPercent || mealDiscountBenefit?.value?.amount || 0;

          // Resolve items and base prices
          let totalBaseFoodPrice = 0;
          let finalFoodPrice = 0;
          let calculatedDeliveryFee = 0;

          const itemsData = [];
          const vendorQuantities = {};
          const vendorBaseFees = {};

          for (const sched of validGroup) {
            let fastFoodItem = null;
            if (sched.preferredFastFoodItemId) {
              fastFoodItem = await FastFood.findByPk(sched.preferredFastFoodItemId, { transaction: t });
            }

            if (!fastFoodItem) {
              console.warn(`[MealGen] No fast food item matched for Schedule #${sched.id}. Order creation deferred.`);
              continue; // Defer if item missing
            }

            const basePrice = parseFloat(fastFoodItem.basePrice) || 0;
            totalBaseFoodPrice += basePrice;

            itemsData.push({ sched, fastFoodItem, basePrice });

            // Fast Food Delivery Fee Calculation prep
            const vendorKey = fastFoodItem.vendor || fastFoodItem.sellerId || 'unknown';
            vendorQuantities[vendorKey] = (vendorQuantities[vendorKey] || 0) + 1; // 1 qty per scheduled meal
            if (vendorBaseFees[vendorKey] === undefined) {
              const resolvedFee = fastFoodItem.readyToOrderDeliveryFee ?? fastFoodItem.prepareOnOrderDeliveryFee ?? fastFoodItem.deliveryFee ?? fallbackDeliveryFee;
              vendorBaseFees[vendorKey] = parseFloat(resolvedFee);
            }
          }

          if (itemsData.length === 0) {
            return; // Nothing valid to order in this group
          }

          // Apply fast food incremental fees
          for (const vendorKey in vendorQuantities) {
            const qty = vendorQuantities[vendorKey];
            const baseFee = vendorBaseFees[vendorKey] || 0;
            const incrementalFee = baseFee + (baseFee * 0.55 * Math.max(0, qty - 1));
            calculatedDeliveryFee += incrementalFee;
          }

          let deliveryFee = calculatedDeliveryFee;

          // 1. Calculate Food Price and Deduct Free Meals Usage
          for (const item of itemsData) {
            let itemPrice = item.basePrice;
            let usedFreeMeal = false;

            // Try Free Meal (At most 1 free meal voucher applied per scheduled dish to prevent stacking exploits)
            if (freeMealsBenefit) {
              const remainingFreeMeals = await UsageService.getRemaining(sub.id, 'free_meals', { transaction: t });
              if (remainingFreeMeals > 0) {
                const maxMealValue = parseFloat(freeMealsBenefit.value?.maxMealValue) || 0;
                // If maxMealValue is defined and > 0, discount is capped at maxMealValue; otherwise full item price
                const discount = maxMealValue > 0 ? Math.min(itemPrice, maxMealValue) : itemPrice;
                itemPrice = Math.max(0, itemPrice - discount);

                try {
                  await UsageService.trackUsage(sub.id, 'free_meals', 1, { transaction: t });
                  usedFreeMeal = true;
                } catch (err) {
                  console.log(`[MealGen] Warning: Could not track free_meals usage: ${err.message}`);
                }
              }
            }

            // If didn't use free meal, try meal discount (with min order check)
            if (!usedFreeMeal && mealDiscountPct > 0) {
              const minOrderForDiscount = mealDiscountBenefit.value?.conditions?.minOrderValue || mealDiscountBenefit.value?.minOrderValue || 0;
              console.log(`[MealGen] Discount check: totalBaseFoodPrice=${totalBaseFoodPrice}, minOrder=${minOrderForDiscount}, discountPct=${mealDiscountPct}`);
              if (totalBaseFoodPrice >= minOrderForDiscount) {
                const discountAmount = (item.basePrice * mealDiscountPct) / 100;
                itemPrice = Math.max(0, item.basePrice - discountAmount);
                console.log(`[MealGen] Discount applied: ${item.basePrice} -> ${itemPrice} (saved ${discountAmount})`);
              } else {
                console.log(`[MealGen] Discount NOT applied: order total below minimum`);
              }
            }

            item.finalPrice = itemPrice;
            finalFoodPrice += itemPrice;
          }

          // 2. Calculate Delivery Fee and Deduct Free Delivery Usage
          if (hasFreeDelivery) {
            const remainingFreeDeliveries = isFreeDeliveryUnlimited ? Infinity : await UsageService.getRemaining(sub.id, freeDeliveryCode, { transaction: t });
            if (remainingFreeDeliveries > 0) {
              const minOrder = freeDeliveryBenefit.value?.conditions?.minOrderValue || freeDeliveryBenefit.value?.minOrderValue || 0;
              if (totalBaseFoodPrice >= minOrder) {
                // Support both 'discountPercent' and 'amount' field names for compatibility
                const discountPct = freeDeliveryBenefit.value?.discountPercent || freeDeliveryBenefit.value?.amount;
                if (discountPct !== undefined && discountPct > 0 && discountPct < 100) {
                  const discountAmount = (deliveryFee * discountPct) / 100;
                  deliveryFee = Math.max(0, deliveryFee - discountAmount);
                  if (!isFreeDeliveryUnlimited) {
                    try {
                      await UsageService.trackUsage(sub.id, freeDeliveryCode, 1, { transaction: t });
                    } catch (err) {
                      console.log(`[MealGen] Warning: Could not track usage for ${freeDeliveryCode}: ${err.message}`);
                    }
                  }
                } else {
                  deliveryFee = 0;
                  if (!isFreeDeliveryUnlimited) {
                    try {
                      await UsageService.trackUsage(sub.id, freeDeliveryCode, 1, { transaction: t });
                    } catch (err) {
                      console.log(`[MealGen] Warning: Could not track usage for ${freeDeliveryCode}: ${err.message}`);
                    }
                  }
                }
              }
            }
          }

          // 3. Create Grouped Order
          const orderNumber = `MEAL-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
          const firstSched = itemsData[0].sched; // Shared routing config

          // Evaluate same-day delay using Nairobi wall-clock time
          let trackingMessage = 'Subscription meal order generated';
          if (options.isSameDay) {
            const [hours, minutes] = firstSched.preferredTime.split(':').map(Number);
            const nairobiNow = this.getNairobiWallClockTime();
            const deliveryTime = new Date(nairobiNow.getFullYear(), nairobiNow.getMonth(), nairobiNow.getDate(), hours, minutes, 0, 0);

            const differenceMinutes = (deliveryTime.getTime() - nairobiNow.getTime()) / (1000 * 60);

            if (differenceMinutes < cutoffMinutes) {
              trackingMessage = 'Subscription activated near meal time. Delivery schedule adjusted by +1 hour to allow for preparation.';
              console.log(`[MealGen] Same-day order delayed by 1 hour for Sub #${sub.id}`);
            }
          }

          const order = await Order.create({
            userId: sub.userId,
            subscriptionId: sub.id,
            sellerId: itemsData[0]?.fastFoodItem?.vendor || itemsData[0]?.fastFoodItem?.sellerId || null,
            items: itemsData.length,
            deliveryTimePreference: firstSched.preferredTime || null,
            estimatedDelivery: new Date(`${dateString}T${firstSched.preferredTime || '12:00'}:00`),
            deliveryNotes: `${(firstSched.mealTimeType || 'MEAL').toUpperCase()} - Scheduled Delivery for ${dateString} at ${firstSched.preferredTime || ''}`,
            orderNumber,
            checkoutGroupId: orderNumber,
            checkoutOrderNumber: orderNumber,
            status: 'order_placed',
            paymentMethod: 'wallet',
            paymentType: 'subscription',
            paymentConfirmed: true,
            deliveryMethod: firstSched.pickupStationId ? 'pick_station' : 'direct_delivery',
            pickStation: firstSched.pickupStationId || null,
            total: finalFoodPrice + deliveryFee,
            deliveryFee: deliveryFee,
            deliveryAddress: firstSched.deliveryAddress || 'Hostel Delivery',
            trackingUpdates: JSON.stringify([{
              status: 'order_placed',
              message: trackingMessage,
              timestamp: new Date().toISOString()
            }])
            // Note: Cashback will be automatically processed when order status changes to 'delivered' or 'completed'
          }, { transaction: t });

          // 4. Create OrderItems & Occurrences
          for (const item of itemsData) {
            const { sched, fastFoodItem, basePrice, finalPrice } = item;

            await OrderItem.create({
              orderId: order.id,
              fastFoodId: fastFoodItem.id,
              name: fastFoodItem.name,
              quantity: 1,
              price: finalPrice,
              basePrice: basePrice,
              deliveryFee: 0.00 // Represented at order level
            }, { transaction: t });

            const occurrence = await MealOccurrence.create({
              subscriptionId: sub.id,
              mealScheduleId: sched.id,
              date: dateString,
              status: 'scheduled',
              deliveryAddress: sched.deliveryAddress,
              pickupStationId: sched.pickupStationId,
              orderId: order.id // Linked to grouped order!
            }, { transaction: t });

            subscriptionEventBus.emit('MealRedeemed', {
              subscriptionId: sub.id,
              userId: sub.userId,
              occurrenceId: occurrence.id,
              orderId: order.id,
              date: dateString
            });

            results.push({ occurrenceId: occurrence.id, orderCreated: true, orderId: order.id });
          }
        });
      }
    }

    return results;
  }

  /**
   * Skips a meal occurrence if within cutoff and refunds the meal value to Wallet.
   */
  async skipMeal(occurrenceId, userId = null, guestManageToken = null) {
    const occurrence = await MealOccurrence.findByPk(occurrenceId, {
      include: [{
        model: Subscription,
        as: 'subscription'
      }]
    });

    if (!occurrence) throw new Error('Meal occurrence not found');

    if (userId) {
      if (occurrence.subscription.userId !== userId) throw new Error('Unauthorized');
    } else if (guestManageToken) {
      if (occurrence.subscription.guestManageToken !== guestManageToken.trim()) {
        throw new Error('Unauthorized guest token for this meal occurrence');
      }
      if (occurrence.subscription.guestManageTokenExpiresAt && new Date(occurrence.subscription.guestManageTokenExpiresAt) < new Date()) {
        throw new Error('Guest management link has expired');
      }
    } else {
      throw new Error('Authentication or valid guest token required to skip meal');
    }

    if (occurrence.status !== 'scheduled') throw new Error(`Cannot skip meal in '${occurrence.status}' status`);

    // Verify cutoff window from Config using Nairobi wall-clock time
    const configRecord = await PlatformConfig.findOne({ where: { key: 'meal_subscription_skip_cutoff_minutes' } });
    const cutoffMinutes = configRecord ? parseInt(configRecord.value) : 40;

    const schedule = await MealSchedule.findByPk(occurrence.mealScheduleId);
    if (!schedule) throw new Error('Schedule not found');

    const [hours, minutes] = schedule.preferredTime.split(':').map(Number);
    const dateParts = String(occurrence.date).split('-').map(Number);
    const deliveryTime = new Date(dateParts[0], dateParts[1] - 1, dateParts[2], hours, minutes, 0, 0);

    const nairobiNow = this.getNairobiWallClockTime();
    const differenceMs = deliveryTime.getTime() - nairobiNow.getTime();
    const differenceMinutes = differenceMs / (1000 * 60);

    if (differenceMinutes < cutoffMinutes) {
      throw new Error(`Cannot skip meal. Cutoff limit is ${cutoffMinutes} minutes before delivery.`);
    }

    // Load refund value for this specific meal occurrence (schedule already loaded above)
    let refundAmount = 0;

    if (schedule && schedule.preferredFastFoodItemId) {
      // For custom plans: refund the exact food item price
      const foodItem = await FastFood.findByPk(schedule.preferredFastFoodItemId, {
        attributes: ['id', 'basePrice']
      });
      if (foodItem) refundAmount = parseFloat(foodItem.basePrice) || 0;
    } else if (occurrence.subscription.planId) {
      // For template plans: refund prorated plan price
      const plan = await Plan.findByPk(occurrence.subscription.planId);
      if (plan) {
        const divisor = plan.billingCycle === 'weekly' ? 5 : (plan.billingCycle === 'monthly' ? 20 : 1);
        refundAmount = parseFloat((parseFloat(plan.price) / divisor).toFixed(2));
      }
    } else if (occurrence.subscription.customPrice) {
      // Fallback: split total customPrice evenly across the cycle
      const sub = occurrence.subscription;
      const billingCycle = sub.billingCycle || 'weekly';
      const divisor = billingCycle === 'weekly' ? 5 : (billingCycle === 'monthly' ? 20 : 1);
      refundAmount = parseFloat((parseFloat(sub.customPrice) / divisor).toFixed(2));
    }

    await sequelize.transaction(async (t) => {
      occurrence.status = 'skipped';
      await occurrence.save({ transaction: t });

      // Cancel the order if generated
      if (occurrence.orderId) {
        const order = await Order.findByPk(occurrence.orderId, { transaction: t });
        if (order) {
          order.status = 'cancelled';
          await order.save({ transaction: t });
        }
      }

      // Credit wallet and track cumulative refund
      if (occurrence.subscription.userId && refundAmount > 0) {
        await BillingService.creditWallet(
          occurrence.subscription.userId,
          refundAmount,
          `Refund for skipped meal occurrence on ${occurrence.date}`,
          { transaction: t }
        );

        // Accumulate totalRefunded on subscription to prevent double-dipping upon cancellation
        const sub = occurrence.subscription;
        sub.totalRefunded = (parseFloat(sub.totalRefunded) || 0) + refundAmount;
        await sub.save({ transaction: t });
      }

      // Log subscription event
      subscriptionEventBus.emit('MealSkipped', {
        subscriptionId: occurrence.subscriptionId,
        userId,
        occurrenceId: occurrence.id,
        refundAmount
      });
    });

    return { skipped: true, refundAmount };
  }

  /**
   * Updates delivery address for a single occurrence if within cutoff.
   */
  async updateOccurrenceAddress(occurrenceId, userId, deliveryAddress, pickupStationId = null) {
    const occurrence = await MealOccurrence.findByPk(occurrenceId, {
      include: [{
        model: Subscription,
        as: 'subscription'
      }]
    });

    if (!occurrence) throw new Error('Meal occurrence not found');
    if (occurrence.subscription.userId !== userId) throw new Error('Unauthorized');
    if (occurrence.status !== 'scheduled') throw new Error('Cannot redirect a processed meal');

    // Cutoff validation
    const configRecord = await PlatformConfig.findOne({ where: { key: 'meal_subscription_skip_cutoff_minutes' } });
    const cutoffMinutes = configRecord ? parseInt(configRecord.value) : 40;

    const schedule = await MealSchedule.findByPk(occurrence.mealScheduleId);
    if (!schedule) throw new Error('Schedule not found');

    const [hours, minutes] = (occurrence.preferredTime || schedule.preferredTime || '12:00').split(':').map(Number);
    const dateParts = String(occurrence.date).split('-').map(Number);
    const deliveryTime = new Date(dateParts[0], dateParts[1] - 1, dateParts[2], hours, minutes, 0, 0);

    const nairobiNow = this.getNairobiWallClockTime();
    const differenceMinutes = (deliveryTime.getTime() - nairobiNow.getTime()) / (1000 * 60);

    if (differenceMinutes < cutoffMinutes) {
      throw new Error(`Cannot modify delivery address. Cutoff limit is ${cutoffMinutes} minutes before delivery.`);
    }

    await sequelize.transaction(async (t) => {
      occurrence.deliveryAddress = deliveryAddress;
      occurrence.pickupStationId = pickupStationId || null;
      await occurrence.save({ transaction: t });

      // Update Order record if it exists
      if (occurrence.orderId) {
        const order = await Order.findByPk(occurrence.orderId, { transaction: t });
        if (order) {
          order.deliveryAddress = deliveryAddress;
          order.pickStation = pickupStationId || null;
          order.deliveryMethod = pickupStationId ? 'pick_station' : 'direct_delivery';
          await order.save({ transaction: t });
        }
      }
    });

    return occurrence;
  }

  /**
   * Reschedules a meal occurrence to a new date and/or time.
   */
  async rescheduleMeal(occurrenceId, userId, { date, time, mealTimeType }) {
    const occurrence = await MealOccurrence.findByPk(occurrenceId, {
      include: [
        { model: Subscription, as: 'subscription' },
        { model: MealSchedule, as: 'schedule', include: [{ model: FastFood, as: 'preferredFastFoodItem' }] },
        { model: Order, as: 'order' }
      ]
    });

    if (!occurrence) throw new Error('Meal occurrence not found');
    if (occurrence.subscription.userId !== userId) throw new Error('Unauthorized');
    if (occurrence.status !== 'scheduled') {
      throw new Error(`Cannot reschedule meal in '${occurrence.status}' status`);
    }

    // Cutoff validation for current delivery time
    const configRecord = await PlatformConfig.findOne({ where: { key: 'meal_subscription_skip_cutoff_minutes' } });
    const cutoffMinutes = configRecord ? parseInt(configRecord.value) : 40;

    const currentPreferredTime = occurrence.preferredTime || occurrence.schedule?.preferredTime || '12:00';
    const [hours, minutes] = currentPreferredTime.split(':').map(Number);
    const dateParts = String(occurrence.date).split('-').map(Number);
    const deliveryTime = new Date(dateParts[0], dateParts[1] - 1, dateParts[2], hours || 12, minutes || 0, 0, 0);

    const nairobiNow = this.getNairobiWallClockTime();
    const differenceMinutes = (deliveryTime.getTime() - nairobiNow.getTime()) / (1000 * 60);

    if (differenceMinutes < cutoffMinutes) {
      throw new Error(`Cannot reschedule meal. Cutoff limit is ${cutoffMinutes} minutes before scheduled delivery.`);
    }

    const newDate = date || occurrence.date;
    const newTime = time || occurrence.preferredTime || occurrence.schedule?.preferredTime || '12:30';
    const newType = mealTimeType || occurrence.mealTimeType || occurrence.schedule?.mealTimeType || 'lunch';

    // Validate new target date/time is in the future
    const newDateParts = String(newDate).split('-').map(Number);
    const [newH, newM] = String(newTime).split(':').map(Number);
    const newDeliveryTime = new Date(newDateParts[0], newDateParts[1] - 1, newDateParts[2], newH || 12, newM || 0, 0, 0);

    const newDifferenceMinutes = (newDeliveryTime.getTime() - nairobiNow.getTime()) / (1000 * 60);
    if (newDifferenceMinutes < cutoffMinutes) {
      throw new Error(`The selected delivery time must be at least ${cutoffMinutes} minutes from now.`);
    }

    // Check unique index if date changes: ['subscriptionId', 'mealScheduleId', 'date']
    if (newDate !== occurrence.date) {
      const existing = await MealOccurrence.findOne({
        where: {
          subscriptionId: occurrence.subscriptionId,
          mealScheduleId: occurrence.mealScheduleId,
          date: newDate,
          status: { [Op.ne]: 'cancelled' },
          id: { [Op.ne]: occurrence.id }
        }
      });
      if (existing) {
        throw new Error(`You already have a scheduled delivery on ${newDate} for this subscription meal slot.`);
      }
    }

    await sequelize.transaction(async (t) => {
      occurrence.date = newDate;
      occurrence.preferredTime = newTime;
      occurrence.mealTimeType = newType;
      await occurrence.save({ transaction: t });

      // Update linked Order if exists
      if (occurrence.orderId) {
        const order = await Order.findByPk(occurrence.orderId, { transaction: t });
        if (order) {
          order.deliveryTimePreference = newTime;
          order.estimatedDelivery = new Date(`${newDate}T${newTime}:00`);
          order.deliveryNotes = `${newType.toUpperCase()} - Rescheduled Delivery for ${newDate} at ${newTime}`;
          await order.save({ transaction: t });
        }
      }

      // Log subscription event
      subscriptionEventBus.emit('MealRescheduled', {
        subscriptionId: occurrence.subscriptionId,
        userId,
        occurrenceId: occurrence.id,
        newDate,
        newTime,
        newType
      });
    });

    return occurrence;
  }

  /**
   * Reconciles and ensures that a subscription has all occurrences generated
   * from its startDate up to tomorrow (or expiryDate, whichever is earlier).
   * Safe and idempotent: skips any occurrences that already exist.
   * This guarantees that even if the server was turned off or downtime occurred,
   * all missed past and upcoming delivery orders are automatically populated.
   */
  async ensureOccurrencesUpToDate(subscription) {
    if (!subscription || !['Active', 'Trial'].includes(subscription.status)) {
      return 0;
    }

    const isMealType = !subscription.planId || subscription.plan?.type === 'meal';
    if (!isMealType) return 0;

    const startDate = subscription.startDate ? new Date(subscription.startDate) : new Date(subscription.createdAt);
    if (isNaN(startDate.getTime())) return 0;

    const now = new Date();
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);

    // Limit end date to subscription expiry or tomorrow
    const maxDate = subscription.expiryDate
      ? new Date(Math.min(new Date(subscription.expiryDate).getTime(), tomorrow.getTime()))
      : tomorrow;

    // Normalize start date to YYYY-MM-DD
    const startStr = startDate.toISOString().split('T')[0];
    const endStr = maxDate.toISOString().split('T')[0];

    if (startStr > endStr) return 0;

    // Fetch subscription's schedules
    const schedules = await MealSchedule.findAll({
      where: { subscriptionId: subscription.id }
    });
    if (schedules.length === 0) return 0;

    const scheduledWeekdays = new Set(schedules.map(s => String(s.dayOfWeek || '').toLowerCase()));

    // Generate dates in the window
    let cur = new Date(startStr + 'T00:00:00');
    const endDate = new Date(endStr + 'T00:00:00');
    let totalCreated = 0;

    while (cur <= endDate) {
      const dateStr = cur.toISOString().split('T')[0];
      const weekday = cur.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();

      // Only run generation if this day of week has scheduled meals or exact date match
      if (scheduledWeekdays.has(weekday) || scheduledWeekdays.has(dateStr)) {
        // Quick check if occurrences already exist for this date
        const count = await MealOccurrence.count({
          where: {
            subscriptionId: subscription.id,
            date: dateStr
          }
        });

        if (count === 0) {
          console.log(`[Reconcile] Catching up missed occurrences for Sub #${subscription.id} on ${dateStr} (${weekday})...`);
          const results = await this.generateDailyOccurrences(dateStr, { subscriptionId: subscription.id });
          totalCreated += results.length;
        }
      }

      cur.setDate(cur.getDate() + 1);
    }

    if (totalCreated > 0) {
      console.log(`[Reconcile] Caught up ${totalCreated} occurrences for Sub #${subscription.id}`);
    }
    return totalCreated;
  }

  /**
   * Sweeps across ALL active meal subscriptions and catches up any missed occurrences.
   * Useful on server boot, daily cron sweeps, and administrative recovery.
   */
  async reconcileAllActiveSubscriptions() {
    console.log('[Reconcile] Starting system-wide meal occurrence reconciliation sweep...');
    try {
      const activeSubs = await Subscription.findAll({
        where: {
          status: ['Active', 'Trial']
        },
        include: [{
          model: Plan,
          as: 'plan',
          required: false
        }]
      });

      let totalCaughtUp = 0;
      for (const sub of activeSubs) {
        const count = await this.ensureOccurrencesUpToDate(sub);
        totalCaughtUp += count;
      }

      console.log(`[Reconcile] System-wide sweep completed. Reconciled ${totalCaughtUp} missing occurrences across ${activeSubs.length} active subscriptions.`);
      return totalCaughtUp;
    } catch (err) {
      console.error('[Reconcile] Error during system-wide reconciliation:', err);
      return 0;
    }
  }
}

module.exports = new MealSubscriptionService();
