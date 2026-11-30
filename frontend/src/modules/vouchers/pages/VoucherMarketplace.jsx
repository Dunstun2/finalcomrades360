import React, { useState, useEffect } from 'react';
import {
  Sparkles, Gift, Check, ArrowRight, ShieldCheck, Zap,
  HelpCircle, Search, Filter, Tag, Clock, ChevronRight, ShoppingBag
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../contexts/AuthContext';
import voucherApi from '../services/voucherApi';
import VoucherPurchaseModal from '../components/VoucherPurchaseModal';

const themeStyles = {
  emerald: {
    bg: 'from-emerald-600 via-teal-600 to-emerald-800',
    chip: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200',
    btn: 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-500/25',
    border: 'border-emerald-500/20'
  },
  purple: {
    bg: 'from-purple-600 via-indigo-600 to-purple-800',
    chip: 'bg-purple-100 text-purple-800 dark:bg-purple-900/60 dark:text-purple-200',
    btn: 'bg-purple-600 hover:bg-purple-700 text-white shadow-purple-500/25',
    border: 'border-purple-500/20'
  },
  blue: {
    bg: 'from-blue-600 via-cyan-600 to-blue-800',
    chip: 'bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-200',
    btn: 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-500/25',
    border: 'border-blue-500/20'
  },
  amber: {
    bg: 'from-amber-500 via-orange-600 to-amber-700',
    chip: 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200',
    btn: 'bg-amber-600 hover:bg-amber-700 text-white shadow-amber-500/25',
    border: 'border-amber-500/20'
  },
  rose: {
    bg: 'from-rose-600 via-pink-600 to-rose-800',
    chip: 'bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-200',
    btn: 'bg-rose-600 hover:bg-rose-700 text-white shadow-rose-500/25',
    border: 'border-rose-500/20'
  }
};

const VoucherMarketplace = () => {
  const { user } = useAuth();
  const [packages, setPackages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeScope, setActiveScope] = useState('all');

  // Purchase modal state
  const [selectedPackage, setSelectedPackage] = useState(null);
  const [isPurchaseOpen, setIsPurchaseOpen] = useState(false);
  const [purchaseIsGift, setPurchaseIsGift] = useState(false);

  useEffect(() => {
    fetchPackages(activeScope);
  }, [activeScope]);

  const fetchPackages = async (scope) => {
    setLoading(true);
    setError(null);
    try {
      const res = await voucherApi.getActivePackages(scope);
      if (res.data?.success) {
        setPackages(res.data.data || []);
      } else {
        setError('Failed to load voucher packages.');
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Error connecting to server.');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenPurchase = (pkg, giftMode = false) => {
    setSelectedPackage(pkg);
    setPurchaseIsGift(giftMode);
    setIsPurchaseOpen(true);
  };

  const scopes = [
    { id: 'all', label: 'All Packages' },
    { id: 'fastfood', label: '🍔 Fast Food Only' },
    { id: 'products', label: '🛍️ Products & Goods' },
    { id: 'services', label: '💼 Campus Services' }
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-10">

        {/* Hero Section */}
        <div className="relative rounded-3xl bg-gradient-to-r from-emerald-600 via-teal-700 to-slate-900 text-white p-8 sm:p-12 shadow-2xl overflow-hidden">
          <div className="absolute top-0 right-0 w-96 h-96 bg-emerald-400/20 rounded-full blur-3xl pointer-events-none"></div>

          <div className="relative z-10 max-w-2xl space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/15 backdrop-blur-md text-emerald-200 text-xs font-semibold">
              <Sparkles className="w-4 h-4 text-emerald-300" />
              <span>Prepaid Stored-Value Credit • Guaranteed Bonus</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
              Pay Less. Spend More. Save Every Order.
            </h1>

            <p className="text-slate-200 text-sm sm:text-base leading-relaxed">
              Buy Comrades360 vouchers in advance and get immediate bonus spending credit.
              Use your code at checkout for food, shopping, or services — remaining balance automatically rolls over!
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {user ? (
                <Link
                  to="/customer/vouchers"
                  className="px-5 py-2.5 rounded-xl bg-white text-emerald-900 font-bold text-xs sm:text-sm hover:bg-emerald-50 transition-all shadow-md flex items-center gap-1.5"
                >
                  <Tag className="w-4 h-4 text-emerald-600" />
                  <span>My Active Vouchers</span>
                </Link>
              ) : null}

              <Link
                to="/vouchers/lookup"
                className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs sm:text-sm backdrop-blur-sm border border-white/20 transition-all flex items-center gap-1.5"
              >
                <Search className="w-4 h-4 text-emerald-300" />
                <span>Guest Voucher Lookup</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Scope Filter Tabs */}
        <div className="flex items-center justify-between flex-wrap gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-2 overflow-x-auto py-1 scrollbar-none">
            {scopes.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveScope(tab.id)}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${activeScope === tab.id
                    ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/25'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800'
                  }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <span className="text-xs text-slate-500 dark:text-slate-400">
            {packages.length} {packages.length === 1 ? 'package' : 'packages'} available
          </span>
        </div>

        {/* Packages Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-72 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse"></div>
            ))}
          </div>
        ) : error ? (
          <div className="p-8 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <p className="text-rose-600 dark:text-rose-400 font-medium text-sm">{error}</p>
            <button
              onClick={() => fetchPackages(activeScope)}
              className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
            >
              Retry
            </button>
          </div>
        ) : packages.length === 0 ? (
          <div className="p-12 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
            <Tag className="w-10 h-10 text-slate-400 mx-auto" />
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">No Packages in this Category</h3>
            <p className="text-xs text-slate-500">Check back soon or choose another category above.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {packages.map(pkg => {
              const theme = themeStyles[pkg.cardTheme] || themeStyles.emerald;
              const bonusAmt = Number((pkg.spendingValue - pkg.purchasePrice).toFixed(2));

              return (
                <div
                  key={pkg.id}
                  className="group rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-xl hover:border-emerald-500/30 transition-all duration-300 flex flex-col overflow-hidden"
                >
                  {/* Card Header Gradient */}
                  <div className={`p-6 bg-gradient-to-br ${theme.bg} text-white relative overflow-hidden`}>
                    <div className="absolute top-0 right-0 p-8 -mr-6 -mt-6 bg-white/10 rounded-full blur-xl pointer-events-none"></div>

                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-white/20 backdrop-blur-md uppercase tracking-wide">
                        {pkg.applicableScope?.toUpperCase() || 'ALL STORE'}
                      </span>
                      {pkg.badgeText && (
                        <span className="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-amber-400 text-slate-900 shadow-sm">
                          {pkg.badgeText}
                        </span>
                      )}
                    </div>

                    <h3 className="text-xl font-black tracking-tight">{pkg.name}</h3>
                    {pkg.description && (
                      <p className="text-xs text-white/80 line-clamp-2 mt-1">{pkg.description}</p>
                    )}

                    {/* Price Comparison */}
                    <div className="mt-5 pt-4 border-t border-white/20 flex items-end justify-between">
                      <div>
                        <span className="text-[11px] uppercase tracking-wider text-white/75 block">You Pay</span>
                        <span className="text-2xl font-black">KES {Number(pkg.purchasePrice).toLocaleString()}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[11px] uppercase tracking-wider text-emerald-200 block">Spending Credit</span>
                        <span className="text-2xl font-black text-emerald-300">
                          KES {Number(pkg.spendingValue).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Card Body & Features */}
                  <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                    <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                        <span><strong>+KES {bonusAmt.toLocaleString()}</strong> instant bonus credit</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                        <span>Valid for {pkg.validityDays || 90} days from purchase</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <Zap className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                        <span>Partial redemptions allowed; balance rolls over</span>
                      </li>
                      {pkg.minOrderValue > 0 && (
                        <li className="flex items-center gap-2 text-slate-500">
                          <Tag className="w-4 h-4 text-slate-400 flex-shrink-0" />
                          <span>Min order: KES {Number(pkg.minOrderValue).toLocaleString()}</span>
                        </li>
                      )}
                    </ul>

                    {/* Action Buttons */}
                    <div className="space-y-2 pt-2">
                      <button
                        onClick={() => handleOpenPurchase(pkg, false)}
                        disabled={pkg.isSoldOut}
                        className={`w-full py-3 px-4 rounded-xl font-bold text-xs sm:text-sm transition-all flex items-center justify-center gap-2 shadow-md ${pkg.isSoldOut
                            ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                            : theme.btn
                          }`}
                      >
                        <span>{pkg.isSoldOut ? 'Sold Out' : 'Buy for Myself'}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>

                      {!pkg.isSoldOut && (
                        <button
                          onClick={() => handleOpenPurchase(pkg, true)}
                          className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Gift className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Gift to a Friend</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* How It Works Section */}
        <div className="p-8 sm:p-12 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-8 shadow-sm">
          <div className="text-center max-w-xl mx-auto space-y-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              How the Voucher System Works
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Four simple steps from purchase to savings on every campus order.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            {[
              {
                step: '01',
                title: 'Select a Package',
                desc: 'Pick your preferred voucher tier (e.g. KES 1,000 for KES 1,100 credit).'
              },
              {
                step: '02',
                title: 'M-Pesa or Wallet',
                desc: 'Pay easily via M-Pesa Buy Goods or your internal wallet balance.'
              },
              {
                step: '03',
                title: 'Get Unique Code',
                desc: 'Receive your unique code instantly on screen, plus automated WhatsApp and SMS confirmation.'
              },
              {
                step: '04',
                title: 'Spend at Checkout',
                desc: 'Enter code at checkout. Unspent credit stays in your voucher for future orders!'
              }
            ].map(item => (
              <div key={item.step} className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/50 space-y-2 border border-slate-100 dark:border-slate-800">
                <span className="font-mono text-xl font-black text-emerald-600 dark:text-emerald-400">{item.step}</span>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">{item.title}</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* FAQs */}
        <div className="max-w-3xl mx-auto space-y-4">
          <h3 className="text-lg font-bold text-center text-slate-900 dark:text-white mb-6">Frequently Asked Questions</h3>

          {[
            {
              q: 'Can I use a single voucher across multiple orders?',
              a: 'Yes! Vouchers are stored-value balances. If your voucher has KES 1,100 and you spend KES 450, your remaining KES 650 balance is preserved for your next purchase.'
            },
            {
              q: 'Can guest customers purchase and use vouchers without an account?',
              a: 'Absolutely. Both registered comrades and guests can purchase vouchers with M-Pesa and redeem them at checkout. Guests can check balance and history anytime using their code and phone number on the Guest Lookup portal.'
            },
            {
              q: 'How does gifting work?',
              a: 'When you select "Gift to Friend", you provide your friend\'s phone number and a personal message. As soon as payment completes, they receive a WhatsApp and SMS notification with their code ready to spend!'
            },
            {
              q: 'What happens if an order paid with a voucher is cancelled?',
              a: 'Your voucher balance is automatically refunded back to the voucher code in real-time, with an audit restoration entry in your redemption ledger.'
            }
          ].map((faq, idx) => (
            <div key={idx} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
              <h5 className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                <span>{faq.q}</span>
              </h5>
              <p className="text-xs text-slate-500 dark:text-slate-400 pl-6 leading-relaxed">{faq.a}</p>
            </div>
          ))}
        </div>

      </div>

      {/* Purchase Modal */}
      {selectedPackage && (
        <VoucherPurchaseModal
          pkg={selectedPackage}
          isOpen={isPurchaseOpen}
          initialIsGift={purchaseIsGift}
          onClose={() => {
            setIsPurchaseOpen(false);
            setSelectedPackage(null);
          }}
        />
      )}
    </div>
  );
};

export default VoucherMarketplace;

