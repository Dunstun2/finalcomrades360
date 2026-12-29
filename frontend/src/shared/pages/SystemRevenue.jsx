import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { adminApi } from '@/shared/services/api';
import PeriodStatsAndRangeBar from '@/modules/finance/components/PeriodStatsAndRangeBar';
import {
    FaMoneyBillWave, FaTruck, FaTimes, FaChevronRight, FaArrowLeft,
    FaPercentage, FaSearch, FaWallet, FaSyncAlt, FaEye, FaBuilding
} from 'react-icons/fa';

const SOURCE_LABELS = {
    withdrawal_fee: 'Withdrawal Fee',
    delivery_share: 'Delivery Margin',
    item_sale: 'Item Sale Markup',
    platform_withdrawal: 'Treasury Withdrawal'
};

const VIEW_TABS = [
    { id: 'overview', label: 'Overview', icon: FaBuilding },
    { id: 'item', label: 'Sales Revenue', icon: FaMoneyBillWave },
    { id: 'delivery', label: 'Logistics Revenue', icon: FaTruck },
    { id: 'withdrawal', label: 'Withdrawal Fees', icon: FaPercentage },
    { id: 'wallet_ledger', label: 'Platform Ledger', icon: FaWallet }
];

function computePeriodTotals(rows, getDate, getAmount) {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const startOfYear = new Date(now.getFullYear(), 0, 1).getTime();

    let today = 0;
    let month = 0;
    let year = 0;

    for (const row of rows) {
        const ts = new Date(getDate(row)).getTime();
        if (Number.isNaN(ts)) continue;
        const val = Number(getAmount(row) || 0);
        if (ts >= startOfToday) today += val;
        if (ts >= startOfMonth) month += val;
        if (ts >= startOfYear) year += val;
    }

    return {
        today: Math.round(today * 100) / 100,
        month: Math.round(month * 100) / 100,
        year: Math.round(year * 100) / 100
    };
}

function inDateRange(dateVal, startDate, endDate) {
    if (!startDate && !endDate) return true;
    const ts = new Date(dateVal).getTime();
    if (Number.isNaN(ts)) return false;
    if (startDate) {
        const s = new Date(`${startDate}T00:00:00`).getTime();
        if (ts < s) return false;
    }
    if (endDate) {
        const e = new Date(`${endDate}T23:59:59.999`).getTime();
        if (ts > e) return false;
    }
    return true;
}

