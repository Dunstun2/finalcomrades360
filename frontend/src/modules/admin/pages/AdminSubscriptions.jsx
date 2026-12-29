import React, { useState, useEffect, useMemo } from 'react';
import subscriptionService from '@/shared/services/subscriptionService';
import { toast } from 'react-toastify';
import LoadingSpinner from '@/shared/components/LoadingSpinner';
import AdminPlanEditorModal from '../components/AdminPlanEditorModal';
import AdminBenefitPackageModal from '../components/AdminBenefitPackageModal';
import BenefitPackagesTable from '../components/BenefitPackagesTable';
import PaymentVerificationQueue from '../components/PaymentVerificationQueue';
import SavedCostProjectionTable from '@/shared/components/SavedCostProjectionTable';
import ScheduleProjectedCost from '@/shared/components/ScheduleProjectedCost';
import CustomDialog from '@/shared/components/CustomDialog';
import api from '@/shared/services/api';
import useScrollLock from '@/hooks/useScrollLock';

export default function AdminSubscriptions() {
  const [activeTab, setActiveTab] = useState('verification'); // 'verification', 'plans', 'packages', 'subscribers'
  const [plans, setPlans] = useState([]);
  const [packages, setPackages] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [loading, setLoading] = useState(true);

  // Status Counts & Badge state (Gap #15)
  const [statusCounts, setStatusCounts] = useState({
    total: 0,
    active: 0,
    trial: 0,
    pending: 0,
    grace: 0,
    pastDue: 0,
    cancelled: 0,
    expired: 0,
    paused: 0
  });
  const [pendingVerificationCount, setPendingVerificationCount] = useState(0);

  // Subscribers Search, Filter & Pagination state (Gap #6, Gap #13)
  const [subSearch, setSubSearch] = useState('');
  const [subStatus, setSubStatus] = useState('all');
  const [subPlanType, setSubPlanType] = useState('all');
  const [subStartDate, setSubStartDate] = useState('');
  const [subEndDate, setSubEndDate] = useState('');
  const [subPage, setSubPage] = useState(1);
  const [subLimit, setSubLimit] = useState(20);
  const [totalSubscribers, setTotalSubscribers] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingSubscribers, setLoadingSubscribers] = useState(false);

  // Bulk Actions state (Gap #12)
  const [selectedSubIds, setSelectedSubIds] = useState(new Set());
  const [bulkActionModal, setBulkActionModal] = useState({ isOpen: false, action: '', reason: '' });
  const [isProcessingBulk, setIsProcessingBulk] = useState(false);

  // Modal states for Plans & Packages
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [editingPlan, setEditingPlan] = useState(null);
  const [showPackageModal, setShowPackageModal] = useState(false);
  const [editingPackage, setEditingPackage] = useState(null);

  // Plan Preview Modal (Gap #18)
  const [previewPlan, setPreviewPlan] = useState(null);

  // Deletion state
  const [deletingItem, setDeletingItem] = useState(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteCheckInfo, setDeleteCheckInfo] = useState(null);

  // Cancel Modal state
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelSubscriptionId, setCancelSubscriptionId] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelPassword, setCancelPassword] = useState('');
  const [issueRefund, setIssueRefund] = useState(true);

  // Subscription management state
  const [selectedSubscription, setSelectedSubscription] = useState(null);
  const [showSubscriptionDetails, setShowSubscriptionDetails] = useState(false);
  const [activeModalTab, setActiveModalTab] = useState('overview'); // 'overview', 'benefits', 'invoices', 'occurrences', 'override'
  useScrollLock(showSubscriptionDetails || !!previewPlan);

  // Meal occurrences and benefits inside modal
  const [subscriptionOccurrences, setSubscriptionOccurrences] = useState([]);
  const [loadingOccurrences, setLoadingOccurrences] = useState(false);
  const [selectedSubscriptionSchedule, setSelectedSubscriptionSchedule] = useState(null);
  const [selectedSubscriptionBenefits, setSelectedSubscriptionBenefits] = useState([]);
  const [loadingBenefits, setLoadingBenefits] = useState(false);
  const [subscriptionInvoices, setSubscriptionInvoices] = useState([]);
  const [loadingInvoices, setLoadingInvoices] = useState(false);
  const [fastFoodItems, setFastFoodItems] = useState([]);
  const [loadingScheduleDetails, setLoadingScheduleDetails] = useState(false);

  // Occurrence editing states (Gap #8)
  const [rescheduleModal, setRescheduleModal] = useState({ isOpen: false, occurrence: null, newDate: '' });
  const [addressModal, setAddressModal] = useState({ isOpen: false, occurrence: null, newAddress: '' });
  const [processingOccurrenceId, setProcessingOccurrenceId] = useState(null);

  // Manual Status Override state (Gap #9)
  const [overrideStatus, setOverrideStatus] = useState('');
  const [extendDays, setExtendDays] = useState(0);
  const [overrideReason, setOverrideReason] = useState('');
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  // Subscription Messages / Events state
  const [subscriptionEvents, setSubscriptionEvents] = useState([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [adminReplyText, setAdminReplyText] = useState('');
  const [adminReplyFile, setAdminReplyFile] = useState(null);
  const [adminReplyFilePreview, setAdminReplyFilePreview] = useState(null);
  const [adminReplyLoading, setAdminReplyLoading] = useState(false);

  // Plan Migration state (Gap #11)
  const [migrationModal, setMigrationModal] = useState({ isOpen: false, targetPlanId: '', reason: '' });
  const [isMigrating, setIsMigrating] = useState(false);

  useEffect(() => {
    fetchData();
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === 'subscribers') {
      fetchSubscribers();
    }
  }, [subPage, subLimit, subStatus, subPlanType, subStartDate, subEndDate]);

  // Poll pending verification count for badge
  useEffect(() => {
    const fetchPendingCount = async () => {
      try {
        const res = await api.get('/admin/payments/pending-verification');
        const count = res.data?.payments?.length || (Array.isArray(res.data) ? res.data.length : 0);
        setPendingVerificationCount(count);
      } catch (e) {
        // Silent catch for background poll
      }
    };
    fetchPendingCount();
    const interval = setInterval(fetchPendingCount, 30000);
    return () => clearInterval(interval);
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      if (activeTab === 'plans') {
        const [plansData, packagesData] = await Promise.all([
          subscriptionService.getAllPlans(),
          subscriptionService.getBenefitPackages().catch(err => {
            console.warn('Failed to prefetch packages on plans tab:', err);
            return [];
          })
        ]);
        setPlans(plansData || []);
        setPackages(packagesData || []);
      } else if (activeTab === 'packages') {
        const data = await subscriptionService.getBenefitPackages();
        setPackages(data || []);
      } else if (activeTab === 'subscribers') {
        await fetchSubscribers();
      }
    } catch (err) {
      toast.error('Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const fetchSubscribers = async () => {
    setLoadingSubscribers(true);
    try {
      const params = {
        page: subPage,
        limit: subLimit,
        status: subStatus !== 'all' ? subStatus : undefined,
        planType: subPlanType !== 'all' ? subPlanType : undefined,
        search: subSearch.trim() || undefined,
        startDate: subStartDate || undefined,
        endDate: subEndDate || undefined
      };

      const res = await subscriptionService.getAllSubscriptions(params);

      if (res && res.subscriptions) {
        setSubscriptions(res.subscriptions);
        setTotalSubscribers(res.total || 0);
        setTotalPages(res.totalPages || 1);
        if (res.statusCounts) {
          setStatusCounts(res.statusCounts);
        }
      } else if (Array.isArray(res)) {
        setSubscriptions(res);
        setTotalSubscribers(res.length);
        setTotalPages(1);
      } else {
        setSubscriptions([]);
      }
    } catch (err) {
      console.error('Failed to fetch subscribers:', err);
      toast.error('Failed to load subscribers');
    } finally {
      setLoadingSubscribers(false);
    }
  };

  const handleSearchSubmit = (e) => {
    if (e?.preventDefault) e.preventDefault();
    setSubPage(1);
    fetchSubscribers();
  };

  const handleClearFilters = () => {
    setSubSearch('');
    setSubStatus('all');
    setSubPlanType('all');
    setSubStartDate('');
    setSubEndDate('');
    setSubPage(1);
  };

  // Plan CRUD Handlers
  const handleEditPlan = (plan) => {
    setEditingPlan(plan);
    setShowPlanModal(true);
  };

  const handleCreatePlan = () => {
    setEditingPlan(null);
    setShowPlanModal(true);
  };

  const handleEditPackage = (pkg) => {
    setEditingPackage(pkg);
    setShowPackageModal(true);
  };

  const handleCreatePackage = () => {
    setEditingPackage(null);
    setShowPackageModal(true);
  };

  const handleDuplicatePackage = async (pkg) => {
    const newName = window.prompt(`Enter name for duplicated package:`, `${pkg.name} (Copy)`);
    if (!newName || !newName.trim()) return;
    try {
      setLoading(true);
      await subscriptionService.duplicateBenefitPackage(pkg.id, newName.trim());
      toast.success('Benefit package duplicated successfully');
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to duplicate package');
    } finally {
      setLoading(false);
    }
  };

  const handleDeletePlan = async (plan) => {
    try {
      setLoading(true);
      const checkInfo = await subscriptionService.checkPlanDeletion(plan.id);
      setDeleteCheckInfo(checkInfo);
      setDeletingItem({ type: 'plan', item: plan });
      setShowDeleteConfirm(true);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to check plan deletion');
    } finally {
      setLoading(false);
    }
  };

  const handleDeletePackage = async (pkg) => {
    try {
      setLoading(true);
      const checkInfo = await subscriptionService.checkPackageDeletion(pkg.id);
      setDeleteCheckInfo(checkInfo);
      setDeletingItem({ type: 'package', item: pkg });
      setShowDeleteConfirm(true);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to check package deletion');
    } finally {
      setLoading(false);
    }
  };

  const confirmDelete = async () => {
    if (!deletingItem) return;

    try {
      setLoading(true);
      if (deletingItem.type === 'plan') {
        const result = await subscriptionService.deletePlan(deletingItem.item.id);
        toast.success(result.message || 'Plan deleted successfully');
      } else {
        const result = await subscriptionService.deleteBenefitPackage(deletingItem.item.id);
        toast.success(result.message || 'Benefit package deleted successfully');
        if (result.warning) toast.info(result.warning);
      }
      setShowDeleteConfirm(false);
      setDeletingItem(null);
      setDeleteCheckInfo(null);
      fetchData();
    } catch (err) {
      const errorData = err.response?.data;
      if (errorData?.details) {
        toast.error(errorData.details.message);
        if (errorData.details.suggestion) {
          toast.info(errorData.details.suggestion, { autoClose: 8000 });
        }
      } else {
        toast.error(errorData?.error || 'Failed to delete');
      }
    } finally {
      setLoading(false);
    }
  };

  const cancelDelete = () => {
    setShowDeleteConfirm(false);
    setDeletingItem(null);
    setDeleteCheckInfo(null);
  };

  // View Subscription Details Modal
  const handleViewSubscriptionDetails = async (subscription) => {
    setSelectedSubscription(subscription);
    setOverrideStatus(subscription.status);
    setExtendDays(0);
    setOverrideReason('');
    setActiveModalTab('overview');
    setShowSubscriptionDetails(true);

    // Fetch subscription events (messages/timeline)
    setLoadingEvents(true);
    setSubscriptionEvents([]);
    api.get(`/subscriptions/admin/${subscription.id}/events`)
      .then(res => setSubscriptionEvents(res.data || []))
      .catch(err => console.warn('Could not load subscription events:', err))
      .finally(() => setLoadingEvents(false));

    // Fetch active benefits summary (Gap #16)
    setLoadingBenefits(true);
    try {
      const benefitsData = await subscriptionService.getSubscriptionBenefits(subscription.id);
      setSelectedSubscriptionBenefits(Array.isArray(benefitsData) ? benefitsData : (benefitsData?.benefits || []));
    } catch (e) {
      console.warn('Could not load specific benefits:', e);
      setSelectedSubscriptionBenefits([]);
    } finally {
      setLoadingBenefits(false);
    }

    // Fetch invoices fresh (Gap #10)
    setLoadingInvoices(true);
    setSubscriptionInvoices(subscription.invoices || []);
    api.get(`/subscriptions/admin/${subscription.id}/invoices`)
      .then(res => setSubscriptionInvoices(res.data || []))
      .catch(err => console.warn('Could not load subscription invoices:', err))
      .finally(() => setLoadingInvoices(false));

    // Fetch meal occurrences and schedule details if it's a meal subscription
    if (subscription.plan?.type === 'meal') {
      setLoadingOccurrences(true);
      setLoadingScheduleDetails(true);

      const promises = [
        subscriptionService.getMealOccurrences(subscription.id).catch(err => {
          console.error('Failed to load meal occurrences:', err);
          return [];
        }),
        // Always fetch schedule — needed for Delivery Address on Overview tab
        subscriptionService.getMealSchedule(subscription.id).catch(err => {
          console.error('Failed to load meal schedule:', err);
          return null;
        })
      ];

      const hasSnapshot = !!subscription.costProjectionSnapshot;
      if (!hasSnapshot) {
        promises.push(
          api.get('/fastfood?limit=1000').then(res => res.data?.data || (Array.isArray(res.data) ? res.data : [])).catch(err => {
            console.error('Failed to load fast food items:', err);
            return [];
          })
        );
      }

      try {
        const results = await Promise.all(promises);
        setSubscriptionOccurrences(results[0] || []);
        setSelectedSubscriptionSchedule(results[1]);

        if (!hasSnapshot) {
          setFastFoodItems(results[2] || []);
        }
      } catch (err) {
        console.error('Failed to load subscriber detailed data:', err);
        toast.error('Failed to load meal details');
      } finally {
        setLoadingOccurrences(false);
        setLoadingScheduleDetails(false);
      }
    }
  };

  const handleCloseSubscriptionDetails = () => {
    setShowSubscriptionDetails(false);
    setSelectedSubscription(null);
    setSubscriptionOccurrences([]);
    setSelectedSubscriptionSchedule(null);
    setSelectedSubscriptionBenefits([]);
    setSubscriptionInvoices([]);
    setSubscriptionEvents([]);
    setAdminReplyText('');
    setAdminReplyFile(null);
    setAdminReplyFilePreview(null);
  };

  // Admin sends a reply message on a subscription
  const handleAdminSendMessage = async (subscriptionId) => {
    if (!adminReplyText.trim() && !adminReplyFile) return;
    setAdminReplyLoading(true);
    try {
      let attachmentUrl = null;
      let attachmentType = null;
      if (adminReplyFile) {
        const formData = new FormData();
        formData.append('file', adminReplyFile);
        const uploadRes = await api.post('/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
        attachmentUrl = uploadRes.data?.url || uploadRes.data?.path || null;
        attachmentType = adminReplyFile.type?.startsWith('image/') ? 'image' : 'document';
      }
      await api.post(`/subscriptions/admin/${subscriptionId}/message`, {
        message: adminReplyText.trim() || '(See attachment)',
        attachmentUrl,
        attachmentType
      });
      // Refresh events
      const eventsRes = await api.get(`/subscriptions/admin/${subscriptionId}/events`);
      setSubscriptionEvents(eventsRes.data || []);
      setAdminReplyText('');
      setAdminReplyFile(null);
      setAdminReplyFilePreview(null);
      toast.success('Message sent');
    } catch (err) {
      console.error('Failed to send admin message:', err);
      toast.error('Failed to send message');
    } finally {
      setAdminReplyLoading(false);
    }
  };

  // Manual Status Override Handler (Gap #9)
  const handleSaveStatusOverride = async () => {
    if (!selectedSubscription) return;
    setIsUpdatingStatus(true);
    try {
      await subscriptionService.updateAdminSubscriptionStatus(selectedSubscription.id, {
        status: overrideStatus,
        extendDays: extendDays > 0 ? extendDays : undefined,
        reason: overrideReason
      });
      toast.success(`Subscription updated to ${overrideStatus}`);
      fetchSubscribers();
      handleCloseSubscriptionDetails();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update subscription status');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleQuickApprove = (sub) => {
    setActiveTab('verification');
    toast.info(`Redirected to Payment Verification for subscription #${sub.id}. Please review the payment proof before approving.`);
  };

  const handleQuickReject = async (sub) => {
    const reason = window.prompt(`Enter rejection reason for subscription #${sub.id}:`, 'Payment not verified / cancelled by admin');
    if (reason === null) return;
    try {
      setLoadingSubscribers(true);
      await api.post('/admin/payments/reject', { subscriptionId: sub.id, reason });
      toast.success(`Subscription #${sub.id} rejected and cancelled.`);
      await fetchSubscribers();
      try {
        const res = await api.get('/admin/payments/pending-verification');
        setPendingVerificationCount(Array.isArray(res.data) ? res.data.length : 0);
      } catch (e) {
        console.warn('Failed to refresh pending count:', e);
      }
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to reject subscription');
    } finally {
      setLoadingSubscribers(false);
    }
  };

  // Plan Migration Handler (Gap #11)
  const handleExecuteMigration = async () => {
    if (!selectedSubscription || !migrationModal.targetPlanId) {
      toast.error('Please select a target plan');
      return;
    }
    setIsMigrating(true);
    try {
      await subscriptionService.adminMigrateSubscription(selectedSubscription.id, {
        newPlanId: migrationModal.targetPlanId,
        reason: migrationModal.reason
      });
      toast.success('Subscriber migrated successfully!');
      setMigrationModal({ isOpen: false, targetPlanId: '', reason: '' });
      fetchSubscribers();
      handleCloseSubscriptionDetails();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to migrate subscriber');
    } finally {
      setIsMigrating(false);
    }
  };

  // Meal Occurrence Management Handlers (Gap #8)
  const handleTriggerOccurrenceGeneration = async () => {
    if (!selectedSubscription) return;
    try {
      setLoadingOccurrences(true);
      const res = await subscriptionService.adminGenerateOccurrences({
        subscriptionId: selectedSubscription.id
      });
      toast.success(res.message || 'Delivery orders generated successfully');
      const updated = await subscriptionService.getMealOccurrences(selectedSubscription.id);
      setSubscriptionOccurrences(updated || []);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to generate delivery orders');
    } finally {
      setLoadingOccurrences(false);
    }
  };

  const handleUpdateOccurrenceStatus = async (occurrenceId, newStatus) => {
    setProcessingOccurrenceId(occurrenceId);
    try {
      await subscriptionService.adminManageOccurrence(occurrenceId, { status: newStatus });
      toast.success(`Occurrence marked as ${newStatus}`);
      // Refresh occurrences in modal
      const updated = await subscriptionService.getMealOccurrences(selectedSubscription.id);
      setSubscriptionOccurrences(updated || []);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update occurrence');
    } finally {
      setProcessingOccurrenceId(null);
    }
  };

  const handleRescheduleOccurrenceSubmit = async () => {
    if (!rescheduleModal.occurrence || !rescheduleModal.newDate) {
      toast.error('Please select a new date');
      return;
    }
    setProcessingOccurrenceId(rescheduleModal.occurrence.id);
    try {
      await subscriptionService.adminManageOccurrence(rescheduleModal.occurrence.id, {
        date: rescheduleModal.newDate
      });
      toast.success('Occurrence rescheduled successfully');
      setRescheduleModal({ isOpen: false, occurrence: null, newDate: '' });
      const updated = await subscriptionService.getMealOccurrences(selectedSubscription.id);
      setSubscriptionOccurrences(updated || []);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to reschedule occurrence');
    } finally {
      setProcessingOccurrenceId(null);
    }
  };

  const handleUpdateOccurrenceAddressSubmit = async () => {
    if (!addressModal.occurrence || !addressModal.newAddress) {
      toast.error('Please enter a delivery address');
      return;
    }
    setProcessingOccurrenceId(addressModal.occurrence.id);
    try {
      await subscriptionService.adminManageOccurrence(addressModal.occurrence.id, {
        deliveryAddress: addressModal.newAddress
      });
      toast.success('Delivery address updated');
      setAddressModal({ isOpen: false, occurrence: null, newAddress: '' });
      const updated = await subscriptionService.getMealOccurrences(selectedSubscription.id);
      setSubscriptionOccurrences(updated || []);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update address');
    } finally {
      setProcessingOccurrenceId(null);
    }
  };

  // Bulk Actions Handlers (Gap #12)
  const handleToggleSelectAll = () => {
    if (selectedSubIds.size === subscriptions.length) {
      setSelectedSubIds(new Set());
    } else {
      setSelectedSubIds(new Set(subscriptions.map(s => s.id)));
    }
  };

  const handleToggleSelectOne = (id) => {
    setSelectedSubIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleExecuteBulkAction = async () => {
    if (selectedSubIds.size === 0) return;
    setIsProcessingBulk(true);
    try {
      await subscriptionService.adminBulkSubscriptionAction({
        subscriptionIds: Array.from(selectedSubIds),
        action: bulkActionModal.action,
        reason: bulkActionModal.reason
      });
      toast.success(`Bulk ${bulkActionModal.action} completed for ${selectedSubIds.size} subscriptions`);
      setBulkActionModal({ isOpen: false, action: '', reason: '' });
      setSelectedSubIds(new Set());
      fetchSubscribers();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to perform bulk action');
    } finally {
      setIsProcessingBulk(false);
    }
  };

  // Export CSV Handler (Gap #12)
  const handleExportCSV = () => {
    const subsToExport = subscriptions.filter(s => selectedSubIds.size === 0 || selectedSubIds.has(s.id));
    if (subsToExport.length === 0) {
      toast.warning('No subscribers to export');
      return;
    }

    const headers = ['Subscription ID', 'Customer Name', 'Email', 'Phone', 'User Type', 'Plan Name', 'Plan Type', 'Status', 'Price (KES)', 'Start Date', 'Expiry Date', 'Auto Renew'];
    const rows = subsToExport.map(s => [
      s.id,
      `"${s.user?.name || s.guestName || 'Unnamed'}"`,
      `"${s.user?.email || s.guestEmail || ''}"`,
      `"${s.user?.phone || s.guestPhone || ''}"`,
      s.userId ? 'Registered' : 'Guest',
      `"${s.plan?.name || 'Custom Plan'}"`,
      s.plan?.type || '',
      s.status,
      s.costProjectionSnapshot?.totals?.finalTotal ? Math.round(s.costProjectionSnapshot.totals.finalTotal) : (s.customPrice || s.plan?.price || 0),
      s.startDate ? new Date(s.startDate).toLocaleDateString() : '',
      s.expiryDate ? new Date(s.expiryDate).toLocaleDateString() : (s.renewalDate ? new Date(s.renewalDate).toLocaleDateString() : ''),
      s.autoRenew ? 'Yes' : 'No'
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `subscribers_export_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success(`Exported ${subsToExport.length} subscribers to CSV`);
  };

  // Cancellation Modal Handlers
  const handleCancelClick = (subscriptionId) => {
    setCancelSubscriptionId(subscriptionId);
    setCancelReason('');
    setCancelPassword('');
    setShowCancelModal(true);
    setShowSubscriptionDetails(false);
  };

  const handleConfirmCancel = async () => {
    if (!cancelSubscriptionId) return;
    if (!cancelReason) {
      toast.error('Please select a reason for cancellation.');
      return;
    }
    if (!cancelPassword) {
      toast.error('Please enter your password to confirm cancellation.');
      return;
    }
    try {
      await subscriptionService.cancel(cancelSubscriptionId, {
        reason: cancelReason,
        issueRefund: issueRefund,
        password: cancelPassword
      });
      toast.success('Subscription cancelled successfully');
      setShowCancelModal(false);
      setCancelReason('');
      setCancelPassword('');
      setCancelSubscriptionId(null);
      handleCloseSubscriptionDetails();
      fetchSubscribers();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to cancel subscription');
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'Active': return 'bg-green-100 text-green-800 border-green-200';
      case 'Trial': return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'Grace': return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'Past Due': return 'bg-orange-100 text-orange-800 border-orange-200';
      case 'Paused': return 'bg-purple-100 text-purple-800 border-purple-200';
      case 'Expired': return 'bg-gray-100 text-gray-700 border-gray-200';
      case 'Cancelled': return 'bg-red-100 text-red-800 border-red-200';
      default: return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const getOccurrenceStatusColor = (status) => {
    switch (status) {
      case 'delivered': return 'bg-green-100 text-green-800';
      case 'scheduled': return 'bg-blue-100 text-blue-800';
      case 'pending': return 'bg-yellow-100 text-yellow-800';
      case 'skipped': return 'bg-gray-100 text-gray-800';
      case 'cancelled': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  return (
    <div className="p-3 sm:p-6 max-w-7xl mx-auto">
      {/* Top Header */}
      <div className="sm:flex sm:items-center sm:justify-between mb-4 sm:mb-8">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight">Subscription Operations Hub</h1>
          <p className="mt-1 text-xs sm:text-sm text-gray-600">
            Real-time subscriber lifecycle management, plan templates, packages, and manual payment verification.
          </p>
        </div>
        {activeTab === 'plans' && (
          <div className="mt-4 sm:mt-0">
            <button
              onClick={handleCreatePlan}
              className="inline-flex items-center justify-center rounded-xl border border-transparent bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition-colors gap-2"
            >
              <span>+</span> Create New Plan
            </button>
          </div>
        )}
        {activeTab === 'packages' && (
          <div className="mt-4 sm:mt-0">
            <button
              onClick={handleCreatePackage}
              className="inline-flex items-center justify-center rounded-xl border border-transparent bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition-colors gap-2"
            >
              <span>+</span> Create New Package
            </button>
          </div>
        )}
      </div>

      {/* Navigation Tabs with Badges (Gap #15) */}
      <div className="mb-4 sm:mb-6 border-b border-gray-200 overflow-x-auto scrollbar-none">
        <nav className="-mb-px flex space-x-4 sm:space-x-8 min-w-max pb-1">
          <button
            onClick={() => setActiveTab('verification')}
            className={`${activeTab === 'verification' ? 'border-red-500 text-red-600 font-bold' : 'border-transparent text-gray-500 hover:text-gray-700'} whitespace-nowrap pb-3 sm:pb-4 px-1 border-b-2 text-xs sm:text-sm flex items-center gap-2`}
          >
            <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></span>
            Payment Verification
            {pendingVerificationCount > 0 && (
              <span className="bg-red-500 text-white text-xs font-bold px-2 py-0.5 rounded-full shadow-sm animate-bounce">
                {pendingVerificationCount}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('plans')}
            className={`${activeTab === 'plans' ? 'border-blue-600 text-blue-600 font-bold' : 'border-transparent text-gray-500 hover:text-gray-700'} whitespace-nowrap pb-3 sm:pb-4 px-1 border-b-2 text-xs sm:text-sm flex items-center gap-2`}
          >
            Plan Templates
            {plans.length > 0 && (
              <span className="bg-gray-100 text-gray-700 text-xs px-2 py-0.5 rounded-full">
                {plans.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('packages')}
            className={`${activeTab === 'packages' ? 'border-blue-600 text-blue-600 font-bold' : 'border-transparent text-gray-500 hover:text-gray-700'} whitespace-nowrap pb-3 sm:pb-4 px-1 border-b-2 text-xs sm:text-sm flex items-center gap-2`}
          >
            Benefit Packages
            {packages.length > 0 && (
              <span className="bg-gray-100 text-gray-700 text-xs px-2 py-0.5 rounded-full">
                {packages.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('subscribers')}
            className={`${activeTab === 'subscribers' ? 'border-blue-600 text-blue-600 font-bold' : 'border-transparent text-gray-500 hover:text-gray-700'} whitespace-nowrap pb-3 sm:pb-4 px-1 border-b-2 text-xs sm:text-sm flex items-center gap-2`}
          >
            Subscribers
            {statusCounts.total > 0 && (
              <span className="bg-blue-100 text-blue-800 text-xs font-bold px-2 py-0.5 rounded-full">
                {statusCounts.total}
              </span>
            )}
          </button>
        </nav>
      </div>

      {loading ? (
        <div className="py-16 flex justify-center"><LoadingSpinner size="lg" /></div>
      ) : activeTab === 'verification' ? (
        <PaymentVerificationQueue />
      ) : activeTab === 'plans' ? (
        <div className="bg-white shadow rounded-xl overflow-hidden border border-gray-100">
          {/* Plan Templates List */}
          <div className="hidden md:block overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3.5 text-left text-xs font-semibold text-gray-600 uppercase">Plan Name</th>
                  <th className="px-6 py-3.5 text-left text-xs font-semibold text-gray-600 uppercase">Type</th>
                  <th className="px-6 py-3.5 text-left text-xs font-semibold text-gray-600 uppercase">Price</th>
                  <th className="px-6 py-3.5 text-left text-xs font-semibold text-gray-600 uppercase">Billing Cycle</th>
                  <th className="px-6 py-3.5 text-left text-xs font-semibold text-gray-600 uppercase">Status</th>
                  <th className="px-6 py-3.5 text-right text-xs font-semibold text-gray-600 uppercase w-48">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-100">
                {plans.map((plan) => (
                  <tr key={plan.id} className="hover:bg-gray-50/60 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-semibold text-gray-900">{plan.name}</div>
                      <div className="text-xs text-gray-500 truncate max-w-sm">{plan.description || 'No description'}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-blue-50 text-blue-700 capitalize">
                        {plan.type}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-gray-900">
                      KES {plan.price ? Number(plan.price).toLocaleString() : '0'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600 capitalize">
                      {plan.type === 'meal' || !plan.billingCycle ? 'One-Time' : plan.billingCycle}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2.5 py-1 text-xs font-semibold rounded-full border ${getStatusColor(plan.status)}`}>
                        {plan.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-3">
                      {/* Customer Preview Button (Gap #18) */}
                      <button
                        onClick={() => setPreviewPlan(plan)}
                        className="text-indigo-600 hover:text-indigo-800 font-semibold"
                        title="Preview Customer View"
                      >
                        👁️ Preview
                      </button>
                      <button
                        onClick={() => handleEditPlan(plan)}
                        className="text-blue-600 hover:text-blue-800 font-semibold"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleDeletePlan(plan)}
                        className="text-red-600 hover:text-red-800 font-semibold"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
                {plans.length === 0 && (
                  <tr>
                    <td colSpan="6" className="px-6 py-10 text-center text-gray-500">
                      No plan templates created yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Plan Cards */}
          <div className="md:hidden divide-y divide-gray-100">
            {plans.map((plan) => (
              <div key={plan.id} className="p-4 space-y-3">
                <div className="flex justify-between items-start">
                  <div>
                    <h4 className="font-semibold text-gray-900">{plan.name}</h4>
                    <p className="text-xs text-gray-500 line-clamp-1">{plan.description}</p>
                  </div>
                  <span className={`px-2 py-0.5 text-xs font-semibold rounded-full ${getStatusColor(plan.status)}`}>
                    {plan.status}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-gray-600 border-t pt-2">
                  <span>Type: <strong className="capitalize">{plan.type}</strong></span>
                  <span>Price: <strong>KES {Number(plan.price || 0).toLocaleString()}</strong> · {plan.type === 'meal' || !plan.billingCycle ? 'One-Time' : plan.billingCycle}</span>
                </div>
                <div className="flex justify-end gap-3 text-xs font-semibold pt-1">
                  <button onClick={() => setPreviewPlan(plan)} className="text-indigo-600">👁️ Preview</button>
                  <button onClick={() => handleEditPlan(plan)} className="text-blue-600">Edit</button>
                  <button onClick={() => handleDeletePlan(plan)} className="text-red-600">Delete</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : activeTab === 'packages' ? (
        <BenefitPackagesTable
          packages={packages}
          onEdit={handleEditPackage}
          onDuplicate={handleDuplicatePackage}
          onDelete={handleDeletePackage}
          loading={loading}
        />
      ) : (
        /* SUBSCRIBERS TAB */
        <div className="space-y-4">
          {/* Status Metric Pills */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
            {[
              { label: 'All Subscribers', key: 'all', count: statusCounts.total, color: 'border-blue-200 bg-blue-50/50 text-blue-900' },
              { label: 'Active', key: 'Active', count: statusCounts.active, color: 'border-green-200 bg-green-50/50 text-green-900' },
              { label: 'Trial', key: 'Trial', count: statusCounts.trial, color: 'border-sky-200 bg-sky-50/50 text-sky-900' },
              { label: 'Pending', key: 'Pending', count: statusCounts.pending, color: 'border-yellow-200 bg-yellow-50/50 text-yellow-900' },
              { label: 'Past Due', key: 'Past Due', count: statusCounts.pastDue, color: 'border-orange-200 bg-orange-50/50 text-orange-900' },
              { label: 'Paused', key: 'Paused', count: statusCounts.paused, color: 'border-purple-200 bg-purple-50/50 text-purple-900' },
              { label: 'Expired', key: 'Expired', count: statusCounts.expired, color: 'border-gray-200 bg-gray-50 text-gray-800' },
              { label: 'Cancelled', key: 'Cancelled', count: statusCounts.cancelled, color: 'border-red-200 bg-red-50/50 text-red-900' },
            ].map(pill => (
              <button
                key={pill.key}
                onClick={() => { setSubStatus(pill.key); setSubPage(1); }}
                className={`p-3 rounded-xl border text-left transition-all ${subStatus === pill.key ? 'ring-2 ring-blue-500 font-bold shadow-sm' : 'hover:bg-white'} ${pill.color}`}
              >
                <div className="text-xs font-medium text-gray-500">{pill.label}</div>
                <div className="text-lg font-extrabold mt-0.5">{pill.count || 0}</div>
              </button>
            ))}
          </div>

          {/* Search & Filter Toolbar (Gap #6) */}
          <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200 space-y-3">
            <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-3">
              <div className="flex-1 relative">
                <input
                  type="text"
                  value={subSearch}
                  onChange={(e) => setSubSearch(e.target.value)}
                  placeholder="Search by customer name, email, phone, or subscription ID..."
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <span className="absolute left-3 top-2.5 text-gray-400">🔍</span>
              </div>
              <button
                type="submit"
                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm rounded-lg shadow-sm transition-colors"
              >
                Search
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-gray-100 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-gray-600">Plan Type:</span>
                <select
                  value={subPlanType}
                  onChange={(e) => { setSubPlanType(e.target.value); setSubPage(1); }}
                  className="p-1.5 border border-gray-300 rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="all">All Types</option>
                  <option value="meal">Meal</option>
                  <option value="seller">Seller</option>
                  <option value="service">Service</option>
                  <option value="laundry">Laundry</option>
                  <option value="delivery">Delivery</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-gray-600">Date Range:</span>
                <input
                  type="date"
                  value={subStartDate}
                  onChange={(e) => setSubStartDate(e.target.value)}
                  className="p-1 border border-gray-300 rounded-md"
                />
                <span className="text-gray-400">to</span>
                <input
                  type="date"
                  value={subEndDate}
                  onChange={(e) => setSubEndDate(e.target.value)}
                  className="p-1 border border-gray-300 rounded-md"
                />
                {(subStartDate || subEndDate) && (
                  <button
                    type="button"
                    onClick={() => { setSubStartDate(''); setSubEndDate(''); setSubPage(1); }}
                    className="text-red-500 hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="ml-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="text-gray-500 hover:text-gray-800 underline"
                >
                  Reset All Filters
                </button>
                <button
                  type="button"
                  onClick={handleExportCSV}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-md transition-colors"
                >
                  📥 Export CSV
                </button>
              </div>
            </div>
          </div>

          {/* Bulk Selection Actions Bar (Gap #12) */}
          {selectedSubIds.size > 0 && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 animate-fade-in">
              <div className="flex items-center gap-2 text-sm font-semibold text-blue-900">
                <span className="w-5 h-5 bg-blue-600 text-white rounded-full flex items-center justify-center text-xs">
                  {selectedSubIds.size}
                </span>
                subscriber(s) selected
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setBulkActionModal({ isOpen: true, action: 'activate', reason: '' })}
                  className="px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white text-xs font-bold rounded-lg shadow-sm"
                >
                  Bulk Activate
                </button>
                <button
                  onClick={() => setBulkActionModal({ isOpen: true, action: 'pause', reason: '' })}
                  className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-lg shadow-sm"
                >
                  Bulk Pause
                </button>
                <button
                  onClick={() => setBulkActionModal({ isOpen: true, action: 'cancel', reason: '' })}
                  className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-lg shadow-sm"
                >
                  Bulk Cancel
                </button>
                <button
                  onClick={() => setSelectedSubIds(new Set())}
                  className="px-3 py-1.5 bg-white border border-gray-300 text-gray-700 text-xs font-medium rounded-lg hover:bg-gray-50"
                >
                  Deselect All
                </button>
              </div>
            </div>
          )}

          {/* Subscribers Table (Desktop) */}
          <div className="bg-white shadow rounded-xl overflow-hidden border border-gray-200">
            {loadingSubscribers ? (
              <div className="py-16 flex justify-center"><LoadingSpinner size="md" /></div>
            ) : (
              <>
                <div className="hidden lg:block overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-4 py-3 text-left">
                          <input
                            type="checkbox"
                            checked={subscriptions.length > 0 && selectedSubIds.size === subscriptions.length}
                            onChange={handleToggleSelectAll}
                            className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                          />
                        </th>
                        <th className="px-6 py-3.5 text-left text-xs font-semibold text-gray-600 uppercase">Customer</th>
                        <th className="px-6 py-3.5 text-left text-xs font-semibold text-gray-600 uppercase">Plan</th>
                        <th className="px-6 py-3.5 text-left text-xs font-semibold text-gray-600 uppercase">Status</th>
                        <th className="px-6 py-3.5 text-left text-xs font-semibold text-gray-600 uppercase">Amount</th>
                        <th className="px-6 py-3.5 text-left text-xs font-semibold text-gray-600 uppercase">Expires At</th>
                        <th className="px-6 py-3.5 text-left text-xs font-semibold text-gray-600 uppercase">Started</th>
                        <th className="px-6 py-3.5 text-right text-xs font-semibold text-gray-600 uppercase">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-100">
                      {subscriptions.map((sub) => {
                        const isSelected = selectedSubIds.has(sub.id);
                        const effectiveExpiry = sub.expiryDate || sub.renewalDate;

                        return (
                          <tr key={sub.id} className={`hover:bg-blue-50/30 transition-colors ${isSelected ? 'bg-blue-50/50' : ''}`}>
                            <td className="px-4 py-4">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => handleToggleSelectOne(sub.id)}
                                className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                              />
                            </td>
                            <td className="px-6 py-4">
                              <div className="space-y-0.5">
                                <div className="font-semibold text-sm text-gray-900 flex items-center gap-1.5">
                                  {sub.user?.name || sub.guestName || `Customer #${sub.userId || sub.id}`}
                                  {!sub.userId && (
                                    <span className="px-1.5 py-0.2 bg-amber-100 text-amber-800 text-[10px] font-bold rounded">
                                      GUEST
                                    </span>
                                  )}
                                </div>
                                {(sub.user?.email || sub.guestEmail) && (
                                  <div className="text-xs text-blue-600 flex items-center gap-1">
                                    <span>✉️</span> {sub.user?.email || sub.guestEmail}
                                  </div>
                                )}
                                {(sub.user?.phone || sub.guestPhone) && (
                                  <div className="text-xs text-emerald-700 flex items-center gap-1">
                                    <span>📱</span> {sub.user?.phone || sub.guestPhone}
                                  </div>
                                )}
                              </div>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <div className="font-medium text-sm text-gray-900">{sub.plan?.name || `Plan #${sub.planId}`}</div>
                              <span className="px-2 py-0.5 text-[10px] font-semibold rounded bg-gray-100 text-gray-600 capitalize">
                                {sub.plan?.type || 'meal'}
                              </span>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <span className={`px-2.5 py-1 text-xs font-bold rounded-full border ${getStatusColor(sub.status)}`}>
                                {sub.status}
                              </span>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-gray-900">
                              KES {sub.costProjectionSnapshot?.totals?.finalTotal ? Math.round(sub.costProjectionSnapshot.totals.finalTotal).toLocaleString() : (sub.customPrice || sub.plan?.price || 0).toLocaleString()}
                            </td>
                            {/* Gap #14: Reveal Actual Expiry Date regardless of autoRenew */}
                            <td className="px-6 py-4 whitespace-nowrap text-sm">
                              {effectiveExpiry ? (
                                <div className="space-y-0.5">
                                  <div className="font-medium text-gray-900">
                                    {new Date(effectiveExpiry).toLocaleDateString()}
                                  </div>
                                  <div className="text-[10px] text-gray-500">
                                    {sub.autoRenew ? '🔄 Auto-renews' : '⏹️ Auto-renew off'}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-gray-400 italic">No expiry set</span>
                              )}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-xs text-gray-500">
                              {sub.startDate ? new Date(sub.startDate).toLocaleDateString() : new Date(sub.createdAt).toLocaleDateString()}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-2">
                              {sub.status === 'Pending' && (
                                <>
                                  <button
                                    onClick={() => handleQuickApprove(sub)}
                                    className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-bold text-xs transition-colors shadow-xs flex items-center gap-1"
                                    title="Review and verify payment proof in the Payment Verification queue"
                                  >
                                    💳 Verify Payment
                                  </button>
                                  <button
                                    onClick={() => handleQuickReject(sub)}
                                    className="px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white rounded-lg font-bold text-xs transition-colors shadow-xs"
                                    title="Reject Subscription"
                                  >
                                    ✕ Reject
                                  </button>
                                </>
                              )}
                              <button
                                onClick={() => handleViewSubscriptionDetails(sub)}
                                className="px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-lg font-bold text-xs transition-colors"
                              >
                                Manage ⚙️
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                      {subscriptions.length === 0 && (
                        <tr>
                          <td colSpan="8" className="px-6 py-12 text-center text-gray-500">
                            No subscriptions match the selected criteria.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards for Subscribers */}
                <div className="lg:hidden divide-y divide-gray-100">
                  {subscriptions.map((sub) => (
                    <div key={sub.id} className="p-4 space-y-3">
                      <div className="flex justify-between items-start">
                        <div>
                          <div className="font-semibold text-gray-900 flex items-center gap-1">
                            {sub.user?.name || sub.guestName || `Customer #${sub.userId || sub.id}`}
                            {!sub.userId && <span className="px-1 bg-amber-100 text-amber-800 text-[10px] font-bold rounded">GUEST</span>}
                          </div>
                          <div className="text-xs text-gray-500">{sub.user?.email || sub.guestEmail || sub.user?.phone || sub.guestPhone}</div>
                        </div>
                        <span className={`px-2 py-0.5 text-xs font-bold rounded-full ${getStatusColor(sub.status)}`}>
                          {sub.status}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs text-gray-600 border-t pt-2">
                        <div>
                          <span className="text-gray-400 block">Plan:</span>
                          <span className="font-semibold">{sub.plan?.name || `Plan #${sub.planId}`}</span>
                        </div>
                        <div>
                          <span className="text-gray-400 block">Expiry:</span>
                          <span className="font-semibold">
                            {sub.expiryDate ? new Date(sub.expiryDate).toLocaleDateString() : 'N/A'}
                          </span>
                        </div>
                      </div>
                      <div className="flex justify-end gap-2 pt-1 border-t">
                        {sub.status === 'Pending' && (
                          <>
                            <button
                              onClick={() => handleQuickApprove(sub)}
                              className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-lg shadow-xs flex items-center gap-1"
                              title="Review and verify payment proof in the Payment Verification queue"
                            >
                              💳 Verify Payment
                            </button>
                            <button
                              onClick={() => handleQuickReject(sub)}
                              className="px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-lg shadow-xs"
                            >
                              ✕ Reject
                            </button>
                          </>
                        )}
                        <button
                          onClick={() => handleViewSubscriptionDetails(sub)}
                          className="px-3 py-1.5 bg-blue-600 text-white font-bold text-xs rounded-lg shadow-sm"
                        >
                          Manage Subscriber
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Pagination Controls (Gap #13) */}
                <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div className="text-xs text-gray-600">
                    Showing <span className="font-bold">{subscriptions.length}</span> of <span className="font-bold">{totalSubscribers}</span> total records
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setSubPage(p => Math.max(1, p - 1))}
                      disabled={subPage <= 1}
                      className="px-3 py-1.5 border border-gray-300 rounded-lg text-xs font-semibold bg-white hover:bg-gray-50 disabled:opacity-50"
                    >
                      ← Previous
                    </button>
                    <span className="text-xs font-semibold text-gray-700 px-2">
                      Page {subPage} of {totalPages}
                    </span>
                    <button
                      onClick={() => setSubPage(p => Math.min(totalPages, p + 1))}
                      disabled={subPage >= totalPages}
                      className="px-3 py-1.5 border border-gray-300 rounded-lg text-xs font-semibold bg-white hover:bg-gray-50 disabled:opacity-50"
                    >
                      Next →
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── CUSTOMER PREVIEW MODAL (Gap #18) ── */}
      {previewPlan && (
        <div className="fixed inset-0 z-[200] overflow-y-auto bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-gradient-to-b from-gray-900 via-gray-900 to-black rounded-3xl max-w-md w-full p-6 text-white border border-gray-800 shadow-2xl animate-fade-in">
            <div className="flex justify-between items-start mb-4">
              <span className="px-3 py-1 bg-blue-500/20 text-blue-400 text-xs font-bold rounded-full border border-blue-500/30 uppercase">
                Customer View Preview
              </span>
              <button onClick={() => setPreviewPlan(null)} className="text-gray-400 hover:text-white text-lg">✕</button>
            </div>

            <div className="space-y-4">
              <div>
                <h3 className="text-2xl font-black">{previewPlan.name}</h3>
                <p className="text-gray-400 text-xs mt-1">{previewPlan.description || 'No public description provided'}</p>
              </div>

              <div className="p-4 bg-white/5 rounded-2xl border border-white/10">
                <div className="flex items-baseline gap-1">
                  <span className="text-3xl font-extrabold text-white">KES {Number(previewPlan.price || 0).toLocaleString()}</span>
                  <span className="text-xs text-gray-400">
                    {previewPlan.type === 'meal' || !previewPlan.billingCycle ? '· One-Time' : `/${previewPlan.billingCycle}`}
                  </span>
                </div>
                {previewPlan.trialPeriodDays > 0 && (
                  <p className="text-emerald-400 text-xs font-bold mt-1">
                    🎁 Includes {previewPlan.trialPeriodDays}-day free trial!
                  </p>
                )}
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">Included Benefits</h4>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {(() => {
                    const list = previewPlan.benefits?.length ? previewPlan.benefits : (previewPlan.benefitPackage?.benefits || []);
                    return list.length > 0 ? (
                      list.map((b, idx) => (
                        <div key={idx} className="flex items-start gap-2 text-xs text-gray-200">
                          <span className="text-green-400">✓</span>
                          <div>
                            <strong>{b.feature?.name || b.featureName || b.featureCode}</strong>: {b.description || b.feature?.description || 'Benefit enabled'}
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-gray-500 italic">Standard features bundled with plan.</p>
                    );
                  })()}
                </div>
              </div>

              <button
                disabled
                className="w-full py-3 bg-blue-600 text-white font-bold rounded-xl text-center shadow-lg opacity-80 cursor-not-allowed text-sm"
              >
                Customer "Subscribe" Action
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── DETAILED SUBSCRIPTION MANAGE MODAL (Gaps #8, #9, #10, #11, #16, #19) ── */}
      {showSubscriptionDetails && selectedSubscription && (
        <div className="fixed inset-0 z-[150] overflow-y-auto bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
          <div className="bg-white rounded-2xl max-w-4xl w-full shadow-2xl overflow-hidden animate-fade-in flex flex-col max-h-[92vh]">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-gray-50 border-b border-gray-200 flex justify-between items-center">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold text-gray-900">
                    Subscription #{selectedSubscription.id}
                  </h3>
                  <span className={`px-2.5 py-0.5 text-xs font-bold rounded-full border ${getStatusColor(selectedSubscription.status)}`}>
                    {selectedSubscription.status}
                  </span>
                </div>
                <p className="text-xs text-gray-500">
                  {selectedSubscription.user?.name || selectedSubscription.guestName || 'Guest'} • Created {new Date(selectedSubscription.createdAt).toLocaleString()}
                </p>
              </div>
              <button
                onClick={handleCloseSubscriptionDetails}
                className="text-gray-400 hover:text-gray-700 text-xl font-bold"
              >
                ✕
              </button>
            </div>

            {/* Modal Navigation Tabs */}
            <div className="px-6 border-b border-gray-200 bg-white">
              <nav className="-mb-px flex space-x-6 text-sm font-semibold">
                <button
                  onClick={() => setActiveModalTab('overview')}
                  className={`py-3 border-b-2 ${activeModalTab === 'overview' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
                >
                  Overview & Plan
                </button>
                <button
                  onClick={() => setActiveModalTab('benefits')}
                  className={`py-3 border-b-2 ${activeModalTab === 'benefits' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
                >
                  Active Benefits & Usage
                </button>
                <button
                  onClick={() => setActiveModalTab('invoices')}
                  className={`py-3 border-b-2 ${activeModalTab === 'invoices' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
                >
                  Invoice History
                </button>
                {selectedSubscription.plan?.type === 'meal' && (
                  <button
                    onClick={() => setActiveModalTab('occurrences')}
                    className={`py-3 border-b-2 ${activeModalTab === 'occurrences' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
                  >
                    Meal Delivery Schedule
                  </button>
                )}
                <button
                  onClick={() => setActiveModalTab('override')}
                  className={`py-3 border-b-2 ${activeModalTab === 'override' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
                >
                  Status Override & Migration
                </button>
                <button
                  onClick={() => setActiveModalTab('messages')}
                  className={`py-3 border-b-2 flex items-center gap-1.5 ${activeModalTab === 'messages' ? 'border-purple-600 text-purple-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
                >
                  💬 Messages
                  {subscriptionEvents.filter(e => e.eventType === 'AppealSubmitted').length > 0 && (
                    <span className="bg-red-100 text-red-800 text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                      {subscriptionEvents.filter(e => e.eventType === 'AppealSubmitted').length}
                    </span>
                  )}
                </button>
              </nav>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-6 flex-1">
              {/* TAB 1: OVERVIEW */}
              {activeModalTab === 'overview' && (
                <div className="space-y-6">
                  {/* Customer Card */}
                  <div className="bg-gray-50 rounded-xl p-4 border border-gray-200">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-3">Customer Information</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                      <div>
                        <span className="text-gray-500 block text-xs">Customer Name</span>
                        <strong className="text-gray-900">{selectedSubscription.user?.name || selectedSubscription.guestName || 'N/A'}</strong>
                      </div>
                      <div>
                        <span className="text-gray-500 block text-xs">Email</span>
                        <strong className="text-blue-600">{selectedSubscription.user?.email || selectedSubscription.guestEmail || 'N/A'}</strong>
                      </div>
                      <div>
                        <span className="text-gray-500 block text-xs">Phone</span>
                        <strong className="text-green-700">{selectedSubscription.user?.phone || selectedSubscription.guestPhone || 'N/A'}</strong>
                      </div>
                      <div>
                        <span className="text-gray-500 block text-xs">Account Type</span>
                        <strong className="text-gray-800">{selectedSubscription.userId ? 'Registered User' : 'Guest Checkout'}</strong>
                      </div>
                    </div>
                  </div>

                  {/* Plan & Timeline Details */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="border border-gray-200 rounded-xl p-4 bg-white">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-3">Plan Details</h4>
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between py-1 border-b border-gray-50">
                          <span className="text-gray-500">Plan Name</span>
                          <strong>{selectedSubscription.plan?.name || 'Custom Plan'}</strong>
                        </div>
                        <div className="flex justify-between py-1 border-b border-gray-50">
                          <span className="text-gray-500">Type</span>
                          <strong className="capitalize">{selectedSubscription.plan?.type || 'meal'}</strong>
                        </div>
                        <div className="flex justify-between py-1 border-b border-gray-50">
                          <span className="text-gray-500">Billing Cycle</span>
                          <strong className="capitalize">{selectedSubscription.plan?.billingCycle?.replace('_', ' ') || 'One Time'}</strong>
                        </div>
                        <div className="flex justify-between py-1 border-b border-gray-50">
                          <span className="text-gray-500">Price</span>
                          <strong className="text-green-700 font-extrabold">
                            KES {selectedSubscription.costProjectionSnapshot?.totals?.finalTotal
                              ? Math.round(selectedSubscription.costProjectionSnapshot.totals.finalTotal).toLocaleString()
                              : (selectedSubscription.customPrice || selectedSubscription.plan?.price || 0).toLocaleString()}
                          </strong>
                        </div>
                        <div className="flex justify-between py-1 border-b border-gray-50">
                          <span className="text-gray-500">Auto Renewal</span>
                          <strong>{selectedSubscription.autoRenew ? 'Active (Automatic)' : 'Off (Manual)'}</strong>
                        </div>
                        <div className="flex justify-between py-1">
                          <span className="text-gray-500">Status</span>
                          <span className={`px-2 py-0.5 text-xs font-bold rounded-full border ${getStatusColor(selectedSubscription.status)}`}>
                            {selectedSubscription.status}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="border border-gray-200 rounded-xl p-4 bg-white">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-3">Timeline</h4>
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between py-1 border-b border-gray-50">
                          <span className="text-gray-500">Created</span>
                          <strong>{new Date(selectedSubscription.createdAt).toLocaleDateString()}</strong>
                        </div>
                        <div className="flex justify-between py-1 border-b border-gray-50">
                          <span className="text-gray-500">Start Date</span>
                          <strong>{new Date(selectedSubscription.startDate).toLocaleDateString()}</strong>
                        </div>
                        <div className="flex justify-between py-1 border-b border-gray-50">
                          <span className="text-gray-500">Expiry Date</span>
                          <strong className="text-blue-700">{new Date(selectedSubscription.expiryDate).toLocaleDateString()}</strong>
                        </div>
                        {selectedSubscription.renewalDate && (
                          <div className="flex justify-between py-1 border-b border-gray-50">
                            <span className="text-gray-500">Renewal Date</span>
                            <strong>{new Date(selectedSubscription.renewalDate).toLocaleDateString()}</strong>
                          </div>
                        )}
                        {selectedSubscription.activatedAt && (
                          <div className="flex justify-between py-1 border-b border-gray-50">
                            <span className="text-gray-500">Activated At</span>
                            <strong>{new Date(selectedSubscription.activatedAt).toLocaleString()}</strong>
                          </div>
                        )}
                        {selectedSubscription.pausedAt && (
                          <div className="flex justify-between py-1 border-b border-gray-50 text-yellow-700">
                            <span>Paused At</span>
                            <strong>{new Date(selectedSubscription.pausedAt).toLocaleString()}</strong>
                          </div>
                        )}
                        {selectedSubscription.cancelledAt && (
                          <div className="flex justify-between py-1 border-b border-gray-50 text-red-600">
                            <span>Cancelled At</span>
                            <strong>{new Date(selectedSubscription.cancelledAt).toLocaleString()}</strong>
                          </div>
                        )}
                        {selectedSubscription.cancellationReason && (
                          <div className="py-1 text-xs text-red-500">
                            <span className="font-semibold">Reason:</span> {selectedSubscription.cancellationReason}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Delivery Address — shown for meal plans */}
                  {selectedSubscription.plan?.type === 'meal' && (
                    <div className="border border-orange-200 rounded-xl p-4 bg-orange-50">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-orange-700 mb-3">📍 Delivery Address</h4>
                      {loadingScheduleDetails ? (
                        <div className="flex items-center gap-2 text-xs text-gray-500">
                          <LoadingSpinner size="sm" /> Loading delivery info...
                        </div>
                      ) : (() => {
                        // Find the next scheduled occurrence to get the most current address
                        const today = new Date().toISOString().split('T')[0];
                        const nextOccurrence = subscriptionOccurrences
                          .filter(o => o.status === 'scheduled' && o.date >= today)
                          .sort((a, b) => a.date.localeCompare(b.date))[0];

                        // Collect all unique addresses from the schedule template
                        const schedules = Array.isArray(selectedSubscriptionSchedule)
                          ? selectedSubscriptionSchedule
                          : selectedSubscriptionSchedule ? [selectedSubscriptionSchedule] : [];

                        const uniqueScheduleAddresses = [...new Set(
                          schedules.map(s => s.deliveryAddress).filter(Boolean)
                        )];

                        const nextOccurrenceAddress = nextOccurrence?.deliveryAddress;
                        const guestAddress = selectedSubscription.guestDeliveryAddress;

                        // Check if next occurrence has a custom override different from its schedule
                        const nextSchedule = nextOccurrence
                          ? schedules.find(s => s.id === nextOccurrence.mealScheduleId)
                          : null;
                        const hasCustomOverride = nextOccurrenceAddress &&
                          nextSchedule?.deliveryAddress &&
                          nextOccurrenceAddress !== nextSchedule.deliveryAddress;

                        return (
                          <div className="space-y-3">
                            {/* Next delivery address */}
                            {nextOccurrence ? (
                              <div className="bg-white rounded-lg p-3 border border-orange-100">
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <span className="text-[10px] font-bold uppercase text-orange-600 tracking-wider block mb-1">
                                      Next Delivery — {new Date(nextOccurrence.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
                                      {nextOccurrence.preferredTime && ` at ${nextOccurrence.preferredTime}`}
                                    </span>
                                    <p className="text-sm font-semibold text-gray-800">
                                      {nextOccurrenceAddress || nextSchedule?.deliveryAddress || guestAddress || 'No address set'}
                                    </p>
                                    {nextOccurrence.pickupStationId && (
                                      <p className="text-xs text-purple-600 mt-0.5">
                                        📦 Pickup Station #{nextOccurrence.pickupStationId}
                                      </p>
                                    )}
                                  </div>
                                  {hasCustomOverride && (
                                    <span className="shrink-0 px-2 py-0.5 bg-yellow-100 text-yellow-800 text-[10px] font-bold rounded-full">
                                      CUSTOM OVERRIDE
                                    </span>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <p className="text-xs text-gray-500">No upcoming scheduled deliveries.</p>
                            )}

                            {/* Schedule template addresses */}
                            {uniqueScheduleAddresses.length > 0 && (
                              <div>
                                <p className="text-[10px] font-bold uppercase text-gray-400 tracking-wider mb-2">Default Schedule Addresses</p>
                                <div className="space-y-1.5">
                                  {schedules
                                    .filter(s => s.deliveryAddress)
                                    .map((s, i) => (
                                      <div key={i} className="flex items-start gap-2 text-xs bg-white rounded-lg p-2 border border-gray-100">
                                        <span className="shrink-0 text-gray-400 capitalize font-semibold w-20">{s.dayOfWeek}</span>
                                        <span className="text-gray-700">{s.deliveryAddress}</span>
                                        {s.pickupStationId && (
                                          <span className="shrink-0 text-purple-500 text-[10px]">📦 Station #{s.pickupStationId}</span>
                                        )}
                                      </div>
                                    ))
                                  }
                                </div>
                              </div>
                            )}

                            {/* Guest fallback */}
                            {guestAddress && uniqueScheduleAddresses.length === 0 && !nextOccurrenceAddress && (
                              <div className="bg-white rounded-lg p-3 border border-gray-100">
                                <span className="text-[10px] font-bold uppercase text-gray-400 tracking-wider block mb-1">Guest Checkout Address</span>
                                <p className="text-sm text-gray-800">{guestAddress}</p>
                              </div>
                            )}

                            {!nextOccurrence && uniqueScheduleAddresses.length === 0 && !guestAddress && (
                              <p className="text-xs text-gray-500 italic">No delivery address on record.</p>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: ACTIVE BENEFITS & USAGE (Gap #16) */}
              {activeModalTab === 'benefits' && (
                <div className="space-y-4">
                  <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-xs text-blue-900">
                    ℹ️ Real-time benefit limits and consumption counters tracked for this subscription period.
                  </div>
                  {loadingBenefits ? (
                    <div className="flex justify-center py-8">
                      <LoadingSpinner size="sm" />
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {selectedSubscriptionBenefits && selectedSubscriptionBenefits.length > 0 ? (
                        selectedSubscriptionBenefits.map((b, i) => (
                          <div key={i} className="border border-gray-200 rounded-xl p-4 bg-white shadow-sm">
                            <div className="flex justify-between items-start">
                              <strong className="text-gray-900 text-sm">{b.featureName || b.featureCode}</strong>
                              <span className="px-2 py-0.5 bg-green-100 text-green-800 text-[10px] font-bold rounded">
                                ACTIVE
                              </span>
                            </div>
                            <p className="text-xs text-gray-500 mt-1">{b.description || b.customerDescription || 'Benefit enabled'}</p>
                            <div className="mt-3 pt-3 border-t border-gray-100 text-xs flex justify-between text-gray-700">
                              <span>Type: <strong className="capitalize">{b.limitType || 'Allowance'}</strong></span>
                              <span>
                                Used: <strong>{b.used ?? 0}</strong> /{' '}
                                <strong>{b.limit === -1 || b.limit === null ? (b.value?.limit ?? 'Unlimited') : b.limit}</strong>
                                {b.remaining !== null && b.remaining !== undefined && b.remaining !== Infinity && (
                                  <span className="text-emerald-700 ml-1">({b.remaining} left)</span>
                                )}
                              </span>
                            </div>
                          </div>
                        ))
                      ) : selectedSubscription.plan?.templateSchedule ? (
                        // Meal plan fallback — show meal schedule summary
                        <div className="col-span-full border border-green-200 rounded-xl p-4 bg-green-50">
                          <div className="flex justify-between items-start mb-2">
                            <strong className="text-gray-900 text-sm">🍽️ Meal Delivery Plan</strong>
                            <span className="px-2 py-0.5 bg-green-100 text-green-800 text-[10px] font-bold rounded">ACTIVE</span>
                          </div>
                          <p className="text-xs text-gray-600 mb-3">This is a meal subscription plan. Benefits are tracked via meal occurrences and delivery schedules.</p>
                          <div className="grid grid-cols-2 gap-3 text-xs">
                            <div className="bg-white rounded-lg p-2 border border-green-100">
                              <span className="text-gray-500 block">Plan Type</span>
                              <strong className="capitalize">{selectedSubscription.plan?.type || 'meal'}</strong>
                            </div>
                            <div className="bg-white rounded-lg p-2 border border-green-100">
                              <span className="text-gray-500 block">Billing</span>
                              <strong className="capitalize">{selectedSubscription.plan?.billingCycle || 'one_time'}</strong>
                            </div>
                            <div className="bg-white rounded-lg p-2 border border-green-100">
                              <span className="text-gray-500 block">Deliveries Scheduled</span>
                              <strong>{subscriptionOccurrences.length}</strong>
                            </div>
                            <div className="bg-white rounded-lg p-2 border border-green-100">
                              <span className="text-gray-500 block">Status</span>
                              <strong className="text-green-700">{selectedSubscription.status}</strong>
                            </div>
                          </div>
                          <p className="text-xs text-blue-700 mt-3">💡 Switch to the <strong>Meal Delivery Schedule</strong> tab to see detailed delivery records.</p>
                        </div>
                      ) : (
                        <div className="col-span-full py-8 text-center text-gray-500 text-sm">
                          No benefit records attached to this plan.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: INVOICES & PAYMENT HISTORY (Gap #10) */}
              {activeModalTab === 'invoices' && (
                <div className="space-y-4">
                  <div className="border border-gray-200 rounded-xl overflow-hidden">
                    <table className="min-w-full divide-y divide-gray-200 text-sm">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Reference</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Amount</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Method</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Status</th>
                          <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Date</th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-100">
                        {loadingInvoices ? (
                          <tr>
                            <td colSpan="5" className="px-4 py-8 text-center">
                              <LoadingSpinner size="sm" />
                            </td>
                          </tr>
                        ) : subscriptionInvoices && subscriptionInvoices.length > 0 ? (
                          subscriptionInvoices.map((inv) => (
                            <tr key={inv.id}>
                              <td className="px-4 py-3 font-mono text-xs">{inv.paymentReference || `INV-${inv.id}`}</td>
                              <td className="px-4 py-3 font-bold text-gray-900">KES {Number(inv.amount || 0).toLocaleString()}</td>
                              <td className="px-4 py-3 uppercase text-xs">{inv.paymentMethod || 'Manual'}</td>
                              <td className="px-4 py-3">
                                <span className={`px-2 py-0.5 text-xs font-bold rounded-full ${inv.status === 'paid' ? 'bg-green-100 text-green-800' : inv.status === 'pending' ? 'bg-yellow-100 text-yellow-800' : 'bg-red-100 text-red-800'}`}>
                                  {inv.status}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-xs text-gray-500">
                                {inv.paidAt ? new Date(inv.paidAt).toLocaleString() : new Date(inv.dueDate || inv.createdAt).toLocaleDateString()}
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan="5" className="px-4 py-8 text-center text-gray-500 text-xs">
                              No invoice entries recorded yet for this subscriber.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* TAB 4: MEAL OCCURRENCE MANAGEMENT (Gap #8) */}
              {activeModalTab === 'occurrences' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-gray-800">Scheduled Meal Deliveries</h4>
                      <p className="text-[11px] text-gray-500">Live kitchen fulfillment orders generated per day</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {loadingOccurrences && <LoadingSpinner size="sm" />}
                      <button
                        onClick={handleTriggerOccurrenceGeneration}
                        disabled={loadingOccurrences}
                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-xs transition-colors shadow-xs flex items-center gap-1.5 disabled:opacity-50"
                        title="Generate fulfillment orders for today & tomorrow"
                      >
                        <span>⚡</span> Generate Delivery Orders
                      </button>
                    </div>
                  </div>

                  <div className="border border-gray-200 rounded-xl overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200 text-xs">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-4 py-3 text-left font-semibold text-gray-600">Order #</th>
                          <th className="px-4 py-3 text-left font-semibold text-gray-600">Date</th>
                          <th className="px-4 py-3 text-left font-semibold text-gray-600">Meal Details</th>
                          <th className="px-4 py-3 text-left font-semibold text-gray-600">Status</th>
                          <th className="px-4 py-3 text-left font-semibold text-gray-600">Routing / Address</th>
                          <th className="px-4 py-3 text-right font-semibold text-gray-600">Admin Actions</th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-100">
                        {subscriptionOccurrences.map((occ) => {
                          const orderNum = occ.order?.orderNumber || (occ.orderId ? `ORD-${occ.orderId}` : null);
                          return (
                            <tr key={occ.id} className="hover:bg-gray-50/50">
                              <td className="px-4 py-3 whitespace-nowrap">
                                {occ.order?.orderNumber ? (
                                  <a
                                    href={`/dashboard/orders?search=${encodeURIComponent(occ.order.orderNumber)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 font-mono font-bold text-blue-700 hover:text-blue-900 hover:underline bg-blue-50 px-2 py-0.5 rounded border border-blue-200"
                                    title="View in Dashboard Orders"
                                  >
                                    <span>📦</span> {occ.order.orderNumber}
                                  </a>
                                ) : occ.orderId ? (
                                  <span className="font-mono text-gray-600 bg-gray-100 px-2 py-0.5 rounded text-[11px] font-semibold">
                                    #ORD-{occ.orderId}
                                  </span>
                                ) : (
                                  <span className="text-gray-400 italic text-[11px]">Unassigned</span>
                                )}
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap font-medium text-gray-900">
                                {occ.date ? new Date(occ.date + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : 'N/A'}
                              </td>
                              <td className="px-4 py-3">
                                <div className="font-semibold">{occ.schedule?.preferredFastFoodItem?.name || 'Selected Dish'}</div>
                                <div className="text-gray-500 capitalize">{occ.schedule?.mealTimeType} • {occ.schedule?.preferredTime}</div>
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap">
                                <span className={`px-2 py-0.5 font-bold rounded-full text-[10px] ${getOccurrenceStatusColor(occ.status)}`}>
                                  {occ.status}
                                </span>
                              </td>
                              <td className="px-4 py-3 max-w-xs truncate text-gray-600">
                                {occ.deliveryAddress || (occ.pickupStationId ? 'Pickup Station' : 'Standard Address')}
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap text-right space-x-1.5">
                                {occ.status !== 'delivered' && (
                                  <button
                                    onClick={() => handleUpdateOccurrenceStatus(occ.id, 'delivered')}
                                    disabled={processingOccurrenceId === occ.id}
                                    className="px-2 py-1 bg-green-50 text-green-700 hover:bg-green-100 font-bold rounded border border-green-200"
                                  >
                                    ✓ Deliver
                                  </button>
                                )}
                                {occ.status !== 'skipped' && (
                                  <button
                                    onClick={() => handleUpdateOccurrenceStatus(occ.id, 'skipped')}
                                    disabled={processingOccurrenceId === occ.id}
                                    className="px-2 py-1 bg-yellow-50 text-yellow-700 hover:bg-yellow-100 font-bold rounded border border-yellow-200"
                                  >
                                    Skip
                                  </button>
                                )}
                                <button
                                  onClick={() => setRescheduleModal({ isOpen: true, occurrence: occ, newDate: occ.date })}
                                  className="px-2 py-1 bg-blue-50 text-blue-700 hover:bg-blue-100 font-bold rounded border border-blue-200"
                                >
                                  Reschedule
                                </button>
                                <button
                                  onClick={() => setAddressModal({ isOpen: true, occurrence: occ, newAddress: occ.deliveryAddress || '' })}
                                  className="px-2 py-1 bg-gray-50 text-gray-700 hover:bg-gray-100 font-bold rounded border border-gray-200"
                                >
                                  Edit Addr
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                        {subscriptionOccurrences.length === 0 && (
                          <tr>
                            <td colSpan="6" className="px-4 py-8 text-center text-gray-500">
                              No meal delivery records generated yet.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* TAB 5: STATUS OVERRIDE & MIGRATION (Gaps #9, #11) */}
              {activeModalTab === 'override' && (
                <div className="space-y-6">
                  {/* Manual Status Override Form */}
                  <div className="p-4 bg-gray-50 border border-gray-200 rounded-xl space-y-4">
                    <h4 className="text-sm font-bold text-gray-900">Manual Status & Expiry Override</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">Set Subscription Status</label>
                        <select
                          value={overrideStatus}
                          onChange={(e) => setOverrideStatus(e.target.value)}
                          className="w-full p-2 border border-gray-300 rounded-lg text-sm bg-white"
                        >
                          <option value="Active">Active</option>
                          <option value="Paused">Paused</option>
                          <option value="Grace">Grace</option>
                          <option value="Past Due">Past Due</option>
                          <option value="Expired">Expired</option>
                          <option value="Cancelled">Cancelled</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">Extend Validity (Days)</label>
                        <input
                          type="number"
                          min="0"
                          value={extendDays}
                          onChange={(e) => setExtendDays(parseInt(e.target.value, 10) || 0)}
                          placeholder="e.g. 7 or 30 days"
                          className="w-full p-2 border border-gray-300 rounded-lg text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">Reason for Override (Audit Log)</label>
                      <input
                        type="text"
                        value={overrideReason}
                        onChange={(e) => setOverrideReason(e.target.value)}
                        placeholder="e.g. Customer payment dispute resolved / manual extension"
                        className="w-full p-2 border border-gray-300 rounded-lg text-sm"
                      />
                    </div>

                    <button
                      onClick={handleSaveStatusOverride}
                      disabled={isUpdatingStatus}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-lg shadow-sm disabled:opacity-50"
                    >
                      {isUpdatingStatus ? 'Updating...' : 'Save Status & Expiry Override'}
                    </button>
                  </div>

                  {/* Plan Migration Form */}
                  <div className="p-4 bg-purple-50 border border-purple-200 rounded-xl space-y-4">
                    <h4 className="text-sm font-bold text-purple-900">Migrate Subscriber to Another Plan</h4>
                    <p className="text-xs text-purple-700">
                      Instantly upgrades or migrates this subscriber to any published plan without re-registering.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">Target Plan</label>
                        <select
                          value={migrationModal.targetPlanId}
                          onChange={(e) => setMigrationModal(m => ({ ...m, targetPlanId: e.target.value }))}
                          className="w-full p-2 border border-gray-300 rounded-lg text-sm bg-white"
                        >
                          <option value="">Select Target Plan...</option>
                          {plans.map(p => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.type} - KES {p.price})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">Migration Reason</label>
                        <input
                          type="text"
                          value={migrationModal.reason}
                          onChange={(e) => setMigrationModal(m => ({ ...m, reason: e.target.value }))}
                          placeholder="e.g. Customer upgraded via support"
                          className="w-full p-2 border border-gray-300 rounded-lg text-sm"
                        />
                      </div>
                    </div>

                    <button
                      onClick={handleExecuteMigration}
                      disabled={isMigrating || !migrationModal.targetPlanId}
                      className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-lg shadow-sm disabled:opacity-50"
                    >
                      {isMigrating ? 'Migrating...' : 'Confirm Plan Migration'}
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 6: MESSAGES / TIMELINE */}
              {activeModalTab === 'messages' && (
                <div className="space-y-4">
                  <h4 className="text-sm font-bold text-gray-900">Customer Messages & Admin Replies</h4>

                  {/* Messages timeline */}
                  {loadingEvents ? (
                    <div className="flex items-center justify-center py-8"><LoadingSpinner size="sm" /></div>
                  ) : subscriptionEvents.filter(e => ['AppealSubmitted', 'AdminMessage'].includes(e.eventType)).length === 0 ? (
                    <div className="text-center py-10 text-gray-400 text-sm">
                      <div className="text-3xl mb-2">💬</div>
                      <p>No messages yet on this subscription.</p>
                    </div>
                  ) : (
                    <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                      {subscriptionEvents
                        .filter(e => ['AppealSubmitted', 'AdminMessage'].includes(e.eventType))
                        .map((evt) => {
                          const isAdmin = evt.eventType === 'AdminMessage';
                          const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:4500/api').replace('/api', '');
                          const attachmentUrl = evt.metadata?.attachmentUrl
                            ? (evt.metadata.attachmentUrl.startsWith('http') ? evt.metadata.attachmentUrl : `${API_BASE}${evt.metadata.attachmentUrl}`)
                            : null;
                          const isImage = evt.metadata?.attachmentType === 'image' || (attachmentUrl && /\.(jpg|jpeg|png|gif|webp)$/i.test(attachmentUrl));
                          return (
                            <div key={evt.id} className={`flex ${isAdmin ? 'justify-end' : 'justify-start'}`}>
                              <div className={`max-w-[80%] rounded-2xl px-4 py-3 shadow-sm ${isAdmin ? 'bg-blue-600 text-white rounded-br-sm' : 'bg-gray-100 text-gray-900 rounded-bl-sm'}`}>
                                <div className={`text-[10px] font-semibold mb-1 ${isAdmin ? 'text-blue-200' : 'text-gray-500'}`}>
                                  {isAdmin ? (evt.metadata?.adminName || 'Admin') : (evt.user?.name || 'Customer')}
                                  {' · '}
                                  {new Date(evt.createdAt).toLocaleString('en-KE', { dateStyle: 'short', timeStyle: 'short' })}
                                </div>
                                {evt.reason && <p className="text-sm">{evt.reason}</p>}
                                {attachmentUrl && (
                                  <div className="mt-2">
                                    {isImage ? (
                                      <a href={attachmentUrl} target="_blank" rel="noopener noreferrer">
                                        <img src={attachmentUrl} alt="attachment" className="max-w-full max-h-40 rounded-lg border border-white/20 cursor-pointer" />
                                      </a>
                                    ) : (
                                      <a href={attachmentUrl} target="_blank" rel="noopener noreferrer"
                                        className={`flex items-center gap-1.5 text-xs underline ${isAdmin ? 'text-blue-100' : 'text-blue-600'}`}>
                                        📎 View Attachment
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

                  {/* Admin reply form */}
                  <div className="border-t pt-4 space-y-2">
                    <label className="block text-xs font-semibold text-gray-700">Send Reply to Customer</label>
                    <textarea
                      value={adminReplyText}
                      onChange={e => setAdminReplyText(e.target.value)}
                      placeholder="Type your reply here..."
                      rows={3}
                      className="w-full p-2.5 border border-gray-300 rounded-lg text-sm resize-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    />
                    {/* File attachment for admin reply */}
                    <div className="flex items-center gap-3">
                      <label className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs rounded-lg cursor-pointer border border-gray-300 transition-colors">
                        📎 Attach Photo/Doc
                        <input
                          type="file"
                          accept="image/*,application/pdf,.doc,.docx"
                          className="hidden"
                          onChange={e => {
                            const f = e.target.files?.[0];
                            if (f) {
                              setAdminReplyFile(f);
                              if (f.type.startsWith('image/')) {
                                const reader = new FileReader();
                                reader.onload = ev => setAdminReplyFilePreview(ev.target.result);
                                reader.readAsDataURL(f);
                              } else {
                                setAdminReplyFilePreview(null);
                              }
                            }
                          }}
                        />
                      </label>
                      {adminReplyFile && (
                        <span className="text-xs text-gray-500 flex items-center gap-1">
                          {adminReplyFilePreview
                            ? <img src={adminReplyFilePreview} alt="" className="h-6 w-6 rounded object-cover border" />
                            : <span>📄</span>
                          }
                          {adminReplyFile.name}
                          <button onClick={() => { setAdminReplyFile(null); setAdminReplyFilePreview(null); }} className="ml-1 text-red-400 hover:text-red-600">✕</button>
                        </span>
                      )}
                    </div>
                    <button
                      onClick={() => handleAdminSendMessage(selectedSubscription.id)}
                      disabled={adminReplyLoading || (!adminReplyText.trim() && !adminReplyFile)}
                      className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-lg shadow-sm disabled:opacity-50 transition-colors"
                    >
                      {adminReplyLoading ? 'Sending...' : '📤 Send Reply'}
                    </button>
                  </div>
                </div>
              )}

            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex justify-between items-center">
              {selectedSubscription.status === 'Active' && (
                <button
                  onClick={() => handleCancelClick(selectedSubscription.id)}
                  className="px-4 py-2 bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 rounded-xl font-bold text-xs transition-colors"
                >
                  Cancel Subscription...
                </button>
              )}
              <div className="ml-auto">
                <button
                  onClick={handleCloseSubscriptionDetails}
                  className="px-5 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 rounded-xl font-semibold text-xs transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── RESCHEDULE OCCURRENCE MODAL (Gap #8) ── */}
      {rescheduleModal.isOpen && rescheduleModal.occurrence && (
        <div className="fixed inset-0 z-[220] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-xl">
            <h4 className="font-bold text-gray-900 text-sm">Reschedule Meal Occurrence</h4>
            <p className="text-xs text-gray-500">Pick a new delivery date for this specific meal occurrence.</p>
            <input
              type="date"
              value={rescheduleModal.newDate}
              onChange={(e) => setRescheduleModal(r => ({ ...r, newDate: e.target.value }))}
              className="w-full p-2 border border-gray-300 rounded-lg text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setRescheduleModal({ isOpen: false, occurrence: null, newDate: '' })}
                className="px-3 py-1.5 text-xs text-gray-600 font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={handleRescheduleOccurrenceSubmit}
                className="px-4 py-1.5 bg-blue-600 text-white font-bold text-xs rounded-lg shadow-sm"
              >
                Save Date
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── ADDRESS OCCURRENCE MODAL (Gap #8) ── */}
      {addressModal.isOpen && addressModal.occurrence && (
        <div className="fixed inset-0 z-[220] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-xl">
            <h4 className="font-bold text-gray-900 text-sm">Update Delivery Routing</h4>
            <p className="text-xs text-gray-500">Update destination delivery address for this occurrence.</p>
            <input
              type="text"
              value={addressModal.newAddress}
              onChange={(e) => setAddressModal(a => ({ ...a, newAddress: e.target.value }))}
              placeholder="e.g. Hall 4, Room 12 or Street Address"
              className="w-full p-2 border border-gray-300 rounded-lg text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setAddressModal({ isOpen: false, occurrence: null, newAddress: '' })}
                className="px-3 py-1.5 text-xs text-gray-600 font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={handleUpdateOccurrenceAddressSubmit}
                className="px-4 py-1.5 bg-blue-600 text-white font-bold text-xs rounded-lg shadow-sm"
              >
                Save Routing
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── BULK ACTION CONFIRMATION MODAL (Gap #12) ── */}
      {bulkActionModal.isOpen && (
        <div className="fixed inset-0 z-[220] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-lg font-bold text-gray-900 capitalize">
              Confirm Bulk {bulkActionModal.action}
            </h3>
            <p className="text-sm text-gray-600">
              You are about to <strong>{bulkActionModal.action}</strong> {selectedSubIds.size} subscription(s).
            </p>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Reason for Bulk Action</label>
              <input
                type="text"
                value={bulkActionModal.reason}
                onChange={(e) => setBulkActionModal(b => ({ ...b, reason: e.target.value }))}
                placeholder="e.g. End of semester batch update"
                className="w-full p-2 border border-gray-300 rounded-lg text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-3">
              <button
                onClick={() => setBulkActionModal({ isOpen: false, action: '', reason: '' })}
                className="px-4 py-2 text-xs font-semibold text-gray-600"
              >
                Cancel
              </button>
              <button
                onClick={handleExecuteBulkAction}
                disabled={isProcessingBulk}
                className={`px-4 py-2 text-white font-bold text-xs rounded-lg shadow-sm ${bulkActionModal.action === 'cancel' ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'}`}
              >
                {isProcessingBulk ? 'Processing...' : `Confirm Bulk ${bulkActionModal.action}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── DELETE CONFIRMATION MODAL ── */}
      {showDeleteConfirm && deleteCheckInfo && deletingItem && (
        <div className="fixed inset-0 z-[200] overflow-y-auto bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-lg font-bold text-gray-900">
              {deleteCheckInfo.canDelete ? 'Confirm Deletion' : 'Cannot Delete'}
            </h3>
            <p className="text-sm text-gray-600">{deleteCheckInfo.reason}</p>
            <div className="flex justify-end gap-3 pt-4 border-t">
              <button onClick={cancelDelete} className="px-4 py-2 text-sm text-gray-600 font-semibold">
                Cancel
              </button>
              {deleteCheckInfo.canDelete && (
                <button onClick={confirmDelete} className="px-4 py-2 bg-red-600 text-white font-bold text-sm rounded-lg shadow-sm">
                  Confirm Delete
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── MODALS: Plan Editor & Package Editor ── */}
      {showPlanModal && (
        <AdminPlanEditorModal
          plan={editingPlan}
          initialPackages={packages}
          onClose={() => { setShowPlanModal(false); setEditingPlan(null); }}
          onSave={() => { setShowPlanModal(false); setEditingPlan(null); fetchData(); }}
        />
      )}

      {showPackageModal && (
        <AdminBenefitPackageModal
          pkg={editingPackage}
          onClose={() => { setShowPackageModal(false); setEditingPackage(null); }}
          onSave={() => { setShowPackageModal(false); setEditingPackage(null); fetchData(); }}
        />
      )}

      {/* ── CANCEL SUBSCRIPTION DIALOG ── */}
      <CustomDialog
        isOpen={showCancelModal}
        onClose={() => { setShowCancelModal(false); setCancelSubscriptionId(null); }}
        title="Cancel Subscription"
        confirmText="Confirm Cancellation"
        confirmButtonClass="bg-red-600 hover:bg-red-700 text-white"
        onConfirm={handleConfirmCancel}
      >
        <div className="space-y-4 text-left">
          <p className="text-sm text-gray-600">
            Are you sure you want to cancel this subscription? The user will lose access to all subscription benefits.
          </p>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Cancellation Reason <span className="text-red-500">*</span>
            </label>
            <select
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
            >
              <option value="" disabled>Select a reason</option>
              <option value="Customer Requested">Customer Requested</option>
              <option value="Payment Failed / Fraud">Payment Failed / Fraud</option>
              <option value="Logistical / Delivery Area Issue">Logistical / Delivery Area Issue</option>
              <option value="Violation of Terms">Violation of Terms</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <label className="flex items-start gap-3 p-3 border border-gray-200 rounded-lg hover:bg-gray-50 cursor-pointer">
            <input
              type="checkbox"
              checked={issueRefund}
              onChange={(e) => setIssueRefund(e.target.checked)}
              className="mt-1 h-4 w-4 text-red-600 rounded"
            />
            <div className="text-xs">
              <span className="font-bold text-gray-900 block">Issue Prorated Refund to Wallet</span>
              <span className="text-gray-500">Calculates value of remaining unfulfilled meals and credits wallet.</span>
            </div>
          </label>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Confirm Admin Password <span className="text-red-500">*</span>
            </label>
            <input
              type="password"
              placeholder="Enter your password"
              value={cancelPassword}
              onChange={(e) => setCancelPassword(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
            />
          </div>
        </div>
      </CustomDialog>
    </div>
  );
}
