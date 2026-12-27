import React, { useState, useEffect } from 'react';
import {
  Tag, Gift, Check, Copy, ArrowRight,
  Clock, ChevronDown, ChevronUp, Plus, ShoppingBag, AlertCircle
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import voucherApi from '../services/voucherApi';
import { VoucherExpandedDetails, collectVoucherOrders } from '../components/VoucherOrderDetailsCard';

const CustomerVouchers = () => {
  const { user } = useAuth();
  const [vouchers, setVouchers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [copiedCode, setCopiedCode] = useState(null);
  const [expandedVoucherId, setExpandedVoucherId] = useState(null);

  useEffect(() => {
    fetchMyVouchers();
  }, []);

  useEffect(() => {
    const handleRealtimeUpdate = (e) => {
      if (e.detail?.scope === 'vouchers' || e.detail?.scope === 'orders') {
        fetchMyVouchers();
      }
    };
    window.addEventListener('realtime:data-updated', handleRealtimeUpdate);
    return () => window.removeEventListener('realtime:data-updated', handleRealtimeUpdate);
  }, []);

  const fetchMyVouchers = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await voucherApi.getMyVouchers();
      if (res.data?.success) {
        setVouchers(res.data.data || []);
      } else {
        setError('Failed to load your vouchers.');
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Error connecting to server.');
    } finally {
      setLoading(false);
    }
  };

  const copyCode = (code) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const toggleExpand = (id) => {
    setExpandedVoucherId(expandedVoucherId === id ? null : id);
  };

  // Metrics calculation
  const round2 = (n) => Math.round(Number(n || 0) * 100) / 100;
  const totalActive = vouchers.filter(v => v.status === 'active' || v.status === 'partially_redeemed').length;
  const totalAvailableBalance = round2(vouchers.reduce((acc, v) => acc + Number(v.currentBalance || 0), 0));
  const totalInitialValue = round2(vouchers.reduce((acc, v) => acc + Number(v.initialValue || 0), 0));
  const totalRedeemed = round2(Math.max(0, totalInitialValue - totalAvailableBalance));

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-8">

        {/* Top Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              My Stored-Value Vouchers
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Manage your prepaid vouchers, monitor remaining balances, and track redemptions.
            </p>
          </div>

          <Link
            to="/vouchers"
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold text-xs sm:text-sm shadow-md shadow-emerald-500/25 transition-all flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>Buy New Voucher</span>
          </Link>
        </div>

        {/* Summary Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Active Vouchers</span>
            <p className="text-2xl font-extrabold text-slate-900 dark:text-white">{totalActive}</p>
            <span className="text-[11px] text-emerald-600 font-medium">Ready for checkout</span>
          </div>

          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Available Credit</span>
            <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
              KES {totalAvailableBalance.toLocaleString()}
            </p>
            <span className="text-[11px] text-slate-400">Instant checkout balance</span>
          </div>

          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total Credit Redeemed</span>
            <p className="text-2xl font-extrabold text-slate-900 dark:text-white">
              KES {Math.max(0, totalRedeemed).toLocaleString()}
            </p>
            <span className="text-[11px] text-slate-400">Across previous orders</span>
          </div>
        </div>

        {/* Vouchers List */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[1, 2].map(i => (
              <div key={i} className="h-48 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse"></div>
            ))}
          </div>
        ) : error ? (
          <div className="p-8 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{error}</p>
            <button
              onClick={fetchMyVouchers}
              className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
            >
              Retry
            </button>
          </div>
        ) : vouchers.length === 0 ? (
          <div className="p-12 text-center rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 flex items-center justify-center mx-auto">
              <Tag className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">No Vouchers Yet</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                You don't have any vouchers linked to your account yet. Buy a prepaid voucher to unlock free bonus credits on food and shopping!
              </p>
            </div>
            <div className="flex items-center justify-center gap-3">
              <Link
                to="/vouchers"
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition-all inline-flex items-center gap-1.5"
              >
                <span>Browse Voucher Marketplace</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/vouchers/lookup"
                className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-xs transition-colors"
              >
                Claim Existing Code
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {vouchers.map(v => {
              const balance = Number(v.currentBalance || 0);
              const initial = Number(v.initialValue || 0);
              const percentLeft = initial > 0 ? Math.min(100, Math.round((balance / initial) * 100)) : 0;
              const isExpanded = expandedVoucherId === v.id;
              const orderCount = collectVoucherOrders(v).length;

              return (
                <div
                  key={v.id}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden transition-all"
                >
                  <div
                    onClick={() => toggleExpand(v.id)}
                    className="p-5 sm:p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >

                    {/* Left: Code & Scope Info */}
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-wide">
                          {v.code}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            copyCode(v.code);
                          }}
                          className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                          title="Copy voucher code"
                        >
                          {copiedCode === v.code ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                        </button>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase">
                          {v.applicableScope?.toUpperCase() || 'ALL STORE'}
                        </span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${v.paymentVerificationStatus === 'pending' ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 animate-pulse' :
                          v.status === 'active' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' :
                            v.status === 'partially_redeemed' ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300' :
                              'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          }`}>
                          {v.paymentVerificationStatus === 'pending' ? 'PENDING VERIFICATION' : v.status.replace('_', ' ').toUpperCase()}
                        </span>
                        {orderCount > 0 && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800">
                            {orderCount} {orderCount === 1 ? 'Order' : 'Orders'}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                        <span>Expires: {new Date(v.expiresAt).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                        {v.isGift && (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                            <Gift className="w-3.5 h-3.5" /> Gift from {v.buyerName}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Middle: Balance & Progress */}
                    <div className="w-full md:w-64 space-y-1.5">
                      <div className="flex justify-between items-baseline text-xs">
                        <span className="text-slate-500">Balance</span>
                        <span className="font-extrabold text-base text-emerald-600 dark:text-emerald-400">
                          KES {balance.toLocaleString()} <span className="text-slate-400 font-normal text-xs">/ {initial.toLocaleString()}</span>
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                          style={{ width: `${percentLeft}%` }}
                        ></div>
                      </div>
                      <p className="text-[10px] text-right text-slate-400">{percentLeft}% remaining</p>
                    </div>

                    {/* Right: Actions */}
                    <div className="flex items-center gap-2 self-end md:self-center" onClick={(e) => e.stopPropagation()}>
                      {v.paymentVerificationStatus === 'pending' ? (
                        <span className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 text-xs font-semibold flex items-center gap-1.5 border border-amber-200 dark:border-amber-900">
                          <Clock className="w-3.5 h-3.5" />
                          <span>Verifying Payment</span>
                        </span>
                      ) : balance <= 0 || v.status === 'fully_redeemed' ? (
                        <span className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-xs font-semibold">
                          Fully Redeemed
                        </span>
                      ) : (
                        <Link
                          to="/cart?scope=products"
                          onClick={() => {
                            // Auto-apply voucher at checkout
                            sessionStorage.setItem('autoApplyVoucher', 'true');
                            sessionStorage.setItem('pendingVoucherCode', v.code);
                            sessionStorage.setItem('preferredPaymentMethod', 'voucher');
                            sessionStorage.setItem('voucherInfo', JSON.stringify({
                              code: v.code,
                              balance: v.currentBalance,
                              status: v.status
                            }));
                          }}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm flex items-center gap-1.5 transition-all"
                        >
                          <ShoppingBag className="w-3.5 h-3.5" />
                          <span>Use at Checkout</span>
                        </Link>
                      )}

                      <button
                        type="button"
                        onClick={() => toggleExpand(v.id)}
                        className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-500 transition-colors"
                        title="View orders & transaction history"
                      >
                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                    </div>

                  </div>

                  {/* Expanded Collapsible Menu: Orders Using This Voucher + Ledger */}
                  {isExpanded && (
                    <div className="border-t border-slate-100 dark:border-slate-800 p-5 bg-slate-50/70 dark:bg-slate-900/50 animate-fadeIn">
                      <VoucherExpandedDetails voucher={v} user={user} />
                    </div>
                  )}

                </div>
              );
            })}
          </div>
        )}

      </div>
    </div>
  );
};

export default CustomerVouchers;

