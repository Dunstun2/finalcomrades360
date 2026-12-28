import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '@/shared/services/api';
import { getSocket } from '@/shared/services/socket';
import { resolveImageUrl } from '@/utils/imageUtils';
import { toast } from 'react-toastify';
import {
  Banknote, Search, RefreshCw, CheckCircle, XCircle,
  Clock, Zap, X, ShieldAlert, Upload, ExternalLink, Image as ImageIcon,
  ArrowLeft, Sliders, Plus, Trash2, Save
} from 'lucide-react';

function fmt(n) {
  return Number(n || 0).toLocaleString('en-KE', { maximumFractionDigits: 2 });
}

function fmtDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleString('en-KE', {
    day: 'numeric', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });
}

function formatPaymentDetails(details) {
  if (!details) return '—';
  if (typeof details === 'string') return details;
  if (typeof details === 'object') {
    return Object.entries(details)
      .filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== '')
      .map(([k, v]) => `${k}: ${v}`)
      .join(' · ');
  }
  return String(details);
}

const DEFAULT_TIERS = [
  { min: 100, max: 500, feeType: 'flat', fee: 15, feePercent: 0 },
  { min: 501, max: 1500, feeType: 'flat', fee: 25, feePercent: 0 },
  { min: 1501, max: 5000, feeType: 'flat', fee: 45, feePercent: 0 },
  { min: 5001, max: 20000, feeType: 'flat', fee: 75, feePercent: 0 },
  { min: 20001, max: '', feeType: 'flat', fee: 120, feePercent: 0 }
];

const STATUS_TABS = [
  { id: 'pending', label: 'Pending' },
  { id: 'completed', label: 'Approved / Paid' },
  { id: 'cancelled', label: 'Rejected' },
  { id: 'fees', label: 'Fee Ranges' }
];

