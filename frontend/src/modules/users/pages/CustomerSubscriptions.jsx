import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import subscriptionService from '@/shared/services/subscriptionService';
import api from '@/shared/services/api';
import { toast } from 'react-toastify';
import LoadingSpinner from '@/shared/components/LoadingSpinner';
import ScheduleProjectedCost from '@/shared/components/ScheduleProjectedCost';
import SavedCostProjectionTable from '@/shared/components/SavedCostProjectionTable';
import CustomDialog from '@/shared/components/CustomDialog';
import SubscriptionConfirmation from '@/shared/components/SubscriptionConfirmation';
import { uploadFile } from '@/shared/services/upload';

const STATUS_COLORS = {
  Active: 'bg-green-100 text-green-800 ring-green-200',
  Pending: 'bg-amber-100 text-amber-800 ring-amber-200',
  Trial: 'bg-blue-100 text-blue-800 ring-blue-200',
  Grace: 'bg-yellow-100 text-yellow-800 ring-yellow-200',
  'Past Due': 'bg-orange-100 text-orange-800 ring-orange-200',
  Cancelled: 'bg-red-100 text-red-800 ring-red-200',
  Expired: 'bg-gray-100 text-gray-800 ring-gray-200',
};

const getCustomerPrice = (item) => {
  if (!item) return 0;
  const discount = item.discountPrice ? Number(item.discountPrice) : 0;
  const display  = item.displayPrice  ? Number(item.displayPrice)  : 0;
  const base     = item.basePrice     ? Number(item.basePrice)     : 0;
  if (discount > 0) return discount;
  if (display  > 0) return display;
  return base;
};

const formatDate = (dateString) => {
  if (!dateString) return '';
  try {
    return new Date(dateString).toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  } catch {
    return dateString;
  }
};

const occDate = (occ) => occ.date || occ.scheduledDate || '';
const occMealTime = (occ) => occ.schedule?.mealTimeType || occ.mealTimeType || '';
const occTime = (occ) => occ.schedule?.preferredTime || occ.preferredTime || '';

const parseDateOnly = (dateStr) => {
  if (!dateStr) return null;
  const parts = String(dateStr).split('T')[0].split('-');
  if (parts.length !== 3) return new Date(dateStr);
  return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
};

