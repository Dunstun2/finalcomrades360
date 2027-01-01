import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import subscriptionService from '@/shared/services/subscriptionService';
import api from '@/shared/services/api';
import { toast } from 'react-toastify';
import LoadingSpinner from '@/shared/components/LoadingSpinner';
import MealPlanBuilder from '@/shared/components/MealPlanBuilder';
import SubscriptionConfirmation from '@/shared/components/SubscriptionConfirmation';

export default function EditPersonalMealPlan() {
  const navigate = useNavigate();
  // Routes expose `id` (not `planId`) — e.g. meal-plans/edit/:id or meal-plans/:id/edit
  const { id, planId: _unused } = useParams();
  const planId = id; // normalise

  // ── Data ──────────────────────────────────────────────
  const [fastFoodItems,     setFastFoodItems]     = useState([]);
  const [availablePackages, setAvailablePackages] = useState([]);
  const [loading,           setLoading]           = useState(true);
  const [existingPlan,      setExistingPlan]      = useState(null);
  const [pendingSub,        setPendingSub]        = useState(null); // pending sub using this plan

  // ── Builder lift-state ────────────────────────────────
  const [planName,          setPlanName]          = useState('');
  // Meal plans are one-time payments — billingCycle is always null
  const billingCycle = null;
  const setBillingCycle = () => {}; // no-op, kept for prop compatibility
  const [selectedPackageId, setSelectedPackageId] = useState(null);
  const [currentSlots,      setCurrentSlots]      = useState([]);
  const [displayPrice,      setDisplayPrice]      = useState(0);
  const [isSubmitting,      setIsSubmitting]      = useState(false);

  // ── Subscription Confirmation Modal State ─────────────
  const [showConfirmation,      setShowConfirmation]      = useState(false);
  const [selectedPlanForModal,  setSelectedPlanForModal]  = useState(null);

  useEffect(() => { fetchData(); }, [id]);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [foodRes, packagesRes, plansRes] = await Promise.all([
        api.get('/fastfood?limit=100'),
        subscriptionService.getAvailablePackages(),
        subscriptionService.getPlans('meal'),
      ]);
      
      const foods = foodRes.data?.data || (Array.isArray(foodRes.data) ? foodRes.data : []);
      const packages = packagesRes || [];
      setFastFoodItems(foods);
      setAvailablePackages(packages);
      
      // Find the specific plan
      const allPlans = plansRes || [];
      const plan = allPlans.find(p => p.id === parseInt(planId));
      
      if (!plan) {
        toast.error('Meal plan not found');
        navigate('/customer/meal-plans');
        return;
      }

      // Check if it's the user's own plan (they can only edit plans they created)
      if (!plan.creatorId) {
        toast.error('Only personal plans can be edited');
        navigate('/customer/meal-plans');
        return;
      }
      
      // Fetch subscriptions: block if Active, but allow if Pending (user can still edit then activate)
      const mySubs = await subscriptionService.getMySubscriptions('meal');
      const hasActiveSub = (mySubs || []).some(sub => sub.planId === plan.id && sub.status === 'Active');
      const pendingSubForPlan = (mySubs || []).find(sub => sub.planId === plan.id && sub.status === 'Pending');
      
      if (hasActiveSub) {
        toast.error('This plan cannot be edited because you have an active subscription to it.');
        navigate('/customer/meal-plans');
        return;
      }

      // Save the pending subscription so the UI can activate it directly
      if (pendingSubForPlan) {
        setPendingSub(pendingSubForPlan);
      }
      
      setExistingPlan(plan);
      
      // Clean up display name (remove date pattern)
      let displayName = plan.name;
      displayName = displayName.replace(/[–-]\s*\d{1,2}\/\d{1,2}\/\d{4}/, '').trim();
      
      setPlanName(displayName);
      // billingCycle not applicable for meal plans (one-time payment)
      setSelectedPackageId(plan.benefitPackageId || null);

      // Initialize current slots from plan schedule
      if (plan.templateSchedule && Array.isArray(plan.templateSchedule)) {
        const initialSlots = plan.templateSchedule.map(s => {
          if (s.fastFoodItemQtys && Object.keys(s.fastFoodItemQtys).length) {
            return { ...s, _id: s._id || Math.random().toString(36).slice(2) };
          }
          const ids = s.fastFoodItemIds?.length
            ? s.fastFoodItemIds
            : s.fastFoodItemId ? [s.fastFoodItemId] : [];
          const qtys = ids.reduce((acc, fId) => {
            acc[fId] = (acc[fId] || 0) + 1;
            return acc;
          }, {});
          return { ...s, _id: s._id || Math.random().toString(36).slice(2), fastFoodItemQtys: qtys };
        });
        setCurrentSlots(initialSlots);
      }
      
    } catch (err) {
      toast.error('Failed to load data');
      navigate('/customer/meal-plans');
    } finally {
      setLoading(false);
    }
  };

  const buildPayload = (status = 'Published') => {
    return {
      name: planName?.trim() || existingPlan?.name || 'My Personal Plan',
      description: existingPlan?.description || '',
      billingCycle,
      status,
      templateSchedule: currentSlots.map(({ _id, fastFoodItemId: _l, fastFoodItemIds: _li, fastFoodItemQtys, ...rest }) => ({
        ...rest,
        fastFoodItemIds: Object.entries(fastFoodItemQtys || {}).flatMap(([dishId, qty]) =>
          Array(qty).fill(Number(dishId))
        ),
      })),
      benefitPackageId: selectedPackageId || null,
    };
  };

  const validateSlots = () => {
    if (currentSlots.length === 0) {
      toast.error('Please add at least one meal slot');
      return false;
    }
    if (currentSlots.some(s => !Object.keys(s.fastFoodItemQtys || {}).length)) {
      toast.error('Every slot must have at least one dish assigned');
      return false;
    }
    return true;
  };

  const handleSaveDraft = async () => {
    if (!validateSlots()) return;

    setIsSubmitting(true);
    try {
      const payload = buildPayload('Draft');
      const res = await api.put(`/subscriptions/my/plans/${planId}`, payload);
      toast.success(res.data?.message || 'Your meal plan has been saved as draft!');

      if (pendingSub) {
        navigate('/customer/subscriptions');
      } else {
        navigate('/customer/meal-plans');
      }
    } catch (err) {
      toast.error(err.response?.data?.error || err.message || 'Failed to update meal plan');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubscribeClick = async () => {
    if (!validateSlots()) return;

    setIsSubmitting(true);
    try {
      // Step 1: Save any edits to the plan before subscribing
      const payload = buildPayload('Published');
      const res = await api.put(`/subscriptions/my/plans/${planId}`, payload);
      const updatedPlan = res.data?.plan || { ...existingPlan, ...payload, id: parseInt(planId) };

      // Step 2: Hydrate schedule items with food details for the confirmation modal
      const foodMap = Object.fromEntries(fastFoodItems.map(f => [f.id, f]));
      const hydratedSchedule = (payload.templateSchedule || []).map(entry => ({
        ...entry,
        fastFoodItems: (entry.fastFoodItemIds || []).map(fId => foodMap[fId]).filter(Boolean),
      }));
      const selectedPkg = availablePackages.find(p => p.id === selectedPackageId);

      const planForCheckout = {
        ...updatedPlan,
        id: updatedPlan.id || parseInt(planId),
        name: updatedPlan.name || planName || 'My Personal Plan',
        price: displayPrice || updatedPlan.price,
        finalPrice: displayPrice || updatedPlan.price,
        templateSchedule: hydratedSchedule,
        benefitPackage: selectedPkg || updatedPlan.benefitPackage,
        benefits: selectedPkg?.benefits || updatedPlan.benefits || [],
        subscriptionId: pendingSub?.id || null,
      };

      setSelectedPlanForModal(planForCheckout);
      setShowConfirmation(true);
    } catch (err) {
      toast.error(err.response?.data?.error || err.message || 'Failed to prepare plan for subscription');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmSubscription = async (plan, paymentData) => {
    setIsSubmitting(true);
    try {
      const cleanSchedule = (plan.templateSchedule || []).map(entry => ({
        dayOfWeek: entry.dayOfWeek,
        mealTimeType: entry.mealTimeType,
        preferredTime: entry.preferredTime,
        ...(entry.fastFoodItemIds?.length ? { fastFoodItemIds: entry.fastFoodItemIds } : {}),
        ...(entry.fastFoodItemId ? { fastFoodItemId: entry.fastFoodItemId } : {}),
        ...(entry.deliveryAddress ? { deliveryAddress: entry.deliveryAddress } : {}),
        ...(entry.pickupStationId ? { pickupStationId: entry.pickupStationId } : {})
      }));
      const isFreeBenefit = paymentData.paymentSubMethod === 'free_benefit';
      const resolvedMethod = isFreeBenefit
        ? 'Free Benefit'
        : `Prepay - ${paymentData.paymentSubMethod.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}`;
      const resolvedSubType = isFreeBenefit
        ? 'free_benefit'
        : (paymentData.paymentSubMethod === 'mpesa' ? 'mpesa_prepay' : (paymentData.paymentSubMethod === 'airtel_money' ? 'airtel_money_prepay' : (paymentData.paymentSubMethod === 'bank_transfer' ? 'bank_transfer_prepay' : paymentData.paymentSubMethod)));

      if (plan.subscriptionId) {
        // Activate/pay for existing pending subscription
        const res = await subscriptionService.confirmSubscriptionPayment(plan.subscriptionId, {
          subscriptionId: plan.subscriptionId,
          paymentProofUrl: paymentData.paymentProofUrl || '',
          paymentMethod: resolvedMethod,
          paymentSubType: resolvedSubType,
        });

        if (res?.status === 'pending_verification') {
          toast.success('Subscription created! Your payment is being verified. You will be notified once approved.', { duration: 6000 });
        } else {
          toast.success('🎉 Subscription has been activated successfully!', { duration: 4000 });
        }
      } else {
        // Create new subscription with payment verification
        const subscriptionPayload = {
          planId: plan.id,
          customSchedule: cleanSchedule,
          paymentProofUrl: paymentData.paymentProofUrl || '',
          paymentMethod: resolvedMethod,
          paymentSubType: resolvedSubType,
        };

        if (paymentData.guestData) {
          subscriptionPayload.guestName = paymentData.guestData.name;
          subscriptionPayload.guestEmail = paymentData.guestData.email;
          subscriptionPayload.guestPhone = paymentData.guestData.phone;
          subscriptionPayload.guestDeliveryAddress = paymentData.guestData.deliveryAddress;
        }

        const subscriptionResponse = await api.post('/subscriptions/subscribe', subscriptionPayload);
        const { paymentStatus } = subscriptionResponse.data;

        if (paymentStatus === 'pending_verification') {
          toast.success('Subscription created! Your payment is being verified. You will be notified once approved.', { duration: 6000 });
        } else {
          toast.success('🎉 Subscription activated successfully!', { duration: 4000 });
        }
      }

      setShowConfirmation(false);
      setSelectedPlanForModal(null);
      navigate('/customer/subscriptions');
    } catch (err) {
      toast.error(err.response?.data?.error || err.message || 'Subscription failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-gray-50">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  return (
    <div className="p-3 sm:p-4 lg:p-6 pb-24">
      {/* Back Button */}
      <button
        onClick={() => pendingSub ? navigate('/customer/subscriptions') : navigate('/customer/meal-plans')}
        className="mb-4 flex items-center gap-2 text-gray-600 hover:text-gray-900 font-medium text-sm transition-colors"
      >
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
        </svg>
        {pendingSub ? 'Back to My Subscriptions' : 'Back to Meal Plans'}
      </button>

      <div className="mb-4 sm:mb-6">
        <h2 className="text-xl sm:text-2xl font-bold text-gray-900">Edit Your Personal Meal Plan</h2>
        <p className="text-sm sm:text-base text-gray-500 mt-1">
          {pendingSub
            ? 'Update your plan schedule and subscribe when you are ready.'
            : 'Modify your custom meal plan before subscribing.'}
        </p>
        {pendingSub && (
          <div className="mt-3 flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-lg px-4 py-2.5 text-sm text-amber-800">
            <span className="text-lg">⏳</span>
            <span>You have a <strong>Pending</strong> subscription for this plan (#{pendingSub.id}). Review your meal choices below and subscribe to complete payment.</span>
          </div>
        )}
      </div>

      <MealPlanBuilder
        mode="customer"
        planName={planName}
        onPlanNameChange={setPlanName}
        billingCycle={billingCycle}
        onBillingCycleChange={setBillingCycle}
        benefitPackages={availablePackages}
        selectedPackageId={selectedPackageId}
        onPackageChange={setSelectedPackageId}
        fastFoodItems={fastFoodItems}
        onScheduleChange={setCurrentSlots}
        onPriceChange={setDisplayPrice}
        onSubmit={() => {}}
        isSubmitting={isSubmitting}
        submitLabel="" // Hide default single button so custom footer with Subscribe button is used below
        initialSchedule={existingPlan?.templateSchedule || []}
      />

      {/* Action Bar below MealPlanBuilder with Subscribing Button */}
      <div className="bg-gradient-to-r from-blue-600 to-blue-700 rounded-xl p-5 sm:p-6 flex flex-col lg:flex-row items-center justify-between gap-4 mt-6 shadow-lg">
        <div>
          <div className="flex items-baseline gap-2">
            <span className="text-white text-2xl sm:text-3xl font-extrabold">KES {Math.round(displayPrice || existingPlan?.price || 0)}</span>
            <span className="text-blue-200 text-xs sm:text-sm font-medium">One-Time</span>
          </div>
          <p className="text-blue-100 text-xs sm:text-sm mt-0.5">Final price with benefits applied</p>
          {currentSlots.filter(s => !Object.keys(s.fastFoodItemQtys || {}).length).length > 0 && (
            <p className="text-amber-300 text-xs sm:text-sm mt-1">
              <span>({currentSlots.filter(s => !Object.keys(s.fastFoodItemQtys || {}).length).length} slot{currentSlots.filter(s => !Object.keys(s.fastFoodItemQtys || {}).length).length !== 1 ? 's' : ''} without a dish)</span>
            </p>
          )}
        </div>
        <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
          <button
            type="button"
            onClick={handleSaveDraft}
            disabled={isSubmitting || currentSlots.length === 0 || currentSlots.some(s => !Object.keys(s.fastFoodItemQtys || {}).length)}
            className="bg-white/20 hover:bg-white/30 text-white font-bold px-6 py-3 rounded-lg border border-white/30 transition-all text-sm shadow-md disabled:opacity-50 flex-1 sm:flex-none whitespace-nowrap text-center"
          >
            {isSubmitting ? 'Saving...' : '💾 Save Changes'}
          </button>
          <button
            type="button"
            onClick={handleSubscribeClick}
            disabled={isSubmitting || currentSlots.length === 0 || currentSlots.some(s => !Object.keys(s.fastFoodItemQtys || {}).length)}
            className="bg-white text-blue-700 hover:bg-blue-50 font-bold px-8 py-3 rounded-lg shadow-xl transition-all text-sm disabled:opacity-50 flex-1 sm:flex-none whitespace-nowrap flex items-center justify-center gap-2"
          >
            {isSubmitting ? (
              <>
                <span className="animate-spin inline-block w-4 h-4 border-2 border-blue-700/40 border-t-blue-700 rounded-full" />
                <span>Processing...</span>
              </>
            ) : (
              <>
                <span>⚡</span>
                <span>Subscribe Now</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Subscription Confirmation & Payment Modal */}
      {showConfirmation && selectedPlanForModal && (
        <SubscriptionConfirmation
          plan={selectedPlanForModal}
          onConfirm={handleConfirmSubscription}
          onCancel={() => {
            setShowConfirmation(false);
            setSelectedPlanForModal(null);
          }}
          isLoading={isSubmitting}
        />
      )}
    </div>
  );
}
