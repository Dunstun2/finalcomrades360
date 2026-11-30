import React, { useState } from 'react';
import { 
  Search, ShieldCheck, Tag, Clock, ArrowRight, CheckCircle2, ChevronRight,
  AlertCircle, Gift, Sparkles, Copy, Check, History, ExternalLink 
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../contexts/AuthContext';
import voucherApi from '../services/voucherApi';

const GuestVoucherLookup = () => {
  const { user } = useAuth();
  const [code, setCode] = useState('');
  const [phone, setPhone] = useState(user?.phone || '');
  const [loading, setLoading] = useState(false);
  const [voucher, setVoucher] = useState(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [claimSuccess, setClaimSuccess] = useState('');

  const handleLookup = async (e) => {
    e.preventDefault();
    setError('');
    setClaimSuccess('');
    setVoucher(null);

    if (!code.trim() || !phone.trim()) {
      setError('Please enter both your voucher code and phone number.');
      return;
    }

    setLoading(true);
    try {
      const res = await voucherApi.lookupVoucher({
        code: code.trim().toUpperCase(),
        phone: phone.trim()
      });

      if (res.data?.success && res.data?.data) {
        setVoucher(res.data.data);
      } else {
        setError(res.data?.message || 'Voucher not found.');
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to find voucher. Please verify your details.');
    } finally {
      setLoading(false);
    }
  };

  const handleClaim = async () => {
    if (!user || !voucher?.code) return;
    setClaiming(true);
    try {
      const res = await voucherApi.claimGuestVoucher(voucher.code);
      if (res.data?.success) {
        setClaimSuccess('Voucher successfully linked to your account! You can now access it anytime under My Vouchers.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to claim voucher to account.');
    } finally {
      setClaiming(false);
    }
  };

  const copyCode = () => {
    if (voucher?.code) {
      navigator.clipboard.writeText(voucher.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto space-y-8">

        {/* Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
            <Search className="w-3.5 h-3.5" />
            <span>Guest & Customer Portal</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            Voucher Balance & History Lookup
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Check your current spending balance, expiration date, and redemption records.
          </p>
        </div>

        {/* Lookup Form */}
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <form onSubmit={handleLookup} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Voucher Code *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. COM-7K9A-4M2P"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm uppercase font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Phone Number (Buyer or Recipient) *
              </label>
              <input
                type="tel"
                required
                placeholder="0712345678"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm shadow-md transition-all flex items-center justify-center gap-2"
            >
              <Search className="w-4 h-4" />
              <span>{loading ? 'Searching...' : 'Check Balance'}</span>
            </button>
          </form>
        </div>

        {/* Voucher Result Display */}
        {voucher && (
          <div className="space-y-6 animate-fadeIn">
            
            {/* Voucher Card */}
            <div className="p-6 rounded-3xl bg-gradient-to-br from-emerald-600 via-teal-700 to-slate-900 text-white shadow-xl relative overflow-hidden">
              <div className="absolute top-0 right-0 p-8 -mr-6 -mt-6 bg-white/10 rounded-full blur-xl pointer-events-none"></div>

              <div className="flex justify-between items-start mb-4">
                <div>
                  <span className="text-[10px] tracking-widest uppercase opacity-75">Verified Voucher</span>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="font-mono text-xl font-extrabold text-emerald-300">{voucher.code}</span>
                    <button
                      onClick={copyCode}
                      className="p-1 rounded bg-white/15 hover:bg-white/25 transition-colors"
                      title="Copy code"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1">
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-white/20 uppercase">
                    {voucher.applicableScope?.toUpperCase() || 'ALL STORE'}
                  </span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    voucher.status === 'active' ? 'bg-emerald-400 text-slate-900' :
                    voucher.status === 'partially_redeemed' ? 'bg-amber-400 text-slate-900' :
                    'bg-slate-300 text-slate-900'
                  }`}>
                    {voucher.status.replace('_', ' ').toUpperCase()}
                  </span>
                </div>
              </div>

              {/* Balances */}
              <div className="grid grid-cols-2 gap-4 my-4 p-4 rounded-2xl bg-black/30 backdrop-blur-md border border-white/10">
                <div>
                  <span className="text-[11px] opacity-75 block">Remaining Balance</span>
                  <span className="text-2xl font-black text-emerald-300">
                    KES {Number(voucher.currentBalance).toLocaleString()}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[11px] opacity-75 block">Initial Value</span>
                  <span className="text-xl font-bold opacity-90">
                    KES {Number(voucher.initialValue).toLocaleString()}
                  </span>
                </div>
              </div>

              {/* Gift message if present */}
              {voucher.isGift && (
                <div className="p-3 rounded-xl bg-white/10 backdrop-blur-sm text-xs mb-3 border border-white/10">
                  <p className="font-semibold text-emerald-200 flex items-center gap-1.5">
                    <Gift className="w-3.5 h-3.5" /> Gift for {voucher.recipientName || 'You'}
                  </p>
                  {voucher.giftMessage && (
                    <p className="text-slate-200 italic mt-0.5">"{voucher.giftMessage}"</p>
                  )}
                </div>
              )}

              <div className="flex justify-between items-center text-xs pt-2 border-t border-white/10 opacity-80">
                <span>Expires: {new Date(voucher.expiresAt).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                <Link
                  to={voucher.applicableScope === 'fastfood' ? '/fastfood' : '/marketplace'}
                  className="font-bold underline hover:text-emerald-200 flex items-center gap-1"
                >
                  <span>Redeem at Checkout</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            </div>

            {/* Claim to user account banner if logged in */}
            {user && (
              <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-500/20 flex items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-emerald-900 dark:text-emerald-100">
                    Save to Your Comrades360 Account
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Link this voucher to your logged-in profile to view and auto-apply it anytime at checkout.
                  </p>
                </div>
                <button
                  onClick={handleClaim}
                  disabled={claiming}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs whitespace-nowrap shadow-sm"
                >
                  {claiming ? 'Linking...' : 'Claim to Account'}
                </button>
              </div>
            )}

            {claimSuccess && (
              <div className="p-3 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                <span>{claimSuccess}</span>
              </div>
            )}

            {/* Redemption History Ledger */}
            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <History className="w-4 h-4 text-emerald-600" />
                <span>Transaction & Redemption History</span>
              </h3>

              {!voucher.redemptions || voucher.redemptions.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">No transactions recorded yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {voucher.redemptions.map((r, i) => (
                    <div key={i} className="py-3 flex items-center justify-between text-xs">
                      <div className="space-y-0.5">
                        <span className={`font-semibold capitalize ${
                          r.type === 'purchase' ? 'text-emerald-600' :
                          r.type === 'refund_restoration' ? 'text-blue-600' : 'text-slate-900 dark:text-white'
                        }`}>
                          {r.type.replace('_', ' ')}
                        </span>
                        <p className="text-[11px] text-slate-400">
                          {new Date(r.createdAt).toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' })}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className={`font-bold ${
                          r.type === 'redemption' ? 'text-rose-600' : 'text-emerald-600'
                        }`}>
                          {r.type === 'redemption' ? '-' : '+'}KES {Number(r.amount).toLocaleString()}
                        </span>
                        <p className="text-[11px] text-slate-400">Balance: KES {Number(r.newBalance).toLocaleString()}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>
        )}

        {/* Back Link */}
        <div className="text-center">
          <Link
            to="/vouchers"
            className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1"
          >
            <span>Browse available voucher packages</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>

      </div>
    </div>
  );
};

export default GuestVoucherLookup;

