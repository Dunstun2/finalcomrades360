import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import api from '../../../utils/api';
import { getSocket } from '../../../shared/services/socket';
import PeriodStatsAndRangeBar from '../components/PeriodStatsAndRangeBar';
import {
  CheckCircle, XCircle, RefreshCw, AlertTriangle, User, ExternalLink,
  Clock, Wallet, History, Settings,
  Search, Eye, ToggleLeft, ToggleRight, Plus, Edit2, Trash2,
  Save, X, ChevronLeft, ChevronRight, ChevronUp, TrendingUp, BadgeCheck, Ban,
  ZoomIn, Edit3, Info, ArrowLeft
} from 'lucide-react';

// ─── Utility ────────────────────────────────────────────────────────────────

const METHOD_COLORS = {
  mpesa: 'bg-green-100 text-green-700',
  mpesa_till: 'bg-green-100 text-green-700',
  mpesa_paybill: 'bg-green-100 text-green-700',
  stk_push: 'bg-emerald-100 text-emerald-700',
  bank: 'bg-blue-100 text-blue-700',
  bank_transfer: 'bg-blue-100 text-blue-700',
  cash: 'bg-yellow-100 text-yellow-700',
};

const STATUS_STYLES = {
  completed: 'bg-emerald-100 text-emerald-700',
  cancelled: 'bg-red-100 text-red-700',
  pending_deposit: 'bg-amber-100 text-amber-700',
};

const STATUS_LABELS = {
  completed: 'Confirmed',
  cancelled: 'Rejected',
  pending_deposit: 'Pending',
};

function fmt(n) { return Number(n || 0).toLocaleString('en-KE'); }
function fmtDate(d) {
  return new Date(d).toLocaleString('en-KE', {
    day: 'numeric', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });
}

// ─── Shared Feedback Banner ──────────────────────────────────────────────────

function FeedbackBanner({ feedback }) {
  if (!feedback) return null;
  return (
    <div className={`px-4 py-3 rounded-xl text-sm font-medium border ${feedback.type === 'success'
      ? 'bg-green-50 text-green-800 border-green-200'
      : 'bg-red-50 text-red-700 border-red-200'
      }`}>
      {feedback.text}
    </div>
  );
}

// ─── Lightbox ────────────────────────────────────────────────────────────────

function Lightbox({ src, onClose }) {
  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div className="relative max-w-4xl w-full" onClick={e => e.stopPropagation()}>
        <button
          onClick={onClose}
          className="absolute -top-10 right-0 text-white/80 hover:text-white flex items-center gap-1 text-sm"
        >
          <X size={18} /> Close (Esc)
        </button>
        <img
          src={src}
          alt="Payment proof full view"
          className="w-full max-h-[85vh] object-contain rounded-xl shadow-2xl"
        />
        <a
          href={src}
          target="_blank"
          rel="noreferrer"
          className="absolute bottom-3 right-3 bg-white/90 text-gray-800 text-xs font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1 hover:bg-white shadow"
        >
          <ExternalLink size={12} /> Open full size
        </a>
      </div>
    </div>
  );
}

// ─── Tab 1: Pending Requests ─────────────────────────────────────────────────