export default function SystemRevenue() {
    const [revenueStats, setRevenueStats] = useState({
        summary: {
            itemSaleRevenue: 0,
            marketerRevenue: 0,
            deliveryRevenue: 0,
            agentRevenue: 0,
            withdrawalFeeRevenue: 0
        },
        orders: [],
        withdrawalTransactions: []
    });

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [selectedRevenueOrder, setSelectedRevenueOrder] = useState(null);
    const [activeRevenueType, setActiveRevenueType] = useState('overview'); // 'overview', 'item', 'delivery', 'withdrawal', 'wallet_ledger'
    const [platformWallet, setPlatformWallet] = useState(null);
    const [isWithdrawModalOpen, setIsWithdrawModalOpen] = useState(false);

    // Drill-down filter state
    const [searchQuery, setSearchQuery] = useState('');
    const [dateRange, setDateRange] = useState({ startDate: '', endDate: '', preset: 'all' });
    const [onlyPositiveYield, setOnlyPositiveYield] = useState(false);
    const [ledgerTypeFilter, setLedgerTypeFilter] = useState('all'); // 'all' | 'credit' | 'debit'

    // Get current user role
    const currentUser = JSON.parse(localStorage.getItem('user') || '{}');
    const currentRoleNorm = String(currentUser?.role || '').toLowerCase();
    const currentRolesArr = Array.isArray(currentUser?.roles)
        ? currentUser.roles.map(r => String(r || '').toLowerCase())
        : [];
    const isSuperAdmin =
        currentRoleNorm === 'superadmin' ||
        currentRoleNorm === 'super_admin' ||
        currentRolesArr.includes('superadmin') ||
        currentRolesArr.includes('super_admin');
    const [withdrawMode, setWithdrawMode] = useState('wallet');

    const formatCurrency = (val) => new Intl.NumberFormat('en-KE', {
        style: 'currency',
        currency: 'KES',
        minimumFractionDigits: 0,
        maximumFractionDigits: 2
    }).format(val || 0);

    const fmtDateTime = (d) => {
        if (!d) return '—';
        return new Date(d).toLocaleString('en-KE', {
            day: 'numeric', month: 'short', year: 'numeric',
            hour: '2-digit', minute: '2-digit'
        });
    };

    const fetchData = async () => {
        try {
            setLoading(true);
            setError('');
            const [revenueRes, walletRes] = await Promise.all([
                adminApi.getRevenueAnalytics(),
                adminApi.getPlatformWalletDetails()
            ]);
            if (revenueRes?.data) {
                setRevenueStats(revenueRes.data);
            }
            if (walletRes?.data && walletRes.data.wallet) {
                setPlatformWallet({ ...walletRes.data.wallet, transactions: walletRes.data.transactions || [] });
            }
        } catch (err) {
            console.error('Error fetching revenue data:', err);
            setError('Failed to load system revenue statistics');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    const switchView = (nextType) => {
        setActiveRevenueType(nextType);
        setSearchQuery('');
        setDateRange({ startDate: '', endDate: '', preset: 'all' });
        setOnlyPositiveYield(false);
        setLedgerTypeFilter('all');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleWithdrawPlatformFunds = async (e) => {
        e.preventDefault();
        const formData = new FormData(e.target);
        const amount = formData.get('amount');
        const destination = formData.get('destination');
        const reference = formData.get('reference');
        const notes = formData.get('notes');
        const recipientIdentifier = formData.get('recipientIdentifier');

        try {
            const res = await adminApi.withdrawPlatformFunds({
                mode: withdrawMode,
                amount,
                destination,
                reference,
                notes,
                recipientIdentifier
            });
            setIsWithdrawModalOpen(false);
            const walletRes = await adminApi.getPlatformWalletDetails();
            if (walletRes?.data && walletRes.data.wallet) {
                setPlatformWallet({ ...walletRes.data.wallet, transactions: walletRes.data.transactions || [] });
            }
            alert(res.data?.message || 'Platform funds withdrawn successfully!');
        } catch (err) {
            console.error('Withdrawal failed', err);
            alert(err.response?.data?.message || 'Failed to process platform withdrawal.');
        }
    };

    // Filtered data & period totals for active drill-down view
    const drilldownData = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();

        if (activeRevenueType === 'item' || activeRevenueType === 'delivery') {
            const allOrders = revenueStats.orders || [];
            const metricKey = activeRevenueType === 'item' ? 'itemSaleRevenue' : 'deliveryRevenue';
            const periods = computePeriodTotals(allOrders, o => o.createdAt, o => o[metricKey]);

            const filtered = allOrders.filter((o) => {
                if (!inDateRange(o.createdAt, dateRange.startDate, dateRange.endDate)) return false;
                if (onlyPositiveYield && Number(o[metricKey] || 0) <= 0) return false;
                if (q) {
                    const hay = `${o.orderNumber || ''} ${(o.items || []).map(i => i.name).join(' ')}`.toLowerCase();
                    if (!hay.includes(q)) return false;
                }
                return true;
            });

            const filteredTotal = Math.round(filtered.reduce((s, o) => s + Number(o[metricKey] || 0), 0) * 100) / 100;
            const filteredPartnerTotal = Math.round(
                filtered.reduce((s, o) => s + Number(activeRevenueType === 'item' ? o.marketerRevenue : o.agentRevenue || 0), 0) * 100
            ) / 100;

            return { rows: filtered, periods, filteredTotal, filteredPartnerTotal };
        }

        if (activeRevenueType === 'withdrawal') {
            const allTx = revenueStats.withdrawalTransactions || [];
            const periods = computePeriodTotals(allTx, t => t.createdAt, t => t.fee);

            const filtered = allTx.filter((t) => {
                if (!inDateRange(t.createdAt, dateRange.startDate, dateRange.endDate)) return false;
                if (onlyPositiveYield && Number(t.fee || 0) <= 0) return false;
                if (q) {
                    const hay = `${t.id} ${t.userName} ${t.userRole} ${t.userPhone} ${t.paymentMethod} ${t.paymentReference}`.toLowerCase();
                    if (!hay.includes(q)) return false;
                }
                return true;
            });

            const filteredTotal = Math.round(filtered.reduce((s, t) => s + Number(t.fee || 0), 0) * 100) / 100;
            const filteredGross = Math.round(filtered.reduce((s, t) => s + Number(t.amount || 0), 0) * 100) / 100;
            return { rows: filtered, periods, filteredTotal, filteredGross };
        }

        if (activeRevenueType === 'wallet_ledger') {
            const allLedger = platformWallet?.transactions || [];
            const periods = computePeriodTotals(
                allLedger.filter(t => t.type === 'credit'),
                t => t.createdAt,
                t => t.amount
            );

            const filtered = allLedger.filter((t) => {
                if (!inDateRange(t.createdAt, dateRange.startDate, dateRange.endDate)) return false;
                if (ledgerTypeFilter !== 'all' && t.type !== ledgerTypeFilter) return false;
                if (q) {
                    const hay = `${t.id} ${t.sourceType || ''} ${t.referenceId || ''} ${t.description || ''}`.toLowerCase();
                    if (!hay.includes(q)) return false;
                }
                return true;
            });

            const credits = Math.round(filtered.filter(t => t.type === 'credit').reduce((s, t) => s + Number(t.amount || 0), 0) * 100) / 100;
            const debits = Math.round(filtered.filter(t => t.type === 'debit').reduce((s, t) => s + Number(t.amount || 0), 0) * 100) / 100;
            return { rows: filtered, periods, filteredTotal: credits, filteredDebits: debits };
        }

        return { rows: [], periods: { today: 0, month: 0, year: 0 }, filteredTotal: 0 };
    }, [activeRevenueType, revenueStats, platformWallet, searchQuery, dateRange, onlyPositiveYield, ledgerTypeFilter]);

    const RevenueCard = ({ icon: Icon, title, platformValue, otherValue, otherLabel, type, bgColor, textColor }) => (
        <div
            onClick={() => switchView(type)}
            className={`relative p-7 rounded-3xl shadow-xl overflow-hidden ${bgColor} ${textColor} transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl cursor-pointer group`}
        >
            <div className="relative z-10">
                <div className="flex justify-between items-start mb-6">
                    <div className="p-4 rounded-2xl bg-white bg-opacity-20 backdrop-blur-md text-white">
                        <Icon className="w-7 h-7" />
                    </div>
                    <div className="text-right">
                        <p className={`text-xs uppercase tracking-[0.2em] font-black opacity-80 mb-1 ${textColor}`}>{title}</p>
                        <h3 className={`text-3xl font-black ${textColor}`}>
                            {loading ? '...' : formatCurrency(platformValue)}
                        </h3>
                    </div>
                </div>
                <div className="flex justify-between items-center py-4 border-t border-white border-opacity-15">
                    <span className={`text-sm opacity-85 ${textColor}`}>{otherLabel}</span>
                    <span className={`text-lg font-bold ${textColor}`}>{loading ? '...' : formatCurrency(otherValue)}</span>
                </div>
                <div className="mt-4 text-center">
                    <span className="inline-block text-xs font-bold uppercase tracking-widest px-6 py-2 bg-white bg-opacity-10 rounded-full group-hover:bg-opacity-20 transition-all border border-white border-opacity-10 text-white">
                        Explore Records
                    </span>
                </div>
            </div>
            <div className="absolute top-0 right-0 -mr-8 -mt-8 w-32 h-32 bg-white bg-opacity-5 rounded-full transform rotate-12 transition-transform group-hover:scale-150 duration-700"></div>
        </div>
    );

    const renderViewTabs = () => (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 pb-3">
            <div className="flex flex-wrap gap-1.5">
                {VIEW_TABS.map((tab) => {
                    const Icon = tab.icon;
                    const active = activeRevenueType === tab.id;
                    return (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => switchView(tab.id)}
                            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition ${active
                                ? 'bg-slate-900 text-white shadow-sm'
                                : 'bg-gray-100 text-gray-600 hover:bg-gray-200 hover:text-gray-900'
                                }`}
                        >
                            <Icon size={13} />
                            <span>{tab.label}</span>
                        </button>
                    );
                })}
            </div>

            <div className="flex items-center gap-2">
                {isSuperAdmin && Number(platformWallet?.balance || 0) > 0 && (
                    <button
                        type="button"
                        onClick={() => setIsWithdrawModalOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm"
                    >
                        Withdraw ({formatCurrency(platformWallet?.balance)})
                    </button>
                )}
                <button
                    type="button"
                    onClick={fetchData}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white border border-gray-200 text-gray-700 hover:bg-gray-50"
                >
                    <FaSyncAlt size={11} className={loading ? 'animate-spin' : ''} /> Refresh
                </button>
            </div>
        </div>
    );

    const renderOverview = () => (
        <section className="space-y-6">
            {/* Main Platform Wallet Section */}
            {platformWallet && (
                <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-black rounded-3xl p-7 text-white shadow-xl relative overflow-hidden">
                    <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                        <div>
                            <p className="text-xs font-bold uppercase tracking-[0.25em] text-slate-400 mb-2">
                                Main Platform Wallet (Available to Withdraw)
                            </p>
                            <h2 className="text-4xl md:text-5xl font-black text-white">{formatCurrency(platformWallet.balance)}</h2>
                            <div className="flex flex-wrap gap-6 mt-4 text-sm text-slate-300">
                                <p className="text-slate-300">Total Earned: <span className="text-emerald-400 font-bold">{formatCurrency(platformWallet.totalEarned)}</span></p>
                                <p className="text-slate-300">Total Withdrawn: <span className="text-red-400 font-bold">{formatCurrency(platformWallet.totalWithdrawn)}</span></p>
                            </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-3">
                            <button
                                onClick={() => switchView('wallet_ledger')}
                                className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold transition-all text-xs uppercase tracking-widest border border-white/15 whitespace-nowrap"
                            >
                                View Ledger
                            </button>
                            {isSuperAdmin && (
                                <button
                                    onClick={() => setIsWithdrawModalOpen(true)}
                                    className="px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black transition-all text-xs uppercase tracking-widest shadow-[0_0_20px_rgba(16,185,129,0.3)] whitespace-nowrap"
                                >
                                    Withdraw Funds
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}

            <div>
                <h2 className="text-[11px] font-black text-slate-400 uppercase tracking-[0.35em] mb-1">
                    Financial Hub — Platform Revenue Breakdown
                </h2>
                <p className="text-xs text-slate-500">
                    Each card shows captured platform earnings by stream (Item Markup + Logistics Margin + Withdrawal Fees = Total Earned). Click any card to inspect records.
                </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <RevenueCard
                    icon={FaMoneyBillWave}
                    title="Sales Revenue (Platform)"
                    platformValue={revenueStats.summary.itemSaleRevenue}
                    otherValue={revenueStats.summary.marketerRevenue}
                    otherLabel="Marketer Share Paid"
                    type="item"
                    bgColor="bg-slate-900"
                    textColor="text-white"
                />
                <RevenueCard
                    icon={FaTruck}
                    title="Logistics Revenue (Platform)"
                    platformValue={revenueStats.summary.deliveryRevenue}
                    otherValue={revenueStats.summary.agentRevenue}
                    otherLabel="Agent Share Paid"
                    type="delivery"
                    bgColor="bg-blue-600"
                    textColor="text-white"
                />
                <div
                    onClick={() => switchView('withdrawal')}
                    className="relative p-7 rounded-3xl shadow-xl overflow-hidden bg-emerald-600 text-white transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl cursor-pointer group"
                >
                    <div className="relative z-10">
                        <div className="flex justify-between items-start mb-6">
                            <div className="p-4 rounded-2xl bg-white bg-opacity-20 backdrop-blur-md text-white">
                                <FaPercentage className="w-7 h-7" />
                            </div>
                            <div className="text-right">
                                <p className="text-xs uppercase tracking-[0.2em] font-black text-white/85 mb-1">Withdrawal Fee Revenue</p>
                                <h3 className="text-3xl font-black text-white">
                                    {loading ? '...' : formatCurrency(revenueStats.summary.withdrawalFeeRevenue)}
                                </h3>
                            </div>
                        </div>
                        <div className="flex justify-between items-center py-4 border-t border-white border-opacity-15">
                            <span className="text-sm text-white/85">Fees from processed withdrawals</span>
                            <span className="text-lg font-bold text-white">{loading ? '...' : `${revenueStats.summary.withdrawalFeeRevenue > 0 ? '✓ Active' : '—'}`}</span>
                        </div>
                        <div className="mt-4 text-center">
                            <span className="inline-block text-xs font-bold uppercase tracking-widest px-6 py-2 bg-white bg-opacity-10 rounded-full border border-white border-opacity-10 group-hover:bg-opacity-20 transition-all text-white">
                                Explore Records
                            </span>
                        </div>
                    </div>
                    <div className="absolute top-0 right-0 -mr-8 -mt-8 w-32 h-32 bg-white bg-opacity-5 rounded-full transform rotate-12 transition-transform group-hover:scale-150 duration-700"></div>
                </div>
            </div>
        </section>
    );

    const renderDrilldownToolbar = ({ searchPlaceholder, toggleLabel, showLedgerType = false, rightAction = null }) => (
        <div className="space-y-4">
            <PeriodStatsAndRangeBar
                todayAmount={drilldownData.periods.today}
                monthAmount={drilldownData.periods.month}
                yearAmount={drilldownData.periods.year}
                filteredAmount={drilldownData.filteredTotal}
                todaySub="Captured / order yield today"
                monthSub="Total this month"
                yearSub="Total this year"
                filteredTitle={activeRevenueType === 'wallet_ledger' ? 'Filtered Credits' : 'Filtered Total'}
                filteredSub={
                    activeRevenueType === 'wallet_ledger'
                        ? `${drilldownData.rows.length} entries · Debits: ${formatCurrency(drilldownData.filteredDebits)}`
                        : `${drilldownData.rows.length} matching records`
                }
                startDate={dateRange.startDate}
                endDate={dateRange.endDate}
                activePreset={dateRange.preset}
                onRangeChange={setDateRange}
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                        <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={12} />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder={searchPlaceholder}
                            className="pl-8 pr-3 py-1.5 text-sm border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 w-64"
                        />
                    </div>

                    {toggleLabel && (
                        <button
                            type="button"
                            onClick={() => setOnlyPositiveYield(v => !v)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${onlyPositiveYield
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                                }`}
                        >
                            {toggleLabel}
                        </button>
                    )}

                    {showLedgerType && (
                        <div className="flex gap-1 bg-gray-100 p-1 rounded-xl">
                            {[
                                { id: 'all', label: 'All' },
                                { id: 'credit', label: 'Credits' },
                                { id: 'debit', label: 'Debits' }
                            ].map((opt) => (
                                <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => setLedgerTypeFilter(opt.id)}
                                    className={`text-xs px-3 py-1 rounded-lg font-semibold transition ${ledgerTypeFilter === opt.id
                                        ? 'bg-white text-indigo-700 shadow-sm'
                                        : 'text-gray-500 hover:text-gray-800'
                                        }`}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {rightAction}
            </div>
        </div>
    );

    const renderAuditTable = () => {
        const isItem = activeRevenueType === 'item';
        const capturedStreamTotal = isItem
            ? revenueStats.summary.itemSaleRevenue
            : revenueStats.summary.deliveryRevenue;
        const rows = drilldownData.rows;

        return (
            <section className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 md:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4">
                    <div className="flex items-center gap-3">
                        <button
                            type="button"
                            onClick={() => switchView('overview')}
                            className="p-2 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-100 transition"
                            title="Back to Overview"
                        >
                            <FaArrowLeft size={13} />
                        </button>
                        <div>
                            <h2 className="text-lg font-bold text-gray-900">
                                {isItem ? 'Sales Revenue Breakdown' : 'Logistics Revenue Breakdown'}
                            </h2>
                            <p className="text-xs text-gray-500 mt-0.5">
                                Captured in Treasury: <strong className="text-emerald-700">{formatCurrency(capturedStreamTotal)}</strong>
                                {' · '}
                                {isItem ? 'Partner Marketer Commissions: ' : 'Agent Payouts: '}
                                <strong className="text-gray-800">{formatCurrency(drilldownData.filteredPartnerTotal)}</strong>
                            </p>
                        </div>
                    </div>
                </div>

                {renderDrilldownToolbar({
                    searchPlaceholder: 'Search order # or product name...',
                    toggleLabel: isItem ? 'Only orders with item yield > 0' : 'Only orders with delivery margin > 0'
                })}

                <div className="overflow-x-auto border border-gray-200 rounded-xl">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                                <th className="px-4 py-3 text-left">Order</th>
                                <th className="px-4 py-3 text-left">Date & Time</th>
                                {isItem ? (
                                    <>
                                        <th className="px-4 py-3 text-center">Items</th>
                                        <th className="px-4 py-3 text-right">Order Markup</th>
                                        <th className="px-4 py-3 text-right">Marketer Share</th>
                                        <th className="px-4 py-3 text-right">Platform Yield</th>
                                    </>
                                ) : (
                                    <>
                                        <th className="px-4 py-3 text-right">Delivery Fee Charged</th>
                                        <th className="px-4 py-3 text-right">Agent Share</th>
                                        <th className="px-4 py-3 text-right">Platform Margin</th>
                                    </>
                                )}
                                <th className="px-4 py-3 text-right">Details</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {rows.length === 0 ? (
                                <tr>
                                    <td colSpan={isItem ? 7 : 6} className="py-14 text-center text-gray-500 text-sm">
                                        No matching {isItem ? 'sales' : 'logistics'} records found for the selected filters.
                                    </td>
                                </tr>
                            ) : (
                                rows.map((order) => {
                                    const yieldVal = isItem ? order.itemSaleRevenue : order.deliveryRevenue;
                                    const partnerVal = isItem ? order.marketerRevenue : order.agentRevenue;
                                    return (
                                        <tr key={order.id} className="hover:bg-gray-50 transition">
                                            <td className="px-4 py-3 font-mono text-xs font-bold text-indigo-700">
                                                #{order.orderNumber}
                                            </td>
                                            <td className="px-4 py-3 text-xs text-gray-600 whitespace-nowrap">
                                                {fmtDateTime(order.createdAt)}
                                            </td>
                                            {isItem ? (
                                                <>
                                                    <td className="px-4 py-3 text-center text-xs text-gray-600">
                                                        {(order.items || []).length}
                                                    </td>
                                                    <td className="px-4 py-3 text-right text-gray-700 font-medium">
                                                        {formatCurrency(order.totalMarkup ?? ((order.rawItemSaleDelta || 0) + (order.marketerRevenue || 0)))}
                                                    </td>
                                                    <td className="px-4 py-3 text-right text-gray-700 font-medium">
                                                        {formatCurrency(partnerVal)}
                                                    </td>
                                                    <td className={`px-4 py-3 text-right font-bold ${yieldVal > 0 ? 'text-emerald-700' : 'text-gray-400'}`}>
                                                        {formatCurrency(yieldVal)}
                                                    </td>
                                                </>
                                            ) : (
                                                <>
                                                    <td className="px-4 py-3 text-right text-gray-700 font-medium">
                                                        {formatCurrency(order.totalDeliveryFee ?? ((order.deliveryRevenue || 0) + (order.agentRevenue || 0)))}
                                                    </td>
                                                    <td className="px-4 py-3 text-right text-gray-700 font-medium">
                                                        {formatCurrency(partnerVal)}
                                                    </td>
                                                    <td className={`px-4 py-3 text-right font-bold ${yieldVal > 0 ? 'text-emerald-700' : 'text-gray-400'}`}>
                                                        {formatCurrency(yieldVal)}
                                                    </td>
                                                </>
                                            )}
                                            <td className="px-4 py-3 text-right">
                                                <button
                                                    type="button"
                                                    onClick={() => setSelectedRevenueOrder(order)}
                                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                                                >
                                                    <FaEye size={11} /> Breakdown
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </section>
        );
    };

    const renderWithdrawalTable = () => {
        const rows = drilldownData.rows;
        return (
            <section className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 md:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4">
                    <div className="flex items-center gap-3">
                        <button
                            type="button"
                            onClick={() => switchView('overview')}
                            className="p-2 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-100 transition"
                            title="Back to Overview"
                        >
                            <FaArrowLeft size={13} />
                        </button>
                        <div>
                            <h2 className="text-lg font-bold text-gray-900">Withdrawal Fee Ledger</h2>
                            <p className="text-xs text-gray-500 mt-0.5">
                                Total Fees Collected: <strong className="text-emerald-700">{formatCurrency(revenueStats.summary.withdrawalFeeRevenue)}</strong>
                                {' · '}Showing {rows.length} completed withdrawal records.
                            </p>
                        </div>
                    </div>
                    <Link
                        to="/dashboard/finance/wallets?tab=withdrawals"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700 w-fit"
                    >
                        Manage Withdrawals →
                    </Link>
                </div>

                {renderDrilldownToolbar({
                    searchPlaceholder: 'Search user, phone, method, reference...',
                    toggleLabel: 'Only withdrawals with fee > 0'
                })}

                <div className="overflow-x-auto border border-gray-200 rounded-xl">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                                <th className="px-4 py-3 text-left">TX ID</th>
                                <th className="px-4 py-3 text-left">Date</th>
                                <th className="px-4 py-3 text-left">User</th>
                                <th className="px-4 py-3 text-left">Method & Ref</th>
                                <th className="px-4 py-3 text-right">Requested</th>
                                <th className="px-4 py-3 text-right">Fee Collected</th>
                                <th className="px-4 py-3 text-right">Net Disbursed</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {rows.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="py-14 text-center text-gray-500 text-sm">
                                        No withdrawal fee records found for the selected filters.
                                    </td>
                                </tr>
                            ) : (
                                rows.map(tx => (
                                    <tr key={tx.id} className="hover:bg-gray-50 transition">
                                        <td className="px-4 py-3 font-mono text-xs text-gray-500">#{tx.id}</td>
                                        <td className="px-4 py-3 text-xs text-gray-600 whitespace-nowrap">{fmtDateTime(tx.createdAt)}</td>
                                        <td className="px-4 py-3">
                                            <div className="font-semibold text-gray-900">{tx.userName}</div>
                                            <div className="text-[11px] text-gray-500">
                                                {tx.userRole?.replace('_', ' ')} · {tx.userPhone}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3">
                                            <span className="inline-block text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 mr-1.5">
                                                {tx.paymentMethod}
                                            </span>
                                            <span className="font-mono text-xs text-gray-600">{tx.paymentReference}</span>
                                        </td>
                                        <td className="px-4 py-3 text-right font-medium text-gray-800">{formatCurrency(tx.amount)}</td>
                                        <td className="px-4 py-3 text-right font-bold text-emerald-700">{formatCurrency(tx.fee)}</td>
                                        <td className="px-4 py-3 text-right font-semibold text-gray-900">{formatCurrency(tx.netAmount)}</td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </section>
        );
    };

    const renderPlatformWalletLedger = () => {
        const rows = drilldownData.rows;
        return (
            <section className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 md:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4">
                    <div className="flex items-center gap-3">
                        <button
                            type="button"
                            onClick={() => switchView('overview')}
                            className="p-2 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-100 transition"
                            title="Back to Overview"
                        >
                            <FaArrowLeft size={13} />
                        </button>
                        <div>
                            <h2 className="text-lg font-bold text-gray-900">Platform Treasury Ledger</h2>
                            <p className="text-xs text-gray-500 mt-0.5">
                                Balance: <strong className="text-indigo-700">{formatCurrency(platformWallet?.balance)}</strong> · Total Earned:{' '}
                                <strong className="text-emerald-700">{formatCurrency(platformWallet?.totalEarned)}</strong> · Total Withdrawn:{' '}
                                <strong className="text-red-600">{formatCurrency(platformWallet?.totalWithdrawn)}</strong>
                            </p>
                        </div>
                    </div>
                    <Link
                        to="/dashboard/finance/wallets?tab=treasury"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 w-fit"
                    >
                        Open in Wallet Hub →
                    </Link>
                </div>

                {renderDrilldownToolbar({
                    searchPlaceholder: 'Search reference, source, description...',
                    showLedgerType: true
                })}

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
                                <th className="px-4 py-3 text-right">Amount</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {rows.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="py-14 text-center text-gray-500 text-sm">
                                        No treasury transactions match the current filter.
                                    </td>
                                </tr>
                            ) : (
                                rows.map(tx => (
                                    <tr key={tx.id} className="hover:bg-gray-50 transition">
                                        <td className="px-4 py-3 font-mono text-xs text-gray-500">#{tx.id}</td>
                                        <td className="px-4 py-3 text-xs text-gray-600 whitespace-nowrap">{fmtDateTime(tx.createdAt)}</td>
                                        <td className="px-4 py-3">
                                            <span className={`inline-block text-[11px] font-bold px-2 py-0.5 rounded-full uppercase ${tx.type === 'credit' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                                                {tx.type}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3">
                                            <span className="inline-block text-xs px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-semibold">
                                                {SOURCE_LABELS[tx.sourceType] || tx.sourceType?.replace('_', ' ') || '—'}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 font-mono text-xs text-gray-600">{tx.referenceId || '—'}</td>
                                        <td className="px-4 py-3 text-xs text-gray-700 max-w-md">{tx.description || '—'}</td>
                                        <td className={`px-4 py-3 text-right font-bold whitespace-nowrap ${tx.type === 'credit' ? 'text-emerald-700' : 'text-red-600'}`}>
                                            {tx.type === 'credit' ? '+' : '-'}{formatCurrency(tx.amount)}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </section>
        );
    };

    return (
        <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-6 bg-transparent min-h-screen">
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <Link
                        to="/dashboard/admin-tools"
                        className="p-2 hover:bg-gray-100 rounded-xl text-gray-500 transition-colors border border-gray-200 bg-white"
                        title="Back to Admin Tools"
                    >
                        <FaChevronRight className="rotate-180" size={13} />
                    </Link>
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900">System Revenue</h1>
                        <p className="text-xs text-gray-500 mt-0.5">
                            Live Platform Treasury earnings, revenue stream breakdowns, and order margin audits.
                        </p>
                    </div>
                </div>
                <div className="bg-white px-3.5 py-2 rounded-xl shadow-xs border border-gray-200 flex items-center gap-2 w-fit">
                    <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-600">Live Financial Ledger</span>
                </div>
            </header>

            {renderViewTabs()}

            {error && (
                <div className="p-4 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl flex items-center justify-between">
                    <p className="font-semibold text-sm">{error}</p>
                    <button onClick={fetchData} className="px-4 py-1.5 bg-rose-600 text-white rounded-xl text-xs font-bold">Retry</button>
                </div>
            )}

            {activeRevenueType === 'overview' && renderOverview()}
            {(activeRevenueType === 'item' || activeRevenueType === 'delivery') && renderAuditTable()}
            {activeRevenueType === 'withdrawal' && renderWithdrawalTable()}
            {activeRevenueType === 'wallet_ledger' && renderPlatformWalletLedger()}

            {/* Order Breakdown Modal */}
            {selectedRevenueOrder && (
                <div className="fixed inset-0 z-[110] bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-white w-full max-w-3xl max-h-[88vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
                        <div className="px-6 py-4 border-b border-gray-200 bg-gray-50 flex justify-between items-center">
                            <div>
                                <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">Order Revenue Breakdown</p>
                                <h2 className="text-xl font-bold text-gray-900 mt-0.5">Order #{selectedRevenueOrder.orderNumber}</h2>
                                <p className="text-xs text-gray-500">{fmtDateTime(selectedRevenueOrder.createdAt)}</p>
                            </div>
                            <button
                                onClick={() => setSelectedRevenueOrder(null)}
                                className="p-2 hover:bg-gray-200 rounded-xl text-gray-500 transition"
                            >
                                <FaTimes size={18} />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-6 space-y-5">
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                                    <p className="text-[11px] font-semibold text-gray-500 uppercase">Item Platform Yield</p>
                                    <p className="text-lg font-black text-emerald-700 mt-0.5">{formatCurrency(selectedRevenueOrder.itemSaleRevenue)}</p>
                                </div>
                                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                                    <p className="text-[11px] font-semibold text-gray-500 uppercase">Marketer Share</p>
                                    <p className="text-lg font-bold text-gray-800 mt-0.5">{formatCurrency(selectedRevenueOrder.marketerRevenue)}</p>
                                </div>
                                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                                    <p className="text-[11px] font-semibold text-gray-500 uppercase">Delivery Margin</p>
                                    <p className="text-lg font-black text-blue-700 mt-0.5">{formatCurrency(selectedRevenueOrder.deliveryRevenue)}</p>
                                </div>
                                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                                    <p className="text-[11px] font-semibold text-gray-500 uppercase">Agent Share</p>
                                    <p className="text-lg font-bold text-gray-800 mt-0.5">{formatCurrency(selectedRevenueOrder.agentRevenue)}</p>
                                </div>
                            </div>

                            <div className="border border-gray-200 rounded-xl overflow-hidden">
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase">
                                            <th className="px-4 py-2.5 text-left">Item</th>
                                            <th className="px-4 py-2.5 text-right">Base Price</th>
                                            <th className="px-4 py-2.5 text-right">Sold Price</th>
                                            <th className="px-4 py-2.5 text-center">Qty</th>
                                            <th className="px-4 py-2.5 text-right">Markup</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                        {(selectedRevenueOrder.items || []).map((item) => (
                                            <tr key={item.id} className="hover:bg-gray-50">
                                                <td className="px-4 py-2.5 font-semibold text-gray-800">{item.name}</td>
                                                <td className="px-4 py-2.5 text-right text-gray-500">{formatCurrency(item.basePrice)}</td>
                                                <td className="px-4 py-2.5 text-right font-medium text-gray-800">{formatCurrency(item.sellingPrice)}</td>
                                                <td className="px-4 py-2.5 text-center font-semibold">{item.quantity}</td>
                                                <td className={`px-4 py-2.5 text-right font-bold ${Number(item.markup) >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                                                    {Number(item.markup) >= 0 ? '+' : ''}{formatCurrency(item.markup)}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        <div className="px-6 py-3.5 bg-gray-50 border-t border-gray-200 flex justify-end">
                            <button
                                onClick={() => setSelectedRevenueOrder(null)}
                                className="px-5 py-2 bg-slate-900 text-white font-semibold text-xs rounded-xl hover:bg-slate-800"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Platform Withdrawal Modal */}
            {isWithdrawModalOpen && isSuperAdmin && (
                <div className="fixed inset-0 z-[120] bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4">
                    <form onSubmit={handleWithdrawPlatformFunds} className="bg-white w-full max-w-md rounded-2xl shadow-2xl flex flex-col overflow-hidden">
                        <div className="px-6 py-4 border-b border-gray-200 bg-gray-50 flex justify-between items-center">
                            <div>
                                <h2 className="text-lg font-bold text-gray-900">Withdraw Platform Funds</h2>
                                <p className="text-xs text-gray-500 mt-0.5">Available: {formatCurrency(platformWallet?.balance)}</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsWithdrawModalOpen(false)}
                                className="p-2 hover:bg-gray-200 rounded-xl text-gray-500 transition"
                            >
                                <FaTimes size={16} />
                            </button>
                        </div>
                        <div className="p-5 space-y-4">
                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={() => setWithdrawMode('wallet')}
                                    className={`py-2 px-3 rounded-xl text-xs font-semibold border transition ${withdrawMode === 'wallet' ? 'bg-emerald-50 border-emerald-500 text-emerald-700' : 'bg-white border-gray-200 text-gray-600'}`}
                                >
                                    To Main Wallet
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setWithdrawMode('external')}
                                    className={`py-2 px-3 rounded-xl text-xs font-semibold border transition ${withdrawMode === 'external' ? 'bg-indigo-50 border-indigo-500 text-indigo-700' : 'bg-white border-gray-200 text-gray-600'}`}
                                >
                                    External Payout
                                </button>
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-gray-700 mb-1">Amount (KES)</label>
                                <input type="number" name="amount" min="1" max={platformWallet?.balance} step="0.01" required className="w-full px-3.5 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500" placeholder="e.g. 500" />
                            </div>

                            {withdrawMode === 'wallet' ? (
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 mb-1">Target Wallet ID or Email (Optional)</label>
                                    <input type="text" name="recipientIdentifier" className="w-full px-3.5 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500" placeholder="Leave blank to transfer to your own Main Wallet" />
                                    <p className="text-[11px] text-gray-500 mt-1">Once in Main Wallet, withdraw via M-Pesa, Paybill, or Bank in Customer Wallet.</p>
                                </div>
                            ) : (
                                <>
                                    <div>
                                        <label className="block text-xs font-semibold text-gray-700 mb-1">Destination Account</label>
                                        <input type="text" name="destination" required className="w-full px-3.5 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500" placeholder="e.g. Paybill 123456 / M-Pesa 07..." />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-gray-700 mb-1">Reference Number</label>
                                        <input type="text" name="reference" required className="w-full px-3.5 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500" placeholder="e.g. MPESA-ABCDEF1234" />
                                    </div>
                                </>
                            )}
                            <div>
                                <label className="block text-xs font-semibold text-gray-700 mb-1">Notes</label>
                                <textarea name="notes" rows="2" className="w-full px-3.5 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500" placeholder="Optional notes..."></textarea>
                            </div>
                        </div>
                        <div className="px-6 py-3.5 border-t border-gray-200 bg-gray-50 flex justify-end gap-2">
                            <button type="button" onClick={() => setIsWithdrawModalOpen(false)} className="px-4 py-2 rounded-xl text-sm font-medium bg-gray-100 text-gray-700 hover:bg-gray-200">
                                Cancel
                            </button>
                            <button type="submit" className="px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white">
                                Confirm Withdrawal
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