export default function AdminWithdrawalProcessing({ hideHeader = false }) {
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab');
  const [statusTab, setStatusTab] = useState(
    ['pending', 'completed', 'cancelled', 'fees'].includes(initialTab) ? initialTab : 'pending'
  );
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Withdrawal Fee Ranges config state
  const [feeTiers, setFeeTiers] = useState(DEFAULT_TIERS);
  const [minWithdrawal, setMinWithdrawal] = useState(100);
  const [feeLoading, setFeeLoading] = useState(false);
  const [feeSaving, setFeeSaving] = useState(false);
  const [sampleAmount, setSampleAmount] = useState('1000');
  const [withdrawals, setWithdrawals] = useState([]);
  const [stats, setStats] = useState({ pending: 0, completed: 0, cancelled: 0, totalPendingAmount: 0 });
  const [loading, setLoading] = useState(true);

  const [approveTarget, setApproveTarget] = useState(null);
  const [confirmationRef, setConfirmationRef] = useState('');
  const [adminNote, setAdminNote] = useState('');
  const [proofFile, setProofFile] = useState(null);
  const [proofPreview, setProofPreview] = useState(null);
  const [proofUrl, setProofUrl] = useState('');
  const [lightboxSrc, setLightboxSrc] = useState(null);
  const fileInputRef = useRef(null);

  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchData = useCallback(async () => {
    if (statusTab === 'fees') return;
    setLoading(true);
    try {
      const [listRes, statsRes] = await Promise.all([
        api.get('/finance/admin-withdrawals', {
          params: { status: statusTab, search: searchQuery || undefined, limit: 100 }
        }),
        api.get('/finance/admin-withdrawals/stats').catch(() => null)
      ]);
      setWithdrawals(listRes.data?.data || []);
      if (statsRes?.data?.data) setStats(statsRes.data.data);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to load withdrawal requests');
    } finally {
      setLoading(false);
    }
  }, [statusTab, searchQuery]);

  const fetchFeeTiers = useCallback(async () => {
    setFeeLoading(true);
    try {
      const res = await api.get('/finance/withdrawal-fee-tiers');
      const tiers = res.data?.withdrawalTiers;
      if (Array.isArray(tiers) && tiers.length > 0) {
        setFeeTiers(tiers.map(t => ({
          min: t.min ?? 0,
          max: t.max === null || t.max === undefined ? '' : t.max,
          feeType: t.feeType === 'percent' ? 'percent' : 'flat',
          fee: t.fee ?? 0,
          feePercent: t.feePercent ?? 0
        })));
      }
      if (res.data?.minWithdrawal) setMinWithdrawal(res.data.minWithdrawal);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to load fee ranges');
    } finally {
      setFeeLoading(false);
    }
  }, []);

  useEffect(() => {
    if (['pending', 'completed', 'cancelled', 'fees'].includes(initialTab)) {
      setStatusTab(initialTab);
    }
  }, [initialTab]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (statusTab === 'fees') {
      fetchFeeTiers();
    }
  }, [statusTab, fetchFeeTiers]);

  const computePreviewFee = (amt) => {
    const num = Number(amt);
    if (!Number.isFinite(num) || num <= 0 || feeTiers.length === 0) return 0;
    const sorted = [...feeTiers]
      .filter(t => t && Number.isFinite(Number(t.min)))
      .sort((a, b) => Number(a.min) - Number(b.min));
    if (sorted.length === 0) return 0;
    let matched = sorted.find(t => {
      const minV = Number(t.min) || 0;
      const maxV = t.max !== '' && t.max !== null && t.max !== undefined && Number(t.max) > 0 ? Number(t.max) : Infinity;
      return num >= minV && num <= maxV;
    });
    if (!matched) {
      matched = num < (Number(sorted[0].min) || 0) ? sorted[0] : sorted[sorted.length - 1];
    }
    const fee = matched.feeType === 'percent'
      ? Math.round((Number(matched.feePercent || 0) / 100) * num)
      : Math.round(Number(matched.fee || 0));
    return Math.max(0, Math.min(fee, num));
  };

  const handleSaveFeeTiers = async (e) => {
    e.preventDefault();
    setFeeSaving(true);
    try {
      const payloadTiers = feeTiers.map(t => ({
        min: Number(t.min),
        max: t.max === '' || t.max === null || t.max === undefined ? null : Number(t.max),
        feeType: t.feeType === 'percent' ? 'percent' : 'flat',
        fee: t.feeType === 'flat' ? Number(t.fee || 0) : 0,
        feePercent: t.feeType === 'percent' ? Number(t.feePercent || 0) : 0
      }));
      const res = await api.put('/finance/withdrawal-fee-tiers', {
        withdrawalTiers: payloadTiers,
        minWithdrawal: Number(minWithdrawal) || 100
      });
      toast.success(res.data?.message || 'Withdrawal fee ranges saved');
      await fetchFeeTiers();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save fee ranges');
    } finally {
      setFeeSaving(false);
    }
  };

  // Real-time: refresh queue immediately on withdrawal notification events
  useEffect(() => {
    const socket = getSocket();
    const handler = (notification) => {
      const title = (notification?.title || '').toLowerCase();
      if (title.includes('withdrawal') || title.includes('payout')) {
        fetchData();
      }
    };
    socket.on('notification:new', handler);
    return () => { socket.off('notification:new', handler); };
  }, [fetchData]);

  const handleSearch = (e) => {
    e.preventDefault();
    setSearchQuery(searchInput.trim());
  };

  const handleProofChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProofFile(file);
    setProofUrl('');
    const reader = new FileReader();
    reader.onload = (ev) => setProofPreview(ev.target.result);
    reader.readAsDataURL(file);
  };

  const resetApproveModal = () => {
    setApproveTarget(null);
    setConfirmationRef('');
    setAdminNote('');
    setProofFile(null);
    setProofPreview(null);
    setProofUrl('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleApproveSubmit = async (e) => {
    e.preventDefault();
    if (!confirmationRef.trim()) {
      toast.error('Enter the M-Pesa / Bank disbursement reference');
      return;
    }
    setSubmitting(true);
    try {
      let uploadedProofUrl = proofUrl || null;
      if (proofFile && !uploadedProofUrl) {
        const fd = new FormData();
        fd.append('file', proofFile);
        const uploadRes = await api.post('/upload', fd, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        uploadedProofUrl = uploadRes.data?.url || uploadRes.data?.path || null;
      }

      await api.post(`/finance/admin-withdrawals/${approveTarget.id}/approve`, {
        confirmationReference: confirmationRef.trim(),
        note: adminNote.trim() || undefined,
        proofUrl: uploadedProofUrl || undefined
      });
      toast.success('Withdrawal approved, fee recorded, and customer notified');
      resetApproveModal();
      await fetchData();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to approve withdrawal');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    if (!rejectReason.trim()) {
      toast.error('Provide a clear rejection reason');
      return;
    }
    setSubmitting(true);
    try {
      await api.post(`/finance/admin-withdrawals/${rejectTarget.id}/reject`, {
        reason: rejectReason.trim()
      });
      toast.success('Withdrawal rejected and funds refunded to customer Main Wallet');
      setRejectTarget(null);
      setRejectReason('');
      await fetchData();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to reject withdrawal');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={hideHeader ? 'space-y-6' : 'max-w-7xl mx-auto p-4 md:p-6 space-y-6'}>
      {/* Header */}
      {!hideHeader && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2.5">
              <span className="p-2 rounded-xl bg-emerald-100 text-emerald-700">
                <Banknote size={22} />
              </span>
              Withdrawal Disbursements
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              Approve M-Pesa/bank disbursements with proof receipt, credit withdrawal fees, or reject and refund back to Main Wallet.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/dashboard/finance/wallets"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 transition"
            >
              <ArrowLeft size={14} /> Back to Wallet Management
            </Link>
            <Link
              to="/dashboard/finance/deposit-requests"
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100"
            >
              Deposit Requests
            </Link>
            <Link
              to="/dashboard/finance/payouts?tab=audit"
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100"
            >
              Global Earning Verification
            </Link>
            <button
              onClick={fetchData}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white border border-gray-200 text-gray-700 hover:bg-gray-50"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
            </button>
          </div>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4">
          <p className="text-xs font-semibold text-amber-700 uppercase">Pending Queue</p>
          <p className="text-2xl font-black text-amber-900 mt-1">{stats.pending || 0}</p>
        </div>
        <div className="bg-white border border-gray-200 rounded-2xl p-4">
          <p className="text-xs font-semibold text-gray-500 uppercase">Pending Value</p>
          <p className="text-2xl font-black text-gray-900 mt-1">KES {fmt(stats.totalPendingAmount)}</p>
        </div>
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4">
          <p className="text-xs font-semibold text-emerald-700 uppercase">Completed</p>
          <p className="text-2xl font-black text-emerald-900 mt-1">{stats.completed || 0}</p>
        </div>
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4">
          <p className="text-xs font-semibold text-red-700 uppercase">Rejected / Refunded</p>
          <p className="text-2xl font-black text-red-900 mt-1">{stats.cancelled || 0}</p>
        </div>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 bg-gray-100 p-1 rounded-xl w-fit">
          {STATUS_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setStatusTab(t.id)}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${statusTab === t.id
                ? 'bg-white text-gray-900 shadow-sm'
                : 'text-gray-500 hover:text-gray-800'
                }`}
            >
              {t.id === 'fees' && <Sliders size={12} />}
              {t.label}
            </button>
          ))}
        </div>

        {statusTab !== 'fees' && (
          <form onSubmit={handleSearch} className="flex gap-2">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search user, phone, Wallet ID..."
                className="pl-9 pr-3 py-1.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <button type="submit" className="px-3.5 py-1.5 rounded-xl bg-gray-900 text-white text-xs font-semibold">
              Filter
            </button>
          </form>
        )}
      </div>

      {statusTab === 'fees' ? (
        <form onSubmit={handleSaveFeeTiers} className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <Sliders size={17} className="text-emerald-600" />
                Withdrawal Fee Ranges
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Configure tiered transaction fees charged when users withdraw from their Main Wallet. Changes apply immediately to customer withdrawal previews.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFeeTiers(DEFAULT_TIERS)}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-gray-100 text-gray-700 hover:bg-gray-200"
              >
                Reset Defaults
              </button>
              <button
                type="button"
                onClick={() => {
                  const lastMax = Number(feeTiers[feeTiers.length - 1]?.max || 0);
                  const nextMin = lastMax > 0 ? lastMax + 1 : 100;
                  setFeeTiers(prev => [...prev, { min: nextMin, max: '', feeType: 'flat', fee: 50, feePercent: 0 }]);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100"
              >
                <Plus size={13} /> Add Range
              </button>
            </div>
          </div>

          {feeLoading ? (
            <div className="py-10 text-center text-sm text-gray-500">
              <RefreshCw size={18} className="animate-spin inline mr-2" /> Loading fee ranges...
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-gray-50 border border-gray-200 rounded-xl p-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Minimum Withdrawal Amount (KES)</label>
                  <input
                    type="number"
                    min="10"
                    required
                    value={minWithdrawal}
                    onChange={(e) => setMinWithdrawal(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div className="bg-white border border-emerald-200 rounded-xl p-3 flex items-center justify-between gap-3">
                  <div className="flex-1">
                    <label className="block text-[11px] font-semibold text-gray-600 mb-1">Live Fee Preview (Test Amount KES)</label>
                    <input
                      type="number"
                      min="1"
                      value={sampleAmount}
                      onChange={(e) => setSampleAmount(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs"
                    />
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[11px] text-gray-500">Fee: <strong className="text-orange-600">KES {fmt(computePreviewFee(sampleAmount))}</strong></p>
                    <p className="text-xs font-black text-emerald-700">
                      Net: KES {fmt(Math.max(0, Number(sampleAmount || 0) - computePreviewFee(sampleAmount)))}
                    </p>
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto border border-gray-200 rounded-xl">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase">
                      <th className="px-3 py-2.5 text-left">Min Amount (KES)</th>
                      <th className="px-3 py-2.5 text-left">Max Amount (KES, blank = no upper limit)</th>
                      <th className="px-3 py-2.5 text-left">Fee Type</th>
                      <th className="px-3 py-2.5 text-left">Fee Value</th>
                      <th className="px-3 py-2.5 text-right">Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {feeTiers.map((tier, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-2.5">
                          <input
                            type="number"
                            min="0"
                            required
                            value={tier.min}
                            onChange={(e) => setFeeTiers(prev => prev.map((r, i) => i === idx ? { ...r, min: e.target.value } : r))}
                            className="w-28 px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="number"
                            min={tier.min || 0}
                            placeholder="Unlimited"
                            value={tier.max}
                            onChange={(e) => setFeeTiers(prev => prev.map((r, i) => i === idx ? { ...r, max: e.target.value } : r))}
                            className="w-32 px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <select
                            value={tier.feeType}
                            onChange={(e) => setFeeTiers(prev => prev.map((r, i) => i === idx ? { ...r, feeType: e.target.value } : r))}
                            className="px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs bg-white"
                          >
                            <option value="flat">Flat (KES)</option>
                            <option value="percent">Percent (%)</option>
                          </select>
                        </td>
                        <td className="px-3 py-2.5">
                          {tier.feeType === 'percent' ? (
                            <div className="inline-flex items-center gap-1">
                              <input
                                type="number"
                                min="0"
                                max="100"
                                step="0.1"
                                required
                                value={tier.feePercent}
                                onChange={(e) => setFeeTiers(prev => prev.map((r, i) => i === idx ? { ...r, feePercent: e.target.value } : r))}
                                className="w-24 px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs"
                              />
                              <span className="text-xs text-gray-500">%</span>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <span className="text-xs text-gray-500">KES</span>
                              <input
                                type="number"
                                min="0"
                                step="1"
                                required
                                value={tier.fee}
                                onChange={(e) => setFeeTiers(prev => prev.map((r, i) => i === idx ? { ...r, fee: e.target.value } : r))}
                                className="w-24 px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs"
                              />
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            disabled={feeTiers.length <= 1}
                            onClick={() => setFeeTiers(prev => prev.filter((_, i) => i !== idx))}
                            className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 disabled:opacity-30"
                            title="Delete range"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={feeSaving}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Save size={15} />
                  {feeSaving ? 'Saving...' : 'Save Withdrawal Fee Ranges'}
                </button>
              </div>
            </>
          )}
        </form>
      ) : (
      /* Table */
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase">
                <th className="px-4 py-3 text-left">Customer / Wallet ID</th>
                <th className="px-4 py-3 text-left">Method & Destination</th>
                <th className="px-4 py-3 text-right">Gross / Fee</th>
                <th className="px-4 py-3 text-right">Net Payout</th>
                <th className="px-4 py-3 text-left">Requested</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-gray-500">
                    <RefreshCw size={18} className="animate-spin inline mr-2" /> Loading withdrawals...
                  </td>
                </tr>
              ) : withdrawals.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-gray-400">
                    No {statusTab} withdrawal requests found.
                  </td>
                </tr>
              ) : (
                withdrawals.map((w) => (
                  <tr key={w.id} className="hover:bg-gray-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-gray-900">{w.userName}</p>
                      <p className="text-xs text-gray-500">{w.userEmail || w.userPhone}</p>
                      {w.walletId && (
                        <span className="inline-block mt-1 px-2 py-0.5 rounded bg-slate-100 font-mono text-[11px] font-bold text-slate-700">
                          {w.walletId}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-xs font-bold uppercase">
                          {w.paymentMethod}
                        </span>
                        {w.isExpress && (
                          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[11px] font-bold">
                            <Zap size={10} /> Express
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-600 mt-1 break-all max-w-xs">
                        {formatPaymentDetails(w.paymentDetails)}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <p className="font-semibold text-gray-800">KES {fmt(w.amount)}</p>
                      <p className="text-xs text-gray-400">Fee: KES {fmt(w.fee)}</p>
                    </td>
                    <td className="px-4 py-3 text-right font-black text-emerald-700">
                      KES {fmt(w.netAmount)}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-500">
                      <p>{fmtDate(w.createdAt)}</p>
                      {w.note && <p className="text-gray-400 truncate max-w-[200px]" title={w.note}>{w.note}</p>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {w.status === 'pending' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => { setApproveTarget(w); setConfirmationRef(''); setAdminNote(''); setProofFile(null); setProofPreview(null); setProofUrl(''); }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700"
                          >
                            <CheckCircle size={13} /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => { setRejectTarget(w); setRejectReason(''); }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-red-50 text-red-700 hover:bg-red-100"
                          >
                            <XCircle size={13} /> Reject
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex flex-col items-end gap-1">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${w.status === 'completed'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-red-100 text-red-700'
                            }`}>
                            <Clock size={11} /> {w.status === 'completed' ? 'Approved' : 'Rejected'}
                          </span>
                          {w.payoutReference && (
                            <span className="text-[11px] font-mono text-gray-500">Ref: {w.payoutReference}</span>
                          )}
                          {w.payoutProofUrl && (
                            <button
                              type="button"
                              onClick={() => setLightboxSrc(resolveImageUrl(w.payoutProofUrl))}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline"
                            >
                              <ImageIcon size={11} /> View Receipt
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* Approve Modal */}
      {approveTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={resetApproveModal}>
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-gray-900">Confirm Disbursement</h3>
              <button onClick={resetApproveModal} className="text-gray-400 hover:text-gray-700">
                <X size={18} />
              </button>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs space-y-1">
              <p className="font-bold text-emerald-900">{approveTarget.userName} ({approveTarget.paymentMethod})</p>
              <p className="text-emerald-800">Net to send: <span className="font-black">KES {fmt(approveTarget.netAmount)}</span> (Fee: KES {fmt(approveTarget.fee)})</p>
              <p className="text-emerald-700">{formatPaymentDetails(approveTarget.paymentDetails)}</p>
            </div>
            <form onSubmit={handleApproveSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Disbursement Reference *</label>
                <input
                  type="text"
                  required
                  value={confirmationRef}
                  onChange={(e) => setConfirmationRef(e.target.value)}
                  placeholder="e.g. M-Pesa QK82..."
                  className="w-full px-3.5 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Payout Receipt Screenshot (Optional)</label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleProofChange}
                  className="hidden"
                />
                {!proofPreview ? (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-3 px-4 border-2 border-dashed border-gray-300 rounded-xl text-xs font-semibold text-gray-600 hover:border-emerald-400 hover:bg-emerald-50/40 flex items-center justify-center gap-2 transition"
                  >
                    <Upload size={14} /> Upload M-Pesa / Bank Confirmation Screenshot
                  </button>
                ) : (
                  <div className="border border-emerald-200 rounded-xl overflow-hidden bg-emerald-50/40">
                    <img src={proofPreview} alt="Payout proof preview" className="w-full max-h-40 object-contain bg-white" />
                    <div className="px-3 py-1.5 flex items-center justify-between text-xs">
                      <span className="text-emerald-800 truncate">{proofFile?.name}</span>
                      <button
                        type="button"
                        onClick={() => { setProofFile(null); setProofPreview(null); setProofUrl(''); if (fileInputRef.current) fileInputRef.current.value = ''; }}
                        className="text-red-600 font-semibold hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Admin Note (Optional)</label>
                <input
                  type="text"
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                  placeholder="Optional internal note"
                  className="w-full px-3.5 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={resetApproveModal} className="px-4 py-2 rounded-xl text-sm bg-gray-100 text-gray-700">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {submitting ? 'Approving...' : 'Mark Approved'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Proof Lightbox */}
      {lightboxSrc && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setLightboxSrc(null)}>
          <div className="relative max-w-3xl w-full" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setLightboxSrc(null)} className="absolute -top-9 right-0 text-white flex items-center gap-1 text-sm">
              <X size={16} /> Close
            </button>
            <img src={lightboxSrc} alt="Disbursement receipt" className="w-full max-h-[85vh] object-contain rounded-xl bg-white" />
            <a
              href={lightboxSrc}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-xs text-white/90 hover:text-white underline"
            >
              <ExternalLink size={12} /> Open original image
            </a>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={() => setRejectTarget(null)}>
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <ShieldAlert size={18} className="text-red-600" />
                Reject & Refund Withdrawal
              </h3>
              <button onClick={() => setRejectTarget(null)} className="text-gray-400 hover:text-gray-700">
                <X size={18} />
              </button>
            </div>
            <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-800">
              Rejecting will refund <strong>KES {fmt(rejectTarget.amount)}</strong> back to{' '}
              <strong>{rejectTarget.userName}</strong>&apos;s Main Wallet and notify them.
            </div>
            <form onSubmit={handleRejectSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Rejection Reason *</label>
                <textarea
                  rows={3}
                  required
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="e.g. Invalid M-Pesa phone number provided"
                  className="w-full px-3.5 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setRejectTarget(null)} className="px-4 py-2 rounded-xl text-sm bg-gray-100 text-gray-700">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl text-sm font-semibold bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {submitting ? 'Rejecting...' : 'Reject & Refund'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
