import React, { useState, useEffect } from 'react';
import {
  Tag, Sparkles, Gift, Check, Copy, History, ArrowRight,
  Clock, ShieldCheck, ChevronDown, ChevronUp, Plus, ShoppingBag, AlertCircle,
  Receipt, X, Package
} from 'lucide-react';
import { Link } from 'react-router-dom';
import voucherApi from '../services/voucherApi';
import api from '@/shared/services/api';

const CustomerVouchers = () => {
  const [vouchers, setVouchers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [copiedCode, setCopiedCode] = useState(null);
  const [expandedVoucherId, setExpandedVoucherId] = useState(null);
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [orderDetails, setOrderDetails] = useState(null);
  const [loadingOrder, setLoadingOrder] = useState(false);

  useEffect(() => {
    fetchMyVouchers();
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

  const fetchOrderDetails = async (orderId) => {
    setLoadingOrder(true);
    try {
      const response = await api.get(`/orders/${orderId}`);
      if (response.data?.success) {
        setOrderDetails(response.data.order);
      }
    } catch (err) {
      console.error('Failed to fetch order details:', err);
    } finally {
      setLoadingOrder(false);
    }
  };

  useEffect(() => {
    if (selectedOrderId) {
      fetchOrderDetails(selectedOrderId);
    } else {
      setOrderDetails(null);
    }
  }, [selectedOrderId]);

  // Metrics calculation
  const totalActive = vouchers.filter(v => v.status === 'active' || v.status === 'partially_redeemed').length;
  const totalAvailableBalance = vouchers.reduce((acc, v) => acc + Number(v.currentBalance || 0), 0);
  const totalInitialValue = vouchers.reduce((acc, v) => acc + Number(v.initialValue || 0), 0);
  const totalRedeemed = totalInitialValue - totalAvailableBalance;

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

              return (
                <div
                  key={v.id}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden transition-all"
                >
                  <div className="p-5 sm:p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">

                    {/* Left: Code & Scope Info */}
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-wide">
                          {v.code}
                        </span>
                        <button
                          onClick={() => copyCode(v.code)}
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
                    <div className="flex items-center gap-2 self-end md:self-center">
                      {v.paymentVerificationStatus === 'pending' ? (
                        <span className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 text-xs font-semibold flex items-center gap-1.5 border border-amber-200 dark:border-amber-900">
                          <Clock className="w-3.5 h-3.5" />
                          <span>Verifying Payment</span>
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
                        onClick={() => toggleExpand(v.id)}
                        className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-500 transition-colors"
                        title="Transaction History"
                      >
                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                    </div>

                  </div>

                  {/* Expanded Transaction History */}
                  {isExpanded && (
                    <div className="border-t border-slate-100 dark:border-slate-800 p-5 bg-slate-50/50 dark:bg-slate-900/50 space-y-3 animate-fadeIn">
                      <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                        <History className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Redemption & Audit Ledger</span>
                      </h4>

                      {!v.redemptions || v.redemptions.length === 0 ? (
                        <p className="text-xs text-slate-400">No transactions recorded yet.</p>
                      ) : (
                        <div className="divide-y divide-slate-200/60 dark:divide-slate-800">
                          {v.redemptions.map((r, i) => (
                            <div key={i} className="py-2.5 flex items-center justify-between text-xs">
                              <div className="space-y-0.5 flex-1">
                                <span className={`font-semibold capitalize ${r.type === 'purchase' ? 'text-emerald-600' :
                                  r.type === 'refund_restoration' ? 'text-blue-600' :
                                    'text-slate-900 dark:text-white'
                                  }`}>
                                  {r.type.replace('_', ' ')}
                                </span>
                                <div className="text-[11px] text-slate-400 flex items-center gap-1.5 flex-wrap">
                                  {r.orderId ? (
                                    <>
                                      <Link
                                        to={`/customer/orders/${r.orderId}`}
                                        className="text-emerald-600 hover:text-emerald-700 font-semibold hover:underline flex items-center gap-1"
                                      >
                                        <Receipt className="w-3 h-3" />
                                        Order #{r.orderNumber || r.orderId}
                                      </Link>
                                      <span>•</span>
                                      <button
                                        onClick={() => setSelectedOrderId(r.orderId)}
                                        className="text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-0.5"
                                      >
                                        <Package className="w-3 h-3" />
                                        View Items
                                      </button>
                                    </>
                                  ) : (
                                    <span>{r.notes || `Transaction #${r.id || i + 1}`}</span>
                                  )}
                                  <span>•</span>
                                  <span>{new Date(r.createdAt).toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                                </div>
                              </div>
                              <div className="text-right ml-4">
                                <span className={`font-bold ${r.type === 'redemption' ? 'text-rose-600' : 'text-emerald-600'
                                  }`}>
                                  {r.type === 'redemption' ? '-' : '+'}KES {Number(r.amount).toLocaleString()}
                                </span>
                                <p className="text-[11px] text-slate-400">
                                  New Balance: KES {Number(r.newBalance).toLocaleString()}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                </div>
              );
            })}
          </div>
        )}

      </div>

      {/* Order Details Modal */}
      {selectedOrderId && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={() => setSelectedOrderId(null)}>
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-hidden shadow-2xl" onClick={(e) => e.stopPropagation()}>
            {/* Modal Header */}
            <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-emerald-50 to-blue-50 dark:from-slate-800 dark:to-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-emerald-100 dark:bg-emerald-900 flex items-center justify-center">
                  <Package className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    {loadingOrder ? 'Loading...' : `Order #${orderDetails?.orderNumber || selectedOrderId}`}
                  </h3>
                  {orderDetails && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {new Date(orderDetails.createdAt).toLocaleDateString('en-KE', {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric'
                      })}
                    </p>
                  )}
                </div>
              </div>
              <button
                onClick={() => setSelectedOrderId(null)}
                className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 overflow-y-auto max-h-[calc(85vh-200px)]">
              {loadingOrder ? (
                <div className="flex items-center justify-center py-12">
                  <div className="animate-spin w-8 h-8 border-4 border-emerald-600 border-t-transparent rounded-full"></div>
                </div>
              ) : orderDetails ? (
                <div className="space-y-6">
                  {/* Order Items */}
                  <div>
                    <h4 className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-3 uppercase tracking-wider">
                      Order Items
                    </h4>
                    <div className="space-y-3">
                      {orderDetails.items && orderDetails.items.length > 0 ? (
                        orderDetails.items.map((item, index) => (
                          <div key={index} className="flex items-center gap-4 p-4 bg-slate-50 dark:bg-slate-800 rounded-xl">
                            {item.product?.coverImage || item.fastFood?.coverImage ? (
                              <img
                                src={item.product?.coverImage || item.fastFood?.coverImage}
                                alt={item.product?.name || item.fastFood?.name || 'Item'}
                                className="w-16 h-16 object-cover rounded-lg"
                                onError={(e) => { e.currentTarget.src = '/placeholder.jpg'; }}
                              />
                            ) : (
                              <div className="w-16 h-16 bg-slate-200 dark:bg-slate-700 rounded-lg flex items-center justify-center">
                                <Package className="w-6 h-6 text-slate-400" />
                              </div>
                            )}
                            <div className="flex-1">
                              <h5 className="font-semibold text-slate-900 dark:text-white">
                                {item.product?.name || item.fastFood?.name || item.itemName || 'Item'}
                              </h5>
                              <p className="text-sm text-slate-500">
                                Qty: {item.quantity} × KES {Number(item.price || 0).toLocaleString()}
                              </p>
                            </div>
                            <span className="font-bold text-slate-900 dark:text-white">
                              KES {Number(item.total || 0).toLocaleString()}
                            </span>
                          </div>
                        ))
                      ) : (
                        <p className="text-sm text-slate-400">No items found</p>
                      )}
                    </div>
                  </div>

                  {/* Order Summary */}
                  <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
                    <h4 className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-3 uppercase tracking-wider">
                      Payment Summary
                    </h4>
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-600 dark:text-slate-400">Subtotal:</span>
                        <span className="font-semibold">KES {Number(orderDetails.subtotal || 0).toLocaleString()}</span>
                      </div>
                      {orderDetails.deliveryFee > 0 && (
                        <div className="flex justify-between text-sm">
                          <span className="text-slate-600 dark:text-slate-400">Delivery Fee:</span>
                          <span className="font-semibold">KES {Number(orderDetails.deliveryFee || 0).toLocaleString()}</span>
                        </div>
                      )}
                      {orderDetails.voucherAmount > 0 && (
                        <div className="flex justify-between text-sm text-emerald-600 font-semibold">
                          <span>Voucher Credit:</span>
                          <span>-KES {Number(orderDetails.voucherAmount || 0).toLocaleString()}</span>
                        </div>
                      )}
                      <div className="flex justify-between font-bold text-lg border-t border-slate-200 dark:border-slate-800 pt-2">
                        <span>Total Paid:</span>
                        <span className="text-emerald-600">KES {Number(orderDetails.total || 0).toLocaleString()}</span>
                      </div>
                    </div>
                  </div>

                  {/* Delivery Info */}
                  {orderDetails.deliveryAddress && (
                    <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
                      <h4 className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-2 uppercase tracking-wider">
                        Delivery Information
                      </h4>
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        {orderDetails.deliveryAddress}
                      </p>
                      {orderDetails.status && (
                        <p className="text-xs text-slate-500 mt-2">
                          Status: <span className="font-semibold capitalize">{orderDetails.status.replace(/_/g, ' ')}</span>
                        </p>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center py-12">
                  <AlertCircle className="w-12 h-12 text-slate-400 mx-auto mb-3" />
                  <p className="text-sm text-slate-500">Failed to load order details</p>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 flex justify-end gap-3">
              {orderDetails && (
                <Link
                  to={`/customer/orders/${orderDetails.id}`}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-sm transition-colors"
                  onClick={() => setSelectedOrderId(null)}
                >
                  View Full Order
                </Link>
              )}
              <button
                onClick={() => setSelectedOrderId(null)}
                className="px-4 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold rounded-lg text-sm transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CustomerVouchers;

