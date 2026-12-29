import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '@/shared/services/api';
import { useAuth } from '@/contexts/AuthContext';
import { getSocket } from '@/shared/services/socket';
import { toast } from 'react-toastify';
import {
  Wallet, Search, RefreshCw, Eye, PlusCircle, MinusCircle,
  Copy, Check, Clock, ArrowUpRight, ArrowDownLeft, X,
  ChevronLeft, ChevronRight, ShieldCheck, Building2, Banknote,
  ArrowDownCircle, Award
} from 'lucide-react';
import AdminDepositRequests from './AdminDepositRequests';
import AdminWithdrawalProcessing from './AdminWithdrawalProcessing';
import PendingPayouts from './PendingPayouts';
import PeriodStatsAndRangeBar from '../components/PeriodStatsAndRangeBar';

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

const MAIN_TABS = [
  { id: 'wallets', label: 'User Wallets', icon: Wallet },
  { id: 'deposits', label: 'Deposits', icon: ArrowDownCircle },
  { id: 'withdrawals', label: 'Withdrawals', icon: Banknote },
  { id: 'verification', label: 'Earning Verification', icon: Award },
  { id: 'treasury', label: 'Platform Treasury', icon: Building2 }
];

const TREASURY_SOURCE_LABELS = {
  withdrawal_fee: 'Withdrawal Fee',
  delivery_share: 'Delivery Margin',
  item_sale: 'Item Sale Markup',
  platform_withdrawal: 'Treasury Withdrawal'
};

