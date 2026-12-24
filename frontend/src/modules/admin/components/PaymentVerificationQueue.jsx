import React, { useState, useEffect } from 'react';
import api from '@/shared/services/api';
import { toast } from 'react-toastify';
import LoadingSpinner from '@/shared/components/LoadingSpinner';

// Get API base URL for image display
const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:6000/api';
const SERVER_BASE = API_BASE.replace('/api', '');

export default function PaymentVerificationQueue() {
  const [allPayments, setAllPayments] = useState([]);
  const [activeTab, setActiveTab] = useState('pending'); // 'pending' | 'rejected' | 'approved'
  const [loading, setLoading] = useState(true);
  const [processingIds, setProcessingIds] = useState(new Set());
  const [reviewedPayments, setReviewedPayments] = useState(new Set());
  const [viewedProofs, setViewedProofs] = useState(new Set());
  const [rejectModal, setRejectModal] = useState({ isOpen: false, orderId: null, subscriptionId: null, reason: '' });
  const [messagesModal, setMessagesModal] = useState({
    isOpen: false,
    payment: null,
    events: [],
    loading: false,
    replyText: '',
    replyFile: null,
    replyFilePreview: null,
    sending: false
  });

  const handleViewProof = (payment) => {
    setViewedProofs(prev => new Set(prev).add(payment.orderId));
    const url = getImageUrl(payment.paymentProofUrl);
    if (url) {
      window.open(url, '_blank');
    } else {
      toast.info('No receipt image available for this payment.');
    }
  };

  // Helper function to get the full image URL
  const getImageUrl = (paymentProofUrl) => {
    if (!paymentProofUrl || paymentProofUrl === 'pending_stk_push') {
      return null;
    }
    
    let finalUrl;
    if (paymentProofUrl.startsWith('http')) {
      finalUrl = paymentProofUrl;
    } else {
      // Ensure there's a leading slash if missing
      const path = paymentProofUrl.startsWith('/') ? paymentProofUrl : `/${paymentProofUrl}`;
      // Use the backend server URL directly
      finalUrl = `${SERVER_BASE}${path}`;
    }
    
    return finalUrl;
  };

  // Test image accessibility
  const testImageAccess = async (imageUrl, orderId) => {
    try {
      const response = await fetch(imageUrl, { method: 'HEAD' });
      return response.ok;
    } catch (error) {
      return false;
    }
  };

  useEffect(() => {
    fetchPayments();
    // Poll for new payments every 30 seconds
    const interval = setInterval(fetchPayments, 30000);
    return () => clearInterval(interval);
  }, []);

  const fetchPayments = async () => {
    try {
      const response = await api.get('/admin/payments/pending-verification?status=all');
      setAllPayments(response.data || []);
    } catch (err) {
      console.error('❌ Failed to fetch payment verifications:', err);
      toast.error('Failed to load payment verifications');
    } finally {
      setLoading(false);
    }
  };

  // Filter lists based on verification status
  const pendingPayments = allPayments.filter(p => !p.paymentVerificationStatus || p.paymentVerificationStatus === 'pending');
  const rejectedPayments = allPayments.filter(p => p.paymentVerificationStatus === 'rejected');
  const approvedPayments = allPayments.filter(p => p.paymentVerificationStatus === 'approved');

  const displayedPayments = activeTab === 'pending'
    ? pendingPayments
    : activeTab === 'rejected'
    ? rejectedPayments
    : approvedPayments;

  const hasValidReceipt = (payment) => Boolean(
    payment?.paymentProofUrl &&
    payment.paymentProofUrl !== 'pending_stk_push' &&
    !String(payment?.orderId || '').startsWith('sub-')
  );

  const canApprovePayment = (payment) => Boolean(
    hasValidReceipt(payment) &&
    viewedProofs.has(payment.orderId) &&
    reviewedPayments.has(payment.orderId)
  );

  const handleApprovePayment = async (payment) => {
    const { orderId, subscriptionId } = payment;
    if (!hasValidReceipt(payment)) {
      toast.error('Cannot approve: no payment receipt has been submitted yet.');
      return;
    }
    if (activeTab === 'pending') {
      if (!viewedProofs.has(orderId)) {
        toast.warning('⚠️ Please open and inspect the payment receipt first before approving.');
        return;
      }
      if (!reviewedPayments.has(orderId)) {
        toast.warning('⚠️ Please check the review confirmation box before approving.');
        return;
      }
    }

    setProcessingIds(prev => new Set(prev).add(orderId));
    
    try {
      await api.post(`/admin/payments/approve`, {
        orderId,
        subscriptionId
      });
      
      toast.success('✅ Payment approved! Subscription activated and user notified.');
      fetchPayments();
    } catch (err) {
      console.error('Failed to approve payment:', err);
      toast.error(err.response?.data?.error || 'Failed to approve payment. Please try again.');
    } finally {
      setProcessingIds(prev => {
        const newSet = new Set(prev);
        newSet.delete(orderId);
        return newSet;
      });
    }
  };

  const handleOpenMessagesModal = async (payment) => {
    setMessagesModal({
      isOpen: true,
      payment,
      events: payment.customerMessages || [],
      loading: true,
      replyText: '',
      replyFile: null,
      replyFilePreview: null,
      sending: false
    });

    try {
      if (payment.subscriptionId) {
        const res = await api.get(`/subscriptions/admin/${payment.subscriptionId}/events`);
        setMessagesModal(prev => ({
          ...prev,
          events: (res.data || []).filter(e => ['AppealSubmitted', 'AdminMessage', 'PaymentResubmitted'].includes(e.eventType)),
          loading: false
        }));
      } else {
        setMessagesModal(prev => ({ ...prev, loading: false }));
      }
    } catch (err) {
      console.warn('Failed to load events:', err);
      setMessagesModal(prev => ({ ...prev, loading: false }));
    }
  };

  const handleSendAdminReply = async () => {
    const { payment, replyText, replyFile } = messagesModal;
    if (!replyText.trim() && !replyFile) return;
    if (!payment?.subscriptionId) {
      toast.error('No linked subscription for this order.');
      return;
    }

    setMessagesModal(prev => ({ ...prev, sending: true }));
    try {
      let attachmentUrl = null;
      let attachmentType = null;
      if (replyFile) {
        const formData = new FormData();
        formData.append('file', replyFile);
        const uploadRes = await api.post('/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
        attachmentUrl = uploadRes.data?.url || uploadRes.data?.path || null;
        attachmentType = replyFile.type?.startsWith('image/') ? 'image' : 'document';
      }

      await api.post(`/subscriptions/admin/${payment.subscriptionId}/message`, {
        message: replyText.trim() || '(See attachment)',
        attachmentUrl,
        attachmentType
      });

      const res = await api.get(`/subscriptions/admin/${payment.subscriptionId}/events`);
      setMessagesModal(prev => ({
        ...prev,
        events: (res.data || []).filter(e => ['AppealSubmitted', 'AdminMessage', 'PaymentResubmitted'].includes(e.eventType)),
        replyText: '',
        replyFile: null,
        replyFilePreview: null,
        sending: false
      }));
      toast.success('Reply sent to customer!');
      fetchPayments();
    } catch (err) {
      console.error('Failed to send reply:', err);
      toast.error('Failed to send reply.');
      setMessagesModal(prev => ({ ...prev, sending: false }));
    }
  };

  const handleRejectPayment = async (orderId, subscriptionId, reason) => {
    if (!reason || !reason.trim()) {
      toast.error('Please provide a rejection reason.');
      return;
    }

    setProcessingIds(prev => new Set(prev).add(orderId));
    
    try {
      await api.post(`/admin/payments/reject`, {
        orderId,
        subscriptionId,
        reason: reason.trim()
      });
      
      toast.success('❌ Payment rejected. Customer has been notified and can submit a correction.');
      fetchPayments();
    } catch (err) {
      console.error('Failed to reject payment:', err);
      toast.error(err.response?.data?.error || 'Failed to reject payment. Please try again.');
    } finally {
      setProcessingIds(prev => {
        const newSet = new Set(prev);
        newSet.delete(orderId);
        return newSet;
      });
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleString();
  };

  const formatAmount = (amount) => {
    return `KES ${Number(amount || 0).toLocaleString()}`;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  return (
    <div className="bg-white shadow rounded-2xl overflow-hidden border border-gray-100">
      {/* Header */}
      <div className="px-6 py-5 border-b border-gray-200 bg-white">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h3 className="text-xl font-bold text-gray-900 flex items-center gap-2.5">
              <span className="w-3 h-3 bg-amber-500 rounded-full animate-pulse"></span>
              Subscription Payment Verifications
            </h3>
            <p className="text-sm text-gray-500 mt-1">
              Review incoming prepay M-Pesa receipts, handle customer corrections, and track approvals
            </p>
          </div>
          <button
            onClick={() => fetchPayments()}
            className="self-start sm:self-auto text-xs bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5"
          >
            <span>🔄</span> Refresh
          </button>
        </div>

        {/* Tabs Bar */}
        <div className="flex items-center gap-2 mt-5 border-b border-gray-200 -mb-5 pb-0">
          <button
            onClick={() => setActiveTab('pending')}
            className={`pb-3 px-3 text-sm font-bold flex items-center gap-2 border-b-2 transition-all ${
              activeTab === 'pending'
                ? 'border-amber-600 text-amber-700'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            <span>⏳ Pending Review</span>
            <span className={`text-xs px-2 py-0.5 rounded-full font-extrabold ${
              pendingPayments.length > 0 ? 'bg-amber-100 text-amber-800' : 'bg-gray-100 text-gray-600'
            }`}>
              {pendingPayments.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('rejected')}
            className={`pb-3 px-3 text-sm font-bold flex items-center gap-2 border-b-2 transition-all ${
              activeTab === 'rejected'
                ? 'border-red-600 text-red-700'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            <span>❌ Rejected & Awaiting Correction</span>
            <span className={`text-xs px-2 py-0.5 rounded-full font-extrabold ${
              rejectedPayments.length > 0 ? 'bg-red-100 text-red-800' : 'bg-gray-100 text-gray-600'
            }`}>
              {rejectedPayments.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('approved')}
            className={`pb-3 px-3 text-sm font-bold flex items-center gap-2 border-b-2 transition-all ${
              activeTab === 'approved'
                ? 'border-green-600 text-green-700'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            <span>✅ Approved History</span>
            <span className={`text-xs px-2 py-0.5 rounded-full font-extrabold ${
              approvedPayments.length > 0 ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'
            }`}>
              {approvedPayments.length}
            </span>
          </button>
        </div>
      </div>

      {/* List */}
      <div className="divide-y divide-gray-100">
        {displayedPayments.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <div className="text-gray-300 text-4xl mb-3">
              {activeTab === 'pending' ? '🎉' : activeTab === 'rejected' ? '📂' : '📋'}
            </div>
            <h4 className="text-base font-bold text-gray-800 mb-1">
              {activeTab === 'pending'
                ? 'No pending payments to verify'
                : activeTab === 'rejected'
                ? 'No rejected payments recorded'
                : 'No approved payments yet'}
            </h4>
            <p className="text-xs text-gray-500 max-w-sm mx-auto">
              {activeTab === 'pending'
                ? 'All incoming subscription payments have been processed or approved.'
                : activeTab === 'rejected'
                ? 'Subscriptions rejected by admin will appear here until the customer resubmits corrected proof.'
                : 'Approved prepay subscriptions will be logged here for audit purposes.'}
            </p>
          </div>
        ) : (
          displayedPayments.map((payment) => (
            <div
              key={payment.orderId}
              className={`px-6 py-6 transition-colors ${
                payment.isResubmitted && activeTab === 'pending' ? 'bg-amber-50/40' : 'hover:bg-gray-50/50'
              }`}
            >
              <div className="flex flex-col gap-5">
                {/* Resubmission Banner if Customer Corrected */}
                {payment.isResubmitted && activeTab === 'pending' && (
                  <div className="bg-amber-100/80 border-2 border-amber-400 rounded-xl p-4 flex items-start gap-3 shadow-xs">
                    <span className="text-2xl mt-0.5">🔁</span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="bg-amber-600 text-white text-[11px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded">
                          Customer Resubmission / Correction
                        </span>
                        <span className="text-xs text-amber-800 font-medium">
                          Submitted on {formatDate(payment.updatedAt)}
                        </span>
                      </div>
                      {payment.paymentRejectionReason && (
                        <p className="text-xs text-amber-950 mt-1.5 bg-white/70 border border-amber-200 p-2 rounded-lg">
                          <span className="font-bold text-amber-900">Your previous rejection reason:</span> "{payment.paymentRejectionReason}"
                        </p>
                      )}
                      <p className="text-xs text-amber-900 mt-1">
                        The customer has reviewed your note and provided updated proof below. Please inspect the new proof and verify.
                      </p>
                    </div>
                  </div>
                )}

                {/* Rejected Reason Banner if in Rejected Tab */}
                {activeTab === 'rejected' && (
                  <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3">
                    <span className="text-2xl mt-0.5">⚠️</span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="bg-red-600 text-white text-[11px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded">
                          Rejected by Admin
                        </span>
                        <span className="text-xs text-red-700">
                          {formatDate(payment.paymentVerifiedAt || payment.updatedAt)}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-red-950 font-bold mt-1.5 bg-white p-2.5 rounded-lg border border-red-200">
                        "{payment.paymentRejectionReason || 'No reason specified'}"
                      </p>
                      <p className="text-xs text-red-800 mt-1">
                        Status: <span className="font-semibold">{payment.subscriptionStatus || 'Cancelled'}</span> — Awaiting customer correction. Once the customer uploads new proof, it will move to Pending Review.
                      </p>
                    </div>
                  </div>
                )}

                {/* Top Info Bar */}
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-3">
                    <h4 className="text-base sm:text-lg font-bold text-gray-900">
                      Order #{payment.orderNumber || payment.orderId}
                    </h4>
                    {payment.subscriptionId && (
                      <span className="text-xs text-gray-500 font-mono bg-gray-100 px-2 py-0.5 rounded">
                        Sub #{payment.subscriptionId}
                      </span>
                    )}
                    <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                      payment.paymentVerificationStatus === 'approved'
                        ? 'bg-green-100 text-green-800'
                        : payment.paymentVerificationStatus === 'rejected'
                        ? 'bg-red-100 text-red-800'
                        : 'bg-yellow-100 text-yellow-800'
                    }`}>
                      {payment.paymentVerificationStatus === 'approved'
                        ? '✓ Approved'
                        : payment.paymentVerificationStatus === 'rejected'
                        ? '✗ Rejected'
                        : '⏳ Pending Review'}
                    </span>
                  </div>

                  <p className="text-lg font-extrabold text-green-600">
                    {formatAmount(payment.amount || payment.total)}
                  </p>
                </div>

                {/* Details Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-4 bg-gray-50/70 rounded-xl border border-gray-100">
                  <div>
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Customer</p>
                    <p className="font-bold text-sm text-gray-900 mt-0.5">
                      {payment.customerInfo?.name || payment.user?.name || 'Unknown'}
                    </p>
                    {payment.customerInfo?.phone && (
                      <p className="text-xs text-green-700 font-medium">
                        📞 {payment.customerInfo.phone}
                      </p>
                    )}
                    {payment.customerInfo?.email && (
                      <p className="text-xs text-gray-500 truncate">
                        ✉️ {payment.customerInfo.email}
                      </p>
                    )}
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Subscription Plan</p>
                    <p className="font-bold text-sm text-gray-900 mt-0.5">
                      {payment.planName}
                    </p>
                    {payment.planDescription && (
                      <p className="text-xs text-gray-500 line-clamp-1">
                        {payment.planDescription}
                      </p>
                    )}
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Payment Method</p>
                    <p className="font-medium text-sm capitalize text-gray-800 mt-0.5">
                      {payment.paymentSubType?.replace('_', ' ') || 'Prepay - Mpesa'}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Submitted At</p>
                    <p className="font-medium text-xs text-gray-700 mt-0.5">
                      {formatDate(payment.createdAt)}
                    </p>
                  </div>
                </div>

                {/* Customer Appeal / Messages Banner */}
                {payment.customerMessages && payment.customerMessages.length > 0 && (
                  <div className="bg-purple-50/90 border-2 border-purple-200 rounded-xl p-4 space-y-3 shadow-xs">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className="text-xl">💬</span>
                        <div>
                          <span className="text-xs font-extrabold text-purple-900 uppercase tracking-wider block">
                            Customer Message / Appeal ({payment.customerMessages.length})
                          </span>
                          <span className="text-[11px] text-purple-700">
                            Customer contacted support regarding this subscription
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleOpenMessagesModal(payment)}
                        className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-lg shadow-xs transition-all active:scale-95 flex items-center gap-1.5"
                      >
                        <span>💬</span>
                        <span>View Conversation & Reply</span>
                      </button>
                    </div>

                    {/* Latest Message Preview */}
                    {payment.customerMessages[0] && (
                      <div className="bg-white border border-purple-200 rounded-lg p-3">
                        <div className="flex items-center justify-between text-[11px] text-gray-500 mb-1">
                          <span className="font-bold text-purple-900">
                            {payment.customerMessages[0].eventType === 'AdminMessage' ? 'Admin' : (payment.customerInfo?.name || 'Customer')}
                          </span>
                          <span>{formatDate(payment.customerMessages[0].createdAt)}</span>
                        </div>
                        <p className="text-xs sm:text-sm text-gray-800 font-medium">
                          "{payment.customerMessages[0].reason}"
                        </p>
                        {payment.customerMessages[0].metadata?.attachmentUrl && (
                          <div className="mt-2">
                            {payment.customerMessages[0].metadata?.attachmentType === 'image' || /\.(jpg|jpeg|png|gif|webp)$/i.test(payment.customerMessages[0].metadata?.attachmentUrl) ? (
                              <a
                                href={getImageUrl(payment.customerMessages[0].metadata.attachmentUrl)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-block"
                              >
                                <img
                                  src={getImageUrl(payment.customerMessages[0].metadata.attachmentUrl)}
                                  alt="Customer attachment"
                                  className="max-h-36 rounded-lg border border-purple-200 hover:opacity-90 shadow-xs cursor-pointer"
                                />
                              </a>
                            ) : (
                              <a
                                href={getImageUrl(payment.customerMessages[0].metadata.attachmentUrl)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs text-purple-700 underline font-semibold"
                              >
                                📎 View Attached Document
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Proof Section */}
                {payment.paymentProofUrl === 'pending_stk_push' ? (
                  <div className="p-3 bg-orange-50 border border-orange-200 text-orange-800 rounded-xl flex items-center gap-3 text-xs font-semibold w-fit">
                    <div className="animate-spin inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full"></div>
                    <span>Awaiting automatic M-Pesa STK push response...</span>
                  </div>
                ) : payment.paymentProofUrl ? (
                  <div className="flex flex-col sm:flex-row items-start gap-4 p-4 border border-gray-200 rounded-xl bg-white shadow-xs">
                    <div className="w-28 h-28 border rounded-lg overflow-hidden bg-gray-50 flex-shrink-0 relative group">
                      <img 
                        src={getImageUrl(payment.paymentProofUrl)} 
                        alt="Payment Proof" 
                        className="w-full h-full object-cover cursor-pointer group-hover:scale-105 transition-transform"
                        onClick={() => handleViewProof(payment)}
                        onError={(e) => {
                          e.target.style.display = 'none';
                          const parent = e.target.parentNode;
                          if (parent) {
                            parent.innerHTML = '<div class="text-center p-2 text-xs text-red-500">❌ Image Failed</div>';
                          }
                        }}
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h5 className="text-sm font-bold text-gray-900">M-Pesa Receipt Image</h5>
                      <p className="text-xs text-gray-500 mt-0.5 mb-2">
                        Inspect the customer's uploaded transaction confirmation screenshot.
                      </p>
                      <button
                        type="button"
                        onClick={() => handleViewProof(payment)}
                        className="inline-flex items-center gap-1.5 text-xs bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold px-3 py-1.5 rounded-lg border border-blue-200 transition-colors"
                      >
                        🔍 Open Receipt Full Screen
                      </button>

                      {/* Review checkbox for pending approval (enabled after opening receipt) */}
                      {activeTab === 'pending' && (
                        <div className={`mt-3 p-2.5 rounded-lg border flex items-center gap-2 ${viewedProofs.has(payment.orderId)
                          ? 'bg-emerald-50/70 border-emerald-200'
                          : 'bg-amber-50/60 border-amber-200'
                          }`}>
                          <input 
                            type="checkbox" 
                            id={`review-${payment.orderId}`}
                            disabled={!viewedProofs.has(payment.orderId)}
                            className="w-4 h-4 text-green-600 rounded focus:ring-green-500 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                            checked={reviewedPayments.has(payment.orderId)}
                            onChange={(e) => {
                              setReviewedPayments(prev => {
                                const newSet = new Set(prev);
                                if (e.target.checked) newSet.add(payment.orderId);
                                else newSet.delete(payment.orderId);
                                return newSet;
                              });
                            }}
                          />
                          <label htmlFor={`review-${payment.orderId}`} className={`text-xs font-semibold select-none ${viewedProofs.has(payment.orderId) ? 'text-gray-800 cursor-pointer' : 'text-amber-800 cursor-not-allowed'}`}>
                            {viewedProofs.has(payment.orderId)
                              ? 'I have inspected this payment proof and verified the amount & transaction'
                              : 'Open the receipt above first to verify the transaction'}
                          </label>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800">
                    <p className="font-bold">⚠️ Awaiting Payment Proof — No Receipt Attached</p>
                    <p className="text-[11px] mt-0.5">
                      The customer has not submitted a payment proof screenshot yet. Approval is blocked until valid payment proof is uploaded.
                    </p>
                  </div>
                )}

                {/* Actions Bar */}
                <div className="flex items-center justify-end gap-3 border-t border-gray-100 pt-4">
                  {activeTab === 'pending' && (
                    <>
                      <button
                        onClick={() => setRejectModal({ isOpen: true, orderId: payment.orderId, subscriptionId: payment.subscriptionId, reason: '' })}
                        disabled={processingIds.has(payment.orderId)}
                        className="bg-white border border-red-300 text-red-600 hover:bg-red-50 text-xs sm:text-sm font-bold px-4 py-2 rounded-xl transition-all disabled:opacity-50 flex items-center gap-1.5"
                      >
                        <span>✗</span>
                        <span>{hasValidReceipt(payment) ? 'Reject Payment' : 'Cancel / Reject'}</span>
                      </button>

                      <button
                        onClick={() => handleApprovePayment(payment)}
                        disabled={processingIds.has(payment.orderId) || !canApprovePayment(payment)}
                        title={
                          !hasValidReceipt(payment)
                            ? 'Approval blocked: customer has not submitted payment proof yet'
                            : !viewedProofs.has(payment.orderId)
                              ? 'Open the payment receipt first'
                              : !reviewedPayments.has(payment.orderId)
                                ? 'Check the verification confirmation box'
                                : 'Approve payment & activate subscription'
                        }
                        className={`text-xs sm:text-sm font-bold px-6 py-2 rounded-xl transition-all flex items-center gap-2 ${canApprovePayment(payment)
                          ? 'bg-green-600 hover:bg-green-700 text-white shadow-md active:scale-95'
                          : 'bg-gray-200 text-gray-400 cursor-not-allowed'
                          } disabled:opacity-60`}
                      >
                        {processingIds.has(payment.orderId) ? <LoadingSpinner size="sm" /> : <span>✓</span>}
                        <span>Approve & Activate</span>
                      </button>
                    </>
                  )}

                  {activeTab === 'rejected' && (
                    <button
                      onClick={() => handleApprovePayment(payment)}
                      disabled={processingIds.has(payment.orderId) || !hasValidReceipt(payment)}
                      title={!hasValidReceipt(payment) ? 'Cannot approve without payment proof' : 'Override rejection & approve'}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 py-2 rounded-xl transition-all shadow-sm flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {processingIds.has(payment.orderId) ? <LoadingSpinner size="sm" /> : <span>✓</span>}
                      <span>Override & Approve Subscription</span>
                    </button>
                  )}

                  {activeTab === 'approved' && (
                    <span className="text-xs text-green-700 font-bold bg-green-50 border border-green-200 px-3 py-1.5 rounded-lg flex items-center gap-1">
                      <span>✓</span> Active & Verified
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Messages / Conversation Modal */}
      {messagesModal.isOpen && messagesModal.payment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-purple-700 to-indigo-700 text-white p-5 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold flex items-center gap-2">
                  <span>💬</span> Customer Conversation
                </h3>
                <p className="text-purple-200 text-xs mt-0.5">
                  Subscription #{messagesModal.payment.subscriptionId} · Order #{messagesModal.payment.orderNumber || messagesModal.payment.orderId} · {messagesModal.payment.customerInfo?.name || 'Customer'}
                </p>
              </div>
              <button
                onClick={() => setMessagesModal(prev => ({ ...prev, isOpen: false, payment: null }))}
                className="text-white/80 hover:text-white p-1 rounded-lg"
              >
                ✕
              </button>
            </div>

            {/* Conversation Body */}
            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              {messagesModal.loading ? (
                <div className="flex justify-center py-8"><LoadingSpinner size="md" /></div>
              ) : messagesModal.events.length === 0 ? (
                <div className="text-center py-10 text-gray-400 text-sm">
                  <p className="text-3xl mb-2">💬</p>
                  <p>No messages yet on this subscription.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {messagesModal.events.map((evt) => {
                    const isAdmin = evt.eventType === 'AdminMessage';
                    const attUrl = evt.metadata?.attachmentUrl ? getImageUrl(evt.metadata.attachmentUrl) : null;
                    const isImg = evt.metadata?.attachmentType === 'image' || (attUrl && /\.(jpg|jpeg|png|gif|webp)$/i.test(attUrl));
                    return (
                      <div key={evt.id} className={`flex ${isAdmin ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[85%] rounded-2xl px-4 py-3 shadow-xs ${
                          isAdmin ? 'bg-purple-600 text-white rounded-br-sm' : 'bg-gray-100 text-gray-900 rounded-bl-sm border border-gray-200'
                        }`}>
                          <div className={`text-[10px] font-semibold mb-1 flex items-center justify-between gap-2 ${
                            isAdmin ? 'text-purple-200' : 'text-gray-500'
                          }`}>
                            <span>{isAdmin ? (evt.metadata?.adminName || 'Admin') : (messagesModal.payment.customerInfo?.name || 'Customer')}</span>
                            <span>{formatDate(evt.createdAt)}</span>
                          </div>
                          {evt.reason && <p className="text-sm leading-relaxed">{evt.reason}</p>}
                          {attUrl && (
                            <div className="mt-2">
                              {isImg ? (
                                <a href={attUrl} target="_blank" rel="noopener noreferrer">
                                  <img src={attUrl} alt="attachment" className="max-w-full max-h-48 rounded-lg border border-white/20 cursor-pointer hover:opacity-90 transition-opacity" />
                                </a>
                              ) : (
                                <a
                                  href={attUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={`inline-flex items-center gap-1.5 text-xs underline font-medium ${isAdmin ? 'text-purple-100' : 'text-purple-700'}`}
                                >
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

            {/* Admin Reply Input Area */}
            <div className="p-4 bg-gray-50 border-t border-gray-200 space-y-3">
              <label className="block text-xs font-bold text-gray-700">Reply to Customer</label>
              <textarea
                value={messagesModal.replyText}
                onChange={e => setMessagesModal(prev => ({ ...prev, replyText: e.target.value }))}
                placeholder="Type your reply to the customer..."
                rows={2}
                className="w-full p-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-purple-500 focus:outline-none resize-none"
              />

              <div className="flex items-center justify-between gap-3 flex-wrap">
                <label className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-gray-100 text-gray-700 text-xs font-semibold rounded-lg cursor-pointer border border-gray-300 transition-colors">
                  <span>📎</span>
                  <span>Attach Photo/Doc</span>
                  <input
                    type="file"
                    accept="image/*,application/pdf,.doc,.docx"
                    className="hidden"
                    onChange={e => {
                      const f = e.target.files?.[0];
                      if (f) {
                        setMessagesModal(prev => ({ ...prev, replyFile: f }));
                        if (f.type.startsWith('image/')) {
                          const reader = new FileReader();
                          reader.onload = ev => setMessagesModal(prev => ({ ...prev, replyFilePreview: ev.target.result }));
                          reader.readAsDataURL(f);
                        } else {
                          setMessagesModal(prev => ({ ...prev, replyFilePreview: null }));
                        }
                      }
                    }}
                  />
                </label>

                {messagesModal.replyFile && (
                  <span className="text-xs text-gray-600 flex items-center gap-1 truncate max-w-xs">
                    {messagesModal.replyFilePreview ? (
                      <img src={messagesModal.replyFilePreview} alt="" className="h-6 w-6 rounded object-cover border" />
                    ) : (
                      <span>📄</span>
                    )}
                    <span className="truncate">{messagesModal.replyFile.name}</span>
                    <button
                      onClick={() => setMessagesModal(prev => ({ ...prev, replyFile: null, replyFilePreview: null }))}
                      className="text-red-500 hover:text-red-700 font-bold ml-1"
                    >
                      ✕
                    </button>
                  </span>
                )}

                <button
                  onClick={handleSendAdminReply}
                  disabled={messagesModal.sending || (!messagesModal.replyText.trim() && !messagesModal.replyFile)}
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-xl shadow-md transition-all active:scale-95 disabled:opacity-50 ml-auto flex items-center gap-1.5"
                >
                  {messagesModal.sending ? <LoadingSpinner size="sm" /> : <span>📤</span>}
                  <span>Send Reply</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Rejection Modal */}
      {rejectModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-fade-in-up">
            <div className="p-6">
              <div className="flex items-center gap-3 text-red-600 mb-4">
                <div className="p-3 bg-red-100 rounded-full">
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                </div>
                <h3 className="text-xl font-bold">Reject Payment</h3>
              </div>
              
              <p className="text-sm text-gray-600 mb-4">
                Please provide a specific reason for rejecting this payment. The customer will see this message and be prompted to upload the corrected proof.
              </p>
              
              <textarea
                value={rejectModal.reason}
                onChange={(e) => setRejectModal(prev => ({ ...prev, reason: e.target.value }))}
                placeholder="e.g. No payment received for this transaction code, or wrong amount sent."
                className="w-full border border-gray-200 rounded-xl p-3 focus:ring-2 focus:ring-red-500 outline-none transition-all h-28 resize-none text-sm"
                autoFocus
              />
            </div>
            
            <div className="p-4 bg-gray-50 border-t border-gray-100 flex items-center justify-end gap-3">
              <button
                onClick={() => setRejectModal({ isOpen: false, orderId: null, subscriptionId: null, reason: '' })}
                className="px-5 py-2 text-sm font-bold text-gray-600 bg-white border border-gray-200 rounded-xl hover:bg-gray-100 transition-all"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (rejectModal.reason.trim()) {
                    handleRejectPayment(rejectModal.orderId, rejectModal.subscriptionId, rejectModal.reason);
                    setRejectModal({ isOpen: false, orderId: null, subscriptionId: null, reason: '' });
                  } else {
                    toast.error('Please provide a rejection reason.');
                  }
                }}
                className="px-5 py-2 text-sm font-bold text-white bg-red-600 rounded-xl hover:bg-red-700 transition-all shadow-md active:scale-95"
              >
                Confirm Reject
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