export default function CustomerSubscriptions() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [subscriptions, setSubscriptions] = useState([]);
  const [scheduleData, setScheduleData] = useState({}); // Store detailed schedule data by subscription ID
  const [benefitsData, setBenefitsData] = useState({}); // Store benefits data by subscription ID
  const [occurrencesData, setOccurrencesData] = useState({}); // Store occurrences data by subscription ID
  const [skippingOccurrenceId, setSkippingOccurrenceId] = useState(null);
  const [occurrencesFilter, setOccurrencesFilter] = useState({}); // subId -> 'all' | 'upcoming' | 'delivered' | 'skipped'
  const [fastFoodItems, setFastFoodItems] = useState([]); // Store food items for the table
  const [loading, setLoading] = useState(true);

  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelSubscriptionId, setCancelSubscriptionId] = useState(null);
  const [cancelSubscription, setCancelSubscription] = useState(null); // full sub object
  const [cancelReason, setCancelReason] = useState('');
  const [cancelCustomReason, setCancelCustomReason] = useState('');
  const [cancelPassword, setCancelPassword] = useState('');
  const [cancelLoading, setCancelLoading] = useState(false);

  // Appeal modal state
  const [showAppealModal, setShowAppealModal] = useState(false);
  const [appealSubscription, setAppealSubscription] = useState(null);
  const [appealMessage, setAppealMessage] = useState('');
  const [appealLoading, setAppealLoading] = useState(false);
  const [appealFile, setAppealFile] = useState(null);
  const [appealFilePreview, setAppealFilePreview] = useState(null);
  const [appealEvents, setAppealEvents] = useState([]);
  const [loadingAppealEvents, setLoadingAppealEvents] = useState(false);

  // Resubmit payment modal state
  const [showResubmitModal, setShowResubmitModal] = useState(false);
  const [resubmitSubscription, setResubmitSubscription] = useState(null);
  const [resubmitFile, setResubmitFile] = useState(null);
  const [resubmitPreview, setResubmitPreview] = useState(null);
  const [resubmitNote, setResubmitNote] = useState('');
  const [resubmitLoading, setResubmitLoading] = useState(false);

  // Reschedule & Skip Meal Modal state
  const [rescheduleModal, setRescheduleModal] = useState({
    isOpen: false,
    occurrence: null,
    dishName: '',
    dishPrice: 0,
    currentDate: '',
    currentTime: '',
    currentMealTime: '',
    newDate: '',
    newTime: '',
    newMealTimeType: 'lunch',
    loading: false
  });

  // Filter state
  const [activeFilter, setActiveFilter] = useState('All');

  // Expanded/Selected state
  const [selectedSubscription, setSelectedSubscription] = useState(null);
  const [activatingId, setActivatingId] = useState(null);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [selectedPlanForModal, setSelectedPlanForModal] = useState(null);
  const [isSubmittingSubscription, setIsSubmittingSubscription] = useState(false);

  useEffect(() => {
    fetchSubscriptions();
  }, []);

  const fetchSubscriptions = async () => {
    try {
      setLoading(true);
      
      // Fetch subscriptions and food items in parallel
      const [subscriptionsData, foodItemsResponse] = await Promise.all([
        subscriptionService.getMySubscriptions('meal'),
        api.get('/fastfood?limit=1000').catch(() => ({ data: { data: [] } }))
      ]);
      
      const subs = subscriptionsData || [];
      const foods = foodItemsResponse.data?.data || (Array.isArray(foodItemsResponse.data) ? foodItemsResponse.data : []);
      
      setSubscriptions(subs);
      setFastFoodItems(foods);
      
      // Fetch detailed schedule data, benefits and occurrences for each subscription
      const dataPromises = subs.map(async (subscription) => {
        try {
          const [schedule, benefits, occurrences] = await Promise.all([
            subscriptionService.getMealSchedule(subscription.id),
            subscriptionService.getSubscriptionBenefits(subscription.id).catch(() => []),
            subscriptionService.getMealOccurrences(subscription.id).catch(() => [])
          ]);
          return { 
            subscriptionId: subscription.id, 
            schedule,
            benefits,
            occurrences: Array.isArray(occurrences) ? occurrences : (occurrences?.data || [])
          };
        } catch (err) {
          console.error(`Failed to fetch data for subscription ${subscription.id}:`, err);
          return { 
            subscriptionId: subscription.id, 
            schedule: null,
            benefits: [],
            occurrences: []
          };
        }
      });
      
      const results = await Promise.all(dataPromises);
      const scheduleMap = {};
      const benefitsMap = {};
      const occurrencesMap = {};
      results.forEach(({ subscriptionId, schedule, benefits, occurrences }) => {
        scheduleMap[subscriptionId] = schedule;
        benefitsMap[subscriptionId] = benefits;
        occurrencesMap[subscriptionId] = occurrences || [];
      });
      setScheduleData(scheduleMap);
      setBenefitsData(benefitsMap);
      setOccurrencesData(occurrencesMap);
      
    } catch (err) {
      console.error('Failed to load subscriptions:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCancelClick = (subscription) => {
    // Only allow cancelling Active, Trial, or Pending subscriptions
    const cancellableStatuses = ['Active', 'Trial', 'Pending', 'Grace', 'Past Due'];
    if (!cancellableStatuses.includes(subscription.status)) return;

    setCancelSubscriptionId(subscription.id);
    setCancelSubscription(subscription);
    setCancelReason('');
    setCancelCustomReason('');
    setCancelPassword('');
    setShowCancelModal(true);
  };

  const handleSkipMeal = async (occurrenceId) => {
    if (!window.confirm('Are you sure you want to skip this scheduled meal? The price of this meal will be refunded to your wallet balance.')) {
      return;
    }
    setSkippingOccurrenceId(occurrenceId);
    try {
      await subscriptionService.skipMealOccurrence(occurrenceId);
      toast.success('Meal skipped! The meal cost has been refunded to your wallet balance.');
      await fetchSubscriptions();
    } catch (err) {
      console.error('Failed to skip meal:', err);
      toast.error(err.response?.data?.error || err.message || 'Failed to skip meal');
    } finally {
      setSkippingOccurrenceId(null);
    }
  };

  const handleOpenRescheduleModal = (occ) => {
    const dishName = occ.schedule?.preferredFastFoodItem?.name || 'Scheduled Meal';
    const dishPrice = occ.schedule?.preferredFastFoodItem?.basePrice || 0;
    const curDate = occ.date || occ.scheduledDate || '';
    const curTime = occ.preferredTime || occ.order?.deliveryTimePreference || occ.schedule?.preferredTime || '12:30';
    const curMealType = occ.mealTimeType || occ.schedule?.mealTimeType || 'lunch';

    setRescheduleModal({
      isOpen: true,
      occurrence: occ,
      dishName,
      dishPrice,
      currentDate: curDate,
      currentTime: curTime,
      currentMealTime: curMealType,
      newDate: curDate,
      newTime: curTime,
      newMealTimeType: String(curMealType).toLowerCase(),
      loading: false
    });
  };

  const handleCloseRescheduleModal = () => {
    setRescheduleModal({
      isOpen: false,
      occurrence: null,
      dishName: '',
      dishPrice: 0,
      currentDate: '',
      currentTime: '',
      currentMealTime: '',
      newDate: '',
      newTime: '',
      newMealTimeType: 'lunch',
      loading: false
    });
  };

  const handleConfirmReschedule = async () => {
    if (!rescheduleModal.occurrence) return;
    if (!rescheduleModal.newDate) {
      toast.error('Please select a delivery date.');
      return;
    }
    if (!rescheduleModal.newTime) {
      toast.error('Please select a delivery time.');
      return;
    }

    setRescheduleModal(prev => ({ ...prev, loading: true }));
    try {
      await subscriptionService.rescheduleMealOccurrence(rescheduleModal.occurrence.id, {
        date: rescheduleModal.newDate,
        time: rescheduleModal.newTime,
        mealTimeType: rescheduleModal.newMealTimeType
      });
      toast.success('Meal rescheduled successfully! Delivery schedule has been updated.');
      handleCloseRescheduleModal();
      await fetchSubscriptions();
    } catch (err) {
      console.error('Failed to reschedule meal:', err);
      toast.error(err.response?.data?.error || err.message || 'Failed to reschedule meal');
      setRescheduleModal(prev => ({ ...prev, loading: false }));
    }
  };

  const handleSkipFromModal = async () => {
    if (!rescheduleModal.occurrence) return;
    const occId = rescheduleModal.occurrence.id;
    const priceText = rescheduleModal.dishPrice > 0 ? `KES ${Number(rescheduleModal.dishPrice).toLocaleString()}` : 'the meal price';
    if (!window.confirm(`Are you sure you want to skip this meal? ${priceText} will be refunded directly to your Comrades360 wallet balance.`)) {
      return;
    }
    setRescheduleModal(prev => ({ ...prev, loading: true }));
    try {
      await subscriptionService.skipMealOccurrence(occId);
      toast.success(`Meal skipped! ${priceText} has been credited to your wallet balance.`);
      handleCloseRescheduleModal();
      await fetchSubscriptions();
    } catch (err) {
      console.error('Failed to skip meal:', err);
      toast.error(err.response?.data?.error || err.message || 'Failed to skip meal');
      setRescheduleModal(prev => ({ ...prev, loading: false }));
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelSubscriptionId) return;
    if (!cancelReason) {
      toast.error('Please select a reason for cancellation.');
      return;
    }
    const finalReason = cancelReason === 'Other'
      ? (cancelCustomReason.trim() || 'Other – customer did not specify')
      : cancelReason;
    if (!cancelPassword) {
      toast.error('Please enter your password to confirm cancellation.');
      return;
    }
    // Warn if cancelling an active paid subscription mid-cycle
    const isActive = cancelSubscription?.status === 'Active' || cancelSubscription?.status === 'Trial';
    setCancelLoading(true);
    try {
      await subscriptionService.cancel(cancelSubscriptionId, {
        reason: finalReason,
        issueRefund: isActive, // Refund only for active; pending has no charges yet
        password: cancelPassword
      });
      toast.success(isActive
        ? 'Subscription cancelled. Any unfulfilled meals have been refunded to your wallet.'
        : 'Subscription discarded.');
      setShowCancelModal(false);
      setCancelSubscriptionId(null);
      setCancelSubscription(null);
      setCancelReason('');
      setCancelCustomReason('');
      setCancelPassword('');
      fetchSubscriptions();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to cancel subscription');
    } finally {
      setCancelLoading(false);
    }
  };

  const handleActivatePending = async (subscription) => {
    handleOpenSubscribeModal(subscription);
  };

  const handleOpenResubmitModal = (subscription) => {
    const hasResubmitted = (subscription.events || []).some(e => e.eventType === 'PaymentResubmitted') ||
      subscription.orders?.some(o => o.paymentVerificationStatus === 'pending' && !!o.paymentRejectionReason);
    if (subscription.status === 'Pending' || hasResubmitted) {
      toast.info('Payment proof has already been resubmitted and is currently under review by our admin team.');
      return;
    }
    setResubmitSubscription(subscription);
    setResubmitFile(null);
    setResubmitPreview(null);
    setResubmitNote('');
    setShowResubmitModal(true);
  };

  const handleResubmitFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please upload an image file (PNG, JPG, JPEG).');
      return;
    }
    setResubmitFile(file);
    const reader = new FileReader();
    reader.onload = (event) => {
      setResubmitPreview(event.target.result);
    };
    reader.readAsDataURL(file);
  };

  const handleResubmitPayment = async () => {
    if (!resubmitFile && !resubmitNote.trim()) {
      toast.error('Please attach a payment receipt screenshot or enter your M-Pesa transaction code.');
      return;
    }

    setResubmitLoading(true);
    try {
      let uploadedUrl = null;
      if (resubmitFile) {
        uploadedUrl = await uploadFile(resubmitFile);
      }

      await api.post(`/subscriptions/${resubmitSubscription.id}/resubmit-payment`, {
        paymentProofUrl: uploadedUrl,
        note: resubmitNote.trim() || undefined,
        paymentMethod: 'Prepay - Mpesa',
        paymentSubType: 'mpesa_prepay'
      });

      toast.success('🎉 Payment proof submitted! Our team will verify and activate your subscription shortly.', {
        duration: 6000
      });

      setShowResubmitModal(false);
      setResubmitSubscription(null);
      setResubmitFile(null);
      setResubmitPreview(null);
      setResubmitNote('');
      fetchSubscriptions();
    } catch (err) {
      console.error('Error resubmitting payment:', err);
      toast.error(err.response?.data?.error || 'Failed to submit payment proof. Please try again.');
    } finally {
      setResubmitLoading(false);
    }
  };

  const handleOpenAppealModal = async (subscription) => {
    setAppealSubscription(subscription);
    setAppealMessage('');
    setAppealFile(null);
    setAppealFilePreview(null);
    setAppealEvents(subscription.events?.filter(e => ['AppealSubmitted', 'AdminMessage'].includes(e.eventType)) || []);
    setShowAppealModal(true);

    try {
      setLoadingAppealEvents(true);
      const res = await api.get(`/subscriptions/${subscription.id}/messages`);
      setAppealEvents(res.data || []);
    } catch (e) {
      console.warn('Failed to load messages for appeal modal:', e);
    } finally {
      setLoadingAppealEvents(false);
    }
  };

  const handleSubmitAppeal = async () => {
    if (!appealMessage.trim() && !appealFile) {
      toast.error('Please write a message or attach a document before submitting.');
      return;
    }
    setAppealLoading(true);
    try {
      let attachmentUrl = null;
      let attachmentType = null;
      if (appealFile) {
        const formData = new FormData();
        formData.append('file', appealFile);
        const uploadRes = await api.post('/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
        attachmentUrl = uploadRes.data?.url || uploadRes.data?.path || null;
        attachmentType = appealFile.type?.startsWith('image/') ? 'image' : 'document';
      }
      await api.post('/subscriptions/appeal', {
        subscriptionId: appealSubscription.id,
        message: appealMessage.trim() || '(See attachment)',
        attachmentUrl,
        attachmentType
      });
      toast.success('Message sent! Our team will review and contact you within 24 hours.', { duration: 6000 });
      setAppealMessage('');
      setAppealFile(null);
      setAppealFilePreview(null);

      // Refresh messages thread and subscription list
      try {
        const res = await api.get(`/subscriptions/${appealSubscription.id}/messages`);
        setAppealEvents(res.data || []);
      } catch (e) {}
      fetchSubscriptions();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to submit. Please try again.');
    } finally {
      setAppealLoading(false);
    }
  };

  const handleOpenSubscribeModal = (subscription) => {
    const plan = subscription.plan || {};
    const detailed = scheduleData[subscription.id];
    const rawSched = (detailed && detailed.length > 0)
      ? detailed
      : (plan.templateSchedule || []);

    // Hydrate food items if missing so Confirmation modal displays them
    const hydratedSched = rawSched.map(slot => {
      if (slot.fastFoodItems && slot.fastFoodItems.length > 0) return slot;
      if (slot.preferredFastFoodItem) {
        return { ...slot, fastFoodItems: [slot.preferredFastFoodItem] };
      }
      const ids = slot.fastFoodItemIds || (slot.fastFoodItemId ? [slot.fastFoodItemId] : []);
      if (ids.length > 0) {
        const items = ids.map(id => fastFoodItems.find(f => f.id === Number(id))).filter(Boolean);
        return { ...slot, fastFoodItems: items };
      }
      return slot;
    });

    const benefits = benefitsData[subscription.id] || plan.benefits || plan.benefitPackage?.benefits || [];
    const price = subscription.costProjectionSnapshot?.totals?.finalTotal ||
                  subscription.customPrice ||
                  plan.price ||
                  0;

    setSelectedPlanForModal({
      ...plan,
      id: plan.id || subscription.planId,
      name: plan.name || 'My Meal Plan',
      price: price,
      finalPrice: price,
      templateSchedule: hydratedSched,
      benefits: Array.isArray(benefits) ? benefits : (benefits.benefits || []),
      benefitPackage: plan.benefitPackage,
      subscriptionId: subscription.id,
    });
    setShowConfirmation(true);
  };

  const handleConfirmSubscription = async (plan, paymentData) => {
    setIsSubmittingSubscription(true);
    try {
      if (plan.subscriptionId) {
        const res = await subscriptionService.confirmSubscriptionPayment(plan.subscriptionId, {
          subscriptionId: plan.subscriptionId,
          paymentProofUrl: paymentData.paymentProofUrl,
          paymentMethod: `Prepay - ${paymentData.paymentSubMethod.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}`,
          paymentSubType: paymentData.paymentSubMethod === 'mpesa' ? 'mpesa_prepay' : (paymentData.paymentSubMethod === 'airtel_money' ? 'airtel_money_prepay' : (paymentData.paymentSubMethod === 'bank_transfer' ? 'bank_transfer_prepay' : paymentData.paymentSubMethod)),
        });
        if (res?.status === 'pending_verification') {
          toast.success('Subscription payment submitted! Your payment is being verified. You will be notified once approved.', { duration: 6000 });
        } else {
          toast.success('🎉 Subscription has been activated successfully!');
        }
      } else {
        await api.post('/subscriptions/subscribe', {
          planId: plan.id,
          customSchedule: plan.templateSchedule,
          paymentProofUrl: paymentData.paymentProofUrl,
          paymentMethod: `Prepay - ${paymentData.paymentSubMethod.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}`,
          paymentSubType: paymentData.paymentSubMethod === 'mpesa' ? 'mpesa_prepay' : (paymentData.paymentSubMethod === 'airtel_money' ? 'airtel_money_prepay' : (paymentData.paymentSubMethod === 'bank_transfer' ? 'bank_transfer_prepay' : paymentData.paymentSubMethod)),
        });
        toast.success('Subscription created! Your payment is being verified.');
      }
      setShowConfirmation(false);
      setSelectedPlanForModal(null);
      fetchSubscriptions();
    } catch (err) {
      toast.error(err.response?.data?.error || err.message || 'Failed to complete subscription');
    } finally {
      setIsSubmittingSubscription(false);
    }
  };

  const STATUS_FILTERS = ['All', 'Active', 'Pending', 'Cancelled'];

  const getFilterCount = (filter) => {
    if (filter === 'All') return subscriptions.length;
    if (filter === 'Active') return subscriptions.filter(s => s.status === 'Active' || s.status === 'Trial').length;
    if (filter === 'Pending') return subscriptions.filter(s => s.status === 'Pending' || s.status === 'Grace' || s.status === 'Past Due').length;
    if (filter === 'Cancelled') return subscriptions.filter(s => s.status === 'Cancelled' || s.status === 'Expired').length;
    return subscriptions.filter(s => s.status === filter).length;
  };

  const filteredSubscriptions = activeFilter === 'All'
    ? subscriptions
    : activeFilter === 'Active'
    ? subscriptions.filter(s => s.status === 'Active' || s.status === 'Trial')
    : activeFilter === 'Pending'
    ? subscriptions.filter(s => s.status === 'Pending' || s.status === 'Grace' || s.status === 'Past Due')
    : activeFilter === 'Cancelled'
    ? subscriptions.filter(s => s.status === 'Cancelled' || s.status === 'Expired')
    : subscriptions.filter(s => s.status === activeFilter);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-24 sm:pb-0">
      <div className="max-w-6xl mx-auto px-3 sm:px-4 lg:px-8 py-4 sm:py-8">
        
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
          <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 mb-2">My Subscribed Plans</h1>
          <p className="text-sm sm:text-base text-gray-600">View and manage your active and past subscribed meal plans</p>
        </div>

        {/* Navigation Tabs: unified single-row, scrollable — no 2x2 grid wrap at any screen size */}
        <div className="mb-6 pb-2 border-b border-gray-200">
          <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide flex-nowrap">
            <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => navigate('/customer/meal-plans')}
                className="px-3 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 text-gray-600 hover:text-gray-900 hover:bg-gray-200/60 whitespace-nowrap"
              >
                <span>🍽️</span>
                <span>Available Meal Plans</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/customer/benefit-packages')}
                className="px-3 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 text-gray-600 hover:text-gray-900 hover:bg-gray-200/60 whitespace-nowrap"
              >
                <span>💎</span>
                <span>Benefit Packages</span>
              </button>
              <button
                type="button"
                className="px-3 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 bg-white text-blue-600 shadow-sm cursor-default whitespace-nowrap"
              >
                <span>📋</span>
                <span>Subscribed Plans ({subscriptions.length})</span>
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


        {/* Status Filter Tabs */}
        <div className="mb-4 sm:mb-6 overflow-x-auto scrollbar-hide">
          <div className="flex gap-2 min-w-max">
            {STATUS_FILTERS.map((filter) => {
              const count = getFilterCount(filter);
              return (
                <button
                  key={filter}
                  onClick={() => setActiveFilter(filter)}
                  className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap transition-all duration-200 ${
                    activeFilter === filter
                      ? 'bg-indigo-600 text-white shadow-md'
                      : 'bg-white text-gray-600 border border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  {filter.toUpperCase()} {count > 0 ? `(${count})` : ''}
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Content - Single Page Layout */}
        {filteredSubscriptions.length === 0 ? (
          <div className="bg-white rounded-lg sm:rounded-xl shadow-lg border border-gray-200 p-8 sm:p-12 text-center">
            <div className="w-16 h-16 sm:w-20 sm:h-20 mx-auto mb-4 sm:mb-6 bg-gray-100 rounded-full flex items-center justify-center">
              <svg className="w-8 h-8 sm:w-10 sm:h-10 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} 
                  d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012-2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
              </svg>
            </div>
            <h3 className="text-lg sm:text-xl font-semibold text-gray-900 mb-2">
              {activeFilter === 'All' ? 'No Subscriptions' : `No ${activeFilter} Subscriptions`}
            </h3>
            <p className="text-sm sm:text-base text-gray-500">
              {activeFilter === 'All'
                ? "You don't have any meal plan subscriptions at the moment."
                : `You don't have any subscriptions with status "${activeFilter}".`}
            </p>
          </div>
        ) : (
          <>
            {filteredSubscriptions.map((subscription, index) => (
              <div key={subscription.id} className={`bg-white rounded-lg sm:rounded-xl shadow-sm border border-gray-200 overflow-hidden ${index > 0 ? 'mt-4' : ''}`}>
                
                {/* Subscription Header - Collapsible summary */}
                <div 
                  className="px-4 sm:px-6 lg:px-8 py-4 sm:py-5 hover:bg-gray-50/80 transition-colors cursor-pointer"
                  onClick={() => setSelectedSubscription(selectedSubscription?.id === subscription.id ? null : subscription)}
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3 mb-1">
                        <h2 className="text-base sm:text-lg font-black text-gray-900 tracking-tight truncate">
                          {subscription.plan?.name || 'Custom Meal Plan'}
                        </h2>
                        <span className={`inline-flex items-center justify-center px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-black uppercase tracking-wider ${
                          STATUS_COLORS[subscription.status] || 'bg-gray-100 text-gray-800'
                        }`}>
                          {subscription.status}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-xs sm:text-sm text-gray-500 font-medium">
                        <span className="uppercase tracking-wider">ID: #{subscription.id}</span>
                        <span>&bull;</span>
                        <span>{formatDate(subscription.createdAt)}</span>
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <p className="text-sm sm:text-base font-black text-gray-900">
                          {subscription.costProjectionSnapshot?.totals?.finalTotal ? (
                            `KES ${Math.round(subscription.costProjectionSnapshot.totals.finalTotal)}`
                          ) : subscription.customPrice ? (
                            `KES ${subscription.customPrice}`
                          ) : subscription.plan?.price ? (
                            `KES ${subscription.plan.price}`
                          ) : getCustomerPrice(subscription.plan) > 0 ? (
                            `KES ${getCustomerPrice(subscription.plan)}`
                          ) : (
                            'N/A'
                          )}
                        </p>
                        <p className="text-[10px] sm:text-xs text-gray-500 font-medium uppercase tracking-wider">
                          {subscription.plan?.durationDays 
                            ? `${subscription.plan.durationDays} Days`
                            : subscription.startDate && subscription.expiryDate
                              ? `${Math.max(1, Math.round((new Date(subscription.expiryDate) - new Date(subscription.startDate)) / (1000 * 60 * 60 * 24)))} Days`
                              : 'Custom'}
                        </p>
                      </div>
                      <div className="text-gray-400">
                        <svg className={`w-5 h-5 transition-transform duration-200 ${selectedSubscription?.id === subscription.id ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Expanded Subscription Information */}
                {selectedSubscription?.id === subscription.id && (
                  <>
                    <div className="p-4 sm:p-6 lg:p-8 border-t border-gray-100 bg-gray-50/30">
                      {subscription.status === 'Pending' && (() => {
                        const latestOrder = subscription.orders?.length ? subscription.orders[subscription.orders.length - 1] : null;
                        const isAwaitingVerification = latestOrder?.needsPaymentVerification && (latestOrder?.paymentVerificationStatus === 'pending' || !latestOrder?.paymentVerificationStatus);

                        if (isAwaitingVerification) {
                          return (
                            <div className="mb-6 rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50 to-indigo-50 overflow-hidden shadow-sm">
                              <div className="px-4 sm:px-6 pt-4 pb-3 border-b border-blue-200/60 flex items-center gap-2">
                                <span className="text-xl">🔍</span>
                                <div>
                                  <p className="text-sm sm:text-base font-bold text-blue-900">Payment Awaiting Administrative Verification</p>
                                  <p className="text-xs text-blue-700 leading-snug">
                                    We received your payment proof{latestOrder?.orderNumber ? ` for Order #${latestOrder.orderNumber}` : ''}. Our team is verifying your payment against our accounts. Your meal plan will automatically activate as soon as it is approved.
                                  </p>
                                </div>
                              </div>
                              <div className="px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-3 bg-white/60">
                                <div className="flex items-center gap-2 text-xs font-semibold text-blue-800">
                                  <span className="inline-block w-2.5 h-2.5 rounded-full bg-blue-500 animate-pulse"></span>
                                  <span>Status: Payment proof submitted & under review</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={(e) => { e.stopPropagation(); handleOpenSubscribeModal(subscription); }}
                                  disabled={isSubmittingSubscription}
                                  className="text-xs font-bold text-blue-600 hover:text-blue-800 underline transition-colors"
                                >
                                  Re-upload / Update Payment Proof
                                </button>
                              </div>
                            </div>
                          );
                        }

                        return (
                          <div className="mb-6 rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50 overflow-hidden shadow-sm">
                            {/* Header */}
                            <div className="px-4 sm:px-6 pt-4 pb-3 border-b border-amber-200/60 flex items-center gap-2">
                              <span className="text-xl">⏳</span>
                              <div>
                                <p className="text-sm sm:text-base font-bold text-amber-900">Subscription Pending</p>
                                <p className="text-xs text-amber-700 leading-snug">This plan is ready — choose to refine it further or go ahead and activate your subscription.</p>
                              </div>
                            </div>
                            {/* Actions */}
                            <div className="px-4 sm:px-6 py-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {/* Continue Working on Plan */}
                              {subscription.plan?.creatorId === user?.id && (
                                <button
                                  type="button"
                                  onClick={(e) => { e.stopPropagation(); navigate(`/customer/meal-plans/${subscription.planId}/edit`); }}
                                  className="flex items-center justify-center gap-2 w-full px-4 py-3 rounded-xl bg-white border-2 border-amber-300 text-amber-900 font-bold text-sm hover:bg-amber-50 hover:border-amber-400 transition-all shadow-sm"
                                >
                                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                  </svg>
                                  <span>Continue Working on Plan</span>
                                </button>
                              )}
                              {/* Subscribe Now */}
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); handleOpenSubscribeModal(subscription); }}
                                disabled={isSubmittingSubscription}
                                className={`flex items-center justify-center gap-2 w-full px-4 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm transition-all shadow-md disabled:opacity-50 ${
                                  !subscription.plan?.creatorId || subscription.plan?.creatorId !== user?.id ? 'sm:col-span-2' : ''
                                }`}
                              >
                                <span>⚡</span>
                                <span>Subscribe Now</span>
                              </button>
                            </div>
                          </div>
                        );
                      })()}

                      {/* Cancellation / Payment Verification Info Panel */}
                      {(() => {
                        const reason = subscription.cancellationReason || '';
                        const rejectedOrder = subscription.orders?.find(o => o.paymentVerificationStatus === 'rejected');
                        const pendingOrder = subscription.orders?.find(o => o.paymentVerificationStatus === 'pending');
                        const hasResubmitted = (subscription.events || []).some(e => e.eventType === 'PaymentResubmitted') ||
                          (pendingOrder && !!pendingOrder.paymentRejectionReason);
                        const isPending = subscription.status === 'Pending' || (hasResubmitted && !rejectedOrder);
                        const isPaymentRejection = !hasResubmitted && (
                          reason.toLowerCase().includes('payment rejected') ||
                          reason.toLowerCase().includes('payment could not be verified') ||
                          !!rejectedOrder
                        );
                        const cleanRejectionReason = rejectedOrder?.paymentRejectionReason || pendingOrder?.paymentRejectionReason || reason.replace(/^Payment rejected:\s*/i, '').trim() || reason;
                        const byAdmin = subscription.cancelledBy === 'admin' || subscription.cancelledBy === 'system' || isPaymentRejection;
                        const byCustomer = subscription.cancelledBy === 'customer' && !isPaymentRejection;
                        const isCancelledOrExpired = (subscription.status === 'Cancelled' || subscription.status === 'Expired') && !hasResubmitted;

                        // 1. If Cancelled due to payment rejection: Render prominent resubmission alert
                        if (isCancelledOrExpired && isPaymentRejection) {
                          return (
                            <div className="mb-6 rounded-2xl border-2 border-red-300 bg-red-50/60 overflow-hidden shadow-sm">
                              {/* Header */}
                              <div className="px-4 sm:px-6 py-4 bg-gradient-to-r from-red-100 to-amber-100 border-b border-red-200 flex items-start gap-3">
                                <span className="text-2xl mt-0.5">⚠️</span>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <h4 className="text-base font-bold text-red-900">
                                      Payment Verification Rejected
                                    </h4>
                                    <span className="bg-red-200 text-red-800 text-xs font-semibold px-2.5 py-0.5 rounded-full">
                                      Action Required
                                    </span>
                                  </div>
                                  <p className="text-xs text-red-700 mt-1">
                                    {subscription.cancelledAt ? `Rejected on ${formatDate(subscription.cancelledAt)}` : 'Your payment proof could not be verified by our team.'}
                                  </p>
                                </div>
                              </div>

                              {/* Reason & Resubmit CTA */}
                              <div className="px-4 sm:px-6 py-4 space-y-3">
                                {cleanRejectionReason && (
                                  <div className="p-3.5 bg-white border border-red-200 rounded-xl shadow-xs">
                                    <p className="text-xs font-bold text-red-800 uppercase tracking-wide mb-1">
                                      Admin Feedback / Rejection Reason:
                                    </p>
                                    <p className="text-sm text-red-950 font-medium">
                                      "{cleanRejectionReason}"
                                    </p>
                                  </div>
                                )}

                                <p className="text-xs sm:text-sm text-gray-700 leading-relaxed">
                                  Don't worry! You can upload the correct M-Pesa confirmation receipt or provide your transaction code below to resubmit this subscription for verification.
                                </p>

                                {/* Customer Messages Sent Indicator */}
                                {(() => {
                                  const subMsgs = (subscription.events || []).filter(e => ['AppealSubmitted', 'AdminMessage'].includes(e.eventType));
                                  if (subMsgs.length === 0) return null;
                                  const latest = subMsgs[subMsgs.length - 1];
                                  return (
                                    <div className="p-3 bg-purple-50/90 border border-purple-200 rounded-xl space-y-1">
                                      <div className="flex items-center justify-between text-xs">
                                        <span className="font-bold text-purple-900 flex items-center gap-1.5">
                                          <span>💬</span>
                                          <span>Messages Sent to Support ({subMsgs.length})</span>
                                        </span>
                                        <span className="text-gray-500 text-[11px]">{formatDate(latest.createdAt)}</span>
                                      </div>
                                      <p className="text-xs text-purple-950 font-medium line-clamp-2">
                                        "{latest.reason}"
                                      </p>
                                      {latest.metadata?.attachmentUrl && (
                                        <p className="text-[11px] text-purple-700 font-medium flex items-center gap-1">
                                          <span>📎 Photo/document attached</span>
                                        </p>
                                      )}
                                    </div>
                                  );
                                })()}

                                <div className="flex flex-wrap items-center gap-3 pt-1">
                                  <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); handleOpenResubmitModal(subscription); }}
                                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold rounded-xl shadow-md transition-all active:scale-95"
                                  >
                                    <span>📤</span>
                                    <span>Resubmit Payment Proof</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); handleOpenAppealModal(subscription); }}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-white hover:bg-gray-100 text-gray-700 border border-gray-300 text-xs font-semibold rounded-xl transition-all"
                                  >
                                    <span>💬</span>
                                    <span>
                                      {(subscription.events || []).some(e => ['AppealSubmitted', 'AdminMessage'].includes(e.eventType))
                                        ? 'View Conversation & Messages'
                                        : 'Send Message'}
                                    </span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        }

                        // 2. If Pending Verification or Resubmitted: Show awaiting review card
                        if (isPending) {
                          const hasReceipt = subscription.orders?.some(o => o.paymentProofUrl);
                          return (
                            <div className="mb-6 rounded-2xl border-2 border-amber-300 bg-amber-50/80 overflow-hidden shadow-sm">
                              {/* Header */}
                              <div className="px-4 sm:px-6 py-4 bg-gradient-to-r from-amber-100 to-yellow-50 border-b border-amber-200 flex items-start gap-3">
                                <span className="text-2xl mt-0.5">{hasResubmitted ? '🔁' : '⏳'}</span>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <h4 className="text-base font-bold text-amber-950">
                                      {hasResubmitted ? 'Payment Proof Resubmitted' : 'Payment Verification Pending'}
                                    </h4>
                                    <span className="bg-amber-200 text-amber-900 text-xs font-extrabold px-2.5 py-0.5 rounded-full animate-pulse">
                                      Under Admin Review
                                    </span>
                                  </div>
                                  <p className="text-xs text-amber-800 mt-1">
                                    {hasResubmitted
                                      ? 'You have successfully resubmitted your updated payment proof. Our team is currently reviewing your submission.'
                                      : 'Your payment receipt is being reviewed by our administrative team. Once verified, your subscription and daily deliveries will activate automatically.'}
                                  </p>
                                </div>
                              </div>

                              {/* Body */}
                              <div className="px-4 sm:px-6 py-4 space-y-3">
                                {cleanRejectionReason && hasResubmitted && (
                                  <div className="p-3 bg-white/90 border border-amber-200 rounded-xl shadow-2xs">
                                    <p className="text-[11px] font-bold text-amber-800 uppercase tracking-wide">
                                      Addressed Previous Feedback:
                                    </p>
                                    <p className="text-xs text-amber-950 font-medium mt-0.5">
                                      "{cleanRejectionReason}"
                                    </p>
                                  </div>
                                )}

                                <div className="p-3 bg-blue-50/80 border border-blue-200 rounded-xl text-xs text-blue-900 flex items-center gap-2">
                                  <span>🛡️</span>
                                  <span>
                                    <strong>Duplicate submissions locked:</strong> Your payment proof is queued with our verification team. You do not need to submit again.
                                  </span>
                                </div>

                                {/* Customer Messages Sent Indicator */}
                                {(() => {
                                  const subMsgs = (subscription.events || []).filter(e => ['AppealSubmitted', 'AdminMessage'].includes(e.eventType));
                                  if (subMsgs.length === 0) return null;
                                  const latest = subMsgs[subMsgs.length - 1];
                                  return (
                                    <div className="p-3 bg-purple-50/90 border border-purple-200 rounded-xl space-y-1">
                                      <div className="flex items-center justify-between text-xs">
                                        <span className="font-bold text-purple-900 flex items-center gap-1.5">
                                          <span>💬</span>
                                          <span>Messages to Support ({subMsgs.length})</span>
                                        </span>
                                        <span className="text-gray-500 text-[11px]">{formatDate(latest.createdAt)}</span>
                                      </div>
                                      <p className="text-xs text-purple-950 font-medium line-clamp-2">
                                        "{latest.reason}"
                                      </p>
                                    </div>
                                  );
                                })()}

                                <div className="flex flex-wrap items-center gap-3 pt-1">
                                  <button
                                    type="button"
                                    disabled
                                    className="inline-flex items-center gap-2 px-4 py-2 bg-gray-200 text-gray-500 text-xs sm:text-sm font-bold rounded-xl cursor-not-allowed shadow-none"
                                    title="Payment proof already submitted and under review"
                                  >
                                    <span>✓</span>
                                    <span>{hasResubmitted ? 'Proof Resubmitted (Locked)' : 'Receipt Under Review'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); handleOpenAppealModal(subscription); }}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-white hover:bg-gray-100 text-gray-700 border border-gray-300 text-xs font-semibold rounded-xl transition-all"
                                  >
                                    <span>💬</span>
                                    <span>View Conversation & Messages</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        }

                        // 3. Regular Cancelled/Expired panel (non-payment rejection)
                        if (isCancelledOrExpired) {
                          return (
                            <div className="mb-6 rounded-2xl border overflow-hidden shadow-sm"
                              style={{ borderColor: byAdmin ? '#fca5a5' : '#d1d5db' }}>
                              {/* Header */}
                              <div className={`px-4 sm:px-6 pt-4 pb-3 border-b flex items-start gap-3 ${byAdmin ? 'bg-red-50 border-red-200' : 'bg-gray-50 border-gray-200'}`}>
                                <span className="text-xl mt-0.5">{byAdmin ? '🚫' : byCustomer ? '👤' : '⏹️'}</span>
                                <div className="flex-1 min-w-0">
                                  <p className={`text-sm sm:text-base font-bold ${byAdmin ? 'text-red-900' : 'text-gray-800'}`}>
                                    {byAdmin
                                      ? 'Cancelled by Comrades360 Admin'
                                      : byCustomer
                                      ? 'You cancelled this subscription'
                                      : 'Subscription ended'}
                                  </p>
                                  {subscription.cancelledAt && (
                                    <p className="text-xs text-gray-500 mt-0.5">
                                      On {formatDate(subscription.cancelledAt)}
                                    </p>
                                  )}
                                  {reason && (
                                    <p className={`text-xs sm:text-sm mt-1 ${byAdmin ? 'text-red-700' : 'text-gray-600'}`}>
                                      <span className="font-semibold">Reason: </span>{reason}
                                    </p>
                                  )}
                                  {!reason && !byCustomer && (
                                    <p className="text-xs text-gray-500 mt-1">No reason recorded.</p>
                                  )}
                                </div>
                              </div>

                              {/* Appeal / Correction CTA (only for admin-cancelled) */}
                              {byAdmin && (
                                <div className="px-4 sm:px-6 py-4 bg-amber-50 border-t border-amber-200">
                                  <p className="text-xs text-amber-800 mb-3 leading-relaxed">
                                    💡 If you believe this cancellation was made in error or you need further assistance, you can submit an appeal to our team.
                                  </p>
                                  <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); handleOpenAppealModal(subscription); }}
                                    className="inline-flex items-center gap-2 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm"
                                  >
                                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                                    </svg>
                                    Appeal This Cancellation
                                  </button>
                                </div>
                              )}

                              {/* Resubscribe CTA for customer-cancelled */}
                              {byCustomer && subscription.planId && (
                                <div className="px-4 sm:px-6 py-3 bg-gray-50 border-t border-gray-200 flex items-center justify-between">
                                  <p className="text-xs text-gray-600">Want to subscribe again?</p>
                                  <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); navigate('/customer/meal-plans'); }}
                                    className="text-xs font-bold text-blue-600 hover:text-blue-800 underline transition-colors"
                                  >
                                    Browse Meal Plans →
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        }

                        return null;
                      })()}

                      {/* Fulfillment Progress Tracker */}
                      {(() => {
                        const subOccs = occurrencesData[subscription.id] || [];
                        if (subOccs.length === 0) return null;

                        const totalMeals = subOccs.length;
                        const deliveredMeals = subOccs.filter(o => o.status === 'delivered').length;
                        const upcomingMeals = subOccs.filter(o => o.status === 'scheduled').length;
                        const skippedMeals = subOccs.filter(o => o.status === 'skipped').length;
                        const percentDelivered = totalMeals > 0 ? Math.round((deliveredMeals / totalMeals) * 100) : 0;

                        return (
                          <div className="mb-6 p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-blue-900 via-indigo-950 to-slate-900 text-white shadow-md border border-blue-800/40">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                              <div className="flex items-center gap-2.5">
                                <span className="p-2 bg-blue-500/20 text-blue-300 rounded-xl text-lg">📦</span>
                                <div>
                                  <h4 className="text-xs sm:text-sm font-black uppercase tracking-wider text-blue-200">
                                    Meal Delivery Progress
                                  </h4>
                                  <p className="text-[11px] text-gray-300">
                                    Track daily orders dispatched from this subscription over time.
                                  </p>
                                </div>
                              </div>
                              <span className="self-start sm:self-auto text-xs font-black px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                {percentDelivered}% Delivered
                              </span>
                            </div>

                            {/* Progress Bar */}
                            <div className="w-full bg-white/10 rounded-full h-2.5 overflow-hidden mb-4">
                              <div
                                className="bg-gradient-to-r from-blue-400 to-emerald-400 h-2.5 rounded-full transition-all duration-500 shadow-sm"
                                style={{ width: `${percentDelivered}%` }}
                              ></div>
                            </div>

                            {/* Metric Badges */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                              <div className="bg-white/5 border border-white/10 rounded-xl p-2.5 text-center">
                                <span className="text-[10px] uppercase font-bold text-gray-400 block">Total Meals</span>
                                <span className="text-base sm:text-lg font-black text-white">{totalMeals}</span>
                              </div>
                              <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-2.5 text-center">
                                <span className="text-[10px] uppercase font-bold text-emerald-300 block">Delivered</span>
                                <span className="text-base sm:text-lg font-black text-emerald-400">{deliveredMeals}</span>
                              </div>
                              <div className="bg-blue-500/10 border border-blue-500/20 rounded-xl p-2.5 text-center">
                                <span className="text-[10px] uppercase font-bold text-blue-300 block">Upcoming</span>
                                <span className="text-base sm:text-lg font-black text-blue-400">{upcomingMeals}</span>
                              </div>
                              <div className="bg-orange-500/10 border border-orange-500/20 rounded-xl p-2.5 text-center">
                                <span className="text-[10px] uppercase font-bold text-orange-300 block">Skipped</span>
                                <span className="text-base sm:text-lg font-black text-orange-400">{skippedMeals}</span>
                              </div>
                            </div>
                          </div>
                        );
                      })()}

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6 lg:gap-8 mb-4 sm:mb-8">
                      
                      {/* Pricing Card */}
                    <div className="bg-blue-50 rounded-lg p-2 sm:p-4 lg:p-6 border border-blue-200">
                      <div className="text-center">
                        <h3 className="text-[10px] sm:text-xs font-semibold text-blue-900 uppercase tracking-wide mb-1 sm:mb-2">Pricing</h3>
                        {subscription.costProjectionSnapshot?.totals?.finalTotal ? (
                          <p className="text-sm sm:text-xl lg:text-2xl font-bold text-blue-600 mb-0.5 sm:mb-1">
                            KES {Math.round(subscription.costProjectionSnapshot.totals.finalTotal)}
                          </p>
                        ) : subscription.customPrice ? (
                          <p className="text-sm sm:text-xl lg:text-2xl font-bold text-blue-600 mb-0.5 sm:mb-1">
                            KES {subscription.customPrice}
                          </p>
                        ) : subscription.plan?.price ? (
                          <p className="text-sm sm:text-xl lg:text-2xl font-bold text-blue-600 mb-0.5 sm:mb-1">
                            KES {subscription.plan.price}
                          </p>
                        ) : (
                          <p className="text-xs text-gray-500 mb-0.5">N/A</p>
                        )}
                        {subscription.plan?.billingCycle && (
                          <p className="text-[10px] sm:text-xs text-blue-700 font-medium">
                            {subscription.plan.type === 'meal'
                              ? `Entire Schedule`
                              : `per ${subscription.plan.billingCycle}`}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Start Date Card */}
                    <div className="bg-green-50 rounded-lg p-2 sm:p-4 lg:p-6 border border-green-200">
                      <div className="text-center">
                        <h3 className="text-[10px] sm:text-xs font-semibold text-green-900 uppercase tracking-wide mb-1 sm:mb-2">Started</h3>
                        <p className="text-xs sm:text-base lg:text-lg font-semibold text-green-800">
                          {subscription.startDate ? formatDate(subscription.startDate) : 'Not set'}
                        </p>
                      </div>
                    </div>

                    {/* Expiry Date Card */}
                    <div className="bg-red-50 rounded-lg p-2 sm:p-4 lg:p-6 border border-red-200">
                      <div className="text-center">
                        <h3 className="text-[10px] sm:text-xs font-semibold text-red-900 uppercase tracking-wide mb-1 sm:mb-2">Expires</h3>
                        <p className="text-xs sm:text-base lg:text-lg font-semibold text-red-800">
                          {subscription.expiryDate 
                            ? formatDate(subscription.expiryDate)
                            : 'Not set'}
                        </p>
                        <p className="text-[9px] sm:text-xs text-red-600 mt-0.5 sm:mt-1">
                          Renew to continue
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Plan Benefits & Benefit Package Section */}
                  {(() => {
                    const planBenefits = subscription.plan?.benefits || [];
                    const fetched = benefitsData[subscription.id];
                    const fetchedBenefits = Array.isArray(fetched) ? fetched : (fetched?.benefits || []);
                    const displayBenefits = planBenefits.length > 0 ? planBenefits : fetchedBenefits;
                    const pkgName = subscription.plan?.benefitPackage?.name;

                    if (!displayBenefits?.length && !pkgName) return null;

                    return (
                      <div className="mb-6 sm:mb-8 bg-blue-50/50 rounded-xl p-4 border border-blue-100">
                        <div className="flex items-center justify-between mb-2">
                          <h3 className="text-sm sm:text-base font-bold text-gray-900 flex items-center gap-2">
                            <span>🎁</span> {pkgName ? `Package: ${pkgName}` : 'Included Plan Benefits'}
                          </h3>
                          {subscription.plan?.benefitPackage?.type && (
                            <span className="text-[10px] sm:text-xs bg-blue-100 text-blue-800 font-bold px-2.5 py-0.5 rounded-full uppercase">
                              {subscription.plan.benefitPackage.type}
                            </span>
                          )}
                        </div>
                        {subscription.plan?.benefitPackage?.description && (
                          <p className="text-xs text-gray-600 italic mb-3">{subscription.plan.benefitPackage.description}</p>
                        )}
                        <div className="flex flex-wrap gap-2">
                          {displayBenefits.map((benefit, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-blue-900 border border-blue-200 shadow-sm"
                            >
                              <svg className="w-3.5 h-3.5 mr-1.5 text-blue-600 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                              </svg>
                              <span>{benefit.feature?.name || benefit.featureName || benefit.featureCode}</span>
                              {benefit.limitType && (
                                <span className="ml-1.5 text-[10px] text-gray-400 capitalize">({benefit.limitType})</span>
                              )}
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Weekly Schedule Section - Show saved snapshot or fallback to recalculated */}
                  {(() => {
                    // Priority 1: Use saved cost projection snapshot if available
                    if (subscription.costProjectionSnapshot) {
                      return (
                        <SavedCostProjectionTable
                          snapshot={subscription.costProjectionSnapshot}
                          startDate={subscription.startDate}
                          occurrences={occurrencesData[subscription.id] || []}
                          title="📊 Schedule & Projected Cost"
                          description={`Breakdown of your scheduled meals and costs for the plan duration.`}
                        />
                      );
                    }

                    // Priority 2: Fallback to dynamic calculation if no snapshot exists
                    const detailedSchedule = scheduleData[subscription.id];
                    const templateSchedule = subscription.plan?.templateSchedule;
                    const scheduleToShow = (detailedSchedule && detailedSchedule.length > 0)
                      ? detailedSchedule
                      : (templateSchedule && templateSchedule.length > 0 ? templateSchedule : []);
                    
                    // Get benefits from the benefits API call and normalize to array
                    let benefits = benefitsData[subscription.id] || subscription.plan?.benefits || [];
                    
                    // If benefits is an object with a 'benefits' property (API response wrapper), extract it
                    if (benefits && typeof benefits === 'object' && !Array.isArray(benefits)) {
                      if (Array.isArray(benefits.benefits)) {
                        benefits = benefits.benefits;
                      } else if (Array.isArray(benefits.data)) {
                        benefits = benefits.data;
                      } else {
                        // Try to convert object values to array
                        benefits = Object.values(benefits).filter(v => v && typeof v === 'object');
                      }
                    }
                    
                    // Ensure we have an array
                    if (!Array.isArray(benefits)) {
                      benefits = [];
                    }
                    
                    if (!scheduleToShow?.length) {
                      return (
                        <div className="mb-4 sm:mb-6 p-3 sm:p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                          <p className="text-xs sm:text-sm text-yellow-700">No schedule data available for this subscription.</p>
                        </div>
                      );
                    }
                    
                    return (
                      <>
                        <div className="mb-2 p-2 bg-blue-50 border border-blue-200 rounded text-xs text-blue-700">
                          ℹ️ Cost projection is being calculated in real-time. For subscriptions created going forward, the exact breakdown from creation time will be displayed.
                        </div>
                        <ScheduleProjectedCost
                          slots={scheduleToShow}
                          fastFoodItems={fastFoodItems}
                          activeBenefits={benefits}
                          startDate={subscription.startDate}
                          occurrences={occurrencesData[subscription.id] || []}
                          title="📊 Schedule & Projected Cost"
                          description={`Preview of your scheduled meals and costs for the plan duration.`}
                          billingCycle={subscription.plan?.billingCycle || 'Cycle'}
                        />
                      </>
                    );
                  })()}

                  {/* ── LIVE DAILY OCCURRENCES & DELIVERIES TIMELINE ── */}
                  {(() => {
                    const subOccs = occurrencesData[subscription.id] || [];
                    if (subOccs.length === 0) return null;

                    const currentFilter = occurrencesFilter[subscription.id] || 'all';
                    const filteredOccs = subOccs.filter(o => {
                      if (currentFilter === 'upcoming') return o.status === 'scheduled';
                      if (currentFilter === 'delivered') return o.status === 'delivered';
                      if (currentFilter === 'skipped') return o.status === 'skipped';
                      return true;
                    });

                    // Group by date
                    const groupedByDate = {};
                    filteredOccs.forEach(occ => {
                      const raw = occDate(occ);
                      const key = raw ? parseDateOnly(raw).toDateString() : 'Other';
                      if (!groupedByDate[key]) groupedByDate[key] = [];
                      groupedByDate[key].push(occ);
                    });

                    const sortedDateKeys = Object.keys(groupedByDate).sort((a, b) => new Date(a) - new Date(b));

                    return (
                      <div className="mt-8 pt-6 border-t border-gray-200">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                          <div>
                            <h3 className="text-base sm:text-lg font-black text-gray-900 flex items-center gap-2">
                              <span>🍱</span> Daily Deliveries & Fulfillment
                            </h3>
                            <p className="text-xs text-gray-500">
                              Each daily order is generated the evening before delivery and fulfilled individually.
                            </p>
                          </div>

                          {/* Filter Tabs */}
                          <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl text-xs font-bold">
                            {['all', 'upcoming', 'delivered', 'skipped'].map(fKey => (
                              <button
                                key={fKey}
                                onClick={() => setOccurrencesFilter(prev => ({ ...prev, [subscription.id]: fKey }))}
                                className={`px-2.5 py-1 rounded-lg capitalize transition-colors ${
                                  currentFilter === fKey
                                    ? 'bg-white text-blue-700 shadow-xs'
                                    : 'text-gray-500 hover:text-gray-900'
                                }`}
                              >
                                {fKey}
                              </button>
                            ))}
                          </div>
                        </div>

                        {sortedDateKeys.length === 0 ? (
                          <div className="p-6 text-center bg-gray-50 rounded-2xl border border-gray-200 text-xs text-gray-500">
                            No meal deliveries match the selected filter.
                          </div>
                        ) : (
                          <div className="space-y-4">
                            {sortedDateKeys.map(dateKey => {
                              const mealsForDay = groupedByDate[dateKey];
                              const d = parseDateOnly(occDate(mealsForDay[0])) || new Date(dateKey);
                              const isToday = d.toDateString() === new Date().toDateString();
                              const isTomorrow = (() => {
                                const tom = new Date();
                                tom.setDate(tom.getDate() + 1);
                                return d.toDateString() === tom.toDateString();
                              })();

                              return (
                                <div key={dateKey} className="border border-gray-200 rounded-2xl overflow-hidden bg-white shadow-xs">
                                  <div className={`px-4 py-2.5 flex items-center justify-between border-b ${
                                    isToday ? 'bg-amber-50/70 border-amber-200' : isTomorrow ? 'bg-blue-50/50 border-blue-100' : 'bg-gray-50 border-gray-100'
                                  }`}>
                                    <div className="flex items-center gap-2">
                                      <span className="text-xs font-black text-gray-900 flex items-center gap-1">
                                        <span>📅 Delivery:</span> {d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
                                      </span>
                                      {isToday && (
                                        <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-amber-500 text-white">
                                          Today
                                        </span>
                                      )}
                                      {isTomorrow && (
                                        <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-blue-600 text-white">
                                          Tomorrow
                                        </span>
                                      )}
                                    </div>
                                    <span className="text-[10px] font-bold text-gray-500 uppercase">
                                      {mealsForDay.length} Meal{mealsForDay.length !== 1 ? 's' : ''}
                                    </span>
                                  </div>

                                  <div className="p-3 sm:p-4 divide-y divide-gray-100">
                                    {mealsForDay.map(occ => {
                                      const mt = occMealTime(occ);
                                      const t = occTime(occ);
                                      const dishName = occ.schedule?.preferredFastFoodItem?.name || 'Scheduled Meal';
                                      const status = occ.status || 'scheduled';

                                      return (
                                        <div key={occ.id} className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                          <div className="flex items-start gap-3">
                                            <div className="p-2 rounded-xl bg-blue-50 text-blue-600 text-base">
                                              {mt.toLowerCase() === 'breakfast' ? '☕' : mt.toLowerCase() === 'lunch' ? '🍛' : '🍲'}
                                            </div>
                                            <div>
                                              <div className="flex items-center gap-2">
                                                <h5 className="text-xs sm:text-sm font-bold text-gray-900 capitalize">
                                                  {dishName}
                                                </h5>
                                                <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md uppercase">
                                                  {mt || 'Meal'} {t ? `· ${t}` : ''}
                                                </span>
                                              </div>
                                              {(occ.order?.orderNumber || occ.orderId) && (
                                                <div className="flex items-center gap-1.5 mt-1">
                                                  <span className="text-[10px] font-semibold text-gray-400">Order:</span>
                                                  <span className="font-mono text-[10px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.2 rounded border border-blue-200">
                                                    #{occ.order?.orderNumber || occ.orderId}
                                                  </span>
                                                </div>
                                              )}
                                              {occ.deliveryAddress && (
                                                <p className="text-[11px] text-gray-500 mt-0.5">
                                                  📍 {occ.deliveryAddress}
                                                </p>
                                              )}
                                            </div>
                                          </div>

                                          <div className="flex items-center gap-2 self-end sm:self-center">
                                            {status === 'delivered' && (
                                              <div className="flex items-center gap-2">
                                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-emerald-100 text-emerald-800 border border-emerald-200">
                                                  ✓ Delivered
                                                </span>
                                                {(occ.order?.orderNumber || occ.orderId) && (
                                                  <button
                                                    onClick={() => navigate(`/customer/orders?orderNumber=${encodeURIComponent(occ.order?.orderNumber || occ.orderId)}`)}
                                                    className="text-[10px] font-bold text-blue-600 hover:text-blue-800 underline"
                                                  >
                                                    View Order #{occ.order?.orderNumber || occ.orderId}
                                                  </button>
                                                )}
                                              </div>
                                            )}

                                            {status === 'skipped' && (
                                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-gray-100 text-gray-600 border border-gray-200">
                                                ↩ Skipped (Refunded)
                                              </span>
                                            )}

                                            {status === 'scheduled' && (
                                              <div className="flex items-center gap-2">
                                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-blue-50 text-blue-700 border border-blue-200">
                                                  ⏰ Scheduled
                                                </span>
                                                {(occ.order?.orderNumber || occ.orderId) && (
                                                  <button
                                                    onClick={() => navigate(`/customer/orders?orderNumber=${encodeURIComponent(occ.order?.orderNumber || occ.orderId)}`)}
                                                    className="text-[10px] font-bold text-blue-600 hover:text-blue-800 underline"
                                                  >
                                                    View Order
                                                  </button>
                                                )}
                                                <button
                                                  type="button"
                                                  onClick={() => handleOpenRescheduleModal(occ)}
                                                  className="px-2.5 py-1 rounded-lg text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 transition-colors flex items-center gap-1 shadow-2xs"
                                                >
                                                  <span>📅</span>
                                                  <span>Reschedule</span>
                                                </button>
                                                <button
                                                  type="button"
                                                  disabled={skippingOccurrenceId === occ.id}
                                                  onClick={() => handleSkipMeal(occ.id)}
                                                  className="px-2.5 py-1 rounded-lg text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 transition-colors disabled:opacity-50"
                                                >
                                                  {skippingOccurrenceId === occ.id ? 'Skipping...' : 'Skip Meal'}
                                                </button>
                                              </div>
                                            )}

                                            {['prepared', 'in_transit'].includes(status) && (
                                              <div className="flex items-center gap-2">
                                                {(occ.order?.orderNumber || occ.orderId) && (
                                                  <button
                                                    onClick={() => navigate(`/customer/orders?orderNumber=${encodeURIComponent(occ.order?.orderNumber || occ.orderId)}`)}
                                                    className="text-[10px] font-bold text-blue-600 hover:text-blue-800 underline"
                                                  >
                                                    Track Order
                                                  </button>
                                                )}
                                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-orange-100 text-orange-800 border border-orange-200">
                                                🛵 Out for Delivery
                                              </span>
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>

                {/* Footer with Subscription ID and Cancel */}
                <div className="px-4 sm:px-6 lg:px-8 py-3 sm:py-4 bg-gray-50 border-t border-gray-200">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-0">
                    <div className="text-xs text-gray-500">
                      <span>
                        Subscription ID: <span className="font-mono font-medium">{subscription.id}</span>
                      </span>
                      {subscription.createdAt && (
                        <span className="ml-3">
                          Created: {formatDate(subscription.createdAt)}
                        </span>
                      )}
                    </div>
                    {subscription.status === 'Pending' && (
                      <button
                        onClick={() => handleCancelClick(subscription)}
                        className="px-3 py-1.5 text-xs font-medium text-gray-500 hover:text-red-600 transition-colors"
                      >
                        Discard subscription
                      </button>
                    )}
                    {(subscription.status === 'Active' || subscription.status === 'Trial') && (
                      <button
                        onClick={() => handleCancelClick(subscription)}
                        className="px-4 py-2 text-xs sm:text-sm font-medium text-red-600 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 hover:text-red-700 transition-colors"
                      >
                        Cancel Subscription
                      </button>
                    )}
                  </div>
                </div>
                  </>
                )}
              </div>
            ))}

            {/* Support Information - Bottom of Page */}
            <div className="mt-8 sm:mt-12 bg-blue-50 border-2 border-blue-200 rounded-lg sm:rounded-xl p-4 sm:p-6 lg:p-8">
              <div className="flex flex-col sm:flex-row sm:items-start max-w-3xl mx-auto gap-3 sm:gap-4">
                <div className="flex-shrink-0 self-center sm:self-start">
                  <svg className="w-6 h-6 sm:w-8 sm:h-8 text-blue-500" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                  </svg>
                </div>
                <div className="text-center sm:text-left">
                  <h3 className="text-base sm:text-lg font-semibold text-blue-900 mb-2">Need Help with Your Subscription?</h3>
                  <p className="text-sm sm:text-base text-blue-800">
                    If you need to make changes to your subscription or have questions about your meal plans, 
                    please contact our support team for assistance. We're here to help you get the most out of your meal plan experience.
                  </p>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Customer Cancel Subscription Modal */}
      <CustomDialog
        isOpen={showCancelModal}
        title="Cancel Subscription"
        message={
          cancelSubscription?.status === 'Active' || cancelSubscription?.status === 'Trial'
            ? "We're sad to see you go! Any unfulfilled meals will be refunded to your wallet."
            : "Are you sure you want to discard this pending subscription? No charges have been made."
        }
        type="danger"
        confirmText={cancelLoading ? 'Cancelling...' : 'Confirm Cancellation'}
        cancelText="Keep Subscription"
        onConfirm={handleConfirmCancel}
        onCancel={() => { setShowCancelModal(false); setCancelSubscription(null); }}
      >
        <div className="mt-4 space-y-4">
          {/* Cancellation policy note */}
          <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
            <p className="text-xs text-blue-800 font-semibold mb-1">📋 Cancellation Policy</p>
            <ul className="text-xs text-blue-700 space-y-0.5 list-disc list-inside">
              <li>Active subscriptions: refund issued for unfulfilled meals</li>
              <li>Cancellations within 24h of next scheduled meal may not qualify for refund</li>
              <li>Pending subscriptions can be discarded at any time with no charge</li>
            </ul>
          </div>

          {/* Reason select */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Why are you cancelling? <span className="text-red-500">*</span>
            </label>
            <select
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 text-sm"
            >
              <option value="" disabled>Select a reason...</option>
              <option value="Traveling / on holiday – temporary pause">✈️ Traveling / on holiday (temporary)</option>
              <option value="Too expensive – budget constraints">💸 Too expensive / budget constraints</option>
              <option value="Unhappy with food quality">😞 Unhappy with food quality</option>
              <option value="Delivery times don't work for me">🕒 Delivery times don't work for me</option>
              <option value="Moving to a different location">📍 Moving to a different location</option>
              <option value="Health / dietary change">🥗 Health or dietary change</option>
              <option value="Found an alternative service">🔄 Found an alternative service</option>
              <option value="Plan does not match my needs">❌ Plan does not match my needs</option>
              <option value="Technical issue with the platform">🛠️ Technical issue with the platform</option>
              <option value="Other">Other (please describe)</option>
            </select>
          </div>

          {/* Free-text for "Other" */}
          {cancelReason === 'Other' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Please describe <span className="text-red-500">*</span>
              </label>
              <textarea
                value={cancelCustomReason}
                onChange={(e) => setCancelCustomReason(e.target.value)}
                placeholder="Tell us more so we can improve..."
                rows={2}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 text-sm"
              />
            </div>
          )}

          {/* Refund notice — only for active subscriptions */}
          {(cancelSubscription?.status === 'Active' || cancelSubscription?.status === 'Trial') && (
            <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
              <p className="text-xs text-green-700 flex items-center gap-2">
                <svg className="w-4 h-4 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                </svg>
                The value of your remaining unfulfilled meals will be credited to your Comrades360 Wallet.
              </p>
            </div>
          )}

          {/* Password confirm */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Confirm Password <span className="text-red-500">*</span>
            </label>
            <input
              type="password"
              value={cancelPassword}
              onChange={(e) => setCancelPassword(e.target.value)}
              placeholder="Enter your password to confirm"
              autoComplete="new-password"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 text-sm"
            />
          </div>
        </div>
      </CustomDialog>

      {/* Resubmit Payment Modal */}
      {showResubmitModal && resubmitSubscription && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden animate-fade-in-up">
            {/* Header */}
            <div className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white p-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold flex items-center gap-2">
                    <span>📤</span> Resubmit Payment Proof
                  </h2>
                  <p className="text-blue-100 text-xs mt-1">
                    Subscription #{resubmitSubscription.id} — {resubmitSubscription.plan?.name || 'Meal Plan'}
                  </p>
                </div>
                <div className="bg-white/20 px-3 py-1.5 rounded-lg text-right">
                  <span className="text-xs text-blue-100 block">Total Amount</span>
                  <span className="font-bold text-sm text-white">
                    KES {(resubmitSubscription.customPrice || resubmitSubscription.plan?.price || 0).toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            {/* Content */}
            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              {/* Previous Rejection Callout */}
              {(resubmitSubscription.cancellationReason || resubmitSubscription.orders?.some(o => o.paymentRejectionReason)) && (
                <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl">
                  <p className="text-xs font-bold text-red-800 uppercase tracking-wide mb-1">
                    Feedback from Verification Team:
                  </p>
                  <p className="text-xs text-red-900 font-medium">
                    "{resubmitSubscription.orders?.find(o => o.paymentRejectionReason)?.paymentRejectionReason ||
                      resubmitSubscription.cancellationReason?.replace(/^Payment rejected:\s*/i, '') ||
                      resubmitSubscription.cancellationReason}"
                  </p>
                </div>
              )}

              {/* Instructions */}
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-xs text-blue-900 leading-relaxed">
                Please attach an updated screenshot of your M-Pesa payment confirmation SMS or provide your transaction code so we can verify your payment and activate your meals.
              </div>

              {/* File Upload Dropzone */}
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wide mb-1.5">
                  M-Pesa Receipt Screenshot
                </label>
                {resubmitPreview ? (
                  <div className="relative border-2 border-green-300 bg-green-50/50 rounded-xl p-3 flex items-center gap-3">
                    <img 
                      src={resubmitPreview} 
                      alt="Receipt Preview" 
                      className="w-16 h-16 object-cover rounded-lg border border-green-200 shadow-xs"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-gray-900 truncate">
                        {resubmitFile?.name}
                      </p>
                      <p className="text-xs text-gray-500">
                        {resubmitFile ? `${(resubmitFile.size / 1024).toFixed(1)} KB` : ''}
                      </p>
                      <span className="inline-block mt-1 text-[10px] bg-green-200 text-green-800 font-bold px-2 py-0.5 rounded">
                        ✓ Image Ready
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => { setResubmitFile(null); setResubmitPreview(null); }}
                      className="text-xs text-red-600 hover:text-red-800 font-bold px-2 py-1 rounded bg-white border border-red-200"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <label className="border-2 border-dashed border-gray-300 hover:border-blue-500 rounded-xl p-5 flex flex-col items-center justify-center cursor-pointer bg-gray-50 hover:bg-blue-50/40 transition-all">
                    <span className="text-3xl mb-1">🧾</span>
                    <span className="text-xs font-bold text-blue-600 hover:text-blue-700">
                      Click to choose receipt screenshot
                    </span>
                    <span className="text-[11px] text-gray-500 mt-0.5">
                      JPG, PNG, WEBP (automatically optimized)
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleResubmitFileSelect}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              {/* Transaction code or notes */}
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wide mb-1.5">
                  M-Pesa Code / Notes (Optional)
                </label>
                <input
                  type="text"
                  value={resubmitNote}
                  onChange={(e) => setResubmitNote(e.target.value)}
                  placeholder="e.g. QKH7182901 or 'Paid via Dunstun 0712...'"
                  className="w-full px-3 py-2.5 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                />
              </div>
            </div>

            {/* Footer */}
            <div className="bg-gray-50 px-5 py-4 border-t border-gray-100 flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setShowResubmitModal(false);
                  setResubmitSubscription(null);
                  setResubmitFile(null);
                  setResubmitPreview(null);
                }}
                disabled={resubmitLoading}
                className="flex-1 px-4 py-2.5 bg-white border border-gray-300 hover:bg-gray-100 text-gray-700 font-bold rounded-xl text-sm transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResubmitPayment}
                disabled={resubmitLoading || (!resubmitFile && !resubmitNote.trim())}
                className="flex-1 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-sm transition-colors shadow-md disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {resubmitLoading ? (
                  <>
                    <LoadingSpinner size="sm" />
                    <span>Uploading...</span>
                  </>
                ) : (
                  <>
                    <span>📤</span>
                    <span>Submit Verification</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Appeal / Support Message Modal */}
      {showAppealModal && appealSubscription && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full flex flex-col max-h-[90vh] overflow-hidden">
            <div className="bg-gradient-to-r from-purple-700 to-indigo-700 text-white p-5 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold flex items-center gap-2">
                  <span>💬</span> Conversation with Comrades360 Support
                </h2>
                <p className="text-purple-200 text-xs mt-0.5">
                  Subscription #{appealSubscription.id} — {appealSubscription.plan?.name || 'Meal Plan'}
                </p>
              </div>
              <button
                onClick={() => { setShowAppealModal(false); setAppealSubscription(null); setAppealFile(null); setAppealFilePreview(null); }}
                className="text-white/80 hover:text-white p-1 rounded-lg"
              >
                ✕
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              {appealSubscription.cancellationReason && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl">
                  <p className="text-[11px] font-bold text-red-800 uppercase tracking-wide">
                    Admin Rejection Feedback:
                  </p>
                  <p className="text-xs text-red-950 font-medium mt-0.5">
                    "{appealSubscription.cancellationReason.replace(/^Payment rejected:\s*/i, '')}"
                  </p>
                </div>
              )}

              {/* Message History Thread */}
              <div>
                <p className="text-xs font-bold text-gray-700 uppercase tracking-wide mb-2">
                  Message Thread
                </p>
                {loadingAppealEvents ? (
                  <div className="flex justify-center py-4"><LoadingSpinner size="sm" /></div>
                ) : appealEvents.length === 0 ? (
                  <p className="text-xs text-gray-500 italic bg-gray-50 p-3 rounded-xl border border-gray-200 text-center">
                    No messages yet. Send a message or attach your receipt below.
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                    {appealEvents.map(evt => {
                      const isAdmin = evt.eventType === 'AdminMessage';
                      const attUrl = evt.metadata?.attachmentUrl
                        ? (evt.metadata.attachmentUrl.startsWith('http') ? evt.metadata.attachmentUrl : `${(import.meta.env.VITE_API_URL || 'http://localhost:6001/api').replace('/api', '')}${evt.metadata.attachmentUrl}`)
                        : null;
                      const isImg = evt.metadata?.attachmentType === 'image' || (attUrl && /\.(jpg|jpeg|png|gif|webp)$/i.test(attUrl));
                      return (
                        <div key={evt.id} className={`flex ${isAdmin ? 'justify-start' : 'justify-end'}`}>
                          <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 shadow-xs text-xs ${
                            isAdmin ? 'bg-purple-100 text-purple-950 border border-purple-200 rounded-bl-sm' : 'bg-blue-600 text-white rounded-br-sm'
                          }`}>
                            <div className={`text-[10px] font-semibold mb-1 flex items-center justify-between gap-3 ${
                              isAdmin ? 'text-purple-700' : 'text-blue-200'
                            }`}>
                              <span>{isAdmin ? 'Admin Support' : 'You'}</span>
                              <span>{formatDate(evt.createdAt)}</span>
                            </div>
                            {evt.reason && <p className="leading-relaxed whitespace-pre-wrap">{evt.reason}</p>}
                            {attUrl && (
                              <div className="mt-2">
                                {isImg ? (
                                  <a href={attUrl} target="_blank" rel="noopener noreferrer">
                                    <img src={attUrl} alt="Attached" className="max-w-full max-h-36 rounded-lg border border-white/30 cursor-pointer hover:opacity-90 transition-opacity" />
                                  </a>
                                ) : (
                                  <a href={attUrl} target="_blank" rel="noopener noreferrer" className={`inline-flex items-center gap-1 underline font-semibold ${isAdmin ? 'text-purple-800' : 'text-blue-100'}`}>
                                    📎 View Attached Document
                                  </a>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Compose New Message */}
              <div className="border-t border-gray-200 pt-3 space-y-3">
                <label className="block text-xs font-bold text-gray-700">
                  Send a New Message or Clarification
                </label>
                <textarea
                  value={appealMessage}
                  onChange={(e) => setAppealMessage(e.target.value)}
                  placeholder="Describe your payment, transaction code, or ask support a question..."
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 text-sm resize-none"
                />

                {/* File attachment */}
                <div>
                  <label className="flex items-center gap-2 px-3 py-2 bg-gray-50 border border-dashed border-gray-300 rounded-xl cursor-pointer hover:bg-gray-100 transition-colors w-fit">
                    <span className="text-xs font-semibold text-gray-700">📎 Attach Screenshot or Document</span>
                    <input
                      type="file"
                      accept="image/*,application/pdf,.doc,.docx"
                      className="hidden"
                      onChange={e => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        setAppealFile(f);
                        if (f.type.startsWith('image/')) {
                          const reader = new FileReader();
                          reader.onload = ev => setAppealFilePreview(ev.target.result);
                          reader.readAsDataURL(f);
                        } else {
                          setAppealFilePreview(null);
                        }
                      }}
                    />
                  </label>
                  {appealFile && (
                    <div className="mt-2 flex items-center gap-2 text-xs text-gray-600 bg-gray-50 p-2 rounded-lg border">
                      {appealFilePreview ? (
                        <img src={appealFilePreview} alt="preview" className="h-10 w-10 object-cover rounded border" />
                      ) : (
                        <span className="text-xl">📄</span>
                      )}
                      <span className="flex-1 truncate font-medium">{appealFile.name}</span>
                      <button onClick={() => { setAppealFile(null); setAppealFilePreview(null); }} className="text-red-500 hover:text-red-700 font-bold px-1">✕</button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="bg-gray-50 px-5 py-3 border-t border-gray-200 flex items-center justify-between gap-3">
              <button
                onClick={() => { setShowAppealModal(false); setAppealSubscription(null); setAppealFile(null); setAppealFilePreview(null); }}
                disabled={appealLoading}
                className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-700 font-bold rounded-xl text-xs transition-colors"
              >
                Close
              </button>
              <button
                onClick={handleSubmitAppeal}
                disabled={appealLoading || (!appealMessage.trim() && !appealFile)}
                className="px-5 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl text-xs transition-all shadow-md active:scale-95 disabled:opacity-50 flex items-center gap-1.5"
              >
                {appealLoading ? <LoadingSpinner size="sm" /> : <span>📨</span>}
                <span>{appealLoading ? 'Sending...' : 'Send Message'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reschedule & Skip Meal Modal */}
      {rescheduleModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-3xl shadow-2xl max-w-lg w-full overflow-hidden border border-gray-100 flex flex-col max-h-[92vh]">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 px-6 py-4 text-white flex items-center justify-between shadow-xs">
              <div className="flex items-center gap-2.5">
                <span className="text-xl">📅</span>
                <div>
                  <h3 className="text-base font-black tracking-tight leading-snug">
                    Reschedule or Skip Meal
                  </h3>
                  <p className="text-[11px] text-blue-100 font-medium">
                    Change delivery date & time, or skip with instant wallet refund
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseRescheduleModal}
                disabled={rescheduleModal.loading}
                className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center text-sm font-bold transition-all disabled:opacity-50"
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {/* Current Meal Card */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl flex items-start gap-3">
                <div className="p-2.5 bg-blue-100 text-blue-700 rounded-xl text-lg">
                  🍲
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-black text-gray-900 truncate">
                      {rescheduleModal.dishName}
                    </h4>
                    {rescheduleModal.dishPrice > 0 && (
                      <span className="text-xs font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                        KES {Number(rescheduleModal.dishPrice).toLocaleString()}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-600 mt-1 flex items-center gap-1.5 flex-wrap">
                    <span className="font-semibold text-gray-500">Currently:</span>
                    <span className="font-bold text-gray-800">
                      {rescheduleModal.currentDate ? new Date(rescheduleModal.currentDate + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : ''}
                    </span>
                    <span>•</span>
                    <span className="font-bold text-blue-700 uppercase text-[11px] bg-blue-50 px-2 py-0.5 rounded">
                      {rescheduleModal.currentMealTime} · {rescheduleModal.currentTime}
                    </span>
                  </p>
                </div>
              </div>

              {/* Option 1: Reschedule (Change Date & Time) */}
              <div className="border border-blue-200 bg-blue-50/40 rounded-2xl p-4.5 space-y-4">
                <div className="flex items-center gap-2">
                  <span className="p-1.5 bg-blue-600 text-white rounded-lg text-xs font-black">1</span>
                  <h4 className="text-xs font-black text-blue-950 uppercase tracking-wide">
                    Option A: Reschedule Delivery (Day & Time)
                  </h4>
                </div>

                {/* Delivery Date Picker */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Select New Delivery Date
                  </label>
                  <input
                    type="date"
                    min={new Date().toISOString().split('T')[0]}
                    value={rescheduleModal.newDate}
                    onChange={(e) => setRescheduleModal(prev => ({ ...prev, newDate: e.target.value }))}
                    className="w-full px-3.5 py-2 bg-white border border-gray-300 rounded-xl text-xs sm:text-sm font-semibold text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs"
                  />
                </div>

                {/* Meal Slot Quick Buttons */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    Select Meal Slot / Preferred Time
                  </label>
                  <div className="grid grid-cols-3 gap-2 mb-2">
                    {[
                      { type: 'breakfast', label: '☕ Breakfast', defaultTime: '08:30' },
                      { type: 'lunch', label: '🍛 Lunch', defaultTime: '12:30' },
                      { type: 'dinner', label: '🍲 Dinner', defaultTime: '19:00' }
                    ].map(slot => {
                      const isSelected = rescheduleModal.newMealTimeType === slot.type;
                      return (
                        <button
                          key={slot.type}
                          type="button"
                          onClick={() => setRescheduleModal(prev => ({
                            ...prev,
                            newMealTimeType: slot.type,
                            newTime: slot.defaultTime
                          }))}
                          className={`py-2 px-2 rounded-xl text-xs font-bold text-center border transition-all ${
                            isSelected
                              ? 'bg-blue-600 text-white border-blue-700 shadow-xs scale-102'
                              : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                          }`}
                        >
                          <p>{slot.label}</p>
                          <p className={`text-[10px] mt-0.5 ${isSelected ? 'text-blue-100' : 'text-gray-400'}`}>
                            {slot.defaultTime}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2 mt-2">
                    <span className="text-[11px] font-semibold text-gray-500">Custom Time:</span>
                    <input
                      type="time"
                      value={rescheduleModal.newTime}
                      onChange={(e) => setRescheduleModal(prev => ({ ...prev, newTime: e.target.value }))}
                      className="px-2.5 py-1 bg-white border border-gray-300 rounded-lg text-xs font-semibold text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                {/* Reschedule confirmation button */}
                <button
                  type="button"
                  onClick={handleConfirmReschedule}
                  disabled={rescheduleModal.loading || (!rescheduleModal.newDate || !rescheduleModal.newTime)}
                  className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 active:scale-98 text-white text-xs font-black rounded-xl shadow-sm transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {rescheduleModal.loading ? (
                    <LoadingSpinner size="sm" />
                  ) : (
                    <span>🗓️ Save Rescheduled Time & Date</span>
                  )}
                </button>
              </div>

              {/* OR Divider */}
              <div className="relative flex items-center justify-center my-1">
                <div className="border-t border-gray-200 w-full" />
                <span className="bg-white px-3 text-[10px] font-black uppercase text-gray-400 tracking-wider absolute">
                  OR SKIP ENTIRELY
                </span>
              </div>

              {/* Option 2: Skip Meal with Refund */}
              <div className="border border-amber-200 bg-amber-50/50 rounded-2xl p-4.5 space-y-3">
                <div className="flex items-center gap-2">
                  <span className="p-1.5 bg-amber-500 text-white rounded-lg text-xs font-black">2</span>
                  <h4 className="text-xs font-black text-amber-950 uppercase tracking-wide">
                    Option B: Skip This Meal & Receive Wallet Refund
                  </h4>
                </div>

                <p className="text-xs text-amber-900 leading-relaxed">
                  Can't take this delivery or have other plans? Skip it!
                  {rescheduleModal.dishPrice > 0 ? (
                    <span> The full meal cost of <strong className="text-amber-950 font-black">KES {Number(rescheduleModal.dishPrice).toLocaleString()}</strong> will be credited directly to your Comrades360 wallet balance immediately.</span>
                  ) : (
                    <span> The meal amount will be credited directly to your Comrades360 wallet balance immediately.</span>
                  )}
                </p>

                <button
                  type="button"
                  onClick={handleSkipFromModal}
                  disabled={rescheduleModal.loading}
                  className="w-full py-2.5 px-4 bg-white hover:bg-red-50 text-red-700 border border-red-300 hover:border-red-400 active:scale-98 text-xs font-black rounded-xl shadow-2xs transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {rescheduleModal.loading ? (
                    <LoadingSpinner size="sm" />
                  ) : (
                    <span>⏭️ Skip This Meal & Refund to Wallet</span>
                  )}
                </button>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="bg-gray-50 px-6 py-3 border-t border-gray-200 flex justify-end">
              <button
                type="button"
                onClick={handleCloseRescheduleModal}
                disabled={rescheduleModal.loading}
                className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-700 font-bold rounded-xl text-xs transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subscription Confirmation & Payment Modal */}
      {showConfirmation && selectedPlanForModal && (
        <SubscriptionConfirmation
          plan={selectedPlanForModal}
          onConfirm={handleConfirmSubscription}
          onCancel={() => {
            setShowConfirmation(false);
            setSelectedPlanForModal(null);
          }}
          isLoading={isSubmittingSubscription}
        />
      )}
    </div>
  );
}
