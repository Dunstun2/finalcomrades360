import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FaMoneyBillWave, FaChevronRight, FaCoins, FaShieldAlt } from 'react-icons/fa';
import RoleEarningVerification from '@/modules/auth/pages/RoleEarningVerification';
import AdminWithdrawalProcessing from '@/modules/finance/pages/AdminWithdrawalProcessing';

const ROLE_TABS = [
    { id: 'all', label: 'All Roles' },
    { id: 'seller', label: 'Sellers' },
    { id: 'marketer', label: 'Marketers' },
    { id: 'delivery_agent', label: 'Delivery Agents' },
    { id: 'service_provider', label: 'Service Providers' },
    { id: 'station_manager', label: 'Station Managers' }
];

const PendingPayouts = ({ embedded = false, forceTab = null }) => {
    const [searchParams, setSearchParams] = useSearchParams();
    const activeTab = forceTab || (searchParams.get('tab') === 'audit' ? 'audit' : 'payouts');
    const urlRole = searchParams.get('role');
    const [filterRole, setFilterRole] = useState(
        ROLE_TABS.some(t => t.id === urlRole) ? urlRole : 'all'
    );

    useEffect(() => {
        if (urlRole && ROLE_TABS.some(t => t.id === urlRole)) {
            setFilterRole(urlRole);
        }
    }, [urlRole]);

    return (
        <div className={embedded ? 'space-y-4' : 'p-6 space-y-6 animate-fadeIn relative'}>
            {/* Header */}
            {!embedded && (
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                        <Link
                            to="/dashboard/finance/wallets"
                            className="inline-flex items-center gap-1.5 px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-semibold transition-colors"
                            title="Back to Wallet Management"
                        >
                            <FaChevronRight className="rotate-180" size={11} />
                            <span>Back to Wallet Management</span>
                        </Link>
                        <div>
                            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
                                <span className={`p-2 rounded-xl transition-all ${activeTab === 'payouts' ? 'bg-emerald-100 text-emerald-600' : 'bg-blue-100 text-blue-600'}`}>
                                    {activeTab === 'payouts' ? <FaMoneyBillWave /> : <FaShieldAlt />}
                                </span>
                                {activeTab === 'payouts' ? 'Withdrawal Disbursements' : 'Global Earning Verification'}
                            </h1>
                            <p className="text-gray-500 mt-1 text-sm">
                                {activeTab === 'payouts'
                                    ? 'Approve M-Pesa/bank withdrawals with receipt proof or reject and refund back to Main Wallet.'
                                    : 'Audit and verify partner earnings across sellers, marketers, delivery agents, and service providers.'}
                            </p>
                        </div>
                    </div>

                    {/* Sub-Tab Toggle */}
                    <div className="flex bg-gray-100 p-1 rounded-2xl shadow-sm border border-gray-200/50 w-fit">
                        <button
                            onClick={() => setSearchParams({ tab: 'audit', ...(filterRole !== 'all' ? { role: filterRole } : {}) })}
                            className={`px-5 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${
                                activeTab === 'audit' ? 'bg-white text-blue-600 shadow-sm border border-gray-100' : 'text-gray-400 hover:text-gray-600'
                            }`}
                        >
                            <span className="flex items-center gap-1.5"><FaCoins size={12} /> Earning Verification</span>
                        </button>
                        <button
                            onClick={() => setSearchParams({ tab: 'payouts' })}
                            className={`px-5 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${
                                activeTab === 'payouts' ? 'bg-white text-emerald-600 shadow-sm border border-gray-100' : 'text-gray-400 hover:text-gray-600'
                            }`}
                        >
                            <span className="flex items-center gap-1.5"><FaMoneyBillWave size={12} /> Withdrawals</span>
                        </button>
                    </div>
                </div>
            )}

            {activeTab === 'payouts' ? (
                <AdminWithdrawalProcessing hideHeader />
            ) : (
                <>
                    {/* Role Filter Tabs */}
                    <div className="flex border-b border-gray-200 gap-1 overflow-x-auto custom-scrollbar">
                        {ROLE_TABS.map(tab => (
                            <button
                                key={tab.id}
                                onClick={() => setFilterRole(tab.id)}
                                className={`px-6 py-3 text-sm font-bold border-b-2 transition-all whitespace-nowrap ${
                                    filterRole === tab.id ? 'border-blue-600 text-blue-600 bg-blue-50/30' : 'border-transparent text-gray-500 hover:text-gray-700'
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    {/* Unified Verification Engine */}
                    <RoleEarningVerification key={`${filterRole}-audit`} role={filterRole} subTab="audit" hideHeader />
                </>
            )}
        </div>
    );
};

export default PendingPayouts;
