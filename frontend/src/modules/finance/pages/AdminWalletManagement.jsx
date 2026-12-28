import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import api from '@/shared/services/api';
import { getSocket } from '@/shared/services/socket';
import { toast } from 'react-toastify';
import {
  Wallet, Search, RefreshCw, Eye, PlusCircle, MinusCircle,
  Copy, Check, Clock, ArrowUpRight, ArrowDownLeft, X,
  ChevronLeft, ChevronRight, ShieldCheck, Building2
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

const ROLE_LABELS = {
  seller: 'Seller',
  marketer: 'Marketer',
  delivery_agent: 'Delivery Agent',
  station_manager: 'Station Mgr',
  service_provider: 'Service Provider',
  customer: 'Main Wallet'
};

export default function AdminWalletManagement() {
  const [wallets, setWallets] = useState([]);
  const [summary, setSummary] = useState({
    totalWallets: 0,
    totalMainBalance: 0,
    totalPendingDeposits: 0,
    pendingDepositsCount: 0,
    totalPendingWithdrawals: 0,
    pendingWithdrawalsCount: 0
  });
  const [platformWallet, setPlatformWallet] = useState(null);
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState(null);

  // Inspect modal
  const [inspectData, setInspectData] = useState(null);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [txFilter, setTxFilter] = useState('all');

  // Adjust modal
  const [adjustTarget, setAdjustTarget] = useState(null);
  const [adjustType, setAdjustType] = useState('credit');
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjustSubmitting, setAdjustSubmitting] = useState(false);

  const fetchWallets = useCallback(async () => {
    setLoading(true);
    try {
      const [walletsRes, platformRes] = await Promise.all([
        api.get('/wallet/admin/wallets', {
          params: { search: searchQuery, page, limit: 20 }
        }),
        api.get('/finance/platform-wallet').catch(() => null)
      ]);
      setWallets(walletsRes.data?.wallets || []);
      if (walletsRes.data?.summary) setSummary(walletsRes.data.summary);
      if (walletsRes.data?.pagination) setPagination(walletsRes.data.pagination);
      if (platformRes?.data?.wallet) setPlatformWallet(platformRes.data.wallet);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to load wallets');
    } finally {
      setLoading(false);
    }
  }, [searchQuery, page]);

  useEffect(() => {
    fetchWallets();
  }, [fetchWallets]);

  // Real-time: refresh admin wallet directory on deposit, withdrawal, send money, or transfer events
  useEffect(() => {
    const socket = getSocket();
    const handler = (notification) => {
      const title = (notification?.title || '').toLowerCase();
      if (
        title.includes('deposit') ||
        title.includes('withdrawal') ||
        title.includes('payout') ||
        title.includes('wallet') ||
        title.includes('money sent') ||
        title.includes('money received') ||
        title.includes('transfer')
      ) {
        fetchWallets();
      }
    };
    socket.on('notification:new', handler);
    return () => { socket.off('notification:new', handler); };
  }, [fetchWallets]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    setSearchQuery(searchInput.trim());
  };

  const handleCopyCode = (code) => {
    if (!code) return;
    navigator.clipboard?.writeText(code);
    setCopiedId(code);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const openInspect = async (row, walletTypeFilter = 'all') => {
    setInspectLoading(true);
    setTxFilter(walletTypeFilter);
    setInspectData({ user: row, walletId: row.walletId, mainBalance: row.mainBalance, transactions: [] });
    try {
      const res = await api.get(`/wallet/admin/wallets/${row.userId}`, {
        params: { walletType: walletTypeFilter }
      });
      setInspectData(res.data);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to load wallet ledger');
    } finally {
      setInspectLoading(false);
    }
  };

  const handleFilterChange = async (newFilter) => {
    if (!inspectData?.user) return;
    await openInspect({ ...inspectData.user, userId: inspectData.user.id || inspectData.user.userId, walletId: inspectData.walletId, mainBalance: inspectData.mainBalance }, newFilter);
  };

  const openAdjust = (row, defaultType = 'credit') => {
    setAdjustTarget(row);
    setAdjustType(defaultType);
    setAdjustAmount('');
    setAdjustReason('');
  };

  const handleAdjustSubmit = async (e) => {
    e.preventDefault();
    const numeric = Number(adjustAmount);
    if (!numeric || Number.isNaN(numeric) || numeric <= 0) {
      toast.error('Enter a valid positive amount');
      return;
    }
    if (!adjustReason.trim()) {
      toast.error('Reason is required for audit logs');
      return;
    }
    setAdjustSubmitting(true);
    try {
      const res = await api.post(`/wallet/admin/wallets/${adjustTarget.userId}/adjust`, {
        type: adjustType,
        amount: numeric,
        reason: adjustReason.trim()
      });
      toast.success(res.data?.message || 'Wallet updated');
      setAdjustTarget(null);
      await fetchWallets();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Wallet adjustment failed');
    } finally {
      setAdjustSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-indigo-100 text-indigo-700">
              <Wallet size={22} />
            </span>
            Wallet Management
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Inspect user Wallet IDs, Main Wallet balances, role earnings, and adjust balances with full audit history.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/dashboard/finance/deposit-requests"
            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 transition"
          >
            Deposit Requests ({summary.pendingDepositsCount})
          </Link>
          <Link
            to="/dashboard/finance/withdrawals"
            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition"
          >
            Withdrawal Disbursements ({summary.pendingWithdrawalsCount})
          </Link>
          <Link
            to="/dashboard/finance/withdrawals?tab=fees"
            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-orange-50 text-orange-700 border border-orange-200 hover:bg-orange-100 transition"
          >
            Withdrawal Fee Ranges
          </Link>
          <Link
            to="/dashboard/finance/payouts?tab=audit"
            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition"
          >
            Global Earning Verification
          </Link>
          <button
            onClick={fetchWallets}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white border border-gray-200 text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Total Main Wallets</p>
          <p className="text-2xl font-black text-gray-900 mt-1">KES {fmt(summary.totalMainBalance)}</p>
          <p className="text-xs text-gray-500 mt-1">{summary.totalWallets} active wallet accounts</p>
        </div>

        <div className="bg-white rounded-2xl border border-amber-200 p-4 shadow-sm">
          <p className="text-xs font-semibold text-amber-600 uppercase tracking-wide">Pending Deposits</p>
          <p className="text-2xl font-black text-amber-700 mt-1">KES {fmt(summary.totalPendingDeposits)}</p>
          <p className="text-xs text-amber-600 mt-1">{summary.pendingDepositsCount} awaiting confirmation</p>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-sm">
          <p className="text-xs font-semibold text-emerald-600 uppercase tracking-wide">Pending Withdrawals</p>
          <p className="text-2xl font-black text-emerald-700 mt-1">KES {fmt(summary.totalPendingWithdrawals)}</p>
          <p className="text-xs text-emerald-600 mt-1">{summary.pendingWithdrawalsCount} awaiting disbursement</p>
        </div>

        <div className="bg-white rounded-2xl border border-indigo-200 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-indigo-600 uppercase tracking-wide">Platform Treasury</p>
            <Building2 size={15} className="text-indigo-500" />
          </div>
          <p className="text-2xl font-black text-indigo-700 mt-1">KES {fmt(platformWallet?.balance)}</p>
          <p className="text-xs text-gray-500 mt-1">Earned: KES {fmt(platformWallet?.totalEarned)}</p>
        </div>
      </div>

      {/* Search Bar */}
      <form onSubmit={handleSearchSubmit} className="bg-white p-3 rounded-2xl border border-gray-200 shadow-sm flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by Wallet ID (e.g. C360...), customer name, email, or phone..."
            className="w-full pl-10 pr-4 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <button
          type="submit"
          className="px-5 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition"
        >
          Search
        </button>
        {searchQuery && (
          <button
            type="button"
            onClick={() => { setSearchInput(''); setSearchQuery(''); setPage(1); }}
            className="px-4 py-2 rounded-xl bg-gray-100 text-gray-700 text-sm font-medium hover:bg-gray-200"
          >
            Clear
          </button>
        )}
      </form>

      {/* Wallets Table */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                <th className="px-4 py-3 text-left">User</th>
                <th className="px-4 py-3 text-left">Wallet ID</th>
                <th className="px-4 py-3 text-right">Main Wallet</th>
                <th className="px-4 py-3 text-right">Pending Deposits</th>
                <th className="px-4 py-3 text-right">Role Earnings</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-gray-500">
                    <RefreshCw size={20} className="animate-spin inline mr-2" /> Loading wallets...
                  </td>
                </tr>
              ) : wallets.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-gray-400">
                    No matching wallets found.
                  </td>
                </tr>
              ) : (
                wallets.map((w) => (
                  <tr key={w.userId} className="hover:bg-gray-50/70 transition">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-gray-900">{w.name || 'Unnamed User'}</p>
                      <p className="text-xs text-gray-500">{w.email}</p>
                      {w.phone && <p className="text-xs text-gray-400">{w.phone}</p>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 font-mono text-xs font-bold text-slate-800">
                        <span>{w.walletId}</span>
                        <button
                          type="button"
                          onClick={() => handleCopyCode(w.walletId)}
                          className="text-slate-500 hover:text-indigo-600"
                          title="Copy Wallet ID"
                        >
                          {copiedId === w.walletId ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-gray-900">
                      KES {fmt(w.mainBalance)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {w.pendingDeposits > 0 ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                          <Clock size={11} /> KES {fmt(w.pendingDeposits)}
                        </span>
                      ) : (
                        <span className="text-gray-400">KES 0</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <p className="font-semibold text-indigo-700">KES {fmt(w.roleEarningsTotal)}</p>
                      {Object.keys(w.roleBreakdown || {}).length > 0 && (
                        <p className="text-[11px] text-gray-500">
                          {Object.entries(w.roleBreakdown)
                            .map(([k, val]) => `${ROLE_LABELS[k] || k}: ${fmt(val)}`)
                            .join(' · ')}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openInspect(w)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200"
                        >
                          <Eye size={13} /> Inspect
                        </button>
                        <button
                          type="button"
                          onClick={() => openAdjust(w, 'credit')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        >
                          <PlusCircle size={13} /> Credit
                        </button>
                        <button
                          type="button"
                          onClick={() => openAdjust(w, 'debit')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-red-50 text-red-700 hover:bg-red-100"
                        >
                          <MinusCircle size={13} /> Debit
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100 bg-gray-50 text-xs text-gray-600">
          <span>
            Showing page {page} of {pagination.totalPages || 1} ({pagination.total || 0} users)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage(p => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 bg-white disabled:opacity-40"
            >
              <ChevronLeft size={14} /> Prev
            </button>
            <button
              type="button"
              disabled={page >= (pagination.totalPages || 1)}
              onClick={() => setPage(p => p + 1)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 bg-white disabled:opacity-40"
            >
              Next <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Inspect Wallet Modal */}
      {inspectData && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={() => setInspectData(null)}>
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[88vh] flex flex-col shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-gray-900">
                  {inspectData.user?.name || 'User'} — Wallet Ledger
                </h3>
                <p className="text-xs text-gray-500">
                  {inspectData.user?.email} · Wallet ID:{' '}
                  <span className="font-mono font-bold text-indigo-700">{inspectData.walletId}</span>
                </p>
              </div>
              <button onClick={() => setInspectData(null)} className="p-1.5 text-gray-400 hover:text-gray-700">
                <X size={20} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              {/* Balances summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                  <p className="text-[11px] font-semibold text-emerald-700 uppercase">Main Wallet</p>
                  <p className="text-lg font-black text-emerald-900">KES {fmt(inspectData.mainBalance)}</p>
                </div>
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
                  <p className="text-[11px] font-semibold text-amber-700 uppercase">Pending Deposits</p>
                  <p className="text-lg font-black text-amber-900">KES {fmt(inspectData.pendingDeposits)}</p>
                </div>
                {['seller', 'marketer', 'delivery_agent', 'station_manager', 'service_provider'].map((rk) => {
                  const rb = inspectData.roleBalances?.[rk];
                  if (!rb || (!rb.withdrawable && !rb.pending && !rb.credited)) return null;
                  return (
                    <div key={rk} className="bg-indigo-50 border border-indigo-200 rounded-xl p-3">
                      <p className="text-[11px] font-semibold text-indigo-700 uppercase">{ROLE_LABELS[rk]}</p>
                      <p className="text-lg font-black text-indigo-900">KES {fmt(rb.withdrawable)}</p>
                      <p className="text-[10px] text-indigo-600">Lifetime: KES {fmt(rb.credited)}</p>
                    </div>
                  );
                })}
              </div>

              {/* Filter */}
              <div className="flex flex-wrap items-center gap-2">
                {['all', 'customer', 'seller', 'marketer', 'delivery_agent', 'station_manager', 'service_provider'].map((wt) => (
                  <button
                    key={wt}
                    type="button"
                    onClick={() => handleFilterChange(wt)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold transition ${txFilter === wt
                      ? 'bg-indigo-600 text-white'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                  >
                    {wt === 'all' ? 'All Wallets' : (ROLE_LABELS[wt] || wt)}
                  </button>
                ))}
              </div>

              {/* Ledger list */}
              {inspectLoading ? (
                <div className="py-10 text-center text-gray-500 text-sm">
                  <RefreshCw size={18} className="animate-spin inline mr-2" /> Loading transactions...
                </div>
              ) : (inspectData.transactions || []).length === 0 ? (
                <p className="py-8 text-center text-sm text-gray-400">No transactions found for this filter.</p>
              ) : (
                <div className="divide-y divide-gray-100 border border-gray-200 rounded-xl overflow-hidden">
                  {inspectData.transactions.map((tx) => (
                    <div key={tx.id} className="px-4 py-3 flex items-center justify-between gap-3 text-sm bg-white">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className={`mt-0.5 p-1.5 rounded-lg ${tx.type === 'credit' ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}>
                          {tx.type === 'credit' ? <ArrowDownLeft size={14} /> : <ArrowUpRight size={14} />}
                        </span>
                        <div className="min-w-0">
                          <p className="font-medium text-gray-900 truncate">{tx.description || 'Transaction'}</p>
                          <p className="text-xs text-gray-500">
                            {fmtDate(tx.createdAt)} · <span className="uppercase">{tx.walletType || 'customer'}</span> ·{' '}
                            <span className="font-semibold">{tx.status}</span>
                          </p>
                          {tx.note && <p className="text-xs text-gray-400 truncate">{tx.note}</p>}
                        </div>
                      </div>
                      <span className={`font-bold whitespace-nowrap ${tx.type === 'credit' ? 'text-emerald-700' : 'text-red-700'}`}>
                        {tx.type === 'credit' ? '+' : '-'}KES {fmt(tx.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Adjust Wallet Modal */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={() => setAdjustTarget(null)}>
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <ShieldCheck size={18} className="text-indigo-600" />
                Adjust Main Wallet
              </h3>
              <button onClick={() => setAdjustTarget(null)} className="text-gray-400 hover:text-gray-700">
                <X size={18} />
              </button>
            </div>

            <div className="bg-gray-50 rounded-xl p-3 text-xs space-y-1">
              <p className="font-semibold text-gray-900">{adjustTarget.name} ({adjustTarget.email})</p>
              <p className="text-gray-600">Wallet ID: <span className="font-mono font-bold">{adjustTarget.walletId}</span></p>
              <p className="text-gray-600">Current Main Balance: <span className="font-bold text-gray-900">KES {fmt(adjustTarget.mainBalance)}</span></p>
            </div>

            <form onSubmit={handleAdjustSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAdjustType('credit')}
                  className={`py-2 rounded-xl text-xs font-bold border transition ${adjustType === 'credit'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-gray-700 border-gray-200'
                    }`}
                >
                  + Credit Main Wallet
                </button>
                <button
                  type="button"
                  onClick={() => setAdjustType('debit')}
                  className={`py-2 rounded-xl text-xs font-bold border transition ${adjustType === 'debit'
                    ? 'bg-red-600 text-white border-red-600'
                    : 'bg-white text-gray-700 border-gray-200'
                    }`}
                >
                  - Debit Main Wallet
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Amount (KES)</label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  required
                  value={adjustAmount}
                  onChange={(e) => setAdjustAmount(e.target.value)}
                  placeholder="e.g. 500"
                  className="w-full px-3.5 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Reason / Audit Note</label>
                <textarea
                  rows={3}
                  required
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="e.g. Manual M-Pesa reconciliation / Chargeback reversal"
                  className="w-full px-3.5 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAdjustTarget(null)}
                  className="px-4 py-2 rounded-xl text-sm font-medium bg-gray-100 text-gray-700 hover:bg-gray-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adjustSubmitting}
                  className={`px-4 py-2 rounded-xl text-sm font-semibold text-white disabled:opacity-50 ${adjustType === 'credit'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-red-600 hover:bg-red-700'
                    }`}
                >
                  {adjustSubmitting ? 'Saving...' : `Confirm ${adjustType === 'credit' ? 'Credit' : 'Debit'}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
