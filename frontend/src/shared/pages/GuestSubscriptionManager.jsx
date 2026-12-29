import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '@/shared/services/api';
import { toast } from 'react-toastify';
import LoadingSpinner from '@/shared/components/LoadingSpinner';

// ── Field helpers ───────────────────────────────────────────────────────────
const occDate = (occ) => occ.date || occ.scheduledDate || '';
const occMealTime = (occ) => occ.schedule?.mealTimeType || occ.mealTimeType || '';
const occTime = (occ) => occ.schedule?.preferredTime || occ.preferredTime || '';

const parseDateOnly = (str) => {
  if (!str) return null;
  const parts = str.split('-');
  if (parts.length === 3) return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return new Date(str);
};

const STATUS_COLOR = {
  Active: 'bg-green-500/20 text-green-300 border-green-500/40',
  Pending: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40',
  Cancelled: 'bg-red-500/20 text-red-300 border-red-500/40',
  Grace: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
  'Past Due': 'bg-red-500/20 text-red-300 border-red-500/40',
  Expired: 'bg-gray-500/20 text-gray-300 border-gray-500/40',
  Paused: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
};

const MEAL_ORDER = { breakfast: 0, lunch: 1, dinner: 2 };

// ── File upload helper ──────────────────────────────────────────────────────
function UploadProofButton({ onUploaded, disabled }) {
  const ref = useRef();
  const [uploading, setUploading] = useState(false);

  const handleFile = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await api.post('/upload/payment-proof', form, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      onUploaded(res.data?.url || res.data?.path || res.data);
      toast.success('Screenshot uploaded');
    } catch {
      // Try the generic upload endpoint as fallback
      try {
        const form2 = new FormData();
        form2.append('image', file);
        const res2 = await api.post('/upload', form2, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        onUploaded(res2.data?.url || res2.data?.path || res2.data);
        toast.success('Screenshot uploaded');
      } catch {
        toast.error('Upload failed — try a different image format (JPG, PNG)');
      }
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  return (
    <>
      <input ref={ref} type="file" accept="image/*,.pdf" className="hidden" onChange={handleFile} />
      <button
        type="button"
        disabled={disabled || uploading}
        onClick={() => ref.current?.click()}
        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-50 flex items-center gap-2"
      >
        {uploading ? <LoadingSpinner size="sm" /> : '📷'}
        {uploading ? 'Uploading…' : 'Upload Screenshot'}
      </button>
    </>
  );
}

// ── Main Component ──────────────────────────────────────────────────────────
export default function GuestSubscriptionManager() {
  const { token } = useParams();
  const navigate = useNavigate();

  const [sub, setSub] = useState(null);
  const [occurrences, setOccurrences] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');

  // Payment proof state
  const [proofUrl, setProofUrl] = useState('');
  const [paymentNote, setPaymentNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('mpesa');
  const [submittingPayment, setSubmittingPayment] = useState(false);

  // Address edit state
  const [editingOcc, setEditingOcc] = useState(null);
  const [newAddress, setNewAddress] = useState('');
  const [savingAddress, setSavingAddress] = useState(false);

  useEffect(() => { fetchAll(); }, [token]);

  const fetchAll = async () => {
    try {
      setLoading(true);
      const subRes = await api.get(`/subscriptions/guest/${token}`);
      setSub(subRes.data);

      // Fetch all data in parallel using the new guest-token endpoints
      const [occRes, invRes, msgRes] = await Promise.allSettled([
        api.get(`/subscriptions/guest/${token}/occurrences`),
        api.get(`/subscriptions/guest/${token}/invoices`),
        api.get(`/subscriptions/guest/${token}/messages`),
      ]);

      setOccurrences(occRes.status === 'fulfilled' ? (occRes.value.data || []) : []);
      setInvoices(invRes.status === 'fulfilled' ? (invRes.value.data || []) : []);
      setMessages(msgRes.status === 'fulfilled' ? (msgRes.value.data || []) : []);
    } catch (err) {
      toast.error('Invalid or expired management link');
    } finally {
      setLoading(false);
    }
  };

  const handleSkip = async (occurrenceId) => {
    if (!window.confirm('Skip this meal? A refund credit will be applied to your account.')) return;
    try {
      await api.post(`/subscriptions/guest/${token}/occurrences/${occurrenceId}/skip`);
      toast.success('Meal skipped');
      fetchAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to skip meal');
    }
  };

  const handleCancel = async () => {
    if (!window.confirm('Cancel your entire subscription? This cannot be undone.')) return;
    try {
      await api.post(`/subscriptions/guest/${token}/cancel`);
      toast.success('Subscription cancelled');
      fetchAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to cancel subscription');
    }
  };

  const handleSubmitPayment = async () => {
    if (!proofUrl) return toast.error('Please upload a payment screenshot first');
    setSubmittingPayment(true);
    try {
      await api.post(`/subscriptions/guest/${token}/resubmit-payment`, {
        paymentProofUrl: proofUrl,
        paymentMethod,
        note: paymentNote || undefined
      });
      toast.success('Payment proof submitted! Our team will verify and activate your subscription shortly.');
      setProofUrl('');
      setPaymentNote('');
      fetchAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to submit payment proof');
    } finally {
      setSubmittingPayment(false);
    }
  };

  const handleSaveAddress = async () => {
    if (!newAddress.trim()) return toast.error('Please enter a delivery address');
    setSavingAddress(true);
    try {
      await api.put(`/subscriptions/guest/${token}/occurrences/${editingOcc}/address`, {
        deliveryAddress: newAddress.trim()
      });
      toast.success('Delivery address updated');
      setEditingOcc(null);
      setNewAddress('');
      fetchAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update address');
    } finally {
      setSavingAddress(false);
    }
  };

  // ── Loading / error states ─────────────────────────────────────────────────
  if (loading) return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 to-blue-950 flex items-center justify-center">
      <LoadingSpinner size="lg" />
    </div>
  );

  if (!sub) return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 to-blue-950 flex items-center justify-center text-white">
      <div className="text-center">
        <h2 className="text-2xl font-bold mb-2">Link Not Found</h2>
        <p className="text-white/60">This management link is invalid or has expired.</p>
        <button onClick={() => navigate('/')} className="mt-4 text-blue-400 underline text-sm">Go to Homepage</button>
      </div>
    </div>
  );

  // ── Derived data ───────────────────────────────────────────────────────────
  const today = new Date().toISOString().split('T')[0];
  const scheduled = occurrences.filter(o => o.status === 'scheduled');
  const upcoming = scheduled.filter(o => occDate(o) >= today);
  const delivered = occurrences.filter(o => o.status === 'delivered');
  const skipped = occurrences.filter(o => o.status === 'skipped');
  const isPending = sub.status === 'Pending';
  const isCancelled = sub.status === 'Cancelled';
  const isActive = sub.status === 'Active' || sub.status === 'Trial';
  const planName = sub.plan?.name || 'Custom Meal Plan';
  const planType = sub.plan?.type || 'meal';
  const price = sub.customPrice || sub.plan?.price || 0;

  // Check if payment was rejected
  const lastOrder = sub.orders?.[0];
  const paymentRejected = lastOrder?.paymentVerificationStatus === 'rejected';
  const paymentPending = lastOrder?.paymentVerificationStatus === 'pending' ||
    (isPending && !lastOrder);

  const TABS = [
    { id: 'overview', label: '📋 Overview' },
    { id: 'schedule', label: '🍽 Meals', badge: upcoming.length },
    { id: 'payment', label: '💳 Payment', badge: paymentRejected ? '!' : null, highlight: paymentRejected },
    { id: 'invoices', label: '🧾 Invoices' },
    { id: 'messages', label: '💬 Messages', badge: messages.filter(m => m.eventType === 'AdminMessage').length || null },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900">
      {/* Header */}
      <div className="bg-black/30 border-b border-white/10">
        <div className="max-w-3xl mx-auto px-4 py-5 flex items-center justify-between gap-4">
          <div>
            <p className="text-blue-300 text-xs uppercase tracking-widest mb-1">Subscription Management</p>
            <h1 className="text-white font-bold text-xl">Hi {sub.guestName}! 👋</h1>
            <p className="text-white/40 text-xs mt-0.5">{planName} · {planType.charAt(0).toUpperCase() + planType.slice(1)} Plan</p>
          </div>
          <span className={`text-xs font-bold px-3 py-1 rounded-full border ${STATUS_COLOR[sub.status] || 'bg-white/10 text-white border-white/20'}`}>
            {sub.status}
          </span>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 py-6 space-y-5">

        {/* Rejected payment banner */}
        {paymentRejected && (
          <div className="bg-red-900/50 border border-red-500/50 rounded-2xl p-4">
            <div className="flex items-start gap-3">
              <span className="text-2xl">⚠️</span>
              <div className="flex-1">
                <p className="text-red-200 font-bold text-sm">Payment Rejected</p>
                <p className="text-red-300/80 text-xs mt-1">
                  {lastOrder?.paymentRejectionReason || 'Your payment could not be verified.'} Please upload a valid M-Pesa screenshot.
                </p>
                <button
                  onClick={() => setActiveTab('payment')}
                  className="mt-2 text-xs text-red-200 underline font-semibold"
                >
                  Upload new screenshot →
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Stat cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: 'Plan', value: planName.length > 16 ? planName.slice(0, 16) + '…' : planName },
            { label: 'Total', value: `KES ${Number(price).toLocaleString()}` },
            { label: 'Upcoming', value: `${upcoming.length} meals` },
            { label: 'Delivered', value: `${delivered.length} meals` },
          ].map(stat => (
            <div key={stat.label} className="bg-white/10 rounded-xl p-4 text-center">
              <p className="text-white/50 text-xs mb-1">{stat.label}</p>
              <p className="text-white font-bold text-sm">{stat.value}</p>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div className="flex gap-1 bg-white/10 rounded-xl p-1 overflow-x-auto">
          {TABS.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all ${activeTab === tab.id ? 'bg-white text-blue-900' : 'text-white/60 hover:text-white'
                } ${tab.highlight ? 'ring-1 ring-red-400' : ''}`}
            >
              {tab.label}
              {tab.badge ? (
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${tab.highlight ? 'bg-red-500 text-white' : 'bg-blue-500 text-white'
                  }`}>
                  {tab.badge}
                </span>
              ) : null}
            </button>
          ))}
        </div>

        {/* ══════════════════════════════════════════
            TAB: OVERVIEW
        ══════════════════════════════════════════ */}
        {activeTab === 'overview' && (
          <div className="space-y-4">
            {/* Subscription details */}
            <div className="bg-white/10 rounded-2xl p-5">
              <h3 className="text-white font-semibold mb-3 text-sm">Subscription Details</h3>
              <dl className="space-y-2 text-sm">
                {[
                  { label: 'Name', value: sub.guestName },
                  { label: 'Phone', value: sub.guestPhone },
                  sub.guestEmail ? { label: 'Email', value: sub.guestEmail } : null,
                  { label: 'Plan', value: planName },
                  { label: 'Type', value: planType.charAt(0).toUpperCase() + planType.slice(1) },
                  { label: 'Status', value: sub.status },
                  { label: 'Started', value: new Date(sub.startDate).toLocaleDateString() },
                  { label: 'Expires', value: new Date(sub.expiryDate).toLocaleDateString() },
                  sub.guestDeliveryAddress ? { label: 'Default Delivery', value: sub.guestDeliveryAddress } : null,
                ].filter(Boolean).map(({ label, value }) => (
                  <div key={label} className="flex justify-between gap-4 py-1 border-b border-white/5">
                    <dt className="text-white/50 shrink-0">{label}</dt>
                    <dd className="text-white text-right">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>

            {/* Weekly schedule template */}
            {sub.schedules?.length > 0 && (
              <div className="bg-white/10 rounded-2xl p-5">
                <h3 className="text-white font-semibold mb-3 text-sm">Weekly Template</h3>
                <div className="space-y-2">
                  {sub.schedules.map(s => (
                    <div key={s.id} className="flex items-center justify-between bg-white/10 rounded-lg px-3 py-2">
                      <span className="text-white capitalize text-sm font-medium">
                        {s.dayOfWeek} — {s.mealTimeType}
                      </span>
                      <span className="text-white/60 text-xs">{s.preferredTime}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Pending — tell them what to do next */}
            {isPending && (
              <div className="bg-yellow-900/40 border border-yellow-500/40 rounded-2xl p-5">
                <h3 className="text-yellow-300 font-semibold mb-2 text-sm">⏳ Awaiting Payment Verification</h3>
                <p className="text-yellow-200/70 text-xs mb-3">
                  Your subscription is waiting for payment confirmation. Please send your M-Pesa payment to our till number and upload the screenshot.
                </p>
                <button
                  onClick={() => setActiveTab('payment')}
                  className="bg-yellow-500 hover:bg-yellow-400 text-black font-bold px-4 py-2 rounded-xl text-xs transition-colors"
                >
                  Upload Payment Proof →
                </button>
              </div>
            )}

            {/* Cancel zone — only for cancellable statuses */}
            {!isCancelled && sub.status !== 'Expired' && (
              <div className="bg-red-900/30 border border-red-500/30 rounded-2xl p-5">
                <h3 className="text-red-300 font-semibold mb-2 text-sm">Cancel Subscription</h3>
                <p className="text-red-300/70 text-xs mb-4">
                  Cancelling will stop all future deliveries. This action cannot be undone.
                </p>
                <button
                  onClick={handleCancel}
                  className="bg-red-600 hover:bg-red-700 text-white font-bold px-5 py-2.5 rounded-xl text-sm transition-colors"
                >
                  Cancel My Subscription
                </button>
              </div>
            )}

            {isCancelled && (
              <div className="bg-gray-800/60 border border-gray-600/40 rounded-2xl p-5 text-center">
                <p className="text-gray-400 text-sm">This subscription has been cancelled.</p>
                {sub.cancellationReason && (
                  <p className="text-gray-500 text-xs mt-1">Reason: {sub.cancellationReason}</p>
                )}
                <button onClick={() => navigate('/meal-plans')} className="mt-3 text-blue-400 underline text-xs">
                  Browse New Plans
                </button>
              </div>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════
            TAB: MEAL SCHEDULE
        ══════════════════════════════════════════ */}
        {activeTab === 'schedule' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <p className="text-white/50 text-sm">{upcoming.length} upcoming delivery{upcoming.length !== 1 ? 'ies' : 'y'}</p>
              {skipped.length > 0 && (
                <span className="text-xs text-white/40">{skipped.length} skipped</span>
              )}
            </div>

            {upcoming.length === 0 ? (
              <div className="text-center text-white/40 py-10">
                {isActive ? 'No upcoming meals — check back tomorrow.' : 'Meals will be scheduled once your payment is verified.'}
              </div>
            ) : (() => {
              const grouped = {};
              upcoming.forEach(occ => {
                const raw = occDate(occ);
                const key = raw || 'Unknown';
                if (!grouped[key]) grouped[key] = [];
                grouped[key].push(occ);
              });
              return Object.keys(grouped).sort().map(dateKey => {
                const meals = grouped[dateKey].sort((a, b) =>
                  (MEAL_ORDER[occMealTime(a)] ?? 99) - (MEAL_ORDER[occMealTime(b)] ?? 99)
                );
                const d = parseDateOnly(dateKey);
                const isToday = d?.toDateString() === new Date().toDateString();
                return (
                  <div key={dateKey} className="space-y-2">
                    <div className="flex items-center gap-2">
                      <h3 className="text-white font-bold text-sm">
                        {d?.toLocaleDateString('en-KE', { weekday: 'long', month: 'long', day: 'numeric' })}
                      </h3>
                      {isToday && (
                        <span className="text-blue-400 text-xs font-semibold bg-blue-400/20 rounded-full px-2 py-0.5">Today</span>
                      )}
                    </div>
                    {meals.map(occ => (
                      <div key={occ.id} className="bg-white/10 rounded-xl p-4 space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-white font-medium capitalize text-sm">
                              {occMealTime(occ) || 'Meal'}{occTime(occ) ? ` · ${occTime(occ)}` : ''}
                            </p>
                            <p className="text-white/50 text-xs mt-0.5 truncate">
                              {occ.deliveryAddress || sub.guestDeliveryAddress || 'No address set'}
                            </p>
                          </div>
                          <div className="flex gap-2 shrink-0">
                            <button
                              onClick={() => { setEditingOcc(occ.id); setNewAddress(occ.deliveryAddress || ''); }}
                              className="text-xs text-blue-400 hover:text-blue-300 border border-blue-400/30 rounded-lg px-2.5 py-1.5 hover:bg-blue-400/10 transition-all"
                            >
                              📍 Address
                            </button>
                            <button
                              onClick={() => handleSkip(occ.id)}
                              className="text-xs text-red-400 hover:text-red-300 border border-red-400/30 rounded-lg px-2.5 py-1.5 hover:bg-red-400/10 transition-all"
                            >
                              Skip
                            </button>
                          </div>
                        </div>
                        {/* Inline address editor */}
                        {editingOcc === occ.id && (
                          <div className="bg-white/5 rounded-lg p-3 space-y-2 border border-white/10">
                            <p className="text-white/60 text-xs">Change delivery address for this meal only:</p>
                            <textarea
                              value={newAddress}
                              onChange={e => setNewAddress(e.target.value)}
                              rows={2}
                              placeholder="Enter full delivery address…"
                              className="w-full bg-white/10 text-white text-xs rounded-lg px-3 py-2 border border-white/20 focus:outline-none focus:ring-1 focus:ring-blue-400 resize-none"
                            />
                            <div className="flex gap-2">
                              <button
                                onClick={handleSaveAddress}
                                disabled={savingAddress}
                                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition-colors disabled:opacity-50 flex items-center gap-1"
                              >
                                {savingAddress ? <LoadingSpinner size="sm" /> : '✓'} Save
                              </button>
                              <button
                                onClick={() => setEditingOcc(null)}
                                className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white text-xs rounded-lg transition-colors"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                );
              });
            })()}

            {/* Skipped meals section */}
            {skipped.length > 0 && (
              <div className="mt-4">
                <p className="text-white/40 text-xs uppercase tracking-wider mb-2">Skipped Meals</p>
                <div className="space-y-2">
                  {skipped.map(occ => {
                    const d = parseDateOnly(occDate(occ));
                    return (
                      <div key={occ.id} className="bg-white/5 rounded-xl px-4 py-3 flex items-center justify-between line-through opacity-50">
                        <span className="text-white/60 text-sm capitalize">
                          {d?.toLocaleDateString('en-KE', { weekday: 'short', month: 'short', day: 'numeric' })} — {occMealTime(occ) || 'Meal'}
                        </span>
                        <span className="text-xs text-gray-400">Skipped</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════
            TAB: PAYMENT
        ══════════════════════════════════════════ */}
        {activeTab === 'payment' && (
          <div className="space-y-5">
            {/* Status banner */}
            {paymentPending && !paymentRejected && (
              <div className="bg-yellow-900/40 border border-yellow-500/40 rounded-xl p-4 text-sm text-yellow-200">
                ⏳ Payment proof is under review — usually verified within a few hours during business hours.
              </div>
            )}
            {paymentRejected && (
              <div className="bg-red-900/40 border border-red-500/40 rounded-xl p-4 text-sm text-red-200">
                ❌ <strong>Payment rejected:</strong> {lastOrder?.paymentRejectionReason || 'Invalid payment proof.'} Please re-upload a clear M-Pesa screenshot.
              </div>
            )}
            {isActive && (
              <div className="bg-green-900/40 border border-green-500/40 rounded-xl p-4 text-sm text-green-200">
                ✅ Payment verified — your subscription is active.
              </div>
            )}

            {/* Upload form — show for Pending or rejected */}
            {(isPending || paymentRejected || isCancelled) && (
              <div className="bg-white/10 rounded-2xl p-5 space-y-4">
                <h3 className="text-white font-semibold text-sm">Submit Payment Proof</h3>
                <p className="text-white/60 text-xs">
                  Send <strong className="text-white">KES {Number(price).toLocaleString()}</strong> via M-Pesa to our business number, then upload the confirmation screenshot below.
                </p>

                {/* Payment method */}
                <div>
                  <label className="text-white/60 text-xs block mb-2">Payment Method</label>
                  <div className="flex gap-2 flex-wrap">
                    {[
                      { value: 'mpesa', label: 'M-Pesa', locked: false },
                      { value: 'airtel_money', label: 'Airtel Money', locked: true },
                      { value: 'bank_transfer', label: 'Bank Transfer', locked: false },
                    ].map(m => (
                      <button
                        key={m.value}
                        onClick={() => !m.locked && setPaymentMethod(m.value)}
                        disabled={m.locked}
                        title={m.locked ? 'Coming Soon' : undefined}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors border relative ${m.locked
                            ? 'opacity-40 cursor-not-allowed bg-white/5 border-white/10 text-white/30'
                            : paymentMethod === m.value
                              ? 'bg-green-600 border-green-500 text-white'
                              : 'bg-white/10 border-white/20 text-white/60 hover:text-white'
                          }`}
                      >
                        {m.label}
                        {m.locked && <span className="ml-1 text-[9px] opacity-60">🔒</span>}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Account Details Box */}
                {paymentMethod === 'mpesa' && (
                  <div className="bg-emerald-950/40 border border-emerald-500/30 rounded-xl p-3 text-xs space-y-1">
                    <p className="text-emerald-400 font-semibold uppercase tracking-wider text-[11px]">M-Pesa Buy Goods Details</p>
                    <p className="text-white">Till Number: <strong className="font-mono text-emerald-300 font-bold">174379</strong></p>
                    <p className="text-emerald-200">
                      ⚠️ Verify Recipient Name shows: <strong className="text-white font-bold underline">COMRADES360</strong>
                    </p>
                  </div>
                )}

                {paymentMethod === 'bank_transfer' && (
                  <div className="bg-blue-950/40 border border-blue-500/30 rounded-xl p-3 text-xs space-y-1">
                    <p className="text-blue-400 font-semibold uppercase tracking-wider text-[11px]">Bank Transfer Details</p>
                    <p className="text-white">Bank: <strong>Equity Bank</strong></p>
                    <p className="text-white">Account Number: <strong className="font-mono text-blue-300 font-bold">1130180617720</strong></p>
                    <p className="text-blue-200">
                      ⚠️ Verify Account Name shows: <strong className="text-white font-bold underline">Comrades360 Ltd</strong>
                    </p>
                  </div>
                )}

                {/* Upload screenshot */}
            <div>
              <label className="text-white/60 text-xs block mb-2">Payment Screenshot</label>
              {proofUrl ? (
                <div className="flex items-center gap-3 bg-green-900/30 border border-green-500/40 rounded-lg p-3">
                  <span className="text-green-300 text-xs flex-1 truncate">✓ Screenshot uploaded</span>
                  <button onClick={() => setProofUrl('')} className="text-red-400 text-xs hover:text-red-300">Remove</button>
                </div>
              ) : (
                <UploadProofButton onUploaded={setProofUrl} disabled={submittingPayment} />
              )}
            </div>

            {/* Optional note */}
            <div>
              <label className="text-white/60 text-xs block mb-2">Transaction Reference (optional)</label>
              <input
                type="text"
                value={paymentNote}
                onChange={e => setPaymentNote(e.target.value)}
                placeholder="e.g. QH8K2X3LPM"
                className="w-full bg-white/10 text-white text-sm rounded-lg px-3 py-2 border border-white/20 focus:outline-none focus:ring-1 focus:ring-blue-400"
              />
            </div>

            <button
              onClick={handleSubmitPayment}
              disabled={submittingPayment || !proofUrl}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-xl transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {submittingPayment ? <LoadingSpinner size="sm" /> : '📤'}
              {submittingPayment ? 'Submitting…' : 'Submit Payment Proof'}
            </button>
          </div>
        )}
      </div>
        )}

      {/* ══════════════════════════════════════════
            TAB: INVOICES
        ══════════════════════════════════════════ */}
      {activeTab === 'invoices' && (
        <div className="space-y-3">
          {invoices.length === 0 ? (
            <div className="text-center text-white/40 py-10">No invoices yet.</div>
          ) : (
            invoices.map(inv => (
              <div key={inv.id} className="bg-white/10 rounded-xl p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-white font-bold text-sm">KES {Number(inv.amount || 0).toLocaleString()}</span>
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full border ${inv.status === 'paid'
                    ? 'bg-green-500/20 text-green-300 border-green-500/40'
                    : inv.status === 'pending'
                      ? 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40'
                      : 'bg-red-500/20 text-red-300 border-red-500/40'
                    }`}>
                    {inv.status}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-white/40">
                  <span className="capitalize">{inv.paymentMethod || 'M-Pesa'}</span>
                  <span>{inv.paidAt ? new Date(inv.paidAt).toLocaleDateString() : new Date(inv.createdAt).toLocaleDateString()}</span>
                </div>
                {inv.paymentReference && (
                  <p className="text-white/30 text-xs mt-1 font-mono">{inv.paymentReference}</p>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════
            TAB: MESSAGES
        ══════════════════════════════════════════ */}
      {activeTab === 'messages' && (
        <div className="space-y-3">
          {messages.length === 0 ? (
            <div className="text-center text-white/40 py-10">No messages yet. Admin updates about your subscription will appear here.</div>
          ) : (
            messages.map(msg => (
              <div key={msg.id} className={`rounded-xl p-4 ${msg.eventType === 'AdminMessage'
                ? 'bg-blue-900/40 border border-blue-500/30'
                : 'bg-white/10 border border-white/10'
                }`}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold text-white/60 capitalize">
                    {msg.eventType === 'AdminMessage' ? '🛠 Admin' : msg.eventType?.replace(/([A-Z])/g, ' $1').trim()}
                  </span>
                  <span className="text-xs text-white/30">
                    {new Date(msg.createdAt).toLocaleString()}
                  </span>
                </div>
                <p className="text-white/80 text-sm">{msg.reason || msg.metadata?.message || msg.eventType}</p>
              </div>
            ))
          )}
        </div>
      )}

    </div>
    </div >
  );
}
