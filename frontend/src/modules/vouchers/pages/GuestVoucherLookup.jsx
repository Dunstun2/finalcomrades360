import React, { useState } from 'react';
import { 
  Search, ArrowRight, CheckCircle2, ChevronRight,
  AlertCircle, Gift, Copy, Check, History
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../../contexts/AuthContext';
import { useCart } from '../../../contexts/CartContext';
import { useToast } from '../../../shared/components/use-toast';
import voucherApi from '../services/voucherApi';
import VoucherOrderDetailsCard from '../components/VoucherOrderDetailsCard';

const GuestVoucherLookup = () => {
  const { user } = useAuth();
  const { cart } = useCart();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [code, setCode] = useState('');
  const [phone, setPhone] = useState(user?.phone || '');
  const [loading, setLoading] = useState(false);
  const [voucher, setVoucher] = useState(null);
  const [matchingVouchers, setMatchingVouchers] = useState([]);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [claimSuccess, setClaimSuccess] = useState('');

  const handleLookup = async (e) => {
    e.preventDefault();
    setError('');
    setClaimSuccess('');
    setVoucher(null);
    setMatchingVouchers([]);

    const trimmedCode = code.trim().toUpperCase();
    const trimmedPhone = phone.trim();

    if (!trimmedCode && !trimmedPhone) {
      setError('Please enter either your voucher code or your phone number.');
      return;
    }

    setLoading(true);
    try {
      const payload = {};
      if (trimmedCode) payload.code = trimmedCode;
      if (trimmedPhone) payload.phone = trimmedPhone;

      const res = await voucherApi.lookupVoucher(payload);

      if (res.data?.success && res.data?.data) {
        const list = Array.isArray(res.data.vouchers) && res.data.vouchers.length > 0
          ? res.data.vouchers
          : [res.data.data];
        setMatchingVouchers(list);
        setVoucher(list[0]);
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
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Enter <span className="font-semibold text-slate-700 dark:text-slate-200">either</span> your voucher code <span className="font-semibold text-slate-700 dark:text-slate-200">or</span> your phone number — you don&apos;t need both.
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Voucher Code <span className="font-normal text-slate-400">(optional if phone entered)</span>
              </label>
              <input
                type="text"
                placeholder="e.g. COM-7K9A-4M2P"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm uppercase font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>

            <div className="flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">OR</span>
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Phone Number (Buyer or Recipient) <span className="font-normal text-slate-400">(optional if code entered)</span>
              </label>
              <input
                type="tel"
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

        {/* Multiple matches selector (when searching by phone) */}
        {matchingVouchers.length > 1 && (
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2.5">
            <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Found {matchingVouchers.length} vouchers matching this phone number:
            </p>
            <div className="flex flex-wrap gap-2">
              {matchingVouchers.map(v => {
                const isPending = v.paymentStatus !== 'completed' && v.paymentVerificationStatus === 'pending';
                const isSelected = voucher?.code === v.code;
                return (
                  <button
                    key={v.code}
                    type="button"
                    onClick={() => { setVoucher(v); setClaimSuccess(''); }}
                    className={`px-3 py-2 rounded-xl text-xs font-mono font-bold border transition-all flex items-center gap-2 ${
                      isSelected
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                    }`}
                  >
                    <span>{v.code}</span>
                    <span className={`text-[10px] font-sans px-1.5 py-0.5 rounded ${
                      isPending
                        ? (isSelected ? 'bg-amber-300 text-slate-900' : 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300')
                        : (isSelected ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300')
                    }`}>
                      {isPending ? 'Pending' : `KES ${Number(v.currentBalance).toLocaleString()}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Voucher Result Display */}
        {voucher && (() => {
          const isPendingVerification = voucher.paymentStatus !== 'completed' && voucher.paymentVerificationStatus === 'pending';
          return (
          <div className="space-y-6 animate-fadeIn">
            
            {/* Voucher Card */}
            <div className="p-6 rounded-3xl bg-gradient-to-br from-emerald-600 via-teal-700 to-slate-900 text-white shadow-xl relative overflow-hidden">
              <div className="absolute top-0 right-0 p-8 -mr-6 -mt-6 bg-white/10 rounded-full blur-xl pointer-events-none"></div>

              <div className="flex justify-between items-start mb-4">
                <div>
                  <span className="text-[10px] tracking-widest uppercase opacity-75">
                    {isPendingVerification ? 'Pending Payment Verification' : 'Verified Voucher'}
                  </span>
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
                    isPendingVerification ? 'bg-amber-400 text-slate-900' :
                    voucher.status === 'active' ? 'bg-emerald-400 text-slate-900' :
                    voucher.status === 'partially_redeemed' ? 'bg-amber-400 text-slate-900' :
                    'bg-slate-300 text-slate-900'
                  }`}>
                    {isPendingVerification ? 'PENDING VERIFICATION' : voucher.status.replace('_', ' ').toUpperCase()}
                  </span>
                </div>
              </div>

              {isPendingVerification && (
                <div className="mb-4 p-3 rounded-xl bg-amber-400/20 border border-amber-300/40 text-amber-100 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-amber-300" />
                  <span>
                    Your payment screenshot has been submitted and is awaiting admin verification. Your voucher will be activated within 24 hours and you&apos;ll be notified once ready.
                  </span>
                </div>
              )}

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

              <div className="flex flex-wrap justify-between items-center gap-3 text-xs pt-3 border-t border-white/10">
                <span className="opacity-80">
                  Expires: {new Date(voucher.expiresAt).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' })}
                </span>
                {(() => {
                  const isExpired = voucher.expiresAt && new Date(voucher.expiresAt) < new Date();
                  const isRedeemable =
                    !isPendingVerification &&
                    Number(voucher.currentBalance) > 0 &&
                    !isExpired &&
                    !['fully_redeemed', 'expired', 'revoked'].includes(voucher.status);

                  if (!isRedeemable) {
                    return (
                      <span className={`px-3 py-1.5 rounded-xl font-semibold ${isPendingVerification ? 'bg-amber-400/20 text-amber-200' : 'bg-white/10 text-slate-300'}`}>
                        {isPendingVerification
                          ? 'Awaiting Activation'
                          : isExpired || voucher.status === 'expired'
                            ? 'Expired'
                            : voucher.status === 'revoked'
                              ? 'Revoked'
                              : 'Fully Redeemed'}
                      </span>
                    );
                  }

                  const handleRedeemAtCheckout = () => {
                    sessionStorage.setItem('autoApplyVoucher', 'true');
                    sessionStorage.setItem('pendingVoucherCode', voucher.code);
                    sessionStorage.setItem('preferredPaymentMethod', 'voucher');
                    sessionStorage.setItem('voucherInfo', JSON.stringify({
                      code: voucher.code,
                      balance: voucher.currentBalance,
                      status: voucher.status,
                      applicableScope: voucher.applicableScope
                    }));

                    const cartItems = Array.isArray(cart?.items) ? cart.items : [];
                    const scope = voucher.applicableScope || 'all';
                    const hasFastFood = cartItems.some(item => item.itemType === 'fastfood');
                    const hasOther = cartItems.some(item => item.itemType !== 'fastfood');

                    if (scope === 'fastfood') {
                      if (hasFastFood) {
                        navigate('/checkout?scope=fastfood');
                      } else {
                        toast({
                          title: `Voucher ${voucher.code} saved for checkout`,
                          description: 'Add fast food items to your cart and the voucher will auto-apply at checkout.'
                        });
                        navigate('/fastfood');
                      }
                      return;
                    }

                    if (scope === 'products') {
                      if (hasOther) {
                        navigate('/checkout?scope=products');
                      } else {
                        toast({
                          title: `Voucher ${voucher.code} saved for checkout`,
                          description: 'Add products to your cart and the voucher will auto-apply at checkout.'
                        });
                        navigate('/products');
                      }
                      return;
                    }

                    if (cartItems.length > 0) {
                      navigate(`/checkout?scope=${hasOther ? 'products' : 'fastfood'}`);
                    } else {
                      toast({
                        title: `Voucher ${voucher.code} saved for checkout`,
                        description: 'Add items to your cart and the voucher will auto-apply at checkout.'
                      });
                      navigate('/');
                    }
                  };

                  return (
                    <button
                      type="button"
                      onClick={handleRedeemAtCheckout}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-900 font-extrabold shadow-sm transition-colors inline-flex items-center gap-1.5"
                    >
                      <span>Redeem at Checkout</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  );
                })()}
              </div>
            </div>

            {/* Claim to user account banner if logged in */}
            {user && !isPendingVerification && (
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
                  {voucher.redemptions.map((r, i) => {
                    const hasOrder = Boolean(r.order || r.orderNumber || r.orderId);
                    const rowKey = r.id || i;

                    return (
                      <div key={rowKey} className="py-4 space-y-3 text-xs">
                        <div className="flex items-start justify-between gap-4">
                          <div className="space-y-0.5">
                            <span className={`font-semibold capitalize ${
                              r.type === 'purchase' ? 'text-emerald-600' :
                              r.type === 'refund_restoration' ? 'text-blue-600' : 'text-slate-900 dark:text-white'
                            }`}>
                              {r.type.replace(/_/g, ' ')}
                            </span>
                            <p className="text-[11px] text-slate-400">
                              {new Date(r.createdAt).toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' })}
                            </p>
                            {r.notes && !hasOrder && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">{r.notes}</p>
                            )}
                          </div>
                          <div className="text-right shrink-0">
                            <span className={`font-bold ${
                              r.type === 'redemption' ? 'text-rose-600' : 'text-emerald-600'
                            }`}>
                              {r.type === 'redemption' ? '-' : '+'}KES {Number(r.amount).toLocaleString()}
                            </span>
                            <p className="text-[11px] text-slate-400">Balance: KES {Number(r.newBalance).toLocaleString()}</p>
                          </div>
                        </div>

                        {hasOrder && (
                          <VoucherOrderDetailsCard
                            order={r.order}
                            fallbackOrderNumber={r.orderNumber}
                            fallbackOrderId={r.orderId}
                            user={user}
                            defaultExpanded={true}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {Array.isArray(voucher.associatedOrders) && voucher.associatedOrders.some(
                ord => !(voucher.redemptions || []).some(r => r.orderId === ord.id || r.orderNumber === ord.orderNumber)
              ) && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Additional Associated Orders
                  </p>
                  {voucher.associatedOrders
                    .filter(ord => !(voucher.redemptions || []).some(r => r.orderId === ord.id || r.orderNumber === ord.orderNumber))
                    .map(ord => (
                      <VoucherOrderDetailsCard
                        key={ord.id}
                        order={ord}
                        user={user}
                        defaultExpanded={true}
                      />
                    ))}
                </div>
              )}
            </div>

          </div>
          );
        })()}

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