export default function AdminWalletManagement() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = searchParams.get('tab');
  const activeTab = MAIN_TABS.some(t => t.id === urlTab) ? urlTab : 'wallets';

  const setActiveTab = (tabId, extraParams = {}) => {
    setSearchParams({ tab: tabId, ...extraParams });
  };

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
  const [platformTransactions, setPlatformTransactions] = useState([]);
  const [platformPeriodTotals, setPlatformPeriodTotals] = useState({
    today: 0, month: 0, year: 0, filteredCredits: 0, filteredDebits: 0, filteredNet: 0, filteredCount: 0
  });
  const [treasuryTypeFilter, setTreasuryTypeFilter] = useState('all');
  const [treasurySourceFilter, setTreasurySourceFilter] = useState('all');
  const [treasurySearchInput, setTreasurySearchInput] = useState('');
  const [treasurySearch, setTreasurySearch] = useState('');
  const [treasuryRange, setTreasuryRange] = useState({ startDate: '', endDate: '', preset: 'all' });
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [treasuryLoading, setTreasuryLoading] = useState(true);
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

  // Treasury withdrawal modal (Super Admin only)
  const { user: authUser } = useAuth();
  const roleNorm = String(authUser?.role || '').toLowerCase();
  const rolesNorm = Array.isArray(authUser?.roles) ? authUser.roles.map(r => String(r || '').toLowerCase()) : [];
  const isSuperAdmin =
    roleNorm === 'superadmin' ||
    roleNorm === 'super_admin' ||
    rolesNorm.includes('superadmin') ||
    rolesNorm.includes('super_admin');

  const [treasuryModalOpen, setTreasuryModalOpen] = useState(false);
  const [treasuryWithdrawMode, setTreasuryWithdrawMode] = useState('wallet'); // 'wallet' | 'external'
  const [treasuryAmount, setTreasuryAmount] = useState('');
  const [treasuryRecipient, setTreasuryRecipient] = useState('');
  const [treasuryDestination, setTreasuryDestination] = useState('');
  const [treasuryReference, setTreasuryReference] = useState('');
  const [treasuryNotes, setTreasuryNotes] = useState('');
  const [treasurySubmitting, setTreasurySubmitting] = useState(false);

  const openTreasuryWithdraw = () => {
    setTreasuryWithdrawMode('wallet');
    setTreasuryAmount('');
    setTreasuryRecipient('');
    setTreasuryDestination('');
    setTreasuryReference('');
    setTreasuryNotes('');
    setTreasuryModalOpen(true);
  };

  const handleTreasuryWithdrawSubmit = async (e) => {
    e.preventDefault();
    const numeric = Number(treasuryAmount);
    if (!numeric || Number.isNaN(numeric) || numeric <= 0) {
      toast.error('Enter a valid positive amount');
      return;
    }
    if (numeric > Number(platformWallet?.balance || 0)) {
      toast.error(`Amount exceeds available Platform Treasury balance (KES ${fmt(platformWallet?.balance)})`);
      return;
    }
    if (treasuryWithdrawMode === 'external' && (!treasuryDestination.trim() || !treasuryReference.trim())) {
      toast.error('Destination account and reference number are required');
      return;
    }

    setTreasurySubmitting(true);
    try {
      const res = await api.post('/finance/platform-wallet/withdraw', {
        mode: treasuryWithdrawMode,
        amount: numeric,
        recipientIdentifier: treasuryWithdrawMode === 'wallet' ? treasuryRecipient.trim() : undefined,
        destination: treasuryWithdrawMode === 'external' ? treasuryDestination.trim() : undefined,
        reference: treasuryWithdrawMode === 'external' ? treasuryReference.trim() : undefined,
        notes: treasuryNotes.trim() || undefined
      });
      toast.success(res.data?.message || 'Platform Treasury withdrawal completed');
      setTreasuryModalOpen(false);
      await Promise.all([fetchTreasury(), fetchWallets()]);
    } catch (err) {
      toast.error(err.response?.data?.message || err.response?.data?.error || 'Treasury withdrawal failed');
    } finally {
      setTreasurySubmitting(false);
    }
  };

  const fetchTreasury = useCallback(async () => {
    setTreasuryLoading(true);
    try {
      const platformRes = await api.get('/finance/platform-wallet', {
        params: {
          limit: 500,
          type: treasuryTypeFilter !== 'all' ? treasuryTypeFilter : undefined,
          sourceType: treasurySourceFilter !== 'all' ? treasurySourceFilter : undefined,
          search: treasurySearch.trim() || undefined,
          startDate: treasuryRange.startDate || undefined,
          endDate: treasuryRange.endDate || undefined
        }
      });
      if (platformRes?.data?.wallet) setPlatformWallet(platformRes.data.wallet);
      if (Array.isArray(platformRes?.data?.transactions)) setPlatformTransactions(platformRes.data.transactions);
      if (platformRes?.data?.periodTotals) setPlatformPeriodTotals(platformRes.data.periodTotals);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load Platform Treasury');
    } finally {
      setTreasuryLoading(false);
    }
  }, [treasuryTypeFilter, treasurySourceFilter, treasurySearch, treasuryRange.startDate, treasuryRange.endDate]);

  useEffect(() => {
    fetchTreasury();
  }, [fetchTreasury]);

  const fetchWallets = useCallback(async () => {
    setLoading(true);
    try {
      const walletsRes = await api.get('/wallet/admin/wallets', {
        params: { search: searchQuery, page, limit: 20 }
      });
      setWallets(walletsRes.data?.wallets || []);
      if (walletsRes.data?.summary) setSummary(walletsRes.data.summary);
      if (walletsRes.data?.pagination) setPagination(walletsRes.data.pagination);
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
            Unified hub for user wallets, deposits, withdrawal disbursements & fee ranges, and partner earning verification.
          </p>
        </div>
        <button
          onClick={() => Promise.all([fetchWallets(), fetchTreasury()])}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 w-fit"
        >
          <RefreshCw size={14} className={loading || treasuryLoading ? 'animate-spin' : ''} />
          Refresh Summary
        </button>
      </div>

      {/* Summary Cards (clickable to jump straight to related tabs) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setActiveTab('wallets')}
          className={`text-left bg-white rounded-2xl border p-4 shadow-sm transition hover:shadow-md ${activeTab === 'wallets' ? 'border-indigo-400 ring-2 ring-indigo-100' : 'border-gray-200'}`}
        >
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Total Main Wallets</p>
          <p className="text-2xl font-black text-gray-900 mt-1">KES {fmt(summary.totalMainBalance)}</p>
          <p className="text-xs text-gray-500 mt-1">{summary.totalWallets} active wallet accounts</p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('deposits')}
          className={`text-left bg-white rounded-2xl border p-4 shadow-sm transition hover:shadow-md ${activeTab === 'deposits' ? 'border-amber-400 ring-2 ring-amber-100' : 'border-amber-200'}`}
        >
          <p className="text-xs font-semibold text-amber-600 uppercase tracking-wide">Pending Deposits</p>
          <p className="text-2xl font-black text-amber-700 mt-1">KES {fmt(summary.totalPendingDeposits)}</p>
          <p className="text-xs text-amber-600 mt-1">{summary.pendingDepositsCount} awaiting confirmation →</p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('withdrawals')}
          className={`text-left bg-white rounded-2xl border p-4 shadow-sm transition hover:shadow-md ${activeTab === 'withdrawals' ? 'border-emerald-400 ring-2 ring-emerald-100' : 'border-emerald-200'}`}
        >
          <p className="text-xs font-semibold text-emerald-600 uppercase tracking-wide">Pending Withdrawals</p>
          <p className="text-2xl font-black text-emerald-700 mt-1">KES {fmt(summary.totalPendingWithdrawals)}</p>
          <p className="text-xs text-emerald-600 mt-1">{summary.pendingWithdrawalsCount} awaiting disbursement →</p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('treasury')}
          className={`text-left bg-white rounded-2xl border p-4 shadow-sm transition hover:shadow-md ${activeTab === 'treasury' ? 'border-indigo-500 ring-2 ring-indigo-100' : 'border-indigo-200'}`}
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-indigo-600 uppercase tracking-wide">Platform Treasury</p>
            <Building2 size={15} className="text-indigo-500" />
          </div>
          <p className="text-2xl font-black text-indigo-700 mt-1">KES {fmt(platformWallet?.balance)}</p>
          <p className="text-xs text-gray-500 mt-1">
            Earned: KES {fmt(platformWallet?.totalEarned)} · View ledger →
          </p>
        </button>
      </div>

      {/* Main Workspace Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-gray-200 pb-2">
        {MAIN_TABS.map((t) => {
          const Icon = t.icon;
          const badge =
            t.id === 'deposits'
              ? summary.pendingDepositsCount
              : t.id === 'withdrawals'
                ? summary.pendingWithdrawalsCount
                : 0;
          const isActive = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition ${isActive
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200 hover:text-gray-900'
                }`}
            >
              <Icon size={16} />
              <span>{t.label}</span>
              {badge > 0 && (
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[18px] text-center leading-none ${isActive ? 'bg-white text-indigo-700' : 'bg-red-500 text-white'}`}>
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeTab === 'deposits' && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 md:p-5">
          <AdminDepositRequests embedded />
        </div>
      )}

      {activeTab === 'withdrawals' && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 md:p-5">
          <AdminWithdrawalProcessing hideHeader />
        </div>
      )}

      {activeTab === 'verification' && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 md:p-5">
          <PendingPayouts embedded forceTab="audit" />
        </div>
      )}

      {activeTab === 'treasury' && (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 md:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4">
              <div>
                <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                  <Building2 size={18} className="text-indigo-600" />
                  Platform Treasury Transaction History
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Balance: <strong>KES {fmt(platformWallet?.balance)}</strong> · Total Earned:{' '}
                  <strong className="text-emerald-700">KES {fmt(platformWallet?.totalEarned)}</strong> · Total Withdrawn:{' '}
                  <strong className="text-red-600">KES {fmt(platformWallet?.totalWithdrawn)}</strong>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {isSuperAdmin && Number(platformWallet?.balance || 0) > 0 && (
                  <button
                    type="button"
                    onClick={openTreasuryWithdraw}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm"
                  >
                    <ArrowUpRight size={14} /> Withdraw Funds
                  </button>
                )}
                <button
                  type="button"
                  onClick={fetchTreasury}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-gray-100 text-gray-700 hover:bg-gray-200 w-fit"
                >
                  <RefreshCw size={13} className={treasuryLoading ? 'animate-spin' : ''} /> Refresh
                </button>
              </div>
            </div>

            <PeriodStatsAndRangeBar
              todayAmount={platformPeriodTotals.today}
              monthAmount={platformPeriodTotals.month}
              yearAmount={platformPeriodTotals.year}
              filteredAmount={treasuryTypeFilter === 'debit' ? platformPeriodTotals.filteredDebits : platformPeriodTotals.filteredCredits}
              todaySub="Platform revenue today"
              monthSub="Revenue this month"
              yearSub="Revenue this year"
              filteredTitle={treasuryTypeFilter === 'debit' ? 'Filtered Debits' : 'Filtered Earnings'}
              filteredSub={`${platformPeriodTotals.filteredCount || 0} tx · Net: KES ${fmt(platformPeriodTotals.filteredNet)} · Debits: KES ${fmt(platformPeriodTotals.filteredDebits)}`}
              startDate={treasuryRange.startDate}
              endDate={treasuryRange.endDate}
              activePreset={treasuryRange.preset}
              onRangeChange={(next) => setTreasuryRange(next)}
            />

            {/* Filters & Search */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex gap-1 bg-gray-100 p-1 rounded-xl">
                  {[
                    { id: 'all', label: 'All' },
                    { id: 'credit', label: 'Credits' },
                    { id: 'debit', label: 'Debits' }
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTreasuryTypeFilter(opt.id)}
                      className={`text-xs px-3 py-1 rounded-lg font-semibold transition ${treasuryTypeFilter === opt.id
                        ? 'bg-white text-indigo-700 shadow-sm'
                        : 'text-gray-500 hover:text-gray-800'
                        }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <select
                  value={treasurySourceFilter}
                  onChange={(e) => setTreasurySourceFilter(e.target.value)}
                  className="text-xs border border-gray-200 rounded-xl px-3 py-1.5 bg-white font-medium text-gray-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="all">All Sources</option>
                  <option value="withdrawal_fee">Withdrawal Fees</option>
                  <option value="delivery_share">Delivery Margin</option>
                  <option value="item_sale">Item Sale Markup</option>
                  <option value="platform_withdrawal">Treasury Withdrawals</option>
                </select>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setTreasurySearch(treasurySearchInput.trim());
                }}
                className="flex items-center gap-2"
              >
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    value={treasurySearchInput}
                    onChange={(e) => setTreasurySearchInput(e.target.value)}
                    placeholder="Search reference or description..."
                    className="pl-9 pr-3 py-1.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 w-64"
                  />
                </div>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
                >
                  Search
                </button>
                {(treasurySearch || treasuryRange.startDate || treasuryRange.endDate || treasuryTypeFilter !== 'all' || treasurySourceFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setTreasurySearchInput('');
                      setTreasurySearch('');
                      setTreasuryTypeFilter('all');
                      setTreasurySourceFilter('all');
                      setTreasuryRange({ startDate: '', endDate: '', preset: 'all' });
                    }}
                    className="text-xs text-gray-500 hover:text-gray-700 inline-flex items-center gap-1 px-2"
                  >
                    <X size={13} /> Clear
                  </button>
                )}
              </form>
            </div>

            {/* Treasury Transactions Table */}
            <div className="overflow-x-auto border border-gray-200 rounded-xl">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    <th className="px-4 py-3 text-left">TX ID</th>
                    <th className="px-4 py-3 text-left">Date & Time</th>
                    <th className="px-4 py-3 text-left">Type</th>
                    <th className="px-4 py-3 text-left">Source</th>
                    <th className="px-4 py-3 text-left">Reference</th>
                    <th className="px-4 py-3 text-left">Description</th>
                    <th className="px-4 py-3 text-right">Amount (KES)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {treasuryLoading ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-gray-500">
                        <RefreshCw size={18} className="animate-spin inline mr-2" /> Loading treasury history...
                      </td>
                    </tr>
                  ) : platformTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-gray-400">
                        No Platform Treasury transactions found for the selected filters.
                      </td>
                    </tr>
                  ) : (
                    platformTransactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-gray-50/80 transition">
                        <td className="px-4 py-3 font-mono text-xs text-gray-500">#{tx.id}</td>
                        <td className="px-4 py-3 text-xs text-gray-600 whitespace-nowrap">{fmtDate(tx.createdAt)}</td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${tx.type === 'credit'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-red-100 text-red-700'
                            }`}>
                            {tx.type === 'credit' ? <ArrowDownLeft size={12} /> : <ArrowUpRight size={12} />}
                            {tx.type === 'credit' ? 'Credit' : 'Debit'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold">
                            {TREASURY_SOURCE_LABELS[tx.sourceType] || tx.sourceType || '—'}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-gray-600">{tx.referenceId || '—'}</td>
                        <td className="px-4 py-3 text-xs text-gray-700">{tx.description || '—'}</td>
                        <td className={`px-4 py-3 text-right font-bold whitespace-nowrap ${tx.type === 'credit' ? 'text-emerald-700' : 'text-red-600'}`}>
                          {tx.type === 'credit' ? '+' : '-'}KES {fmt(tx.amount)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
      )}

      {activeTab === 'wallets' && (
        <>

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
        </>
      )}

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
                  if (!rb || (!rb.withdrawable && !rb.pending && !rb.success && !rb.credited)) return null;
                  return (
                    <div key={rk} className="bg-indigo-50 border border-indigo-200 rounded-xl p-3">
                      <p className="text-[11px] font-semibold text-indigo-700 uppercase">{ROLE_LABELS[rk]}</p>
                      <p className="text-lg font-black text-indigo-900">KES {fmt(rb.withdrawable)}</p>
                      <p className="text-[10px] text-indigo-600">Lifetime: KES {fmt(rb.credited)}</p>
                      {(Number(rb.success || 0) > 0 || Number(rb.pending || 0) > 0) && (
                        <p className="text-[10px] text-amber-700 mt-0.5">
                          {Number(rb.success || 0) > 0 ? `Cleared: KES ${fmt(rb.success)}` : ''}
                          {Number(rb.success || 0) > 0 && Number(rb.pending || 0) > 0 ? ' · ' : ''}
                          {Number(rb.pending || 0) > 0 ? `Pending: KES ${fmt(rb.pending)}` : ''}
                        </p>
                      )}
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

      {/* Platform Treasury Withdraw Modal */}
      {treasuryModalOpen && isSuperAdmin && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="p-5 border-b border-gray-200 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-gray-900">Withdraw Platform Treasury</h3>
                <p className="text-xs text-gray-500">
                  Available Treasury Balance: <strong className="text-indigo-700">KES {fmt(platformWallet?.balance)}</strong>
                </p>
              </div>
              <button onClick={() => setTreasuryModalOpen(false)} className="p-2 rounded-lg hover:bg-gray-100">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleTreasuryWithdrawSubmit} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTreasuryWithdrawMode('wallet')}
                  className={`py-2 px-3 rounded-xl text-xs font-semibold border transition ${treasuryWithdrawMode === 'wallet'
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-700'
                    : 'bg-white border-gray-200 text-gray-600'
                    }`}
                >
                  To Main Wallet
                </button>
                <button
                  type="button"
                  onClick={() => setTreasuryWithdrawMode('external')}
                  className={`py-2 px-3 rounded-xl text-xs font-semibold border transition ${treasuryWithdrawMode === 'external'
                    ? 'bg-indigo-50 border-indigo-500 text-indigo-700'
                    : 'bg-white border-gray-200 text-gray-600'
                    }`}
                >
                  External Payout
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Amount (KES)</label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min="1"
                    max={Number(platformWallet?.balance || 0)}
                    step="any"
                    required
                    value={treasuryAmount}
                    onChange={(e) => setTreasuryAmount(e.target.value)}
                    placeholder="e.g. 500"
                    className="w-full px-3.5 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={() => setTreasuryAmount(String(Number(platformWallet?.balance || 0)))}
                    className="px-3 py-2 rounded-xl text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 shrink-0"
                  >
                    Max
                  </button>
                </div>
              </div>

              {treasuryWithdrawMode === 'wallet' ? (
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Recipient Wallet ID or Email (Optional)
                  </label>
                  <input
                    type="text"
                    value={treasuryRecipient}
                    onChange={(e) => setTreasuryRecipient(e.target.value)}
                    placeholder="Leave blank to send to your own Main Wallet"
                    className="w-full px-3.5 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <p className="text-[11px] text-gray-500 mt-1">
                    From your Main Wallet (<span className="font-mono">/customer/wallet</span>), you can request M-Pesa, Paybill, or Bank withdrawal at any time.
                  </p>
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">Destination Account</label>
                    <input
                      type="text"
                      required
                      value={treasuryDestination}
                      onChange={(e) => setTreasuryDestination(e.target.value)}
                      placeholder="e.g. M-Pesa 0712345678 / KCB Acc ..."
                      className="w-full px-3.5 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">Transaction / Settlement Reference</label>
                    <input
                      type="text"
                      required
                      value={treasuryReference}
                      onChange={(e) => setTreasuryReference(e.target.value)}
                      placeholder="e.g. MPESA-REF1234"
                      className="w-full px-3.5 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Notes (Optional)</label>
                <textarea
                  rows={2}
                  value={treasuryNotes}
                  onChange={(e) => setTreasuryNotes(e.target.value)}
                  placeholder="e.g. Monthly revenue settlement"
                  className="w-full px-3.5 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTreasuryModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm font-medium bg-gray-100 text-gray-700 hover:bg-gray-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={treasurySubmitting}
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50"
                >
                  {treasurySubmitting
                    ? 'Processing...'
                    : treasuryWithdrawMode === 'wallet'
                      ? 'Transfer to Main Wallet'
                      : 'Record Withdrawal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
