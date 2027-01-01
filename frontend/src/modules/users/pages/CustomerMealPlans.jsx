import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import subscriptionService from '@/shared/services/subscriptionService';
import paymentService from '@/modules/services/services/paymentService';
import api from '@/shared/services/api';
import { toast } from 'react-toastify';
import LoadingSpinner from '@/shared/components/LoadingSpinner';
import ScheduleProjectedCost from '@/shared/components/ScheduleProjectedCost';
import SubscriptionConfirmation from '@/shared/components/SubscriptionConfirmation';
import { formatScheduleDateTime } from '@/shared/utils/scheduleDateTime';

const generateBenefitSummary = (benefit, packageType = 'meal') => {
  const name = benefit.feature?.name || benefit.featureName || 'This feature';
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

const formatBulletBenefit = (benefit) => {
  const name = benefit.feature?.name || benefit.featureName || benefit.featureCode || 'Feature';
  const val = benefit.value || {};

  if (benefit.limitType === 'rate') {
    let desc = `${val.discountPercent}% Off ${name}`;
    if (val.conditions?.minOrderValue) desc += ` (Min: KES ${val.conditions.minOrderValue})`;
    return desc;
  }

  if (benefit.limitType === 'boolean') {
    if (benefit.featureCode === 'free_delivery' || benefit.feature?.code === 'free_delivery') {
      let desc = 'Free Delivery';
      if (val.maxFreeDeliveries) desc += ` (Up to ${val.maxFreeDeliveries})`;
      if (val.conditions?.minOrderValue) desc += ` (Min: KES ${val.conditions.minOrderValue})`;
      return desc;
    }
    return name;
  }

  if (benefit.limitType === 'value') {
    return `${val.amount || 0} ${val.unit || 'KES'} ${name}`;
  }

  if (benefit.limitType === 'counter') {
    return `${val.limit || 0} ${name} / ${val.resetPeriod || 'month'}`;
  }

  return name;
};

// Compute original price without benefits (raw food + delivery cost)
const computeOriginalPrice = (plan) => {
  const FALLBACK_FEE = 50;
  const INCREMENT_RATE = 0.55;

  const schedule = plan.templateSchedule || [];

  // Group by delivery trip (same day+time)
  const grouped = {};
  schedule.forEach(entry => {
    const key = `${entry.dayOfWeek}|${entry.preferredTime}`;
    if (!grouped[key]) grouped[key] = [];
    const items = entry.fastFoodItems || (entry.fastFoodItem ? [entry.fastFoodItem] : []);
    items.forEach(f => {
      const rawDel = f.readyToOrderDeliveryFee ?? f.prepareOnOrderDeliveryFee ?? f.deliveryFee;
      const parsedDel = parseFloat(rawDel);
      grouped[key].push({
        basePrice: parseFloat(f.discountPrice || f.displayPrice || f.basePrice || 0),
        sellerId: f.vendor || f.sellerId || 'unknown',
        deliveryFee: Number.isFinite(parsedDel) ? parsedDel : FALLBACK_FEE
      });
    });
  });

  let totalFood = 0;
  let totalDel = 0;

  Object.values(grouped).forEach(items => {
    if (!items.length) return;

    // Calculate food cost (no discounts)
    items.forEach(item => {
      totalFood += item.basePrice;
    });

    // Calculate delivery cost
    const vQty = {}, vFee = {};
    items.forEach(i => {
      vQty[i.sellerId] = (vQty[i.sellerId] || 0) + 1;
      if (vFee[i.sellerId] === undefined) vFee[i.sellerId] = i.deliveryFee;
    });
    Object.keys(vQty).forEach(v => {
      totalDel += vFee[v] + vFee[v] * INCREMENT_RATE * Math.max(0, vQty[v] - 1);
    });
  });

  return Math.round(totalFood + totalDel);
};

// Compute final price after benefits and delivery for a plan
const computeFinalPrice = (plan) => {
  const FALLBACK_FEE = 50;
  const INCREMENT_RATE = 0.55;

  const schedule = plan.templateSchedule || [];
  const benefits = plan.benefitPackage?.benefits || plan.benefits || [];

  const freeMealsBenefit = benefits.find(b => (b.featureCode || b.feature?.code) === 'free_meals');
  const freeDeliveryBenefit = benefits.find(b => ['free_delivery', 'reduced_delivery_fee'].includes(b.featureCode || b.feature?.code));
  const mealDiscountBenefit = benefits.find(b => ['meal_discount', 'disc'].includes(b.featureCode || b.feature?.code));

  const maxFreeMeals = freeMealsBenefit?.value?.limit || 0;
  const maxMealValue = freeMealsBenefit?.value?.maxMealValue || 0;
  const hasFreeDelivery = !!freeDeliveryBenefit;
  const isFDUnlimited = !freeDeliveryBenefit?.value?.limit && !freeDeliveryBenefit?.value?.maxFreeDeliveries;
  const maxFreeDeliveries = freeDeliveryBenefit?.value?.limit || freeDeliveryBenefit?.value?.maxFreeDeliveries || 0;
  const mealDiscountPct = mealDiscountBenefit?.value?.discountPercent || mealDiscountBenefit?.value?.amount || 0;
  const mealDiscountMin = mealDiscountBenefit?.value?.conditions?.minOrderValue || mealDiscountBenefit?.value?.minOrderValue || 0;

  // Group by delivery trip (same day+time)
  const grouped = {};
  schedule.forEach(entry => {
    const key = `${entry.dayOfWeek}|${entry.preferredTime}`;
    if (!grouped[key]) grouped[key] = [];
    const items = entry.fastFoodItems || (entry.fastFoodItem ? [entry.fastFoodItem] : []);
    items.forEach(f => {
      const rawDel = f.readyToOrderDeliveryFee ?? f.prepareOnOrderDeliveryFee ?? f.deliveryFee;
      const parsedDel = parseFloat(rawDel);
      grouped[key].push({
        basePrice: parseFloat(f.discountPrice || f.displayPrice || f.basePrice || 0),
        sellerId: f.vendor || f.sellerId || 'unknown',
        deliveryFee: Number.isFinite(parsedDel) ? parsedDel : FALLBACK_FEE
      });
    });
  });

  let freeMealsUsed = 0;
  let freeDeliveriesUsed = 0;
  let finalFood = 0;
  let finalDel = 0;
  Object.values(grouped).forEach(items => {
    if (!items.length) return;
    const totalBase = items.reduce((s, i) => s + i.basePrice, 0);

    const vQty = {}, vFee = {};
    items.forEach(i => {
      vQty[i.sellerId] = (vQty[i.sellerId] || 0) + 1;
      if (vFee[i.sellerId] === undefined) vFee[i.sellerId] = i.deliveryFee;
    });
    let calcDel = 0;
    Object.keys(vQty).forEach(v => { calcDel += vFee[v] + vFee[v] * INCREMENT_RATE * Math.max(0, vQty[v] - 1); });

    let rowFood = 0;
    items.forEach(item => {
      let price = item.basePrice;
      if (freeMealsUsed < maxFreeMeals) {
        price = Math.max(0, price - (maxMealValue > 0 ? Math.min(price, maxMealValue) : price));
        freeMealsUsed++;
      } else if (mealDiscountPct > 0 && totalBase >= mealDiscountMin) {
        price = Math.max(0, price * (1 - mealDiscountPct / 100));
      }
      rowFood += price;
    });

    let rowDel = calcDel;
    if (hasFreeDelivery && (isFDUnlimited || freeDeliveriesUsed < maxFreeDeliveries)) {
      const minOrder = freeDeliveryBenefit.value?.conditions?.minOrderValue || freeDeliveryBenefit.value?.minOrderValue || 0;
      if (totalBase >= minOrder) {
        const pct = freeDeliveryBenefit.value?.discountPercent || freeDeliveryBenefit.value?.amount;
        rowDel = (pct > 0 && pct < 100) ? Math.max(0, calcDel * (1 - pct / 100)) : 0;
        freeDeliveriesUsed++;
      }
    }

    finalFood += rowFood;
    finalDel += rowDel;
  });

  return Math.round(finalFood + finalDel);
};

export default function CustomerMealPlans() {
  const [mealPlans, setMealPlans] = useState([]);
  const [fastFoodItems, setFastFoodItems] = useState([]);
  const [availablePackages, setAvailablePackages] = useState([]);
  const [activeTab, setActiveTab] = useState('plans'); // 'plans' or 'packages'
  const [selectedPackageFilter, setSelectedPackageFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [viewingPlan, setViewingPlan] = useState(null);
  const [showViewModal, setShowViewModal] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [subscribedPlanIds, setSubscribedPlanIds] = useState(new Set());
  const [expandedPkgId, setExpandedPkgId] = useState(null);
  const [detailsModalPkg, setDetailsModalPkg] = useState(null);
  const [scheduleNoticeDialog, setScheduleNoticeDialog] = useState(null);

  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const fetchList = [
        subscriptionService.getPlans('meal'),
        api.get('/fastfood?limit=100'),
        subscriptionService.getAvailablePackages().catch(err => {
          console.warn('Could not load available packages:', err);
          return [];
        })
      ];
      // Also fetch user's subscriptions if logged in
      if (user) {
        fetchList.push(subscriptionService.getMySubscriptions('meal'));
      }
      const results = await Promise.all(fetchList);
      const mPlans = results[0];
      const foodRes = results[1];
      const pkgs = results[2] || [];
      const mySubs = results[3] || [];

      // Build set of plan IDs the user currently has an active subscription for
      const subPlanIds = new Set();
      (Array.isArray(mySubs) ? mySubs : []).forEach(sub => {
        if (sub.planId && ['Active', 'Trial', 'Pending'].includes(sub.status)) {
          subPlanIds.add(sub.planId);
        }
      });
      setSubscribedPlanIds(subPlanIds);

      // Show published catalog plans, plus customer's own plans (including drafts)
      const filteredPlans = (mPlans || []).filter(plan =>
        (plan.status === 'Published' && plan.isVisible) || (user && plan.creatorId === user.id)
      );
      console.log('📋 All meal plans:', filteredPlans);
      setMealPlans(filteredPlans);
      setAvailablePackages(pkgs);
      setFastFoodItems(foodRes.data?.data || (Array.isArray(foodRes.data) ? foodRes.data : []));
    } catch (err) {
      toast.error('Failed to load meal plans');
    } finally {
      setLoading(false);
    }
  };
  const handleViewPlan = (plan) => {
    console.log('📊 Viewing plan:', plan);
    console.log('📦 Benefits:', plan.benefits);
    console.log('🎁 Benefit Package:', plan.benefitPackage);
    setViewingPlan(plan);
    setShowViewModal(true);
  };

  const handlePlanCheckout = async (plan) => {
    // Support both logged in users and guests for meal plans
    // (Seller plans would still require login)

    const today = new Date().toISOString().split('T')[0];
    const hasSpecificDates = plan.templateSchedule?.some(e => /^\d{4}-\d{2}-\d{2}$/.test(e.dayOfWeek));

    if (hasSpecificDates) {
      const futureMeals = plan.templateSchedule.filter(e =>
        !/^\d{4}-\d{2}-\d{2}$/.test(e.dayOfWeek) || e.dayOfWeek >= today
      );
      const pastCount = plan.templateSchedule.length - futureMeals.length;

      // All dates have passed — hard block with dialog box
      if (futureMeals.length === 0) {
        setScheduleNoticeDialog({
          type: 'expired',
          title: 'Meal Plan Schedule Has Passed',
          planName: plan.name,
          message: 'All scheduled meal dates for this plan have already passed. Please contact support or choose a different plan.',
          pastCount
        });
        return;
      }

      // Some past dates — strip them and confirm with customer in a dialog box before checkout
      if (pastCount > 0) {
        const effectivePlan = {
          ...plan,
          templateSchedule: futureMeals,
          // Mark as stripped so handleConfirmSubscription knows to send as customSchedule
          _strippedFromPlanId: plan.id,
          _originalPlanName: plan.name,
        };
        setScheduleNoticeDialog({
          type: 'partial_past',
          title: 'Past Meal Dates Adjusted',
          planName: plan.name,
          message: `${pastCount} past meal date${pastCount > 1 ? 's have' : ' has'} been removed. You will only be charged for the ${futureMeals.length} upcoming meal${futureMeals.length > 1 ? 's' : ''}.`,
          pastCount,
          upcomingCount: futureMeals.length,
          effectivePlan
        });
        return;
      }
    }

    // No past dates or weekday-name plan — proceed normally
    setSelectedPlan(plan);
    setShowConfirmation(true);
  };

  const handleConfirmSubscription = async (plan, paymentData) => {
    setIsSubmitting(true);

    try {
      // Create subscription with payment verification data
      console.log('📋 Creating subscription...');

      // If past dates were stripped, send as customSchedule (no planId) alongside benefitPackageId
      // so the backend applies the bundled benefit package and calculates the adjusted price cleanly.
      const sanitizeSchedule = (entries = []) => entries.map(entry => ({
        dayOfWeek: entry.dayOfWeek,
        mealTimeType: entry.mealTimeType,
        preferredTime: entry.preferredTime,
        ...(entry.fastFoodItemIds?.length ? { fastFoodItemIds: entry.fastFoodItemIds } : {}),
        ...(entry.fastFoodItemId ? { fastFoodItemId: entry.fastFoodItemId } : {}),
        ...(entry.deliveryAddress ? { deliveryAddress: entry.deliveryAddress } : {}),
        ...(entry.pickupStationId ? { pickupStationId: entry.pickupStationId } : {})
      }));

      const isFreeBenefit = paymentData.paymentSubMethod === 'free_benefit';
      const resolvedSubType = isFreeBenefit
        ? 'free_benefit'
        : paymentData.paymentSubMethod === 'mpesa'
          ? 'mpesa_prepay'
          : paymentData.paymentSubMethod === 'airtel_money'
            ? 'airtel_money_prepay'
            : paymentData.paymentSubMethod === 'bank_transfer'
              ? 'bank_transfer_prepay'
              : paymentData.paymentSubMethod;

      const wasStripped = !!plan._strippedFromPlanId;
      const subscriptionPayload = wasStripped ? {
        // No planId — backend treats this as a custom meal plan with the provided schedule & package
        customSchedule: sanitizeSchedule(plan.templateSchedule),
        benefitPackageId: plan.benefitPackageId || plan.benefitPackage?.id || null,
        paymentProofUrl: paymentData.paymentProofUrl || '',
        paymentMethod: isFreeBenefit
          ? 'Free Benefit'
          : `Prepay - ${paymentData.paymentSubMethod.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}`,
        paymentSubType: resolvedSubType
      } : {
        planId: plan.id,
        customSchedule: sanitizeSchedule(plan.templateSchedule),
        paymentProofUrl: paymentData.paymentProofUrl || '',
        paymentMethod: isFreeBenefit
          ? 'Free Benefit'
          : `Prepay - ${paymentData.paymentSubMethod.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}`,
        paymentSubType: resolvedSubType
      };

      // Add guest data if user is not logged in
      if (paymentData.guestData) {
        subscriptionPayload.guestName = paymentData.guestData.name;
        subscriptionPayload.guestEmail = paymentData.guestData.email;
        subscriptionPayload.guestPhone = paymentData.guestData.phone;
        subscriptionPayload.guestDeliveryAddress = paymentData.guestData.deliveryAddress;
      }

      // Create subscription with payment verification
      const subscriptionResponse = await api.post('/subscriptions/subscribe', subscriptionPayload);
      const { subscription, guestManageToken, manageUrl, paymentStatus } = subscriptionResponse.data;

      console.log('✅ Subscription created:', subscription.id);

      // Check if payment verification is needed
      if (paymentStatus === 'pending_verification') {
        toast.success('Subscription created! Your payment is being verified. You will be notified once approved.', {
          duration: 6000,
          position: 'top-center',
        });
      } else {
        toast.success('Subscription activated successfully!', {
          duration: 4000,
          position: 'top-center',
        });
      }

      // Update state and close dialog
      setShowConfirmation(false);
      setSelectedPlan(null);

      // Redirect based on user type
      if (paymentData.guestData) {
        if (manageUrl) {
          toast.info(`📧 Save this link to manage your subscription: ${window.location.origin}${manageUrl}`);
        } else {
          toast.info('📧 Subscription details sent to your email.');
        }
      } else {
        navigate('/customer/subscriptions');
      }

    } catch (err) {
      console.error('❌ Subscription failed:', err);
      toast.error(err.response?.data?.error || err.message || 'Subscription failed. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancelConfirmation = () => {
    setShowConfirmation(false);
    setSelectedPlan(null);
  };

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-4 px-3 sm:py-8 sm:px-4">
      <div className="max-w-6xl mx-auto">
        {/* Back Button */}
        <div className="mb-4">
          <button
            type="button"
            onClick={() => navigate('/customer')}
            className="inline-flex items-center gap-2 text-gray-600 hover:text-gray-900 bg-white hover:bg-gray-100 border border-gray-200 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all shadow-sm"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            <span>Back to Dashboard</span>
          </button>
        </div>

        {/* Header */}
        <div className="mb-6 sm:mb-8">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 mb-2">Available Meal Plans</h1>
          <p className="text-sm sm:text-base text-gray-600">Choose a meal plan that fits your lifestyle and budget, or explore available benefit packages to pick your perks</p>
        </div>

        {/* Navigation Tabs: unified single-row, scrollable — no 2x2 grid wrap at any screen size */}
        <div className="mb-6 pb-2 border-b border-gray-200">
          <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide flex-nowrap">
            <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl shrink-0">
              <button
                type="button"
                className="px-3 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 bg-white text-blue-600 shadow-sm cursor-default whitespace-nowrap"
              >
                <span>🍽️</span>
                <span>Available Meal Plans ({mealPlans.length})</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/customer/benefit-packages')}
                className="px-3 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 text-gray-600 hover:text-gray-900 hover:bg-gray-200/60 whitespace-nowrap"
              >
                <span>💎</span>
                <span>Benefit Packages ({availablePackages.length})</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/customer/subscriptions')}
                className="px-3 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 text-gray-600 hover:text-gray-900 hover:bg-gray-200/60 whitespace-nowrap"
              >
                <span>📋</span>
                <span>Subscribed Plans ({subscribedPlanIds.size})</span>
              </button>
            </div>
            <button
              onClick={() => navigate('/customer/meal-plans/create')}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-blue-600 text-white text-xs font-bold rounded-xl hover:bg-blue-700 transition-colors shadow-sm shrink-0 whitespace-nowrap ml-auto"
            >
              <span>+</span>
              <span>Build Custom Plan</span>
            </button>
          </div>
        </div>

        {/* Filter Indicator when a package filter is active */}
        {activeTab === 'plans' && selectedPackageFilter !== 'all' && (
          <div className="mb-4 flex items-center justify-between bg-blue-50 border border-blue-200 rounded-xl px-4 py-2.5">
            <div className="flex items-center gap-2 text-xs sm:text-sm text-blue-900 font-semibold">
              <span>Showing plans bundled with:</span>
              <span className="bg-blue-600 text-white px-2.5 py-0.5 rounded-full text-xs font-bold">
                {availablePackages.find(p => String(p.id) === String(selectedPackageFilter))?.name || 'Selected Package'}
              </span>
            </div>
            <button
              onClick={() => setSelectedPackageFilter('all')}
              className="text-xs font-bold text-blue-600 hover:text-blue-800 underline"
            >
              Show All Plans
            </button>
          </div>
        )}

        {/* ── AVAILABLE MEAL PLANS ── */}
        {(() => {
          const displayPlans = mealPlans.filter(plan => {
            if (selectedPackageFilter !== 'all') {
              return String(plan.benefitPackageId) === String(selectedPackageFilter);
            }
            return true;
          });

          return displayPlans.length === 0 ? (
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-8 sm:p-12 text-center">
              <div className="text-gray-400 text-4xl sm:text-5xl mb-4">🍽️</div>
              <h3 className="text-lg sm:text-xl font-semibold text-gray-700 mb-2">No Meal Plans Found</h3>
              <p className="text-sm sm:text-base text-gray-500 mb-6">
                {selectedPackageFilter !== 'all'
                  ? 'No meal plans match the selected benefit package filter.'
                  : 'No meal plans have been published yet.'}
              </p>
              <button
                onClick={() => navigate('/customer/meal-plans/create')}
                className="inline-flex items-center px-4 py-2 sm:px-6 sm:py-3 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 transition-colors text-sm sm:text-base"
              >
                Build a Custom Meal Plan
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4 md:gap-6">
              {displayPlans.map(plan => {
                const originalPrice = computeOriginalPrice(plan);
                const finalPrice = computeFinalPrice(plan);
                const hasDiscount = finalPrice < originalPrice;

                const isPersonalPlan = plan.creatorId === user?.id;
                const displayName = plan.name || 'Personal Plan';

                return (
                  <div
                    key={plan.id}
                    onClick={() => handleViewPlan(plan)}
                    className="bg-white rounded-lg shadow-sm hover:shadow-md transition-all duration-200 overflow-hidden group flex flex-col border border-gray-100 cursor-pointer"
                  >
                    {/* Plan Image */}
                    <div className="relative overflow-hidden bg-gray-100 h-28 sm:h-32 md:h-40">
                      <img
                        src={plan.imageUrl || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=500&q=80'}
                        alt={plan.name}
                        loading="lazy"
                        className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
                        onError={(e) => { e.target.src = 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=500&q=80'; }}
                      />
                    </div>

                    <div className="p-3 sm:p-4 flex flex-col flex-1">
                      <div className="mb-2">
                        <h3 className="text-sm sm:text-base font-bold text-gray-900 line-clamp-2">{displayName}</h3>

                        {/* Badges row placed in the circled space directly below the title */}
                        {(isPersonalPlan || subscribedPlanIds.has(plan.id) || (plan.benefitPackage?.benefits?.length > 0 || plan.benefits?.length > 0)) && (
                          <div className="flex flex-wrap items-center gap-1.5 mt-2">
                            {isPersonalPlan && (
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1 shadow-xs ${plan.status === 'Draft' ? 'bg-amber-600 text-white' : 'bg-purple-600 text-white'
                                }`}>
                                {plan.status === 'Draft' ? '📝 Draft' : '👤 My Plan'}
                              </span>
                            )}
                            {subscribedPlanIds.has(plan.id) && (
                              <span className="bg-emerald-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1 shadow-xs">
                                ✓ Subscribed
                              </span>
                            )}
                            {(plan.benefitPackage?.benefits?.length > 0 || plan.benefits?.length > 0) && (
                              <span className="bg-blue-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1 shadow-xs">
                                {(plan.benefitPackage?.benefits?.length || plan.benefits?.length || 0)} Benefits
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="mt-auto">
                        <div className="mb-2 sm:mb-3">
                          <div className="flex items-baseline gap-2">
                            <span className="text-lg sm:text-xl font-bold text-gray-900">KES {finalPrice}</span>
                            {hasDiscount && originalPrice && (
                              <span className="text-xs text-gray-500 line-through">KES {originalPrice}</span>
                            )}
                          </div>
                        </div>
                        <div className="flex gap-2">
                          {isPersonalPlan ? (
                            <>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  navigate(`/customer/meal-plans/${plan.id}/edit`);
                                }}
                                className="flex-1 bg-purple-600 hover:bg-purple-700 text-white font-medium py-2 px-3 rounded text-xs sm:text-sm transition-colors"
                              >
                                Edit
                              </button>
                              <button
                                onClick={(e) => { e.stopPropagation(); handlePlanCheckout(plan); }}
                                disabled={isSubmitting}
                                className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-3 rounded text-xs sm:text-sm transition-colors disabled:opacity-50"
                              >
                                {isSubmitting ? 'Processing...' : 'Subscribe'}
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                onClick={(e) => { e.stopPropagation(); handleViewPlan(plan); }}
                                className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium py-2 px-3 rounded text-xs sm:text-sm transition-colors"
                              >
                                View
                              </button>
                              {subscribedPlanIds.has(plan.id) ? (
                                <button
                                  onClick={(e) => { e.stopPropagation(); navigate('/customer/subscriptions'); }}
                                  className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-medium py-2 px-3 rounded text-xs sm:text-sm transition-colors text-center"
                                >
                                  Manage ➔
                                </button>
                              ) : (
                                <button
                                  onClick={(e) => { e.stopPropagation(); handlePlanCheckout(plan); }}
                                  disabled={isSubmitting}
                                  className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-3 rounded text-xs sm:text-sm transition-colors disabled:opacity-50"
                                >
                                  {isSubmitting ? 'Processing...' : 'Subscribe'}
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })()}



        {/* View Plan Details Modal */}
        {showViewModal && viewingPlan && (
          <div className="fixed inset-0 z-50">
            {/* Desktop Backdrop */}
            <div className="hidden md:block absolute inset-0 bg-black/50 backdrop-blur-sm"></div>

            {/* Mobile Layout - Full Screen Below Top Nav */}
            <div className="md:hidden fixed inset-x-0 top-16 bottom-0 bg-white flex flex-col z-50">
              {/* Mobile Header */}
              <div className="px-4 py-3 border-b border-gray-200 bg-gradient-to-r from-blue-600 to-blue-700 flex-shrink-0 rounded-t-2xl">
                <div className="flex items-center justify-between">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-lg font-bold text-white truncate">{viewingPlan.name}</h2>
                      {viewingPlan.benefitPackage?.name && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-100 bg-white/20 backdrop-blur-sm px-2.5 py-0.5 rounded-full border border-white/30">
                          <span>🎁</span> Package: {viewingPlan.benefitPackage.name}
                        </span>
                      )}
                    </div>
                    {viewingPlan.description && (
                      <p className="text-blue-100 text-xs line-clamp-1 mt-0.5">{viewingPlan.description}</p>
                    )}
                  </div>
                  <button
                    onClick={() => setShowViewModal(false)}
                    className="text-white hover:text-blue-100 p-2 rounded-full hover:bg-white/10 transition-colors ml-2 flex-shrink-0"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              </div>

              {/* Mobile Body - Scrollable */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4 min-h-0">

                {/* Plan Highlights: Package & Savings */}
                {(viewingPlan.benefitPackage?.name || computeOriginalPrice(viewingPlan) > computeFinalPrice(viewingPlan)) && (
                  <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-xl p-3 flex items-center justify-between flex-wrap gap-2">
                    {viewingPlan.benefitPackage?.name && (
                      <div className="flex items-center gap-2">
                        <span className="text-xl">🎁</span>
                        <div>
                          <p className="text-[10px] text-blue-600 font-semibold uppercase tracking-wider">Benefit Package</p>
                          <p className="text-xs font-bold text-blue-900">{viewingPlan.benefitPackage.name}</p>
                        </div>
                      </div>
                    )}
                    {(() => {
                      const orig = computeOriginalPrice(viewingPlan);
                      const fin = computeFinalPrice(viewingPlan);
                      const sav = orig - fin;
                      if (sav > 0) {
                        return (
                          <span className="text-xs font-bold text-green-700 bg-green-100 border border-green-200 px-2.5 py-1 rounded-full flex items-center gap-1">
                            🔥 You Save KES {sav}
                          </span>
                        );
                      }
                      return null;
                    })()}
                  </div>
                )}

                {/* Meal Schedule Section */}
                <div className="bg-gradient-to-br from-orange-50 to-amber-50 rounded-xl p-4 border border-orange-200">
                  <div className="flex items-center gap-2 mb-3">
                    <span className="text-xl">📅</span>
                    <h3 className="text-base font-bold text-orange-900 uppercase tracking-wider">
                      Meal Schedule
                    </h3>
                  </div>

                  {viewingPlan.templateSchedule?.length > 0 ? (() => {
                    const today = new Date().toISOString().split('T')[0];
                    const futureMeals = viewingPlan.templateSchedule.filter(e =>
                      !/^\d{4}-\d{2}-\d{2}$/.test(e.dayOfWeek) || e.dayOfWeek >= today
                    );
                    const pastMeals = viewingPlan.templateSchedule.filter(e =>
                      /^\d{4}-\d{2}-\d{2}$/.test(e.dayOfWeek) && e.dayOfWeek < today
                    );
                    return (
                      <>
                        {pastMeals.length > 0 && (
                          <div className="mb-3 bg-amber-50 border border-amber-300 rounded-lg px-3 py-2 flex items-start gap-2">
                            <span className="text-base flex-shrink-0">⚠️</span>
                            <p className="text-xs text-amber-800 font-medium">
                              {pastMeals.length} of {viewingPlan.templateSchedule.length} meal date{pastMeals.length > 1 ? 's have' : ' has'} already passed and will not be delivered.
                              {futureMeals.length === 0 && ' All dates have passed — this plan is no longer available for new subscriptions.'}
                            </p>
                          </div>
                        )}
                        <div className="space-y-2">
                          {viewingPlan.templateSchedule.map((entry, idx) => {
                            const foodItems = entry.fastFoodItems || (entry.fastFoodItem ? [entry.fastFoodItem] : []);
                            const mealIcon = { breakfast: '🌅', lunch: '☀️', dinner: '🌙' }[entry.mealTimeType] || '🍽️';
                            const dt = formatScheduleDateTime(entry.dayOfWeek, entry.preferredTime);
                            const isPast = /^\d{4}-\d{2}-\d{2}$/.test(entry.dayOfWeek) && entry.dayOfWeek < today;
                            return (
                              <div key={idx} className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 shadow-sm border ${isPast ? 'bg-gray-50 border-gray-200 opacity-60' : 'bg-white border-orange-100'}`}>
                                <div className="flex items-center gap-2.5 flex-1 min-w-0">
                                  <span className="text-xl p-1.5 bg-orange-50 rounded-lg flex-shrink-0">{mealIcon}</span>
                                  <div className="flex flex-col min-w-0">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className={`text-xs font-bold ${isPast ? 'text-gray-400 line-through' : 'text-gray-900'}`}>
                                        📅 {dt.dateStr}
                                      </span>
                                      {isPast && (
                                        <span className="text-[9px] bg-red-100 text-red-700 font-bold px-1.5 py-0.5 rounded">PAST</span>
                                      )}
                                      <span className="text-[10px] bg-orange-100 text-orange-800 font-bold px-1.5 py-0.2 rounded capitalize">
                                        {entry.mealTimeType}
                                      </span>
                                    </div>
                                    <span className="text-[11px] text-gray-600 font-medium mt-0.5 flex items-center gap-1">
                                      <span className="text-gray-400">🕒 Time:</span>
                                      <span className="font-semibold text-gray-800">{dt.shortTimeStr}</span>
                                    </span>
                                  </div>
                                </div>
                                <div className="text-right">
                                  {foodItems.length > 0 ? (
                                    <div className="flex flex-col items-end gap-0.5">
                                      {foodItems.slice(0, 2).map((f, fi) => (
                                        <span key={fi} className={`text-xs font-semibold ${isPast ? 'text-gray-400' : 'text-orange-600'}`}>{f.name}</span>
                                      ))}
                                      {foodItems.length > 2 && <span className="text-xs text-gray-400">+{foodItems.length - 2} more</span>}
                                    </div>
                                  ) : (
                                    <span className="text-xs text-gray-400">{entry.fastFoodItemIds?.length || 0} items</span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    );
                  })() : (
                    <p className="text-gray-500 text-sm">No scheduled meals</p>
                  )}
                </div>

                {/* Schedule & Projected Cost Section */}
                <div className="bg-blue-50 rounded-xl p-4 border border-blue-200">
                  {(() => {
                    const slots = (viewingPlan.templateSchedule || []).map(entry => ({
                      dayOfWeek: entry.dayOfWeek,
                      preferredTime: entry.preferredTime,
                      mealTimeType: entry.mealTimeType,
                      fastFoodItemIds: entry.fastFoodItemIds || (entry.fastFoodItemId ? [entry.fastFoodItemId] : [])
                    }));
                    const allFoodItems = [];
                    (viewingPlan.templateSchedule || []).forEach(entry => {
                      (entry.fastFoodItems || (entry.fastFoodItem ? [entry.fastFoodItem] : [])).forEach(f => {
                        if (!allFoodItems.find(x => x.id === f.id)) allFoodItems.push(f);
                      });
                    });
                    const benefits = viewingPlan.benefitPackage?.benefits || viewingPlan.benefits || [];
                    return (
                      <ScheduleProjectedCost
                        slots={slots}
                        fastFoodItems={allFoodItems}
                        activeBenefits={benefits}
                        title="📊 Schedule & Projected Cost"
                        description="Preview of how benefits apply across the scheduled meals"
                        billingCycle={viewingPlan.type === 'meal' || !viewingPlan.billingCycle ? 'One-Time' : (viewingPlan.billingCycle || 'Cycle')}
                      />
                    );
                  })()}
                </div>

                {/* Benefit Package Section */}
                <div className="bg-gradient-to-br from-green-50 to-emerald-50 rounded-xl p-4 border border-green-200">
                  <div className="mb-3">
                    <h3 className="text-base font-bold text-green-900 flex items-center gap-2">
                      <span>🎁</span>
                      Benefit Package
                    </h3>
                  </div>

                  {(() => {
                    const benefits = viewingPlan.benefits?.length > 0
                      ? viewingPlan.benefits
                      : viewingPlan.benefitPackage?.benefits || [];

                    if (benefits.length > 0) {
                      return (
                        <div className="space-y-2">
                          {benefits.map((benefit, idx) => {
                            const featureName = benefit.feature?.name || benefit.featureName || benefit.featureCode;
                            const summary = generateBenefitSummary(benefit, viewingPlan.type || 'meal');

                            return (
                              <div key={idx} className="bg-white rounded-lg p-3 border border-green-200">
                                <h5 className="font-bold text-gray-900 text-sm mb-1">{featureName}</h5>
                                <p className="text-xs text-green-700 leading-relaxed">
                                  💡 <strong>Summary:</strong> {summary}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      );
                    } else {
                      return (
                        <div className="bg-white rounded-lg p-4 text-center border border-green-200">
                          <p className="text-gray-500 text-sm">No benefits package assigned to this meal plan.</p>
                        </div>
                      );
                    }
                  })()}
                </div>
              </div>

              {/* Mobile Footer - Part of Modal */}
              <div className="bg-white border-t border-gray-200 p-4 pb-20 shadow-lg flex-shrink-0">
                <div className="mb-3">
                  <div className="text-center">
                    <p className="text-2xl font-bold text-gray-900">KES {computeFinalPrice(viewingPlan)}</p>
                    {(() => {
                      const originalPrice = viewingPlan.price || 0;
                      const finalPrice = computeFinalPrice(viewingPlan);
                      const savings = originalPrice - finalPrice;

                      if (savings > 0) {
                        return (
                          <div className="mt-1">
                            <span className="text-sm text-gray-500 line-through">KES {originalPrice}</span>
                            <span className="ml-2 text-sm font-bold text-green-600">You Save KES {savings}</span>
                          </div>
                        );
                      }
                      return null;
                    })()}
                  </div>
                </div>
                <div className="flex gap-3">
                  <button
                    onClick={() => setShowViewModal(false)}
                    className="flex-1 px-4 py-3 bg-gray-200 hover:bg-gray-300 text-gray-700 font-bold rounded-lg transition-colors text-sm"
                  >
                    Close
                  </button>
                  {(() => {
                    const today = new Date().toISOString().split('T')[0];
                    const schedule = viewingPlan.templateSchedule || [];
                    const future = schedule.filter(e => !/^\d{4}-\d{2}-\d{2}$/.test(e.dayOfWeek) || e.dayOfWeek >= today);
                    const pastCount = schedule.filter(e => /^\d{4}-\d{2}-\d{2}$/.test(e.dayOfWeek) && e.dayOfWeek < today).length;
                    const allPast = schedule.length > 0 && future.length === 0;
                    return (
                      <div className="flex-1 flex flex-col gap-1">
                        {pastCount > 0 && !allPast && (
                          <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1 text-center">
                            ⚠️ {pastCount} past date{pastCount > 1 ? 's' : ''} will be removed — {future.length} upcoming meal{future.length > 1 ? 's' : ''} only
                          </p>
                        )}
                        <button
                          onClick={() => { setShowViewModal(false); handlePlanCheckout(viewingPlan); }}
                          disabled={isSubmitting || allPast}
                          className={`w-full px-6 py-3 font-bold rounded-lg transition-colors disabled:opacity-50 text-sm shadow-lg ${allPast ? 'bg-gray-400 text-white cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700 text-white'}`}
                        >
                          {allPast ? 'No Upcoming Dates' : isSubmitting ? 'Processing...' : pastCount > 0 ? `Subscribe (${future.length} meal${future.length > 1 ? 's' : ''})` : 'Subscribe Now'}
                        </button>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>

            {/* Desktop Layout */}
            <div className="hidden md:flex items-center justify-center p-4 fixed inset-0 z-50">
              <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
                {/* Desktop Header */}
                <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between bg-gradient-to-r from-blue-600 to-blue-700">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 flex-wrap">
                      <h2 className="text-2xl font-bold text-white truncate">{viewingPlan.name}</h2>
                      {viewingPlan.benefitPackage?.name && (
                        <span className="inline-flex items-center gap-1.5 text-sm font-bold text-blue-100 bg-white/20 backdrop-blur-sm px-3 py-1 rounded-full border border-white/30">
                          <span>🎁</span> Package: {viewingPlan.benefitPackage.name}
                        </span>
                      )}
                    </div>
                    {viewingPlan.description && (
                      <p className="text-blue-100 text-sm line-clamp-2 mt-0.5">{viewingPlan.description}</p>
                    )}
                  </div>
                  <button
                    onClick={() => setShowViewModal(false)}
                    className="text-white hover:text-blue-100 p-2 rounded-full hover:bg-white/10 transition-colors ml-2 flex-shrink-0"
                  >
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>

                {/* Desktop Body */}
                <div className="flex-1 overflow-y-auto p-6 space-y-6 min-h-0">

                  {/* Plan Highlights: Package & Savings */}
                  {(viewingPlan.benefitPackage?.name || computeOriginalPrice(viewingPlan) > computeFinalPrice(viewingPlan)) && (
                    <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-xl p-4 flex items-center justify-between flex-wrap gap-3">
                      {viewingPlan.benefitPackage?.name && (
                        <div className="flex items-center gap-3">
                          <span className="text-2xl">🎁</span>
                          <div>
                            <p className="text-[11px] text-blue-600 font-semibold uppercase tracking-wider">Benefit Package</p>
                            <p className="text-sm font-bold text-blue-900">{viewingPlan.benefitPackage.name}</p>
                          </div>
                        </div>
                      )}
                      {(() => {
                        const orig = computeOriginalPrice(viewingPlan);
                        const fin = computeFinalPrice(viewingPlan);
                        const sav = orig - fin;
                        if (sav > 0) {
                          return (
                            <div className="flex items-center gap-3">
                              <span className="text-sm text-gray-500 line-through">KES {orig}</span>
                              <span className="text-sm font-bold text-green-700 bg-green-100 border border-green-200 px-3 py-1 rounded-full flex items-center gap-1">
                                🔥 You Save KES {sav}
                              </span>
                            </div>
                          );
                        }
                        return null;
                      })()}
                    </div>
                  )}

                  {/* Meal Schedule Section */}
                  <div className="bg-gradient-to-br from-orange-50 to-amber-50 rounded-xl p-5 border border-orange-200">
                    <div className="flex items-center gap-2 mb-4">
                      <span className="text-2xl">📅</span>
                      <h3 className="text-lg font-bold text-orange-900 uppercase tracking-wider">
                        Meal Schedule
                      </h3>
                    </div>

                    {viewingPlan.templateSchedule?.length > 0 ? (() => {
                      const today = new Date().toISOString().split('T')[0];
                      const futureMeals = viewingPlan.templateSchedule.filter(e =>
                        !/^\d{4}-\d{2}-\d{2}$/.test(e.dayOfWeek) || e.dayOfWeek >= today
                      );
                      const pastMeals = viewingPlan.templateSchedule.filter(e =>
                        /^\d{4}-\d{2}-\d{2}$/.test(e.dayOfWeek) && e.dayOfWeek < today
                      );
                      return (
                        <>
                          {pastMeals.length > 0 && (
                            <div className="mb-4 bg-amber-50 border border-amber-300 rounded-xl px-4 py-3 flex items-start gap-2">
                              <span className="text-lg flex-shrink-0">⚠️</span>
                              <p className="text-sm text-amber-800 font-medium">
                                {pastMeals.length} of {viewingPlan.templateSchedule.length} scheduled meal date{pastMeals.length > 1 ? 's have' : ' has'} already passed and will not be delivered.
                                {futureMeals.length === 0 && ' All scheduled dates have passed — this plan cannot be subscribed to.'}
                              </p>
                            </div>
                          )}
                          <div className="space-y-2">
                            {viewingPlan.templateSchedule.map((entry, idx) => {
                              const foodItems = entry.fastFoodItems || (entry.fastFoodItem ? [entry.fastFoodItem] : []);
                              const mealIcon = { breakfast: '🌅', lunch: '☀️', dinner: '🌙' }[entry.mealTimeType] || '🍽️';
                              const dt = formatScheduleDateTime(entry.dayOfWeek, entry.preferredTime);
                              const isPast = /^\d{4}-\d{2}-\d{2}$/.test(entry.dayOfWeek) && entry.dayOfWeek < today;
                              return (
                                <div key={idx} className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3 shadow-sm border ${isPast ? 'bg-gray-50 border-gray-200 opacity-60' : 'bg-white border-orange-100'}`}>
                                  <div className="flex items-center gap-3.5 flex-1 min-w-0">
                                    <span className="text-2xl p-2 bg-orange-50 rounded-xl flex-shrink-0">{mealIcon}</span>
                                    <div className="flex flex-col min-w-0">
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <span className={`text-sm font-extrabold ${isPast ? 'text-gray-400 line-through' : 'text-gray-900'}`}>
                                          📅 {dt.dateStr}
                                        </span>
                                        {isPast && (
                                          <span className="text-[10px] bg-red-100 text-red-700 font-bold px-2 py-0.5 rounded-full">PAST — not delivered</span>
                                        )}
                                        <span className="text-xs bg-orange-100 text-orange-800 font-bold px-2 py-0.5 rounded-full capitalize">
                                          {entry.mealTimeType}
                                        </span>
                                      </div>
                                      <span className="text-xs text-gray-600 font-medium mt-1 flex items-center gap-1.5">
                                        <span className="text-gray-400">🕒 Delivery Time:</span>
                                        <span className="font-bold text-gray-800">{dt.shortTimeStr}</span>
                                      </span>
                                    </div>
                                  </div>
                                  <div className="text-right">
                                    {foodItems.length > 0 ? (
                                      <div className="flex flex-col items-end gap-0.5">
                                        {foodItems.map((f, fi) => (
                                          <span key={fi} className={`text-sm font-semibold ${isPast ? 'text-gray-400' : 'text-orange-600'}`}>{f.name}</span>
                                        ))}
                                      </div>
                                    ) : (
                                      <span className="text-sm text-gray-400">{entry.fastFoodItemIds?.length || 0} items</span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </>
                      );
                    })() : (
                      <p className="text-gray-500 text-sm">No scheduled meals</p>
                    )}

                    <div className="mt-4 pt-4 border-t border-orange-200">
                      <p className="text-sm text-orange-700 flex items-center gap-2">
                        <span>✓</span>
                        <span className="font-semibold">
                          {viewingPlan.templateSchedule?.length || 0} scheduled {viewingPlan.templateSchedule?.length === 1 ? 'meal' : 'meals'}
                        </span>
                      </p>
                    </div>
                  </div>
                  {/* Schedule & Projected Cost Section */}
                  <div className="bg-blue-50 rounded-xl p-5 border border-blue-200">
                    {(() => {
                      // Build slots in the format ScheduleProjectedCost expects
                      const slots = (viewingPlan.templateSchedule || []).map(entry => ({
                        dayOfWeek: entry.dayOfWeek,
                        preferredTime: entry.preferredTime,
                        mealTimeType: entry.mealTimeType,
                        fastFoodItemIds: entry.fastFoodItemIds || (entry.fastFoodItemId ? [entry.fastFoodItemId] : [])
                      }));
                      // Collect all embedded food items from the plan
                      const allFoodItems = [];
                      (viewingPlan.templateSchedule || []).forEach(entry => {
                        (entry.fastFoodItems || (entry.fastFoodItem ? [entry.fastFoodItem] : [])).forEach(f => {
                          if (!allFoodItems.find(x => x.id === f.id)) allFoodItems.push(f);
                        });
                      });
                      const benefits = viewingPlan.benefitPackage?.benefits || viewingPlan.benefits || [];
                      return (
                        <ScheduleProjectedCost
                          slots={slots}
                          fastFoodItems={allFoodItems}
                          activeBenefits={benefits}
                          title="📊 Schedule & Projected Cost"
                          description="Preview of how benefits apply across the scheduled meals"
                          billingCycle={viewingPlan.type === 'meal' || !viewingPlan.billingCycle ? 'One-Time' : (viewingPlan.billingCycle || 'Cycle')}
                        />
                      );
                    })()}
                  </div>

                  {/* Benefit Package Section */}
                  <div className="bg-gradient-to-br from-green-50 to-emerald-50 rounded-xl p-5 border border-green-200">
                    <div className="mb-4">
                      <h3 className="text-lg font-bold text-green-900 flex items-center gap-2">
                        <span>🎁</span>
                        Benefit Package
                      </h3>
                    </div>

                    {(() => {
                      // Check both plan.benefits and plan.benefitPackage.benefits
                      const benefits = viewingPlan.benefits?.length > 0
                        ? viewingPlan.benefits
                        : viewingPlan.benefitPackage?.benefits || [];

                      const packageName = viewingPlan.benefitPackage?.name || 'Benefits Package';

                      if (benefits.length > 0) {
                        return (
                          <>
                            <div className="bg-white rounded-lg p-4 border border-green-200 mb-4">
                              <select className="w-full px-4 py-2 text-sm font-semibold text-green-900 bg-green-50 border border-green-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500">
                                <option>{packageName} — {benefits.length} benefits</option>
                              </select>
                            </div>

                            <div className="space-y-3">
                              <h4 className="text-sm font-bold text-green-900 uppercase tracking-wider">
                                Included Benefits
                              </h4>
                              {benefits.map((benefit, idx) => {
                                const featureName = benefit.feature?.name || benefit.featureName || benefit.featureCode;
                                const summary = generateBenefitSummary(benefit, viewingPlan.type || 'meal');

                                return (
                                  <div
                                    key={idx}
                                    className="bg-white rounded-lg p-4 border border-green-200 hover:shadow-md transition-shadow"
                                  >
                                    <div className="mb-2">
                                      <h5 className="font-bold text-gray-900 mb-2">{featureName}</h5>
                                      <p className="text-sm text-green-700 leading-relaxed">
                                        💡 <strong>Summary:</strong> {summary}
                                      </p>
                                    </div>
                                    {(benefit.description || benefit.feature?.description) && (
                                      <p className="text-xs text-gray-500 mt-2 pt-2 border-t border-gray-200">
                                        {benefit.description || benefit.feature?.description}
                                      </p>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </>
                        );
                      } else {
                        return (
                          <div className="bg-white rounded-lg p-6 text-center border border-green-200">
                            <p className="text-gray-500 text-sm">
                              No benefits package assigned to this meal plan.
                            </p>
                          </div>
                        );
                      }
                    })()}
                  </div>
                </div>

                {/* Desktop Footer */}
                <div className="px-6 py-4 border-t border-gray-200 bg-white flex items-center justify-between flex-shrink-0 shadow-lg">
                  <div className="text-left">
                    <p className="text-3xl font-bold text-gray-900">KES {computeFinalPrice(viewingPlan)}</p>
                    {(() => {
                      const originalPrice = viewingPlan.price || 0;
                      const finalPrice = computeFinalPrice(viewingPlan);
                      const savings = originalPrice - finalPrice;

                      if (savings > 0) {
                        return (
                          <div className="mt-1">
                            <span className="text-base text-gray-500 line-through">KES {originalPrice}</span>
                            <span className="ml-3 text-base font-bold text-green-600">You Save KES {savings}</span>
                          </div>
                        );
                      }
                      return null;
                    })()}
                  </div>
                  <div className="flex gap-3">
                    <button
                      onClick={() => setShowViewModal(false)}
                      className="px-6 py-3 bg-gray-200 hover:bg-gray-300 text-gray-700 font-bold rounded-lg transition-colors text-base"
                    >
                      Close
                    </button>
                    {(() => {
                      const today = new Date().toISOString().split('T')[0];
                      const schedule = viewingPlan.templateSchedule || [];
                      const future = schedule.filter(e => !/^\d{4}-\d{2}-\d{2}$/.test(e.dayOfWeek) || e.dayOfWeek >= today);
                      const pastCount = schedule.filter(e => /^\d{4}-\d{2}-\d{2}$/.test(e.dayOfWeek) && e.dayOfWeek < today).length;
                      const allPast = schedule.length > 0 && future.length === 0;
                      return (
                        <div className="flex flex-col gap-1">
                          {pastCount > 0 && !allPast && (
                            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1 text-center">
                              ⚠️ {pastCount} past date{pastCount > 1 ? 's' : ''} will be removed — only {future.length} upcoming meal{future.length > 1 ? 's' : ''} charged
                            </p>
                          )}
                          <button
                            onClick={() => { setShowViewModal(false); handlePlanCheckout(viewingPlan); }}
                            disabled={isSubmitting || allPast}
                            className={`px-8 py-3 font-bold rounded-lg transition-colors disabled:opacity-50 text-base shadow-lg ${allPast ? 'bg-gray-400 text-white cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700 text-white'}`}
                          >
                            {allPast ? 'No Upcoming Dates' : isSubmitting ? 'Processing...' : pastCount > 0 ? `Subscribe (${future.length} upcoming meal${future.length > 1 ? 's' : ''})` : 'Subscribe Now'}
                          </button>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Create Custom Plan CTA */}
        {mealPlans.length > 0 && (
          <div className="mt-6 sm:mt-8 bg-gradient-to-r from-blue-600 to-blue-700 rounded-lg sm:rounded-xl p-4 sm:p-6 text-white">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-4">
              <div className="text-center sm:text-left">
                <h3 className="text-lg sm:text-xl font-bold mb-1">Want something different?</h3>
                <p className="text-blue-100 text-sm">
                  Build your own custom meal plan with your preferred meals and schedule
                </p>
              </div>
              <button
                onClick={() => navigate('/customer/meal-plans/create')}
                className="bg-white text-blue-700 font-medium sm:font-bold px-4 sm:px-6 py-2 sm:py-3 rounded-lg hover:bg-blue-50 transition-colors whitespace-nowrap text-sm sm:text-base"
              >
                Create Custom Plan →
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Subscription Confirmation Modal */}
      {showConfirmation && selectedPlan && (
        <SubscriptionConfirmation
          plan={selectedPlan}
          onConfirm={handleConfirmSubscription}
          onCancel={handleCancelConfirmation}
          isLoading={isSubmitting}
        />
      )}

      {/* Schedule Date Notice / Expired Plan Dialog */}
      {scheduleNoticeDialog && (
        <div
          className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="schedule-notice-dialog-title"
          onClick={() => setScheduleNoticeDialog(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-100 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 text-lg font-bold ${
                  scheduleNoticeDialog.type === 'expired'
                    ? 'bg-red-100 text-red-600'
                    : 'bg-amber-100 text-amber-600'
                }`}>
                  {scheduleNoticeDialog.type === 'expired' ? '!' : '⚠️'}
                </div>
                <div>
                  <h3 id="schedule-notice-dialog-title" className="text-lg font-bold text-gray-900">
                    {scheduleNoticeDialog.title}
                  </h3>
                  {scheduleNoticeDialog.planName && (
                    <p className="text-xs font-medium text-gray-500 mt-0.5">
                      Plan: {scheduleNoticeDialog.planName}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setScheduleNoticeDialog(null)}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg text-lg font-bold leading-none"
                aria-label="Close dialog"
              >
                ✕
              </button>
            </div>

            <div className={`rounded-xl p-3.5 text-sm leading-relaxed border ${
              scheduleNoticeDialog.type === 'expired'
                ? 'bg-red-50 border-red-200 text-red-800'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}>
              {scheduleNoticeDialog.message}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              {scheduleNoticeDialog.type === 'expired' ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setScheduleNoticeDialog(null);
                      navigate('/contact');
                    }}
                    className="flex-1 px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-800 font-semibold rounded-xl text-sm transition-colors"
                  >
                    Contact Support
                  </button>
                  {user && (
                    <button
                      type="button"
                      onClick={() => {
                        setScheduleNoticeDialog(null);
                        navigate('/customer/meal-plans/create');
                      }}
                      className="flex-1 px-4 py-2.5 bg-orange-50 hover:bg-orange-100 text-orange-700 font-semibold rounded-xl text-sm border border-orange-200 transition-colors"
                    >
                      Create Custom Plan
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setScheduleNoticeDialog(null)}
                    className="flex-1 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-sm transition-colors"
                  >
                    Choose Another Plan
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setScheduleNoticeDialog(null)}
                    className="flex-1 px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-xl text-sm transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const planToCheckout = scheduleNoticeDialog.effectivePlan;
                      setScheduleNoticeDialog(null);
                      if (planToCheckout) {
                        setSelectedPlan(planToCheckout);
                        setShowConfirmation(true);
                      }
                    }}
                    className="flex-1 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-sm transition-colors shadow-sm"
                  >
                    Continue to Checkout ({scheduleNoticeDialog.upcomingCount} meal{scheduleNoticeDialog.upcomingCount > 1 ? 's' : ''})
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Package Details Modal */}
      {detailsModalPkg && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl relative space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-xl font-black text-gray-900">{detailsModalPkg.name}</h3>
                  <span className="text-xs font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">
                    {detailsModalPkg.price > 0 ? `KES ${detailsModalPkg.price}` : 'Free'}
                  </span>
                </div>
                <p className="text-xs text-gray-500 mt-1">{detailsModalPkg.description || 'Save with Us'}</p>
              </div>
              <button
                onClick={() => setDetailsModalPkg(null)}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <div>
              <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">
                Included Benefits & Specifications
              </h4>
              <div className="space-y-2">
                {(detailsModalPkg.benefits || []).map((benefit, idx) => {
                  const name = benefit.feature?.name || benefit.featureName || benefit.featureCode || 'Feature';
                  return (
                    <div key={idx} className="bg-gray-50 rounded-xl p-3 border border-gray-100">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-blue-600 font-bold">✓</span>
                        <span className="text-xs font-bold text-gray-900">{name}</span>
                        <span className="text-[10px] text-gray-400 bg-white px-2 py-0.5 rounded border border-gray-200">
                          {benefit.limitType}
                        </span>
                      </div>
                      <p className="text-xs text-gray-600 pl-5 leading-relaxed">
                        {describeBenefit(benefit, detailsModalPkg.type || 'meal')}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 flex gap-3">
              <button
                onClick={() => setDetailsModalPkg(null)}
                className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl text-xs sm:text-sm"
              >
                Close
              </button>
              <button
                onClick={() => {
                  setDetailsModalPkg(null);
                  navigate(`/customer/meal-plans/create?packageId=${detailsModalPkg.id}`);
                }}
                className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs sm:text-sm shadow-md"
              >
                ✓ Apply to Meal Plan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}