function DepositCard({ dep, onConfirm, onReject, processing }) {
  const [showReject, setShowReject] = useState(false);
  const [rejectNote, setRejectNote] = useState('');
  const [lightbox, setLightbox] = useState(false);
  const [editAmount, setEditAmount] = useState(false);
  const [creditAmount, setCreditAmount] = useState(String(dep.amount));
  const [adminNote, setAdminNote] = useState('');

  const methodColor = METHOD_COLORS[dep.paymentMethod] || 'bg-gray-100 text-gray-700';
  const proofUrl = dep.paymentProofUrl
    ? (dep.paymentProofUrl.startsWith('http') ? dep.paymentProofUrl : `${window.location.origin}${dep.paymentProofUrl}`)
    : null;
  const isImage = proofUrl && /\.(jpg|jpeg|png|webp|gif)(\?.*)?$/i.test(proofUrl);

  const parsedCredit = parseFloat(creditAmount) || 0;
  const amountDiffers = parsedCredit !== parseFloat(dep.amount);

  return (
    <>
      {lightbox && proofUrl && (
        <Lightbox src={proofUrl} onClose={() => setLightbox(false)} />
      )}

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 bg-gray-50 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <span className={`text-xs font-bold px-2.5 py-1 rounded-full capitalize ${methodColor}`}>
              {(dep.paymentMethod || 'mpesa').replace(/_/g, ' ')}
            </span>
            <span className="text-xs text-gray-400 flex items-center gap-1">
              <Clock size={11} /> {fmtDate(dep.requestedAt || dep.createdAt)}
            </span>
          </div>
          <span className="text-xs bg-amber-100 text-amber-700 font-semibold px-2.5 py-1 rounded-full">
            Pending Verification
          </span>
        </div>

        <div className="p-5 space-y-4">
          {/* Two-column: user info + amount */}
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <User size={15} className="text-gray-400" />
                <span className="font-semibold text-gray-800">{dep.userName || 'Unknown'}</span>
              </div>
              {dep.userPhone && <p className="text-xs text-gray-500 ml-5">📱 {dep.userPhone}</p>}
              {dep.userEmail && <p className="text-xs text-gray-500 ml-5">✉️ {dep.userEmail}</p>}
            </div>

            {/* Amount — editable */}
            <div className="text-right">
              <div className="flex items-center gap-1.5 justify-end mb-0.5">
                <p className="text-xs text-gray-400 uppercase tracking-wide font-medium">Amount to Credit</p>
                <button
                  type="button"
                  onClick={() => { setEditAmount(v => !v); setCreditAmount(String(dep.amount)); }}
                  className="text-indigo-500 hover:text-indigo-700"
                  title="Edit credit amount"
                >
                  <Edit3 size={13} />
                </button>
              </div>
              {editAmount ? (
                <div className="flex items-center gap-1 justify-end">
                  <span className="text-sm font-semibold text-gray-500">KES</span>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={creditAmount}
                    onChange={e => setCreditAmount(e.target.value)}
                    className="w-28 text-right text-xl font-black text-indigo-700 border-b-2 border-indigo-400 focus:outline-none bg-transparent"
                    autoFocus
                  />
                </div>
              ) : (
                <p className={`text-3xl font-black ${amountDiffers ? 'text-indigo-700' : 'text-emerald-700'}`}>
                  KES {fmt(parsedCredit)}
                </p>
              )}
              {amountDiffers && (
                <p className="text-xs text-amber-600 mt-0.5 font-medium">
                  Originally requested: KES {fmt(dep.amount)}
                </p>
              )}
            </div>
          </div>

          {/* Reference code */}
          {dep.paymentReference && (
            <div className="bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 flex items-center justify-between">
              <div>
                <p className="text-[10px] text-gray-400 uppercase tracking-wider font-semibold">M-Pesa / Reference Code</p>
                <p className="font-mono font-bold text-gray-800 text-sm mt-0.5">{dep.paymentReference}</p>
              </div>
              <button
                type="button"
                onClick={() => navigator.clipboard.writeText(dep.paymentReference)}
                className="text-xs text-blue-500 hover:text-blue-700 font-medium"
              >
                Copy
              </button>
            </div>
          )}

          {/* ── Proof screenshot — always visible ── */}
          {proofUrl ? (
            <div className="rounded-xl overflow-hidden border border-gray-200 bg-gray-50">
              <div className="px-3 py-2 bg-gray-100 border-b border-gray-200 flex items-center justify-between">
                <span className="text-xs font-semibold text-gray-600">Payment Proof / Screenshot</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setLightbox(true)}
                    className="text-xs text-indigo-600 font-semibold flex items-center gap-1 hover:text-indigo-800"
                  >
                    <ZoomIn size={12} /> Full screen
                  </button>
                  <a href={proofUrl} target="_blank" rel="noreferrer"
                    className="text-xs text-blue-600 font-medium flex items-center gap-1 hover:underline">
                    <ExternalLink size={11} /> Open
                  </a>
                </div>
              </div>
              {isImage ? (
                <img
                  src={proofUrl}
                  alt="Payment proof"
                  className="w-full max-h-64 object-contain cursor-zoom-in"
                  onClick={() => setLightbox(true)}
                  title="Click to zoom"
                />
              ) : (
                <div className="p-4 flex items-center gap-2">
                  <ExternalLink size={14} className="text-blue-500" />
                  <a href={proofUrl} target="_blank" rel="noreferrer"
                    className="text-sm text-blue-600 underline break-all">
                    Open proof document
                  </a>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              <AlertTriangle size={13} />
              No payment screenshot provided — verify manually via your payment portal before confirming.
            </div>
          )}

          {/* Amount mismatch warning */}
          {amountDiffers && (
            <div className="flex items-start gap-2 text-xs text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-lg px-3 py-2.5">
              <Info size={13} className="shrink-0 mt-0.5" />
              <span>
                You are crediting <strong>KES {fmt(parsedCredit)}</strong> instead of the requested <strong>KES {fmt(dep.amount)}</strong>.
                The transaction record will be updated to reflect this adjustment and the customer will be notified.
              </span>
            </div>
          )}

          {/* Admin note */}
          <div>
            <label className="text-xs text-gray-500 font-medium">Admin note (optional)</label>
            <input
              type="text"
              value={adminNote}
              onChange={e => setAdminNote(e.target.value)}
              placeholder="e.g. Verified via M-Pesa portal, adjusted to actual received amount..."
              className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300"
            />
          </div>

          {/* Action buttons */}
          <div className="flex gap-2 pt-1">
            <button
              onClick={() => onConfirm(dep.id, dep.amount, dep.userName, parsedCredit, adminNote)}
              disabled={!!processing || parsedCredit <= 0}
              className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 transition"
            >
              <CheckCircle size={15} />
              {processing === 'confirming'
                ? 'Crediting wallet...'
                : `Confirm & Credit KES ${fmt(parsedCredit)}`}
            </button>
            <button
              onClick={() => setShowReject(v => !v)}
              disabled={!!processing}
              className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-red-50 text-red-600 border border-red-200 text-sm font-semibold hover:bg-red-100 disabled:opacity-50 transition"
            >
              <XCircle size={15} /> Reject
            </button>
          </div>

          {/* Reject panel */}
          {showReject && (
            <div className="border border-red-200 rounded-xl p-3 bg-red-50 space-y-2">
              <p className="text-xs font-semibold text-red-700">Rejection reason (sent to customer)</p>
              <input
                type="text"
                placeholder="e.g. Screenshot unclear, wrong amount, expired receipt..."
                value={rejectNote}
                onChange={e => setRejectNote(e.target.value)}
                className="w-full border border-red-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-300 bg-white"
              />
              <div className="flex gap-2">
                <button onClick={() => setShowReject(false)}
                  className="flex-1 py-2 text-sm text-gray-600 bg-white border border-gray-200 rounded-lg hover:bg-gray-50">
                  Cancel
                </button>
                <button
                  onClick={() => onReject(dep.id, rejectNote)}
                  disabled={processing === 'rejecting'}
                  className="flex-1 py-2 text-sm font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50"
                >
                  {processing === 'rejecting' ? 'Rejecting...' : 'Confirm Rejection'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function PendingTab({ onCountChange }) {
  const [deposits, setDeposits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [processing, setProcessing] = useState({});
  const [feedback, setFeedback] = useState(null);

  // Sync count to parent whenever deposits list changes — outside of state updaters
  useEffect(() => {
    onCountChange(deposits.length);
  }, [deposits.length, onCountChange]);

  const showFeedback = (type, text) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 5000);
  };

  const fetchDeposits = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await api.get('/wallet/deposit/pending');
      const data = res.data || res;
      const list = Array.isArray(data) ? data : [];
      setDeposits(list);
    } catch (err) {
      setError('Failed to load deposit requests. ' + (err?.response?.data?.error || err.message));
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchDeposits(); }, [fetchDeposits]);

  // Real-time: when an admin notification about a new deposit arrives, refresh the list
  useEffect(() => {
    const socket = getSocket();
    const handler = (notification) => {
      const title = (notification?.title || '').toLowerCase();
      if (title.includes('deposit')) {
        fetchDeposits();
      }
    };
    socket.on('notification:new', handler);
    return () => { socket.off('notification:new', handler); };
  }, [fetchDeposits]);

  const handleConfirm = async (txId, amount, userName, overrideAmount, note) => {
    const creditAmt = overrideAmount && overrideAmount !== amount ? overrideAmount : amount;
    const wasAdjusted = creditAmt !== amount;
    setProcessing(p => ({ ...p, [txId]: 'confirming' }));
    try {
      await api.post(`/wallet/deposit/${txId}/confirm`, {
        note: note || 'Admin verified',
        ...(wasAdjusted && { overrideAmount: creditAmt })
      });
      setDeposits(d => d.filter(dep => dep.id !== txId));
      showFeedback('success', `✅ KES ${fmt(creditAmt)} credited to ${userName}'s wallet.${wasAdjusted ? ` (Adjusted from KES ${fmt(amount)})` : ''}`);
    } catch (err) {
      showFeedback('error', '❌ Failed to confirm: ' + (err?.response?.data?.error || err.message));
    } finally { setProcessing(p => ({ ...p, [txId]: null })); }
  };

  const handleReject = async (txId, reason) => {
    setProcessing(p => ({ ...p, [txId]: 'rejecting' }));
    try {
      await api.post(`/wallet/deposit/${txId}/reject`, { reason: reason || 'Invalid proof' });
      setDeposits(d => d.filter(dep => dep.id !== txId));
      showFeedback('success', '✅ Deposit request rejected and customer notified.');
    } catch (err) {
      showFeedback('error', '❌ Failed to reject: ' + (err?.response?.data?.error || err.message));
    } finally { setProcessing(p => ({ ...p, [txId]: null })); }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-500">
          {deposits.length > 0
            ? `${deposits.length} request${deposits.length > 1 ? 's' : ''} awaiting verification`
            : 'No pending requests'}
        </p>
        <button onClick={fetchDeposits} disabled={loading}
          className="flex items-center gap-1.5 text-sm px-3 py-2 rounded-lg bg-gray-100 text-gray-700 hover:bg-gray-200 disabled:opacity-50 transition">
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      <FeedbackBanner feedback={feedback} />

      {error && (
        <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl">
          <AlertTriangle size={16} /> {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-gray-500">
          <RefreshCw className="animate-spin mr-2" size={18} /> Loading pending deposits...
        </div>
      ) : deposits.length === 0 && !error ? (
        <div className="bg-white rounded-xl border border-gray-200 py-16 text-center shadow-sm">
          <CheckCircle size={40} className="mx-auto mb-3 text-emerald-400" />
          <p className="font-semibold text-gray-700">All caught up!</p>
          <p className="text-sm text-gray-400 mt-1">Customer deposits appear here when submitted.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {deposits.map(dep => (
            <DepositCard
              key={dep.id}
              dep={dep}
              processing={processing[dep.id]}
              onConfirm={handleConfirm}
              onReject={handleReject}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Tab 2: History ───────────────────────────────────────────────────────────

function HistoryTab() {
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [periodTotals, setPeriodTotals] = useState({
    today: 0, month: 0, year: 0, filteredConfirmed: 0, filteredTotal: 0, filteredCount: 0
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [dateRange, setDateRange] = useState({ startDate: '', endDate: '', preset: 'all' });
  const [page, setPage] = useState(0);
  const [expanded, setExpanded] = useState(null);
  const LIMIT = 20;

  const fetchHistory = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const params = new URLSearchParams({
        limit: LIMIT,
        offset: page * LIMIT,
        ...(statusFilter !== 'all' && { status: statusFilter }),
        ...(search && { search }),
        ...(dateRange.startDate && { startDate: dateRange.startDate }),
        ...(dateRange.endDate && { endDate: dateRange.endDate })
      });
      const res = await api.get(`/wallet/deposit/history?${params}`);
      const data = res.data || res;
      setRows(data.data || []);
      setTotal(data.total || 0);
      if (data.periodTotals) setPeriodTotals(data.periodTotals);
    } catch (err) {
      setError('Failed to load history. ' + (err?.response?.data?.error || err.message));
    } finally { setLoading(false); }
  }, [statusFilter, search, dateRange.startDate, dateRange.endDate, page]);

  useEffect(() => { fetchHistory(); }, [fetchHistory]);

  const totalPages = Math.ceil(total / LIMIT);

  return (
    <div className="space-y-4">
      <PeriodStatsAndRangeBar
        todayAmount={periodTotals.today}
        monthAmount={periodTotals.month}
        yearAmount={periodTotals.year}
        filteredAmount={statusFilter === 'cancelled' ? periodTotals.filteredTotal : periodTotals.filteredConfirmed}
        todaySub="Confirmed today"
        monthSub="Confirmed this month"
        yearSub="Confirmed this year"
        filteredTitle={statusFilter === 'cancelled' ? 'Filtered Rejected' : 'Filtered Confirmed'}
        filteredSub={`${periodTotals.filteredCount || 0} matching record(s)`}
        startDate={dateRange.startDate}
        endDate={dateRange.endDate}
        activePreset={dateRange.preset}
        onRangeChange={(next) => {
          setDateRange(next);
          setPage(0);
        }}
      />

      {/* Filters */}
      <div className="flex flex-wrap gap-3 items-center">
        <div className="flex gap-1">
          {['all', 'completed', 'cancelled'].map(s => (
            <button key={s}
              onClick={() => { setStatusFilter(s); setPage(0); }}
              className={`text-xs px-3 py-1.5 rounded-lg font-medium capitalize transition ${statusFilter === s
                ? 'bg-indigo-600 text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}>
              {s === 'all' ? 'All' : s === 'completed' ? 'Confirmed' : 'Rejected'}
            </button>
          ))}
        </div>
        <div className="flex gap-2 ml-auto">
          <input
            type="text"
            placeholder="Search name, email, phone, Wallet ID or ref..."
            value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { setSearch(searchInput); setPage(0); } }}
            className="border border-gray-200 rounded-lg px-3 py-1.5 text-sm w-64 focus:outline-none focus:ring-2 focus:ring-indigo-300"
          />
          <button onClick={() => { setSearch(searchInput); setPage(0); }}
            className="bg-indigo-600 text-white px-3 py-1.5 rounded-lg text-sm font-medium hover:bg-indigo-700 flex items-center gap-1">
            <Search size={13} /> Search
          </button>
          {(search || dateRange.startDate || dateRange.endDate) && (
            <button onClick={() => { setSearch(''); setSearchInput(''); setDateRange({ startDate: '', endDate: '', preset: 'all' }); setPage(0); }}
              className="text-xs text-gray-500 hover:text-gray-700 flex items-center gap-1 px-2">
              <X size={13} /> Clear
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">
          <AlertTriangle size={15} /> {error}
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-gray-500">
            <RefreshCw className="animate-spin mr-2" size={18} /> Loading...
          </div>
        ) : rows.length === 0 ? (
          <div className="text-center py-14 text-gray-400">
            <History size={36} className="mx-auto mb-2 opacity-30" />
            <p className="text-sm">No deposit history found.</p>
          </div>
        ) : (
          <>
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-100 text-xs text-gray-500 uppercase tracking-wide">
                  <th className="px-4 py-3 text-left">Customer</th>
                  <th className="px-4 py-3 text-left">Amount</th>
                  <th className="px-4 py-3 text-left">Method</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-left">Date</th>
                  <th className="px-4 py-3 text-center">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {rows.map(row => (
                  <React.Fragment key={row.id}>
                    <tr className="hover:bg-gray-50 transition">
                      <td className="px-4 py-3">
                        <p className="font-medium text-gray-800">{row.userName}</p>
                        {row.userPhone && <p className="text-xs text-gray-400">{row.userPhone}</p>}
                      </td>
                      <td className="px-4 py-3 font-bold text-gray-800">KES {fmt(row.amount)}</td>
                      <td className="px-4 py-3">
                        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full capitalize ${METHOD_COLORS[row.paymentMethod] || 'bg-gray-100 text-gray-600'}`}>
                          {(row.paymentMethod || '—').replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${STATUS_STYLES[row.status] || 'bg-gray-100 text-gray-600'}`}>
                          {STATUS_LABELS[row.status] || row.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-500">{fmtDate(row.createdAt)}</td>
                      <td className="px-4 py-3 text-center">
                        <button
                          onClick={() => setExpanded(expanded === row.id ? null : row.id)}
                          className="text-indigo-500 hover:text-indigo-700"
                          title="View details"
                        >
                          {expanded === row.id ? <ChevronUp size={16} /> : <Eye size={16} />}
                        </button>
                      </td>
                    </tr>
                    {expanded === row.id && (
                      <tr>
                        <td colSpan={6} className="px-4 pb-4 bg-indigo-50 border-b border-indigo-100">
                          <div className="text-xs space-y-1 mt-2 text-gray-600">
                            <p><span className="font-semibold">Email:</span> {row.userEmail || '—'}</p>
                            {row.paymentReference && (
                              <p><span className="font-semibold">Reference:</span> <span className="font-mono">{row.paymentReference}</span></p>
                            )}
                            <p><span className="font-semibold">Note:</span> {row.note || '—'}</p>
                            <p><span className="font-semibold">Description:</span> {row.description || '—'}</p>
                            <p><span className="font-semibold">Requested at:</span> {fmtDate(row.requestedAt)}</p>
                            <p><span className="font-semibold">Processed at:</span> {fmtDate(row.updatedAt)}</p>
                            {row.paymentProofUrl && (
                              <p>
                                <span className="font-semibold">Proof: </span>
                                <a href={row.paymentProofUrl.startsWith('http') ? row.paymentProofUrl : `${window.location.origin}${row.paymentProofUrl}`}
                                  target="_blank" rel="noreferrer"
                                  className="text-blue-600 underline">
                                  View screenshot
                                </a>
                              </p>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100 bg-gray-50">
                <span className="text-xs text-gray-500">
                  Showing {page * LIMIT + 1}–{Math.min((page + 1) * LIMIT, total)} of {total}
                </span>
                <div className="flex gap-1">
                  <button disabled={page === 0} onClick={() => setPage(p => p - 1)}
                    className="p-1.5 rounded-lg hover:bg-gray-200 disabled:opacity-30">
                    <ChevronLeft size={15} />
                  </button>
                  <span className="px-3 py-1 text-xs font-medium">{page + 1} / {totalPages}</span>
                  <button disabled={page >= totalPages - 1} onClick={() => setPage(p => p + 1)}
                    className="p-1.5 rounded-lg hover:bg-gray-200 disabled:opacity-30">
                    <ChevronRight size={15} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ─── Tab 3: Deposit Methods ───────────────────────────────────────────────────

const DEPOSIT_RELEVANT_TYPES = ['manual_verification', 'automated_gateway'];
const DEPOSIT_RELEVANT_SCOPES = ['wallet_deposit', 'marketplace', 'fastfood'];

const parseScopes = (raw) => {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    } catch { }
    return raw.split(',').map(s => s.trim()).filter(Boolean);
  }
  return [];
};

function MethodRow({ method, onToggle, onEdit, onDelete }) {
  const scopes = parseScopes(method.allowedScopes);
  const isDepositRelevant = () => {
    return scopes.some(s => DEPOSIT_RELEVANT_SCOPES.includes(s)) || DEPOSIT_RELEVANT_TYPES.includes(method.type);
  };

  return (
    <tr className={`hover:bg-gray-50 transition ${!isDepositRelevant() ? 'opacity-60' : ''}`}>
      <td className="px-4 py-3">
        <div className="flex items-center gap-2">
          {method.isEnabled
            ? <BadgeCheck size={15} className="text-emerald-500 shrink-0" />
            : <Ban size={15} className="text-gray-300 shrink-0" />}
          <div>
            <p className="font-medium text-gray-800 text-sm">{method.name}</p>
            <p className="text-xs text-gray-400 font-mono">{method.code}</p>
          </div>
          {method.badgeText && (
            <span className="text-[10px] bg-indigo-100 text-indigo-700 font-bold px-1.5 py-0.5 rounded-full">
              {method.badgeText}
            </span>
          )}
        </div>
      </td>
      <td className="px-4 py-3 text-xs text-gray-500 capitalize">{(method.type || '').replace(/_/g, ' ')}</td>
      <td className="px-4 py-3 text-xs text-gray-600">
        {method.paybillOrTill
          ? <span className="font-mono bg-gray-100 px-1.5 py-0.5 rounded">{method.paybillOrTill}</span>
          : <span className="text-gray-300">—</span>}
      </td>
      <td className="px-4 py-3 text-xs text-gray-500">
        {scopes.join(', ') || '—'}
      </td>
      <td className="px-4 py-3 text-xs">
        {method.requireProofUpload
          ? <span className="text-amber-600 font-semibold">Required</span>
          : <span className="text-gray-400">Optional</span>}
      </td>
      <td className="px-4 py-3">
        <button
          onClick={() => onToggle(method)}
          disabled={method.isLocked}
          title={method.isLocked ? method.lockedReason || 'Locked' : (method.isEnabled ? 'Disable' : 'Enable')}
          className={`flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full transition ${method.isLocked
            ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
            : method.isEnabled
              ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
              : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
            }`}
        >
          {method.isEnabled
            ? <><ToggleRight size={13} /> Enabled</>
            : <><ToggleLeft size={13} /> Disabled</>}
        </button>
      </td>
      <td className="px-4 py-3">
        <div className="flex gap-1 justify-end">
          <button onClick={() => onEdit(method)}
            className="p-1.5 text-indigo-500 hover:bg-indigo-50 rounded-lg transition" title="Edit">
            <Edit2 size={14} />
          </button>
          {!['mpesa_till', 'cash_on_delivery', 'wallet', 'voucher', 'stk_push'].includes(method.code) && (
            <button onClick={() => onDelete(method)}
              className="p-1.5 text-red-400 hover:bg-red-50 rounded-lg transition" title="Delete">
              <Trash2 size={14} />
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}

const EMPTY_METHOD = {
  name: '', code: '', description: '', type: 'manual_verification', isEnabled: true,
  paybillOrTill: '', accountNumber: '', accountName: '', instructions: '',
  requireProofUpload: false, badgeText: '', displayOrder: 0,
  allowedScopes: ['marketplace', 'wallet_deposit'], minOrderAmount: 0, maxOrderAmount: ''
};

function MethodModal({ method, onClose, onSave }) {
  const [form, setForm] = useState(() => method ? {
    ...method,
    allowedScopes: parseScopes(method.allowedScopes),
    maxOrderAmount: method.maxOrderAmount ?? ''
  } : EMPTY_METHOD);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const isNew = !method?.id;

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const handleScopeToggle = (scope) => {
    const scopes = Array.isArray(form.allowedScopes) ? form.allowedScopes : [];
    set('allowedScopes', scopes.includes(scope) ? scopes.filter(s => s !== scope) : [...scopes, scope]);
  };

  const handleSubmit = async () => {
    if (!form.name.trim()) { setError('Name is required.'); return; }
    setSaving(true); setError(null);
    try {
      const payload = {
        ...form,
        maxOrderAmount: form.maxOrderAmount === '' ? null : Number(form.maxOrderAmount)
      };
      if (isNew) {
        await api.post('/payment-methods/admin', payload);
      } else {
        await api.put(`/payment-methods/admin/${method.id}`, payload);
      }
      onSave();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to save.');
    } finally { setSaving(false); }
  };

  const ALL_SCOPES = ['marketplace', 'fastfood', 'wallet_deposit', 'vouchers', 'subscriptions'];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h3 className="font-bold text-gray-800">{isNew ? 'Add Deposit Method' : 'Edit Deposit Method'}</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
        </div>

        <div className="px-6 py-5 space-y-4">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-3 py-2 rounded-lg">{error}</div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Display Name *</label>
              <input value={form.name} onChange={e => set('name', e.target.value)}
                className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300" />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Type</label>
              <select value={form.type} onChange={e => set('type', e.target.value)}
                className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300">
                <option value="manual_verification">Manual Verification</option>
                <option value="automated_gateway">Automated Gateway</option>
                <option value="in_person">In Person</option>
                <option value="internal_balance">Internal Balance</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Paybill / Till No.</label>
              <input value={form.paybillOrTill} onChange={e => set('paybillOrTill', e.target.value)}
                placeholder="e.g. 123456"
                className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300" />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Account Number</label>
              <input value={form.accountNumber} onChange={e => set('accountNumber', e.target.value)}
                className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300" />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Account Name</label>
              <input value={form.accountName} onChange={e => set('accountName', e.target.value)}
                className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300" />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Min Amount (KES)</label>
              <input type="number" value={form.minOrderAmount} onChange={e => set('minOrderAmount', e.target.value)}
                className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300" />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Max Amount (KES, blank = none)</label>
              <input type="number" value={form.maxOrderAmount} onChange={e => set('maxOrderAmount', e.target.value)}
                placeholder="No limit"
                className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300" />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Badge (e.g. "Popular")</label>
              <input value={form.badgeText} onChange={e => set('badgeText', e.target.value)}
                className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300" />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Display Order</label>
              <input type="number" value={form.displayOrder} onChange={e => set('displayOrder', e.target.value)}
                className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300" />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Description</label>
            <input value={form.description} onChange={e => set('description', e.target.value)}
              className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300" />
          </div>

          <div>
            <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Customer Instructions</label>
            <textarea value={form.instructions} onChange={e => set('instructions', e.target.value)} rows={3}
              placeholder="Step-by-step instructions shown to customer..."
              className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300 resize-none" />
          </div>

          <div>
            <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2 block">Allowed Scopes</label>
            <div className="flex flex-wrap gap-2">
              {ALL_SCOPES.map(scope => {
                const active = (Array.isArray(form.allowedScopes) ? form.allowedScopes : []).includes(scope);
                return (
                  <button key={scope} type="button" onClick={() => handleScopeToggle(scope)}
                    className={`text-xs px-3 py-1 rounded-full font-medium transition border ${active ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-500 border-gray-200 hover:border-indigo-300'
                      }`}>
                    {scope.replace(/_/g, ' ')}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-6">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={form.isEnabled} onChange={e => set('isEnabled', e.target.checked)}
                className="w-4 h-4 accent-indigo-600" />
              <span className="text-sm font-medium text-gray-700">Enabled</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={form.requireProofUpload} onChange={e => set('requireProofUpload', e.target.checked)}
                className="w-4 h-4 accent-indigo-600" />
              <span className="text-sm font-medium text-gray-700">Require proof upload</span>
            </label>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-gray-100 flex gap-3 justify-end">
          <button onClick={onClose}
            className="px-4 py-2 text-sm text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200">
            Cancel
          </button>
          <button onClick={handleSubmit} disabled={saving}
            className="px-5 py-2 text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 flex items-center gap-1.5">
            <Save size={14} /> {saving ? 'Saving...' : 'Save Method'}
          </button>
        </div>
      </div>
    </div>
  );
}

function MethodsTab() {
  const [methods, setMethods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [editTarget, setEditTarget] = useState(undefined); // undefined=closed, null=new, obj=edit
  const [showAll, setShowAll] = useState(false);

  const showFeedback = (type, text) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 5000);
  };

  const fetchMethods = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await api.get('/payment-methods/admin');
      const data = res.data || res;
      setMethods(data.data || []);
    } catch (err) {
      setError('Failed to load payment methods. ' + (err?.response?.data?.message || err.message));
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchMethods(); }, [fetchMethods]);

  const handleToggle = async (method) => {
    try {
      const res = await api.patch(`/payment-methods/admin/${method.id}/toggle`);
      const updated = res.data || res;
      setMethods(prev => prev.map(m => m.id === method.id ? { ...m, isEnabled: updated.data?.isEnabled ?? !m.isEnabled } : m));
      showFeedback('success', `✅ ${method.name} is now ${updated.data?.isEnabled ? 'enabled' : 'disabled'}.`);
    } catch (err) {
      showFeedback('error', '❌ ' + (err?.response?.data?.message || err.message));
    }
  };

  const handleDelete = async (method) => {
    if (!window.confirm(`Delete "${method.name}"? This cannot be undone.`)) return;
    try {
      await api.delete(`/payment-methods/admin/${method.id}`);
      setMethods(prev => prev.filter(m => m.id !== method.id));
      showFeedback('success', `✅ "${method.name}" deleted.`);
    } catch (err) {
      showFeedback('error', '❌ ' + (err?.response?.data?.message || err.message));
    }
  };

  const handleSaved = () => {
    setEditTarget(undefined);
    fetchMethods();
    showFeedback('success', '✅ Payment method saved successfully.');
  };

  // Filter to only deposit-relevant methods by default
  const depositRelevant = methods.filter(m => {
    const scopes = parseScopes(m.allowedScopes);
    return DEPOSIT_RELEVANT_TYPES.includes(m.type) ||
      scopes.some(s => DEPOSIT_RELEVANT_SCOPES.includes(s));
  });
  const displayMethods = showAll ? methods : depositRelevant;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <p className="text-sm text-gray-500">{displayMethods.length} method{displayMethods.length !== 1 ? 's' : ''}</p>
          <button onClick={() => setShowAll(v => !v)}
            className="text-xs text-indigo-600 hover:underline">
            {showAll ? 'Show deposit-relevant only' : `Show all ${methods.length}`}
          </button>
        </div>
        <div className="flex gap-2">
          <button onClick={fetchMethods} disabled={loading}
            className="flex items-center gap-1.5 text-sm px-3 py-2 rounded-lg bg-gray-100 text-gray-700 hover:bg-gray-200 disabled:opacity-50">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
          <button onClick={() => setEditTarget(null)}
            className="flex items-center gap-1.5 text-sm px-4 py-2 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700">
            <Plus size={14} /> Add Method
          </button>
        </div>
      </div>

      <FeedbackBanner feedback={feedback} />

      {error && (
        <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">
          <AlertTriangle size={15} /> {error}
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-gray-500">
            <RefreshCw className="animate-spin mr-2" size={18} /> Loading...
          </div>
        ) : displayMethods.length === 0 ? (
          <div className="text-center py-14 text-gray-400">
            <Settings size={36} className="mx-auto mb-2 opacity-30" />
            <p className="text-sm">No payment methods found.</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100 text-xs text-gray-500 uppercase tracking-wide">
                <th className="px-4 py-3 text-left">Name / Code</th>
                <th className="px-4 py-3 text-left">Type</th>
                <th className="px-4 py-3 text-left">Till / Paybill</th>
                <th className="px-4 py-3 text-left">Scopes</th>
                <th className="px-4 py-3 text-left">Proof</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {displayMethods.map(m => (
                <MethodRow key={m.id} method={m}
                  onToggle={handleToggle}
                  onEdit={setEditTarget}
                  onDelete={handleDelete}
                />
              ))}
            </tbody>
          </table>
        )}
      </div>

      {editTarget !== undefined && (
        <MethodModal
          method={editTarget}
          onClose={() => setEditTarget(undefined)}
          onSave={handleSaved}
        />
      )}
    </div>
  );
}

// ─── Summary Stats Bar ────────────────────────────────────────────────────────

function StatsBar({ pending }) {
  return (
    <div className="grid grid-cols-3 gap-3 mb-2">
      <div className="bg-amber-50 border border-amber-100 rounded-xl px-4 py-3 flex items-center gap-3">
        <Clock size={20} className="text-amber-500 shrink-0" />
        <div>
          <p className="text-xs text-amber-600 font-medium">Pending</p>
          <p className="text-xl font-black text-amber-700">{pending}</p>
        </div>
      </div>
      <div className="bg-emerald-50 border border-emerald-100 rounded-xl px-4 py-3 flex items-center gap-3">
        <TrendingUp size={20} className="text-emerald-500 shrink-0" />
        <div>
          <p className="text-xs text-emerald-600 font-medium">Queue Status</p>
          <p className="text-sm font-bold text-emerald-700">{pending === 0 ? 'All clear' : 'Needs review'}</p>
        </div>
      </div>
      <div className="bg-indigo-50 border border-indigo-100 rounded-xl px-4 py-3 flex items-center gap-3">
        <Wallet size={20} className="text-indigo-500 shrink-0" />
        <div>
          <p className="text-xs text-indigo-600 font-medium">Management</p>
          <p className="text-sm font-bold text-indigo-700">3 tools active</p>
        </div>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

const TABS = [
  { id: 'pending', label: 'Pending Requests', icon: Clock },
  { id: 'history', label: 'History', icon: History },
  { id: 'methods', label: 'Deposit Methods', icon: Settings },
];

export default function AdminDepositRequests({ embedded = false, initialTab = 'pending' }) {
  const [activeTab, setActiveTab] = useState(
    ['pending', 'history', 'methods'].includes(initialTab) ? initialTab : 'pending'
  );
  const [pendingCount, setPendingCount] = useState(0);

  return (
    <div className={embedded ? 'space-y-4' : 'max-w-5xl mx-auto p-4 space-y-5'}>
      {/* Page Header */}
      {!embedded && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Wallet size={22} className="text-emerald-600" />
              <h2 className="text-xl font-bold text-gray-800">Deposit Management</h2>
            </div>
            <p className="text-sm text-gray-500 mt-0.5 ml-7">
              Verify customer deposits, review history, and manage accepted deposit methods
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
              to="/dashboard/finance/wallets?tab=withdrawals"
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition"
            >
              Withdrawal Disbursements
            </Link>
          </div>
        </div>
      )}

      {!embedded && <StatsBar pending={pendingCount} />}

      {/* Tabs */}
      <div className="flex gap-1 border-b border-gray-200">
        {TABS.map(tab => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-t-lg transition relative ${activeTab === tab.id
                ? 'text-indigo-700 border-b-2 border-indigo-600 -mb-px bg-white'
                : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
                }`}
            >
              <Icon size={15} />
              {tab.label}
              {tab.id === 'pending' && pendingCount > 0 && (
                <span className="bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[18px] text-center leading-none">
                  {pendingCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div>
        {activeTab === 'pending' && <PendingTab onCountChange={setPendingCount} />}
        {activeTab === 'history' && <HistoryTab />}
        {activeTab === 'methods' && <MethodsTab />}
      </div>
    </div>
  );
}
