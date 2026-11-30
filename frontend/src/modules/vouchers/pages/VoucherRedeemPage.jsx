import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Copy, CheckCircle2, Gift, ShoppingCart, ArrowRight, AlertCircle } from 'lucide-react';

export default function VoucherRedeemPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const voucherCode = searchParams.get('code');
  const [copied, setCopied] = useState(false);
  const [voucherInfo, setVoucherInfo] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    // If code is in URL, auto-apply it and validate
    if (voucherCode) {
      // Store in session for checkout page
      sessionStorage.setItem('pendingVoucherCode', voucherCode);
      sessionStorage.setItem('autoApplyVoucher', 'true');

      // Validate voucher to get balance info
      validateVoucher();
    }
  }, [voucherCode]);

  const validateVoucher = async () => {
    setLoading(true);
    setError(null);
    try {
      const API_URL = import.meta.env.VITE_API_URL || '/api';
      const response = await fetch(`${API_URL}/vouchers/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: voucherCode,
          orderTotal: 0, // We don't know order total yet
          orderScope: 'all'
        })
      });

      const data = await response.json();

      if (data.success) {
        setVoucherInfo(data.data);
        // Store voucher info for checkout page
        sessionStorage.setItem('voucherInfo', JSON.stringify(data.data));
      } else {
        setError(data.message || 'Voucher validation failed');
      }
    } catch (err) {
      console.error('Voucher validation error:', err);
      // Don't show error - user can still proceed
    } finally {
      setLoading(false);
    }
  };

  const handleCopyCode = () => {
    if (voucherCode) {
      navigator.clipboard.writeText(voucherCode).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 3000);
      });
    }
  };

  const handleGoToShop = () => {
    // Set flag to auto-apply voucher at checkout
    sessionStorage.setItem('autoApplyVoucher', 'true');
    sessionStorage.setItem('pendingVoucherCode', voucherCode);
    sessionStorage.setItem('preferredPaymentMethod', 'voucher');
    // Navigate to homepage
    navigate('/');
  };

  const handleGoToCheckout = () => {
    // Set flag to auto-apply voucher and validate payment
    sessionStorage.setItem('autoApplyVoucher', 'true');
    sessionStorage.setItem('pendingVoucherCode', voucherCode);
    sessionStorage.setItem('preferredPaymentMethod', 'voucher');
    navigate('/checkout');
  };

  if (!voucherCode) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-blue-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-2xl p-8 text-center">
          <div className="w-20 h-20 bg-rose-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <Gift className="w-10 h-10 text-rose-600" />
          </div>
          <h1 className="text-2xl font-black text-slate-900 mb-3">Invalid Voucher Link</h1>
          <p className="text-slate-600 mb-6">
            This voucher redemption link is missing a code. Please check your WhatsApp message again.
          </p>
          <button
            onClick={() => navigate('/vouchers/lookup')}
            className="w-full px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition-colors"
          >
            Lookup My Voucher
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-blue-50 flex items-center justify-center p-4">
      <div className="max-w-2xl w-full">

        {/* Success Card */}
        <div className="bg-white rounded-3xl shadow-2xl overflow-hidden">

          {/* Header */}
          <div className="bg-gradient-to-r from-emerald-500 to-emerald-600 p-8 text-center">
            <div className="w-24 h-24 bg-white/20 backdrop-blur-sm rounded-full flex items-center justify-center mx-auto mb-4">
              <Gift className="w-12 h-12 text-white" />
            </div>
            <h1 className="text-3xl font-black text-white mb-2">Your Voucher is Ready!</h1>
            <p className="text-emerald-100 text-sm">
              Tap to copy your code, then start shopping
            </p>
          </div>

          {/* Content */}
          <div className="p-8 space-y-6">

            {/* Voucher Code - Copyable */}
            <div className="relative">
              <label className="block text-sm font-bold text-slate-600 mb-2 text-center">
                Your Voucher Code
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={voucherCode}
                  readOnly
                  className="w-full px-6 py-4 text-center text-2xl font-black tracking-wider text-slate-900 bg-slate-50 border-2 border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 font-mono cursor-pointer"
                  onClick={handleCopyCode}
                />
                <button
                  onClick={handleCopyCode}
                  className={`absolute right-3 top-1/2 -translate-y-1/2 p-2.5 rounded-lg transition-all ${copied
                    ? 'bg-emerald-100 text-emerald-600'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                    }`}
                  title="Copy code"
                >
                  {copied ? (
                    <CheckCircle2 className="w-5 h-5" />
                  ) : (
                    <Copy className="w-5 h-5" />
                  )}
                </button>
              </div>
              {copied && (
                <p className="text-center text-sm font-semibold text-emerald-600 mt-2 animate-fadeIn">
                  ✓ Code copied to clipboard!
                </p>
              )}
              <p className="text-center text-xs text-slate-500 mt-2">
                Tap the code or copy button above
              </p>
            </div>

            {/* Voucher Balance Info */}
            {voucherInfo && (
              <div className="bg-gradient-to-br from-emerald-50 to-blue-50 rounded-2xl p-5 border border-emerald-100">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-semibold text-slate-600">Available Balance</span>
                  <span className="text-2xl font-black text-emerald-600">
                    KES {Number(voucherInfo.balance || 0).toLocaleString()}
                  </span>
                </div>
                {voucherInfo.expiresAt && (
                  <p className="text-xs text-slate-500">
                    Valid until {new Date(voucherInfo.expiresAt).toLocaleDateString('en-KE', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric'
                    })}
                  </p>
                )}
              </div>
            )}

            {/* Error Message */}
            {error && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm font-semibold text-amber-900 mb-1">Note</p>
                  <p className="text-xs text-amber-700">{error}</p>
                </div>
              </div>
            )}

            {/* How to Use */}
            <div className="bg-gradient-to-br from-blue-50 to-emerald-50 rounded-2xl p-6">
              <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
                <span className="text-2xl">🛍️</span>
                How to Redeem Your Voucher
              </h2>
              <ol className="space-y-3 text-sm text-slate-700">
                <li className="flex items-start gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center text-xs font-bold">
                    1
                  </span>
                  <span>Browse our marketplace and add items to your cart</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center text-xs font-bold">
                    2
                  </span>
                  <span>Click the buttons below - your voucher will be <strong>automatically applied</strong></span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center text-xs font-bold">
                    3
                  </span>
                  <span>Your voucher balance will be deducted from your order total</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center text-xs font-bold">
                    4
                  </span>
                  <span>If your order exceeds voucher balance, pay the remaining amount</span>
                </li>
              </ol>
            </div>

            {/* Action Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                onClick={handleGoToShop}
                className="flex items-center justify-center gap-2 px-6 py-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-lg shadow-emerald-600/30 transition-all hover:scale-105"
              >
                <ShoppingCart className="w-5 h-5" />
                Start Shopping
              </button>
              <button
                onClick={handleGoToCheckout}
                className="flex items-center justify-center gap-2 px-6 py-4 rounded-xl bg-white hover:bg-slate-50 text-slate-900 font-bold border-2 border-slate-200 transition-all hover:scale-105"
              >
                Go to Checkout
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>

            {/* Important Notes */}
            <div className="bg-blue-50 border border-blue-100 rounded-xl p-4">
              <h3 className="text-sm font-bold text-blue-900 mb-2 flex items-center gap-2">
                <span>💡</span> Important
              </h3>
              <ul className="space-y-1 text-xs text-blue-800">
                <li>• <strong>Auto-apply:</strong> When you click the buttons above, this voucher will be automatically applied at checkout</li>
                <li>• <strong>Partial payment:</strong> If order total exceeds voucher balance, you'll pay only the difference</li>
                <li>• <strong>Multiple uses:</strong> You can use this voucher multiple times until balance runs out</li>
                <li>• <strong>No top-up needed:</strong> Just pay the remaining amount with M-Pesa or other methods</li>
              </ul>
            </div>

            {/* Additional Info */}
            <div className="text-center space-y-2 pt-4 border-t border-slate-100">
              <p className="text-xs text-slate-500">
                📱 Save your WhatsApp message to access this code anytime
              </p>
            </div>

          </div>
        </div>

        {/* Footer Link */}
        <div className="text-center mt-6">
          <button
            onClick={() => navigate('/vouchers/lookup')}
            className="text-sm text-slate-600 hover:text-emerald-600 font-semibold underline"
          >
            Check My Voucher Balance
          </button>
        </div>

      </div>
    </div>
  );
}
