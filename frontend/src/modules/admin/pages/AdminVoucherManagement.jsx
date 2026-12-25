import React, { useState, useEffect } from 'react';
import {
  Tag, Plus, Search, Filter, RefreshCw, Edit, Trash2,
  ShieldCheck, AlertCircle, CheckCircle2, Clock, Gift,
  ArrowUpRight, DollarSign, Wallet, FileText, Ban, Calendar, X, Send,
  FileImage, Eye, ChevronDown, ChevronUp, Loader2
} from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import voucherApi from '../../vouchers/services/voucherApi';
import { VoucherExpandedDetails, collectVoucherOrders } from '../../vouchers/components/VoucherOrderDetailsCard';
import { resolveImageUrl } from '@/utils/imageUtils';

const getImageUrl = (url) => {
  if (!url) return null;
  return resolveImageUrl(url);
};

export default function AdminVoucherManagement() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('analytics'); // 'analytics', 'packages', 'vouchers', 'issue', 'ledger'
  const [expandedVoucherId, setExpandedVoucherId] = useState(null);

  // Data states
  const [analytics, setAnalytics] = useState(null);
  const [packages, setPackages] = useState([]);
  const [vouchers, setVouchers] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  // Filters for Issued Vouchers
  const [vSearch, setVSearch] = useState('');
  const [vStatus, setVStatus] = useState('all');
  const [vScope, setVScope] = useState('all');
  const [vPage, setVPage] = useState(1);
  const [vTotalPages, setVTotalPages] = useState(1);

  // Modals
  const [packageModal, setPackageModal] = useState({ isOpen: false, pkg: null });
  const [adjustModal, setAdjustModal] = useState({ isOpen: false, voucher: null, newBalance: '', reason: '' });
  const [extendModal, setExtendModal] = useState({ isOpen: false, voucher: null, additionalDays: 30 });
  const [revokeModal, setRevokeModal] = useState({ isOpen: false, voucher: null, reason: '' });
  const [restoreModal, setRestoreModal] = useState({ isOpen: false, voucher: null, reason: '' });
  const [verifyModal, setVerifyModal] = useState({ isOpen: false, voucher: null, action: '', reason: '' });
  const [verifyingAction, setVerifyingAction] = useState(false);
  const [viewedScreenshots, setViewedScreenshots] = useState(() => new Set());
  const [pendingVerificationCount, setPendingVerificationCount] = useState(0);

  const markScreenshotViewed = (voucherId) => {
    if (!voucherId) return;
    setViewedScreenshots(prev => {
      if (prev.has(voucherId)) return prev;
      const next = new Set(prev);
      next.add(voucherId);
      return next;
    });
  };

  const canApproveVoucher = (v) => Boolean(v && v.paymentProofUrl && viewedScreenshots.has(v.id));

  // Package Form state
  const [pkgForm, setPkgForm] = useState({
    code: '',
    name: '',
    description: '',
    purchasePrice: 1000,
    spendingValue: 1100,
    validityDays: 90,
    applicableScope: 'all',
    minOrderValue: 0,
    totalQuota: '',
    maxPurchasePerUser: '',
    badgeText: '',
    cardTheme: 'emerald',
    isActive: true
  });

  // Direct Issue Form state
  const [issueForm, setIssueForm] = useState({
    recipientName: '',
    recipientPhone: '',
    recipientEmail: '',
    initialValue: 1000,
    applicableScope: 'all',
    validityDays: 90,
    minOrderValue: 0,
    notes: 'Complimentary VIP voucher'
  });

  useEffect(() => {
    loadTabContent();
  }, [activeTab, vSearch, vStatus, vScope, vPage]);

  useEffect(() => {
    const handleRealtimeUpdate = (e) => {
      if (e.detail?.scope === 'vouchers') {
        loadTabContent({ silent: true });
      }
    };
    window.addEventListener('realtime:data-updated', handleRealtimeUpdate);
    return () => window.removeEventListener('realtime:data-updated', handleRealtimeUpdate);
  }, [activeTab, vSearch, vStatus, vScope, vPage]);

  const showMsg = (text, type = 'success') => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback({ type: '', text: '' }), 4000);
  };

  const loadTabContent = async (opts = {}) => {
    const { silent = false } = opts;
    if (!silent) setLoading(true);
    try {
      if (activeTab === 'analytics') {
        const res = await voucherApi.getAnalytics();
        if (res.data?.success) setAnalytics(res.data.data);
        // Also get pending verification count for tab badge
        try {
          const pendRes = await voucherApi.getAllVouchers({ paymentVerificationStatus: 'pending', skipOrders: '1', limit: 1 });
          if (pendRes.data?.success) setPendingVerificationCount(pendRes.data.pagination?.total || 0);
        } catch (e) { /* non-blocking */ }
      } else if (activeTab === 'packages') {
        const res = await voucherApi.getAllPackages();
        if (res.data?.success) setPackages(res.data.data || []);
      } else if (activeTab === 'vouchers') {
        const res = await voucherApi.getAllVouchers({
          search: vSearch,
          status: vStatus,
          scope: vScope,
          page: vPage,
          limit: 15
        });
        if (res.data?.success) {
          setVouchers(res.data.data || []);
          setVTotalPages(res.data.pagination?.totalPages || 1);
        }
      } else if (activeTab === 'ledger') {
        const res = await voucherApi.getRedemptionLedger({ page: 1, limit: 50 });
        if (res.data?.success) setLedger(res.data.data || []);
      } else if (activeTab === 'pending') {
        const res = await voucherApi.getAllVouchers({ paymentVerificationStatus: 'pending', skipOrders: '1', limit: 50 });
        if (res.data?.success) {
          const pendingList = res.data.data || [];
          setVouchers(pendingList);
          setPendingVerificationCount(res.data.pagination?.total ?? pendingList.length);
        }
      }
    } catch (err) {
      if (!silent) {
        showMsg(err.response?.data?.message || err.message || 'Failed to fetch data.', 'error');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  // ── Package Handlers ───────────────────────────────────────────────────────
  const openCreatePackage = () => {
    setPkgForm({
      code: '',
      name: '',
      description: '',
      purchasePrice: 1000,
      spendingValue: 1100,
      validityDays: 90,
      applicableScope: 'all',
      minOrderValue: 0,
      totalQuota: '',
      maxPurchasePerUser: '',
      badgeText: '+10% Bonus',
      cardTheme: 'emerald',
      isActive: true
    });
    setPackageModal({ isOpen: true, pkg: null });
  };

  const openEditPackage = (pkg) => {
    setPkgForm({
      code: pkg.code,
      name: pkg.name,
      description: pkg.description || '',
      purchasePrice: pkg.purchasePrice,
      spendingValue: pkg.spendingValue,
      validityDays: pkg.validityDays,
      applicableScope: pkg.applicableScope,
      minOrderValue: pkg.minOrderValue || 0,
      totalQuota: pkg.totalQuota || '',
      maxPurchasePerUser: pkg.maxPurchasePerUser || '',
      badgeText: pkg.badgeText || '',
      cardTheme: pkg.cardTheme || 'emerald',
      isActive: pkg.isActive
    });
    setPackageModal({ isOpen: true, pkg });
  };

  const handleSavePackage = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...pkgForm,
        purchasePrice: Number(pkgForm.purchasePrice),
        spendingValue: Number(pkgForm.spendingValue),
        validityDays: Number(pkgForm.validityDays),
        minOrderValue: Number(pkgForm.minOrderValue) || 0,
        totalQuota: pkgForm.totalQuota ? Number(pkgForm.totalQuota) : null,
        maxPurchasePerUser: pkgForm.maxPurchasePerUser ? Number(pkgForm.maxPurchasePerUser) : null
      };

      if (packageModal.pkg) {
        await voucherApi.updatePackage(packageModal.pkg.id, payload);
        showMsg('Package updated successfully.');
      } else {
        await voucherApi.createPackage(payload);
        showMsg('New package created successfully.');
      }
      setPackageModal({ isOpen: false, pkg: null });
      loadTabContent();
    } catch (err) {
      showMsg(err.response?.data?.message || 'Error saving package.', 'error');
    }
  };

  const handleDeletePackage = async (id) => {
    if (!window.confirm('Are you sure you want to delete this voucher package?')) return;
    try {
      await voucherApi.deletePackage(id);
      showMsg('Package deleted.');
      loadTabContent();
    } catch (err) {
      showMsg(err.response?.data?.message || 'Cannot delete package.', 'error');
    }
  };

  // ── Direct Issue Handler ──────────────────────────────────────────────────
  const handleDirectIssue = async (e) => {
    e.preventDefault();
    try {
      const res = await voucherApi.directIssue({
        ...issueForm,
        initialValue: Number(issueForm.initialValue),
        validityDays: Number(issueForm.validityDays),
        minOrderValue: Number(issueForm.minOrderValue) || 0
      });
      if (res.data?.success) {
        showMsg(`Voucher ${res.data.data?.code} issued successfully!`);
        setIssueForm({
          recipientName: '',
          recipientPhone: '',
          recipientEmail: '',
          initialValue: 1000,
          applicableScope: 'all',
          validityDays: 90,
          minOrderValue: 0,
          notes: 'Complimentary VIP voucher'
        });
        setActiveTab('vouchers');
      }
    } catch (err) {
      showMsg(err.response?.data?.message || 'Failed to issue voucher.', 'error');
    }
  };

  // ── Voucher Action Handlers ───────────────────────────────────────────────
  const handleAdjustBalance = async () => {
    if (!adjustModal.voucher || adjustModal.newBalance === '') return;
    try {
      await voucherApi.adjustBalance(adjustModal.voucher.id, {
        newBalance: Number(adjustModal.newBalance),
        reason: adjustModal.reason
      });
      showMsg(`Balance updated for ${adjustModal.voucher.code}`);
      setAdjustModal({ isOpen: false, voucher: null, newBalance: '', reason: '' });
      loadTabContent();
    } catch (err) {
      showMsg(err.response?.data?.message || 'Failed to adjust balance.', 'error');
    }
  };

  const handleExtendExpiry = async () => {
    if (!extendModal.voucher) return;
    try {
      await voucherApi.extendExpiry(extendModal.voucher.id, {
        additionalDays: Number(extendModal.additionalDays)
      });
      showMsg(`Expiry extended by ${extendModal.additionalDays} days.`);
      setExtendModal({ isOpen: false, voucher: null, additionalDays: 30 });
      loadTabContent();
    } catch (err) {
      showMsg(err.response?.data?.message || 'Failed to extend expiry.', 'error');
    }
  };

  const handleRevokeVoucher = async () => {
    if (!revokeModal.voucher) return;
    try {
      await voucherApi.revokeVoucher(revokeModal.voucher.id, { reason: revokeModal.reason });
      showMsg(`Voucher ${revokeModal.voucher.code} revoked.`);
      setRevokeModal({ isOpen: false, voucher: null, reason: '' });
      loadTabContent();
    } catch (err) {
      showMsg(err.response?.data?.message || 'Failed to revoke voucher.', 'error');
    }
  };

  const handleRestoreVoucher = async () => {
    if (!restoreModal.voucher) return;
    try {
      await voucherApi.restoreVoucher(restoreModal.voucher.id, { reason: restoreModal.reason });
      showMsg(`Voucher ${restoreModal.voucher.code} has been restored successfully.`);
      setRestoreModal({ isOpen: false, voucher: null, reason: '' });
      loadTabContent();
    } catch (err) {
      showMsg(err.response?.data?.message || 'Failed to restore voucher.', 'error');
    }
  };

  const handleResendNotification = async (v) => {
    try {
      await voucherApi.resendNotification(v.id);
      showMsg(`Notification resent for ${v.code}`);
    } catch (err) {
      showMsg(err.response?.data?.message || 'Failed to resend notification.', 'error');
    }
  };

  const handleApprovePayment = async () => {
    if (!verifyModal.voucher || verifyingAction) return;
    if (!verifyModal.voucher.paymentProofUrl) {
      showMsg('Cannot approve: no payment screenshot uploaded for this voucher.', 'error');
      return;
    }
    if (!viewedScreenshots.has(verifyModal.voucher.id)) {
      showMsg('Please open and review the payment screenshot before approving.', 'error');
      return;
    }
    const targetVoucher = verifyModal.voucher;
    setVerifyingAction(true);
    try {
      await voucherApi.approveManualPayment(targetVoucher.id);
      showMsg(`✅ Voucher ${targetVoucher.code} approved and activated!`);
      if (activeTab === 'pending') {
        setVouchers(prev => prev.filter(item => item.id !== targetVoucher.id));
      }
      setPendingVerificationCount(prev => Math.max(0, prev - 1));
      setVerifyModal({ isOpen: false, voucher: null, action: '', reason: '' });
      loadTabContent({ silent: true });
    } catch (err) {
      showMsg(err.response?.data?.message || err.message || 'Failed to approve payment.', 'error');
    } finally {
      setVerifyingAction(false);
    }
  };

  const handleRejectPayment = async () => {
    if (!verifyModal.voucher || verifyingAction) return;
    if (!verifyModal.reason.trim()) {
      showMsg('Please provide a rejection reason.', 'error');
      return;
    }
    const targetVoucher = verifyModal.voucher;
    setVerifyingAction(true);
    try {
      await voucherApi.rejectManualPayment(targetVoucher.id, { reason: verifyModal.reason.trim() });
      showMsg(`Voucher ${targetVoucher.code} payment rejected.`);
      if (activeTab === 'pending') {
        setVouchers(prev => prev.filter(item => item.id !== targetVoucher.id));
      }
      setPendingVerificationCount(prev => Math.max(0, prev - 1));
      setVerifyModal({ isOpen: false, voucher: null, action: '', reason: '' });
      loadTabContent({ silent: true });
    } catch (err) {
      showMsg(err.response?.data?.message || err.message || 'Failed to reject payment.', 'error');
    } finally {
      setVerifyingAction(false);
    }
  };

  // Bonus Calculation preview
  const previewBonusRate = pkgForm.purchasePrice > 0 && pkgForm.spendingValue >= pkgForm.purchasePrice
    ? (((pkgForm.spendingValue - pkgForm.purchasePrice) / pkgForm.purchasePrice) * 100).toFixed(1)
    : 0;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 sm:p-6 lg:p-8 space-y-6">

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Tag className="w-6 h-6 text-emerald-600" />
            <span>Prepaid Voucher Management</span>
          </h1>
          <p className="text-xs text-slate-500">
            Control voucher packages, track issued stored-value balances, and audit redemption liabilities.
          </p>
        </div>

        {activeTab === 'packages' && (
          <button
            onClick={openCreatePackage}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-emerald-600/20"
          >
            <Plus className="w-4 h-4" />
            <span>Create Package</span>
          </button>
        )}
      </div>

      {/* Global Toast / Feedback */}
      {feedback.text && (
        <div className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 animate-fadeIn ${feedback.type === 'error'
          ? 'bg-rose-50 text-rose-700 border border-rose-200'
          : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
          }`}>
          {feedback.type === 'error' ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Nav Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2 overflow-x-auto scrollbar-none">
        {[
          { id: 'analytics', label: '📊 Financial Analytics' },
          { id: 'packages', label: '📦 Package Manager' },
          { id: 'pending', label: `⏳ Pending Verification${pendingVerificationCount > 0 ? ` (${pendingVerificationCount})` : ''}` },
          { id: 'vouchers', label: '🎟️ Issued Vouchers' },
          { id: 'issue', label: '✨ Direct VIP Issue' },
          { id: 'ledger', label: '📜 Redemption Ledger' }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${activeTab === tab.id
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ── TAB: PENDING VERIFICATION ───────────────────────────────────────── */}
      {activeTab === 'pending' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-500" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Pending Manual Payment Verification</h2>
            {pendingVerificationCount > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300">
                {pendingVerificationCount} pending
              </span>
            )}
          </div>

          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map(i => <div key={i} className="h-32 bg-slate-200 dark:bg-slate-800 rounded-2xl animate-pulse" />)}
            </div>
          ) : vouchers.length === 0 ? (
            <div className="p-12 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-300">All Clear!</p>
              <p className="text-xs text-slate-500">No manual payments pending verification.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {vouchers.map(v => (
                <div key={v.id} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border-2 border-amber-200 dark:border-amber-800/50 shadow-sm">
                  <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                    {/* Voucher Info */}
                    <div className="flex-1 space-y-3">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-sm font-black text-slate-900 dark:text-white">{v.code}</span>
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300">
                          PENDING VERIFICATION
                        </span>
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                          {v.paymentMethod?.toUpperCase().replace('_', ' ')}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        <div>
                          <span className="text-slate-400 block text-[10px]">Buyer</span>
                          <span className="font-semibold text-slate-700 dark:text-slate-300">{v.buyerName}</span>
                          <span className="text-slate-500 block">{v.buyerPhone}</span>
                        </div>
                        {v.isGift && (
                          <div>
                            <span className="text-slate-400 block text-[10px]">Recipient</span>
                            <span className="font-semibold text-emerald-700 dark:text-emerald-400">{v.recipientName}</span>
                            <span className="text-slate-500 block">{v.recipientPhone}</span>
                          </div>
                        )}
                        <div>
                          <span className="text-slate-400 block text-[10px]">Package / Amount</span>
                          <span className="font-semibold text-slate-700 dark:text-slate-300">{v.package?.name || '—'}</span>
                          <span className="text-emerald-600 font-bold block">KES {Number(v.purchasePrice).toLocaleString()}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px]">Submitted</span>
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {new Date(v.createdAt).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                      </div>

                      {/* Payment Proof */}
                      {v.paymentProofUrl ? (
                        <div className={`flex items-center gap-2 p-2.5 rounded-xl border ${viewedScreenshots.has(v.id)
                          ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
                          : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800'
                          }`}>
                          <FileImage className={`w-4 h-4 flex-shrink-0 ${viewedScreenshots.has(v.id) ? 'text-emerald-600' : 'text-amber-600'}`} />
                          <span className={`text-xs flex-1 ${viewedScreenshots.has(v.id) ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-800 dark:text-amber-300 font-medium'}`}>
                            {viewedScreenshots.has(v.id)
                              ? 'Payment screenshot viewed — ready to approve'
                              : 'Payment screenshot uploaded — open it first to enable approval'}
                          </span>
                          <a
                            href={getImageUrl(v.paymentProofUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => markScreenshotViewed(v.id)}
                            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors"
                          >
                            <Eye className="w-3 h-3" />
                            {viewedScreenshots.has(v.id) ? 'View Again' : 'View Screenshot'}
                          </a>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800">
                          <AlertCircle className="w-4 h-4 text-rose-500 flex-shrink-0" />
                          <span className="text-xs text-rose-700 dark:text-rose-400">No screenshot uploaded — approval is blocked until payment proof is provided</span>
                        </div>
                      )}
                    </div>

                    {/* Action Buttons */}
                    <div className="flex sm:flex-col gap-2 sm:w-36">
                      <button
                        disabled={!canApproveVoucher(v)}
                        onClick={() => {
                          if (!canApproveVoucher(v)) {
                            showMsg(
                              !v.paymentProofUrl
                                ? 'Cannot approve: no payment screenshot uploaded.'
                                : 'Please open the payment screenshot first before approving.',
                              'error'
                            );
                            return;
                          }
                          setVerifyModal({ isOpen: true, voucher: v, action: 'approve', reason: '' });
                        }}
                        title={!v.paymentProofUrl ? 'No payment screenshot uploaded' : !viewedScreenshots.has(v.id) ? 'Open screenshot before approving' : 'Approve & activate voucher'}
                        className={`flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold shadow-sm transition-colors ${canApproveVoucher(v)
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                          }`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Approve
                      </button>
                      <button
                        onClick={() => setVerifyModal({ isOpen: true, voucher: v, action: 'reject', reason: '' })}
                        className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-400 text-xs font-bold transition-colors"
                      >
                        <Ban className="w-4 h-4" />
                        Reject
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 1: ANALYTICS OVERVIEW ────────────────────────────────────────── */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
              {[1, 2, 3, 4].map(i => <div key={i} className="h-28 bg-slate-200 dark:bg-slate-800 rounded-2xl"></div>)}
            </div>
          ) : analytics ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
                  <span className="text-xs font-semibold text-slate-500">Total Cash Collected</span>
                  <p className="text-2xl font-black text-slate-900 dark:text-white">
                    KES {Number(analytics.totalCashCollected || 0).toLocaleString()}
                  </p>
                  <span className="text-[11px] text-emerald-600 font-medium">Actual customer deposits</span>
                </div>

                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
                  <span className="text-xs font-semibold text-slate-500">Spending Credit Issued</span>
                  <p className="text-2xl font-black text-emerald-600">
                    KES {Number(analytics.totalSpendingCreditIssued || 0).toLocaleString()}
                  </p>
                  <span className="text-[11px] text-slate-400">Includes bonus value</span>
                </div>

                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
                  <span className="text-xs font-semibold text-slate-500">Redeemed Volume</span>
                  <p className="text-2xl font-black text-blue-600">
                    KES {Number(analytics.totalRedeemedVolume || 0).toLocaleString()}
                  </p>
                  <span className="text-[11px] text-slate-400">{analytics.redemptionsCount || 0} checkout redemptions</span>
                </div>

                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
                  <span className="text-xs font-semibold text-slate-500">Outstanding Liability</span>
                  <p className="text-2xl font-black text-amber-600">
                    KES {Number(analytics.totalOutstandingLiability || 0).toLocaleString()}
                  </p>
                  <span className="text-[11px] text-amber-600/80 font-medium">Unspent stored credit</span>
                </div>
              </div>

              {/* Status Breakdown */}
              <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Voucher Status Distribution</h3>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {Object.entries(analytics.statusDistribution || {}).map(([status, count]) => (
                    <div key={status} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 text-center">
                      <span className="text-[11px] uppercase tracking-wider text-slate-400 block font-semibold">
                        {status.replace('_', ' ')}
                      </span>
                      <span className="text-xl font-black text-slate-900 dark:text-white">{count}</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* ── TAB 2: PACKAGE MANAGER ───────────────────────────────────────────── */}
      {activeTab === 'packages' && (
        <div className="space-y-4">
          {loading ? (
            <p className="text-xs text-slate-400">Loading packages...</p>
          ) : packages.length === 0 ? (
            <div className="p-12 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <Tag className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-xs text-slate-500">No packages created yet.</p>
              <button onClick={openCreatePackage} className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">
                Create First Package
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {packages.map(pkg => (
                <div key={pkg.id} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-[10px] font-mono text-emerald-600 font-bold uppercase">{pkg.code}</span>
                      <h4 className="font-extrabold text-base text-slate-900 dark:text-white">{pkg.name}</h4>
                    </div>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${pkg.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'
                      }`}>
                      {pkg.isActive ? 'ACTIVE' : 'INACTIVE'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs">
                    <div>
                      <span className="text-slate-400 block text-[10px]">Price</span>
                      <span className="font-bold">KES {Number(pkg.purchasePrice).toLocaleString()}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">Value</span>
                      <span className="font-bold text-emerald-600">KES {Number(pkg.spendingValue).toLocaleString()}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">Bonus</span>
                      <span className="font-bold text-emerald-600">+{pkg.bonusRate}%</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">Sold</span>
                      <span className="font-bold">{pkg.soldCount || 0}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-slate-400">Scope: {pkg.applicableScope}</span>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => openEditPackage(pkg)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-slate-100"
                        title="Edit"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeletePackage(pkg.id)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-slate-100"
                        title="Delete"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 3: ISSUED VOUCHERS TABLE ────────────────────────────────────── */}
      {activeTab === 'vouchers' && (
        <div className="space-y-4">

          {/* Search & Filter Bar */}
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search by code, phone, or name..."
                value={vSearch}
                onChange={(e) => { setVSearch(e.target.value); setVPage(1); }}
                className="w-full bg-transparent text-xs outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={vStatus}
                onChange={(e) => { setVStatus(e.target.value); setVPage(1); }}
                className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 outline-none"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="partially_redeemed">Partially Redeemed</option>
                <option value="fully_redeemed">Fully Redeemed</option>
                <option value="expired">Expired</option>
                <option value="revoked">Revoked</option>
              </select>

              <select
                value={vScope}
                onChange={(e) => { setVScope(e.target.value); setVPage(1); }}
                className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 outline-none"
              >
                <option value="all">All Scopes</option>
                <option value="fastfood">Fast Food</option>
                <option value="products">Products</option>
                <option value="services">Services</option>
              </select>

              <button
                onClick={loadTabContent}
                className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50"
                title="Refresh"
              >
                <RefreshCw className="w-4 h-4 text-slate-500" />
              </button>
            </div>
          </div>

          {/* Table */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Code / ID</th>
                  <th className="px-4 py-3">Customer / Recipient</th>
                  <th className="px-4 py-3">Initial Value</th>
                  <th className="px-4 py-3">Balance</th>
                  <th className="px-4 py-3">Scope</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Expiry</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-400">Loading vouchers...</td>
                  </tr>
                ) : vouchers.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-400">No vouchers matching query.</td>
                  </tr>
                ) : (
                  vouchers.map(v => {
                    const isExpanded = expandedVoucherId === v.id;
                    const orderCount = collectVoucherOrders(v).length;
                    return (
                    <React.Fragment key={v.id}>
                    <tr
                      onClick={() => setExpandedVoucherId(prev => prev === v.id ? null : v.id)}
                      className={`cursor-pointer transition-colors ${isExpanded ? 'bg-emerald-50/40 dark:bg-emerald-950/20' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}`}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="text-slate-400">
                            {isExpanded ? <ChevronUp className="w-3.5 h-3.5 text-emerald-600" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </span>
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono font-bold text-slate-900 dark:text-white">{v.code}</span>
                              {orderCount > 0 && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800">
                                  {orderCount} {orderCount === 1 ? 'order' : 'orders'}
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-slate-400 block">{v.paymentMethod?.toUpperCase()}</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-medium block">{v.isGift && v.recipientName ? v.recipientName : v.buyerName}</span>
                        <span className="text-[10px] text-slate-400">{v.isGift && v.recipientPhone ? v.recipientPhone : v.buyerPhone}</span>
                      </td>
                      <td className="px-4 py-3 font-semibold">KES {Number(v.initialValue).toLocaleString()}</td>
                      <td className="px-4 py-3 font-bold text-emerald-600">KES {Number(v.currentBalance).toLocaleString()}</td>
                      <td className="px-4 py-3 uppercase text-[10px]">{v.applicableScope}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${v.paymentVerificationStatus === 'pending' ? 'bg-amber-100 text-amber-800 border border-amber-300 animate-pulse' :
                          v.status === 'active' ? 'bg-emerald-100 text-emerald-700' :
                            v.status === 'partially_redeemed' ? 'bg-amber-100 text-amber-700' :
                              v.status === 'revoked' ? 'bg-rose-100 text-rose-700' :
                                'bg-slate-100 text-slate-600'
                          }`}>
                          {v.paymentVerificationStatus === 'pending' ? 'PENDING VERIFICATION' : v.status.replace('_', ' ').toUpperCase()}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-500">
                        {v.expiresAt ? new Date(v.expiresAt).toLocaleDateString() : 'Never'}
                      </td>
                      <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => setAdjustModal({ isOpen: true, voucher: v, newBalance: v.currentBalance, reason: '' })}
                            className="p-1 rounded text-slate-500 hover:text-emerald-600 hover:bg-slate-100"
                            title="Adjust Balance"
                          >
                            <DollarSign className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setExtendModal({ isOpen: true, voucher: v, additionalDays: 30 })}
                            className="p-1 rounded text-slate-500 hover:text-blue-600 hover:bg-slate-100"
                            title="Extend Expiry"
                          >
                            <Calendar className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleResendNotification(v)}
                            className="p-1 rounded text-slate-500 hover:text-amber-600 hover:bg-slate-100"
                            title="Resend SMS / WhatsApp Notification"
                          >
                            <Send className="w-3.5 h-3.5" />
                          </button>
                          {v.status !== 'revoked' && (
                            <button
                              onClick={() => setRevokeModal({ isOpen: true, voucher: v, reason: '' })}
                              className="p-1 rounded text-slate-500 hover:text-rose-600 hover:bg-slate-100"
                              title="Revoke Voucher"
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {v.status === 'revoked' && (
                            <button
                              onClick={() => setRestoreModal({ isOpen: true, voucher: v, reason: '' })}
                              className="p-1 rounded text-slate-500 hover:text-emerald-600 hover:bg-slate-100"
                              title="Restore Revoked Voucher"
                            >
                              <span className="text-xs font-bold text-emerald-600">↩</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="bg-slate-50/80 dark:bg-slate-900/60">
                        <td colSpan={8} className="px-4 py-4 border-t border-slate-200 dark:border-slate-800">
                          <VoucherExpandedDetails voucher={v} user={user} />
                        </td>
                      </tr>
                    )}
                    </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {vTotalPages > 1 && (
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                disabled={vPage <= 1}
                onClick={() => setVPage(p => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg border text-xs disabled:opacity-50"
              >
                Previous
              </button>
              <span className="text-xs text-slate-500">Page {vPage} of {vTotalPages}</span>
              <button
                disabled={vPage >= vTotalPages}
                onClick={() => setVPage(p => Math.min(vTotalPages, p + 1))}
                className="px-3 py-1.5 rounded-lg border text-xs disabled:opacity-50"
              >
                Next
              </button>
            </div>
          )}

        </div>
      )}

      {/* ── TAB 4: DIRECT VIP ISSUE ─────────────────────────────────────────── */}
      {activeTab === 'issue' && (
        <div className="max-w-xl mx-auto p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Direct Issue Complimentary Voucher</h3>
            <p className="text-xs text-slate-500">Issue store credit directly to a customer or VIP comrade with 0 purchase cost.</p>
          </div>

          <form onSubmit={handleDirectIssue} className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Recipient Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Dennis Mutua"
                  value={issueForm.recipientName}
                  onChange={(e) => setIssueForm({ ...issueForm, recipientName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Recipient Phone *</label>
                <input
                  type="tel"
                  required
                  placeholder="0712345678"
                  value={issueForm.recipientPhone}
                  onChange={(e) => setIssueForm({ ...issueForm, recipientPhone: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Voucher Credit (KES) *</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={issueForm.initialValue}
                  onChange={(e) => setIssueForm({ ...issueForm, initialValue: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 outline-none font-bold"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Validity (Days)</label>
                <input
                  type="number"
                  min={1}
                  value={issueForm.validityDays}
                  onChange={(e) => setIssueForm({ ...issueForm, validityDays: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Scope Restriction</label>
              <select
                value={issueForm.applicableScope}
                onChange={(e) => setIssueForm({ ...issueForm, applicableScope: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 outline-none"
              >
                <option value="all">All Store (Fastfood + Products + Services)</option>
                <option value="fastfood">Fast Food Only</option>
                <option value="products">Products & Goods Only</option>
                <option value="services">Services Only</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold mb-1">Reason / Notes</label>
              <textarea
                rows={2}
                value={issueForm.notes}
                onChange={(e) => setIssueForm({ ...issueForm, notes: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 outline-none resize-none"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-md transition-all"
            >
              Generate & Dispatch VIP Voucher
            </button>
          </form>
        </div>
      )}

      {/* ── TAB 5: REDEMPTION AUDIT LEDGER ───────────────────────────────────── */}
      {activeTab === 'ledger' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 font-semibold uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Voucher Code</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">New Balance</th>
                <th className="px-4 py-3">Performed By</th>
                <th className="px-4 py-3">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">Loading ledger...</td>
                </tr>
              ) : ledger.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">No redemptions recorded yet.</td>
                </tr>
              ) : (
                ledger.map(row => (
                  <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 text-slate-500">
                      {new Date(row.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 font-mono font-bold text-slate-900 dark:text-white">
                      {row.voucher?.code || `ID#${row.voucherId}`}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${row.type === 'purchase' ? 'bg-emerald-100 text-emerald-700' :
                        row.type === 'redemption' ? 'bg-rose-100 text-rose-700' :
                          row.type === 'refund_restoration' ? 'bg-blue-100 text-blue-700' :
                            'bg-slate-100 text-slate-600'
                        }`}>
                        {row.type.replace('_', ' ').toUpperCase()}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-bold">KES {Number(row.amount).toLocaleString()}</td>
                    <td className="px-4 py-2.5 font-semibold text-emerald-600">KES {Number(row.newBalance).toLocaleString()}</td>
                    <td className="px-4 py-2.5 text-slate-500">{row.performedBy}</td>
                    <td className="px-4 py-2.5 text-slate-500">{row.notes}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ── CREATE / EDIT PACKAGE MODAL ─────────────────────────────────────── */}
      {packageModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-slate-900 dark:text-white">
                {packageModal.pkg ? 'Edit Voucher Package' : 'Create Voucher Package'}
              </h3>
              <button onClick={() => setPackageModal({ isOpen: false, pkg: null })}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleSavePackage} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Package Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Mega Foodie Voucher"
                  value={pkgForm.name}
                  onChange={(e) => setPkgForm({ ...pkgForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Purchase Price (KES) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={pkgForm.purchasePrice}
                    onChange={(e) => setPkgForm({ ...pkgForm, purchasePrice: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 outline-none font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Spending Value (KES) *</label>
                  <input
                    type="number"
                    required
                    min={pkgForm.purchasePrice}
                    value={pkgForm.spendingValue}
                    onChange={(e) => setPkgForm({ ...pkgForm, spendingValue: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 outline-none font-bold text-emerald-600"
                  />
                </div>
              </div>

              {/* Bonus preview banner */}
              <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold flex items-center justify-between">
                <span>Calculated Bonus Rate:</span>
                <span className="text-sm font-black">+{previewBonusRate}% FREE (+KES {Number(pkgForm.spendingValue - pkgForm.purchasePrice).toLocaleString()})</span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Applicable Scope</label>
                  <select
                    value={pkgForm.applicableScope}
                    onChange={(e) => setPkgForm({ ...pkgForm, applicableScope: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 outline-none"
                  >
                    <option value="all">All Store</option>
                    <option value="fastfood">Fast Food Only</option>
                    <option value="products">Products Only</option>
                    <option value="services">Services Only</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Validity (Days)</label>
                  <input
                    type="number"
                    min={1}
                    value={pkgForm.validityDays}
                    onChange={(e) => setPkgForm({ ...pkgForm, validityDays: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Badge Text (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. +10% Bonus"
                    value={pkgForm.badgeText}
                    onChange={(e) => setPkgForm({ ...pkgForm, badgeText: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Card Theme</label>
                  <select
                    value={pkgForm.cardTheme}
                    onChange={(e) => setPkgForm({ ...pkgForm, cardTheme: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 outline-none"
                  >
                    <option value="emerald">Emerald Green</option>
                    <option value="purple">Royal Purple</option>
                    <option value="blue">Deep Blue</option>
                    <option value="amber">Warm Amber</option>
                    <option value="rose">Vibrant Rose</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="isActiveToggle"
                  checked={pkgForm.isActive}
                  onChange={(e) => setPkgForm({ ...pkgForm, isActive: e.target.checked })}
                  className="rounded text-emerald-600 focus:ring-emerald-500"
                />
                <label htmlFor="isActiveToggle" className="font-semibold text-slate-700 dark:text-slate-300">
                  Visible and available for purchase on storefront
                </label>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition-all shadow-md mt-2"
              >
                {packageModal.pkg ? 'Update Package' : 'Create Package'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ── ADJUST BALANCE MODAL ────────────────────────────────────────────── */}
      {adjustModal.isOpen && adjustModal.voucher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 w-full max-w-sm p-6 space-y-4">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">Adjust Voucher Balance</h3>
            <p className="text-xs text-slate-500">Voucher: <span className="font-mono font-bold text-emerald-600">{adjustModal.voucher.code}</span></p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">New Balance (KES)</label>
                <input
                  type="number"
                  min={0}
                  value={adjustModal.newBalance}
                  onChange={(e) => setAdjustModal({ ...adjustModal, newBalance: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 outline-none font-bold"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Audit Reason</label>
                <input
                  type="text"
                  placeholder="e.g. Customer support compensation"
                  value={adjustModal.reason}
                  onChange={(e) => setAdjustModal({ ...adjustModal, reason: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setAdjustModal({ isOpen: false, voucher: null, newBalance: '', reason: '' })}
                className="px-3 py-1.5 rounded-lg border text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleAdjustBalance}
                className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white font-bold text-xs"
              >
                Save Adjustment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── EXTEND EXPIRY MODAL ─────────────────────────────────────────────── */}
      {extendModal.isOpen && extendModal.voucher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 w-full max-w-sm p-6 space-y-4">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">Extend Expiration</h3>
            <p className="text-xs text-slate-500">Voucher: <span className="font-mono font-bold">{extendModal.voucher.code}</span></p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Additional Days</label>
                <input
                  type="number"
                  min={1}
                  value={extendModal.additionalDays}
                  onChange={(e) => setExtendModal({ ...extendModal, additionalDays: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setExtendModal({ isOpen: false, voucher: null, additionalDays: 30 })}
                className="px-3 py-1.5 rounded-lg border text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleExtendExpiry}
                className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-bold text-xs"
              >
                Extend Expiry
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── REVOKE MODAL ────────────────────────────────────────────────────── */}
      {revokeModal.isOpen && revokeModal.voucher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 w-full max-w-sm p-6 space-y-4">
            <h3 className="font-bold text-sm text-rose-600">Revoke Voucher</h3>
            <p className="text-xs text-slate-500">
              Are you sure you want to revoke voucher <span className="font-mono font-bold text-rose-600">{revokeModal.voucher.code}</span>?
              This will disable it immediately.
            </p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Revocation Reason</label>
                <input
                  type="text"
                  placeholder="e.g. Fraudulent payment dispute"
                  value={revokeModal.reason}
                  onChange={(e) => setRevokeModal({ ...revokeModal, reason: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setRevokeModal({ isOpen: false, voucher: null, reason: '' })}
                className="px-3 py-1.5 rounded-lg border text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleRevokeVoucher}
                className="px-4 py-1.5 rounded-lg bg-rose-600 text-white font-bold text-xs"
              >
                Confirm Revocation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── RESTORE MODAL ───────────────────────────────────────────────────── */}
      {restoreModal.isOpen && restoreModal.voucher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 w-full max-w-sm p-6 space-y-4">
            <div className="flex items-center gap-2">
              <span className="text-xl">↩️</span>
              <h3 className="font-bold text-sm text-emerald-700">Restore Voucher</h3>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3">
              <p className="text-xs text-emerald-800 font-medium">
                Voucher <span className="font-mono font-bold">{restoreModal.voucher.code}</span> was revoked.
              </p>
              <p className="text-xs text-emerald-700 mt-1">
                Original reason: <em>{restoreModal.voucher.revokedReason || 'No reason given'}</em>
              </p>
              {Number(restoreModal.voucher.currentBalance) > 0 && (
                <p className="text-xs text-emerald-700 mt-1">
                  Remaining balance: <strong>KES {Number(restoreModal.voucher.currentBalance).toLocaleString()}</strong> — will be reactivated.
                </p>
              )}
            </div>
            <div className="text-xs space-y-1">
              <label className="block font-semibold mb-1">Reason for Restoration</label>
              <input
                type="text"
                placeholder="e.g. Customer provided valid proof of purchase"
                value={restoreModal.reason}
                onChange={(e) => setRestoreModal({ ...restoreModal, reason: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 outline-none"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setRestoreModal({ isOpen: false, voucher: null, reason: '' })}
                className="px-3 py-1.5 rounded-lg border text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleRestoreVoucher}
                className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs"
              >
                ↩ Restore Voucher
              </button>
            </div>
          </div>
        </div>
      )}

      {verifyModal.isOpen && verifyModal.voucher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md">
            <div className={`flex items-center gap-3 px-6 py-4 border-b border-slate-100 dark:border-slate-800 rounded-t-2xl ${verifyModal.action === 'approve' ? 'bg-emerald-50 dark:bg-emerald-950/30' : 'bg-rose-50 dark:bg-rose-950/30'
              }`}>
              {verifyModal.action === 'approve'
                ? <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                : <Ban className="w-5 h-5 text-rose-600" />
              }
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  {verifyModal.action === 'approve' ? 'Approve Payment & Activate Voucher' : 'Reject Payment'}
                </h3>
                <p className="text-xs text-slate-500">{verifyModal.voucher.code}</p>
              </div>
              <button
                onClick={() => setVerifyModal({ isOpen: false, voucher: null, action: '', reason: '' })}
                className="ml-auto p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              {/* Summary */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-400">Buyer</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">{verifyModal.voucher.buyerName} ({verifyModal.voucher.buyerPhone})</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Amount</span>
                  <span className="font-bold text-emerald-600">KES {Number(verifyModal.voucher.purchasePrice).toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Package</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">{verifyModal.voucher.package?.name || '—'}</span>
                </div>
                {verifyModal.voucher.paymentProofUrl && (
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400">Screenshot</span>
                    <a
                      href={getImageUrl(verifyModal.voucher.paymentProofUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => markScreenshotViewed(verifyModal.voucher.id)}
                      className="flex items-center gap-1 text-blue-600 hover:text-blue-700 font-semibold"
                    >
                      <Eye className="w-3 h-3" /> {viewedScreenshots.has(verifyModal.voucher.id) ? 'Viewed (Open Again)' : 'Open Screenshot'}
                    </a>
                  </div>
                )}
              </div>

              {verifyModal.action === 'approve' ? (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-400 space-y-1">
                  <p className="font-semibold">This will:</p>
                  <p>• Mark payment as completed</p>
                  <p>• Activate voucher (KES {Number(verifyModal.voucher.initialValue || verifyModal.voucher.purchasePrice).toLocaleString()} balance)</p>
                  <p>• Send WhatsApp notification to buyer/recipient</p>
                </div>
              ) : (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Rejection Reason *
                  </label>
                  <textarea
                    rows={3}
                    placeholder="e.g. Payment not found in M-Pesa statement. Please ensure correct till number and try again."
                    value={verifyModal.reason}
                    onChange={(e) => setVerifyModal(prev => ({ ...prev, reason: e.target.value }))}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-rose-500 outline-none resize-none"
                  />
                  <p className="text-[11px] text-slate-400">This reason will be sent to the buyer via WhatsApp.</p>
                </div>
              )}

              <div className="flex gap-2">
                <button
                  disabled={verifyingAction}
                  onClick={() => setVerifyModal({ isOpen: false, voucher: null, action: '', reason: '' })}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 font-semibold text-xs hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  disabled={verifyingAction || (verifyModal.action === 'approve' && !canApproveVoucher(verifyModal.voucher))}
                  onClick={verifyModal.action === 'approve' ? handleApprovePayment : handleRejectPayment}
                  className={`flex-1 py-2.5 rounded-xl font-bold text-xs text-white transition-colors flex items-center justify-center gap-1.5 ${verifyModal.action === 'approve'
                    ? (canApproveVoucher(verifyModal.voucher) && !verifyingAction ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-slate-300 dark:bg-slate-700 cursor-not-allowed')
                    : (!verifyingAction ? 'bg-rose-600 hover:bg-rose-700' : 'bg-rose-400 cursor-not-allowed')
                    }`}
                >
                  {verifyingAction ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>{verifyModal.action === 'approve' ? 'Approving...' : 'Rejecting...'}</span>
                    </>
                  ) : (
                    <span>{verifyModal.action === 'approve' ? '✅ Approve & Activate' : '❌ Reject Payment'}</span>
                  )}
                </button>
              </div>
            </div>
          </div >
        </div >
      )
      }

    </div >
  );
}

