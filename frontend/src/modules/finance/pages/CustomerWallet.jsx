import React, { useState, useEffect, useCallback } from 'react';
import api from '../../../utils/api';
import { useWalletNotifications } from '../../../hooks/useWalletNotifications';
import {
  Wallet as WalletIcon, ArrowDownCircle, ArrowUpCircle, Upload,
  Clock, CheckCircle, XCircle, RefreshCw, Info, AlertTriangle,
  Repeat, Store, Award, Truck, Wrench, Smartphone, Building2, Banknote, Zap,
  Send, UserCheck, Copy, Check, ChevronDown, ChevronUp
} from 'lucide-react';

const TX_STATUS_STYLES = {
  completed: 'bg-green-100 text-green-800',
  pending: 'bg-yellow-100 text-yellow-800',
  pending_deposit: 'bg-blue-100 text-blue-800',
  cancelled: 'bg-red-100 text-red-700',
  success: 'bg-emerald-100 text-emerald-800',
};

const TX_STATUS_LABELS = {
  completed: 'Completed',
  pending: 'Pending',
  pending_deposit: 'Awaiting Verification',
  cancelled: 'Cancelled',
  success: 'Verified',
};

const ROLE_ICONS = {
  seller: <Store size={16} className="text-emerald-600" />,
  marketer: <Award size={16} className="text-purple-600" />,
  delivery_agent: <Truck size={16} className="text-blue-600" />,
  service_provider: <Wrench size={16} className="text-orange-600" />,
  station_manager: <Building2 size={16} className="text-indigo-600" />
};

const ROLE_NAMES = {
  seller: 'Seller Store Sales',
  marketer: 'Referral & Marketing Commissions',
  delivery_agent: 'Delivery Tasks Share',
  service_provider: 'Service Invoices',
  station_manager: 'Station Handling Fees'
};

export default function CustomerWallet() {
  const [wallet, setWallet] = useState({
    walletId: null,
    balance: 0,
    customerBalance: 0,
    pendingBalance: 0,
    pendingWithdrawals: 0,
    pendingWithdrawalsCount: 0,
    successBalance: 0,
    totalGeneratedEarnings: 0,
    generatedBreakdown: {}
  });
  const [copiedWalletId, setCopiedWalletId] = useState(false);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Deposit form state
  const [showDepositForm, setShowDepositForm] = useState(false);
  const [depositAmount, setDepositAmount] = useState('');
  const [depositRef, setDepositRef] = useState('');
  const [depositMethod, setDepositMethod] = useState('');
  const [depositProofUrl, setDepositProofUrl] = useState('');
  const [depositSubmitting, setDepositSubmitting] = useState(false);
  const [depositSuccess, setDepositSuccess] = useState(null);
  const [depositPhone, setDepositPhone] = useState('');
  const [depositPaymentMethods, setDepositPaymentMethods] = useState([]);
  const [loadingDepositMethods, setLoadingDepositMethods] = useState(false);
  const [stkPaymentId, setStkPaymentId] = useState(null);
  const [stkPolling, setStkPolling] = useState(false);
  const [proofFile, setProofFile] = useState(null);
  const [proofPreview, setProofPreview] = useState(null);
  const [uploadingProof, setUploadingProof] = useState(false);
  const proofInputRef = React.useRef(null);

  // Conversion / Transfer from earnings state
  const [showRoleBreakdown, setShowRoleBreakdown] = useState(false);
  const [showConvertModal, setShowConvertModal] = useState(false);
  const [convertRole, setConvertRole] = useState(null);
  const [convertAmount, setConvertAmount] = useState('');
  const [convertSubmitting, setConvertSubmitting] = useState(false);
  const [convertMessage, setConvertMessage] = useState(null);
  const roleTransferSectionRef = React.useRef(null);

  // Withdrawal form state
  const [showWithdrawForm, setShowWithdrawForm] = useState(false);

  // Customer-to-Customer (P2P) zero-fee transfer state
  const [showSendForm, setShowSendForm] = useState(false);
  const [sendRecipientInput, setSendRecipientInput] = useState('');
  const [sendRecipientInfo, setSendRecipientInfo] = useState(null);
  const [lookingUpRecipient, setLookingUpRecipient] = useState(false);
  const [sendLookupError, setSendLookupError] = useState('');
  const [sendAmount, setSendAmount] = useState('');
  const [sendNote, setSendNote] = useState('');
  const [sendSubmitting, setSendSubmitting] = useState(false);
  const [sendFeedback, setSendFeedback] = useState(null);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawMethod, setWithdrawMethod] = useState('');
  const [withdrawPhone, setWithdrawPhone] = useState('');
  const [withdrawBankName, setWithdrawBankName] = useState('');
  const [withdrawBankAccount, setWithdrawBankAccount] = useState('');
  const [withdrawBankBranch, setWithdrawBankBranch] = useState('');
  const [withdrawAccountName, setWithdrawAccountName] = useState('');
  const [withdrawSubmitting, setWithdrawSubmitting] = useState(false);
  const [withdrawSuccess, setWithdrawSuccess] = useState(null);
  const [withdrawFee, setWithdrawFee] = useState(0);
  const [withdrawNet, setWithdrawNet] = useState(0);
  const [fetchingFee, setFetchingFee] = useState(false);

  const fetchWallet = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.get('/wallet');
      const data = res.data || res;
      setWallet({
        walletId: data.walletId || null,
        balance: data.balance || 0,
        customerBalance: data.customerBalance || 0,
        pendingBalance: data.pendingBalance || 0,
        pendingWithdrawals: data.pendingWithdrawals || 0,
        pendingWithdrawalsCount: data.pendingWithdrawalsCount || 0,
        successBalance: data.successBalance || 0,
        totalGeneratedEarnings: data.totalGeneratedEarnings || 0,
        generatedBreakdown: data.generatedBreakdown || {}
      });
      setTransactions(data.transactions || []);
    } catch (err) {
      setError('Failed to load wallet. Please refresh.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchWallet(); }, [fetchWallet]);

  useEffect(() => {
    const handleRealtimeUpdate = (e) => {
      if (e.detail?.scope === 'wallet' || e.detail?.scope === 'orders') {
        fetchWallet();
      }
    };
    window.addEventListener('realtime:data-updated', handleRealtimeUpdate);
    return () => window.removeEventListener('realtime:data-updated', handleRealtimeUpdate);
  }, [fetchWallet]);

  // ── Real-time wallet notifications via Socket.IO ───────────
  // When the backend emits notification:new for a deposit or withdrawal event,
  // show a brief banner and refresh the wallet so balances are always current.
  const [realtimeAlert, setRealtimeAlert] = useState(null);

  useWalletNotifications({
    onDepositUpdate: (notification) => {
      setRealtimeAlert({ type: notification.type || 'info', text: notification.message || notification.title });
      fetchWallet();
      setTimeout(() => setRealtimeAlert(null), 7000);
    },
    onWithdrawalUpdate: (notification) => {
      setRealtimeAlert({ type: notification.type || 'info', text: notification.message || notification.title });
      fetchWallet();
      setTimeout(() => setRealtimeAlert(null), 7000);
    },
    onTransferUpdate: (notification) => {
      setRealtimeAlert({ type: notification.type || 'info', text: notification.message || notification.title });
      fetchWallet();
      setTimeout(() => setRealtimeAlert(null), 7000);
    },
  });

  // Load available payment methods for wallet deposit
  useEffect(() => {
    if (!showDepositForm) return;
    setLoadingDepositMethods(true);
    api.get('/payment-methods/available', { params: { scope: 'wallet_deposit' } })
      .then(res => {
        const methods = res.data?.data || [];
        setDepositPaymentMethods(methods);
        if (methods.length > 0 && !depositMethod) {
          setDepositMethod(methods[0].code);
        }
      })
      .catch(() => setDepositPaymentMethods([]))
      .finally(() => setLoadingDepositMethods(false));
  }, [showDepositForm]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch withdrawal fee preview whenever amount changes
  useEffect(() => {
    const amt = Number(withdrawAmount);
    if (!amt || amt < 100) { setWithdrawFee(0); setWithdrawNet(amt || 0); return; }
    setFetchingFee(true);
    const timer = setTimeout(async () => {
      try {
        const res = await api.get(`/wallet/withdrawal-fee?amount=${amt}`);
        const data = res.data || res;
        setWithdrawFee(data.fee || 0);
        setWithdrawNet(data.netAmount || amt);
      } catch {
        setWithdrawFee(0);
        setWithdrawNet(amt);
      } finally {
        setFetchingFee(false);
      }
    }, 400); // debounce
    return () => clearTimeout(timer);
  }, [withdrawAmount]);

  // ── Deposit ────────────────────────────────────────────────
  const selectedDepositMethod = depositPaymentMethods.find(m => m.code === depositMethod);
  const isSTK = selectedDepositMethod?.type === 'automated_gateway' || selectedDepositMethod?.code === 'stk_push';

  const handleProofFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setProofFile(file);
    setDepositProofUrl('');
    const reader = new FileReader();
    reader.onload = (ev) => setProofPreview(ev.target.result);
    reader.readAsDataURL(file);
  };

  const uploadProofFile = async () => {
    if (!proofFile) return depositProofUrl || null;
    setUploadingProof(true);
    try {
      const fd = new FormData();
      fd.append('file', proofFile);
      const res = await api.post('/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      const url = res.data?.url || res.data?.path || null;
      if (url) setDepositProofUrl(url);
      return url;
    } catch (err) {
      console.error('Proof upload failed:', err);
      return null;
    } finally {
      setUploadingProof(false);
    }
  };

  const resetDepositForm = () => {
    setDepositAmount('');
    setDepositRef('');
    setDepositProofUrl('');
    setDepositPhone('');
    setProofFile(null);
    setProofPreview(null);
    setStkPaymentId(null);
    if (proofInputRef.current) proofInputRef.current.value = '';
  };

  const handleDepositSubmit = async (e) => {
    e.preventDefault();
    if (!depositAmount || Number(depositAmount) < 10) return;
    setDepositSubmitting(true);
    setDepositSuccess(null);
    setStkPaymentId(null);
    try {
      if (isSTK) {
        // STK Push — direct to wallet topup endpoint
        const res = await api.post('/payments/wallet/topup', {
          amount: Number(depositAmount),
          phoneNumber: depositPhone.trim() || undefined,
        });
        const data = res.data || res;
        setStkPaymentId(data.payment?.id);
        setDepositSuccess('✅ M-Pesa prompt sent to your phone. Enter your PIN to complete the top-up.');
        // Poll for completion
        if (data.payment?.id) {
          setStkPolling(true);
          let attempts = 0;
          const poll = setInterval(async () => {
            attempts++;
            try {
              const statusRes = await api.get(`/payments/status/${data.payment.id}`);
              const status = statusRes.data?.payment?.status || statusRes.data?.status;
              if (status === 'completed') {
                clearInterval(poll);
                setStkPolling(false);
                setDepositSuccess('🎉 Payment confirmed! Your wallet has been topped up.');
                setDepositAmount('');
                setDepositPhone('');
                await fetchWallet();
              } else if (status === 'failed' || status === 'cancelled') {
                clearInterval(poll);
                setStkPolling(false);
                setDepositSuccess('❌ Payment failed or was cancelled. Please try again.');
              }
            } catch (_) { }
            if (attempts >= 24) { clearInterval(poll); setStkPolling(false); }
          }, 5000);
        }
      } else {
        // Upload proof screenshot first if a file was selected
        let proofUrl = depositProofUrl;
        if (proofFile) {
          proofUrl = await uploadProofFile();
          if (selectedDepositMethod?.requireProofUpload && !proofUrl) {
            setDepositSuccess('❌ Screenshot upload failed. Please try again or use a different image.');
            setDepositSubmitting(false);
            return;
          }
        }
        // Manual deposit — submit for admin verification
        const res = await api.post('/wallet/deposit/request', {
          amount: Number(depositAmount),
          paymentMethod: depositMethod,
          paymentReference: depositRef.trim() || undefined,
          paymentProofUrl: proofUrl || undefined,
        });
        const data = res.data || res;
        setDepositSuccess('✅ ' + (data.message || 'Deposit request submitted! It will be credited after admin verification.'));
        resetDepositForm();
        await fetchWallet();
      }
    } catch (err) {
      setDepositSuccess('❌ Error: ' + (err?.response?.data?.error || err?.response?.data?.message || err.message));
    } finally {
      setDepositSubmitting(false);
    }
  };

  // ── Convert / Transfer Earnings to Customer Wallet ──────────
  const handleConvertSubmit = async (e) => {
    e.preventDefault();
    if (!convertRole || !convertAmount || Number(convertAmount) <= 0) return;
    setConvertSubmitting(true);
    setConvertMessage(null);
    try {
      const res = await api.post('/wallet/convert-earnings', {
        sourceRole: convertRole,
        amount: Number(convertAmount)
      });
      const data = res.data || res;
      setConvertMessage({ type: 'success', text: data.message || 'Earnings successfully transferred to Customer Shopping Balance!' });
      setConvertAmount('');
      await fetchWallet();
      setTimeout(() => {
        setShowConvertModal(false);
        setConvertMessage(null);
      }, 2000);
    } catch (err) {
      setConvertMessage({ type: 'error', text: err?.response?.data?.error || err.message });
    } finally {
      setConvertSubmitting(false);
    }
  };

  // ── P2P Send Money (Zero Fee) ─────────────────────────────
  const handleLookupRecipient = useCallback(async (overrideInput = null) => {
    const q = (overrideInput !== null ? overrideInput : sendRecipientInput).trim();
    if (!q) {
      setSendLookupError('Enter recipient Wallet ID, email, or phone number.');
      setSendRecipientInfo(null);
      return null;
    }
    setLookingUpRecipient(true);
    setSendLookupError('');
    setSendRecipientInfo(null);
    try {
      const res = await api.get('/wallet/recipient-lookup', { params: { identifier: q } });
      const info = res.data?.recipient || null;
      setSendRecipientInfo(info);
      return info;
    } catch (err) {
      setSendLookupError(err?.response?.data?.error || 'No wallet found for that Wallet ID, email, or phone.');
      return null;
    } finally {
      setLookingUpRecipient(false);
    }
  }, [sendRecipientInput]);

  // Auto-lookup receiver when an alphanumeric Wallet ID (8-10 chars), email, or phone looks complete
  useEffect(() => {
    if (!showSendForm) return;
    const q = sendRecipientInput.trim();
    const compact = q.replace(/[^a-zA-Z0-9]/g, '');
    const looksLikeWalletId = /^[a-zA-Z0-9]{8,10}$/.test(compact) && /[a-zA-Z]/.test(compact) && /\d/.test(compact);
    const looksComplete =
      looksLikeWalletId ||
      (q.includes('@') && q.includes('.')) ||
      q.replace(/\D/g, '').length >= 9;
    if (!looksComplete) return;

    const timer = setTimeout(() => {
      handleLookupRecipient(q);
    }, 450);
    return () => clearTimeout(timer);
  }, [showSendForm, sendRecipientInput, handleLookupRecipient]);

  const handleSendSubmit = async (e) => {
    e.preventDefault();
    const amt = Number(sendAmount);
    if (!amt || amt < 10) return;

    setSendFeedback(null);
    let verified = sendRecipientInfo;
    if (!verified) {
      verified = await handleLookupRecipient();
      if (!verified) return;
    }

    setSendSubmitting(true);
    try {
      const res = await api.post('/wallet/transfer-p2p', {
        recipientId: verified.id,
        recipientIdentifier: sendRecipientInput.trim(),
        amount: amt,
        note: sendNote.trim() || undefined
      });
      const data = res.data || res;
      setSendFeedback({ type: 'success', text: `✅ ${data.message || `Sent KES ${amt.toLocaleString()} to ${verified.name}`}` });
      setSendAmount('');
      setSendNote('');
      setSendRecipientInput('');
      setSendRecipientInfo(null);
      setSendLookupError('');
      await fetchWallet();
    } catch (err) {
      setSendFeedback({ type: 'error', text: `❌ ${err?.response?.data?.error || err.message || 'Transfer failed'}` });
    } finally {
      setSendSubmitting(false);
    }
  };

  // ── Withdrawal ─────────────────────────────────────────────
  const handleWithdrawSubmit = async (e) => {
    e.preventDefault();
    if (!withdrawAmount || Number(withdrawAmount) <= 0) return;
    if (!withdrawMethod) return;
    setWithdrawSubmitting(true);
    setWithdrawSuccess(null);

    // Build paymentDetails and paymentMeta based on selected method
    let paymentDetails = '';
    let paymentMeta = {};

    if (withdrawMethod === 'mpesa') {
      paymentDetails = withdrawPhone.trim();
      paymentMeta = { phone: withdrawPhone.trim() };
    } else if (withdrawMethod === 'mpesa_till' || withdrawMethod === 'mpesa_paybill') {
      paymentDetails = withdrawPhone.trim();
      paymentMeta = { phone: withdrawPhone.trim(), accountName: withdrawAccountName.trim() };
    } else if (withdrawMethod === 'bank') {
      paymentDetails = withdrawBankAccount.trim();
      paymentMeta = {
        bankName: withdrawBankName.trim(),
        accountNumber: withdrawBankAccount.trim(),
        accountName: withdrawAccountName.trim(),
        branch: withdrawBankBranch.trim(),
      };
    }

    try {
      const res = await api.post('/wallet/withdraw', {
        amount: Number(withdrawAmount),
        paymentMethod: withdrawMethod,
        paymentDetails,
        paymentMeta,
      });
      const data = res.data || res;
      setWithdrawSuccess(
        `✅ Withdrawal of KES ${Number(withdrawAmount).toLocaleString()} requested. Net payout: KES ${Number(data.netAmount || withdrawAmount).toLocaleString()}${data.fee > 0 ? ` (fee: KES ${data.fee})` : ''}.`
      );
      // Reset form
      setWithdrawAmount('');
      setWithdrawMethod('');
      setWithdrawPhone('');
      setWithdrawBankName('');
      setWithdrawBankAccount('');
      setWithdrawBankBranch('');
      setWithdrawAccountName('');
      await fetchWallet();
    } catch (err) {
      setWithdrawSuccess('❌ ' + (err?.response?.data?.error || err.message));
    } finally {
      setWithdrawSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-gray-500">
        <RefreshCw className="animate-spin mr-2" size={18} />
        Loading wallet...
      </div>
    );
  }

  const MIN_ROLE_TRANSFER_THRESHOLD = 50;
  const allEarnerRoles = Object.keys(wallet.generatedBreakdown || {});
  const earnerRolesWithFunds = allEarnerRoles.filter(
    r => Number(wallet.generatedBreakdown[r]?.withdrawable || 0) > MIN_ROLE_TRANSFER_THRESHOLD
  );

  const openRoleTransferModal = (preferredRole = null) => {
    const chosenRole =
      (preferredRole && Number(wallet.generatedBreakdown[preferredRole]?.withdrawable || 0) > MIN_ROLE_TRANSFER_THRESHOLD ? preferredRole : null) ||
      earnerRolesWithFunds[0] ||
      null;
    if (!chosenRole) return;
    setConvertRole(chosenRole);
    const maxAvail = Number(wallet.generatedBreakdown[chosenRole]?.withdrawable || 0);
    setConvertAmount(maxAvail > MIN_ROLE_TRANSFER_THRESHOLD ? String(maxAvail) : '');
    setConvertMessage(null);
    setShowConvertModal(true);
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto p-4">
      {/* ── Balance Cards ─────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Available Spendable Balance */}
        <div className="bg-gradient-to-br from-emerald-600 to-emerald-800 rounded-xl p-5 text-white shadow-md relative overflow-hidden">
          <div className="flex items-center justify-between gap-2 mb-1 opacity-90">
            <div className="flex items-center gap-2">
              <WalletIcon size={16} />
              <span className="text-sm font-medium">Main Wallet</span>
            </div>
            {wallet.walletId && (
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(wallet.walletId);
                  setCopiedWalletId(true);
                  setTimeout(() => setCopiedWalletId(false), 2000);
                }}
                title="Copy your Wallet ID to receive money from other customers"
                className="flex items-center gap-1 bg-white/15 hover:bg-white/25 px-2 py-0.5 rounded text-[11px] font-mono font-bold transition"
              >
                <span>{wallet.walletId}</span>
                {copiedWalletId ? <Check size={11} /> : <Copy size={11} />}
              </button>
            )}
          </div>
          <div className="text-3xl font-extrabold tracking-tight">KES {Number(wallet.balance).toLocaleString()}</div>
          <div className="text-xs opacity-80 mt-1 flex items-center justify-between">
            <span>Usable for Checkout & Withdrawals</span>
            <span className="bg-emerald-500/40 px-2 py-0.5 rounded text-[10px] uppercase font-bold">Active</span>
          </div>
        </div>

        {/* Generated Platform Earnings — Clickable to view per-role wallet balances */}
        <button
          type="button"
          onClick={() => {
            setShowRoleBreakdown(v => !v);
            setTimeout(() => {
              roleTransferSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }, 50);
          }}
          className={`text-left bg-white rounded-xl p-5 shadow-sm border transition-all group cursor-pointer ${showRoleBreakdown
            ? 'border-purple-500 ring-2 ring-purple-200'
            : 'border-purple-200 hover:border-purple-400 hover:shadow-md'
            }`}
        >
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-1.5 text-purple-700">
              <Award size={16} />
              <span className="text-sm font-medium">System Earnings</span>
            </div>
            <div className="flex items-center gap-1.5">
              {earnerRolesWithFunds.length > 0 && (
                <span className="text-[10px] bg-purple-100 text-purple-800 font-bold px-2 py-0.5 rounded-full">
                  Transferable
                </span>
              )}
              <span className="text-purple-500 group-hover:text-purple-700">
                {showRoleBreakdown ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </span>
            </div>
          </div>
          <div className="text-2xl font-bold text-gray-800">KES {Number(wallet.totalGeneratedEarnings).toLocaleString()}</div>
          <div className="text-xs text-gray-500 mt-1 flex items-center justify-between gap-2">
            <span>
              {allEarnerRoles.length > 0
                ? `${allEarnerRoles.length} role wallet${allEarnerRoles.length > 1 ? 's' : ''} · Click to view balances`
                : 'From seller, referral & delivery work'}
            </span>
          </div>
        </button>

        {/* Pending Deposits */}
        <div className="bg-white border border-amber-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center gap-2 mb-1 text-amber-700">
            <Clock size={16} />
            <span className="text-sm font-medium">Pending Deposits</span>
          </div>
          <div className="text-2xl font-bold text-gray-800">KES {Number(wallet.pendingBalance).toLocaleString()}</div>
          <div className="text-xs text-gray-500 mt-1">Awaiting verification</div>
        </div>

        {/* Pending Withdrawals */}
        <div className="bg-white border border-blue-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-1 text-blue-700">
            <div className="flex items-center gap-2">
              <ArrowUpCircle size={16} />
              <span className="text-sm font-medium">Pending Withdrawals</span>
            </div>
            {wallet.pendingWithdrawalsCount > 0 && (
              <span className="text-[10px] bg-blue-100 text-blue-800 font-bold px-2 py-0.5 rounded-full">
                {wallet.pendingWithdrawalsCount}
              </span>
            )}
          </div>
          <div className="text-2xl font-bold text-gray-800">KES {Number(wallet.pendingWithdrawals).toLocaleString()}</div>
          <div className="text-xs text-gray-500 mt-1">
            {wallet.pendingWithdrawalsCount > 0 ? 'Awaiting disbursement' : 'No pending withdrawals'}
          </div>
        </div>
      </div>

      {/* ── Expandable Per-Role Wallet Breakdown (opened by clicking System Earnings card) ── */}
      {showRoleBreakdown && (
        <div className="bg-white border border-purple-200 rounded-xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h4 className="font-bold text-gray-900 text-sm flex items-center gap-2">
                <Award size={16} className="text-purple-600" />
                Role-Based Wallet Balances
              </h4>
              <p className="text-xs text-gray-500">
                Balances across each role you hold. Transfer any available role balance to your Main Wallet at 0 fees.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowRoleBreakdown(false)}
              className="text-xs font-semibold text-gray-500 hover:text-gray-800 px-2.5 py-1 rounded-lg bg-gray-100"
            >
              Hide
            </button>
          </div>

          {allEarnerRoles.length === 0 ? (
            <p className="text-sm text-gray-500 py-3">
              You do not currently hold any seller, marketer, delivery, or provider earning roles.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {allEarnerRoles.map(roleKey => {
                const info = wallet.generatedBreakdown[roleKey] || {};
                const avail = Number(info.withdrawable || 0);
                const clearing = Number(info.pending || 0) + Number(info.success || 0);
                return (
                  <div key={roleKey} className="border border-purple-100 bg-purple-50/30 rounded-xl p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-gray-800">
                        {ROLE_ICONS[roleKey]}
                        <span>{ROLE_NAMES[roleKey] || roleKey}</span>
                      </div>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${avail > MIN_ROLE_TRANSFER_THRESHOLD ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>
                        {avail > MIN_ROLE_TRANSFER_THRESHOLD ? 'Ready' : avail > 0 ? 'Min > KES 50' : 'KES 0'}
                      </span>
                    </div>

                    <div>
                      <p className="text-[11px] text-gray-500">Transferable Balance</p>
                      <p className="text-lg font-extrabold text-purple-900">KES {avail.toLocaleString()}</p>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-gray-500 pt-1 border-t border-purple-100">
                      <span>Pending: KES {clearing.toLocaleString()}</span>
                      <span>Lifetime: KES {Number(info.totalEarned || 0).toLocaleString()}</span>
                    </div>

                    <button
                      type="button"
                      disabled={avail <= MIN_ROLE_TRANSFER_THRESHOLD}
                      onClick={() => openRoleTransferModal(roleKey)}
                      className={`w-full flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition ${avail > MIN_ROLE_TRANSFER_THRESHOLD
                        ? 'bg-purple-600 text-white hover:bg-purple-700'
                        : 'bg-gray-100 text-gray-400 cursor-not-allowed'
                        }`}
                    >
                      <Repeat size={13} />
                      {avail > MIN_ROLE_TRANSFER_THRESHOLD ? 'Transfer to Main Wallet' : avail > 0 ? 'Above KES 50 Required' : 'No Available Balance'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
          <AlertTriangle size={16} />
          {error}
        </div>
      )}

      {/* Real-time wallet update alert */}
      {realtimeAlert && (
        <div className={`flex items-center gap-2 px-4 py-3 rounded-lg border text-sm font-medium animate-pulse ${realtimeAlert.type === 'success'
            ? 'bg-green-50 border-green-200 text-green-800'
            : realtimeAlert.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-700'
              : 'bg-blue-50 border-blue-200 text-blue-800'
          }`}>
          {realtimeAlert.type === 'success' ? <CheckCircle size={16} /> : realtimeAlert.type === 'error' ? <XCircle size={16} /> : <Info size={16} />}
          {realtimeAlert.text}
          <button onClick={() => setRealtimeAlert(null)} className="ml-auto text-gray-400 hover:text-gray-600">✕</button>
        </div>
      )}

      {/* ── System Earnings Funding Tile (Per-Role Transfer Section: only balances > KES 50) ──────────────────── */}
      {earnerRolesWithFunds.length > 0 && (
        <div ref={roleTransferSectionRef} className="bg-gradient-to-r from-purple-50 via-white to-purple-50 border border-purple-200 rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-purple-600 text-white flex items-center justify-center font-bold text-sm">
                💰
              </div>
              <div>
                <h4 className="font-bold text-gray-900 text-sm">Transfer Role Earnings to Main Wallet</h4>
                <p className="text-xs text-gray-600">
                  Role wallets with balances above KES {MIN_ROLE_TRANSFER_THRESHOLD} can be transferred into your Main Wallet with 0 fees.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => openRoleTransferModal()}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-purple-600 text-white text-xs font-semibold rounded-lg hover:bg-purple-700 transition"
            >
              <Repeat size={13} />
              Transfer by Role
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {earnerRolesWithFunds.map(roleKey => {
              const info = wallet.generatedBreakdown[roleKey] || {};
              const avail = Number(info.withdrawable || 0);
              return (
                <div key={roleKey} className="bg-white border border-purple-100 rounded-lg p-3 flex items-center justify-between gap-2 shadow-xs">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-800 truncate">
                      {ROLE_ICONS[roleKey]}
                      <span className="truncate">{ROLE_NAMES[roleKey] || roleKey}</span>
                    </div>
                    <div className="text-sm font-bold text-purple-900">
                      KES {avail.toLocaleString()}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openRoleTransferModal(roleKey)}
                    className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition shrink-0 bg-purple-600 text-white hover:bg-purple-700"
                  >
                    <Repeat size={12} />
                    <span>Transfer</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Action Buttons ────────────────────────────────── */}
      <div className="flex gap-3 flex-wrap">
        <button
          onClick={() => { setShowDepositForm(v => !v); setShowWithdrawForm(false); setShowSendForm(false); setDepositSuccess(null); }}
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition shadow-sm"
        >
          <ArrowDownCircle size={16} />
          Deposit Funds (M-Pesa / Bank)
        </button>
        <button
          onClick={() => { setShowSendForm(v => !v); setShowDepositForm(false); setShowWithdrawForm(false); setSendFeedback(null); }}
          disabled={wallet.balance < 10}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold transition shadow-sm ${wallet.balance >= 10
            ? 'bg-indigo-600 text-white hover:bg-indigo-700'
            : 'bg-gray-100 text-gray-400 cursor-not-allowed'
            }`}
        >
          <Send size={16} />
          Send Money (0 Fee)
        </button>
        <button
          onClick={() => { setShowWithdrawForm(v => !v); setShowDepositForm(false); setShowSendForm(false); setWithdrawSuccess(null); }}
          disabled={wallet.balance < 100}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold transition shadow-sm ${wallet.balance >= 100
            ? 'bg-blue-600 text-white hover:bg-blue-700'
            : 'bg-gray-100 text-gray-400 cursor-not-allowed'
            }`}
        >
          <ArrowUpCircle size={16} />
          Withdraw Balance
        </button>
        <button
          onClick={fetchWallet}
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-gray-100 text-gray-700 text-sm hover:bg-gray-200 transition"
        >
          <RefreshCw size={14} />
          Refresh
        </button>
      </div>

      {/* ── Customer-to-Customer Transfer Form ────────────── */}
      {showSendForm && (
        <div className="bg-white border border-indigo-200 rounded-xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="font-semibold text-gray-800 flex items-center gap-2">
              <Send size={18} className="text-indigo-600" />
              Send Money to Another Customer
            </h3>
            <span className="text-[11px] bg-emerald-100 text-emerald-800 font-bold px-2.5 py-0.5 rounded-full">
              0 Fee · Instant
            </span>
          </div>

          <div className="bg-indigo-50 border border-indigo-200 rounded-lg p-3 text-sm text-indigo-900 flex gap-2">
            <Info size={16} className="shrink-0 mt-0.5" />
            <span>
              Available in Main Wallet: <strong>KES {Number(wallet.balance).toLocaleString()}</strong>. Minimum transfer is KES 10 with zero fees.
            </span>
          </div>

          <form onSubmit={handleSendSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-1">
                Recipient Wallet ID, Email, or Phone <span className="text-red-500">*</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={sendRecipientInput}
                  onChange={e => {
                    setSendRecipientInput(e.target.value);
                    setSendRecipientInfo(null);
                    setSendLookupError('');
                  }}
                  required
                  placeholder="e.g. 4K8M2P9X7, friend@example.com, or 0712345678"
                  className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                />
                <button
                  type="button"
                  onClick={() => handleLookupRecipient()}
                  disabled={lookingUpRecipient || !sendRecipientInput.trim()}
                  className="px-4 py-2 rounded-lg bg-indigo-100 text-indigo-700 text-xs font-bold hover:bg-indigo-200 disabled:opacity-50 transition whitespace-nowrap"
                >
                  {lookingUpRecipient ? 'Looking up...' : 'Check Wallet'}
                </button>
              </div>
              {sendLookupError && (
                <p className="text-xs text-red-600 mt-1">{sendLookupError}</p>
              )}
              {sendRecipientInfo && (
                <div className="mt-2 bg-emerald-50 border border-emerald-200 text-emerald-900 p-3 rounded-xl text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 font-bold text-emerald-800">
                      <UserCheck size={15} className="shrink-0 text-emerald-600" />
                      Receiving Wallet Found
                    </span>
                    {sendRecipientInfo.walletId && (
                      <span className="font-mono font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">
                        {sendRecipientInfo.walletId}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 border-t border-emerald-200/70">
                    <div>
                      <span className="text-[10px] uppercase font-semibold text-emerald-700 block">Name</span>
                      <span className="font-bold text-gray-900">{sendRecipientInfo.name}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-semibold text-emerald-700 block">Phone</span>
                      <span className="font-semibold text-gray-800">{sendRecipientInfo.phone || 'Not linked'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-semibold text-emerald-700 block">Email</span>
                      <span className="font-semibold text-gray-800 break-all">{sendRecipientInfo.email || 'Not linked'}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-1">
                  Amount (KES) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min="10"
                  max={wallet.balance}
                  step="1"
                  value={sendAmount}
                  onChange={e => setSendAmount(e.target.value)}
                  required
                  placeholder="e.g. 500"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                />
                {sendAmount && Number(sendAmount) > wallet.balance && (
                  <p className="text-xs text-red-500 mt-1">Amount exceeds available balance.</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-1">
                  Note (optional)
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={sendNote}
                  onChange={e => setSendNote(e.target.value)}
                  placeholder="e.g. Lunch share"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                />
              </div>
            </div>

            {sendAmount && Number(sendAmount) >= 10 && Number(sendAmount) <= wallet.balance && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs flex items-center justify-between text-emerald-800">
                <span>Recipient receives: <strong>KES {Number(sendAmount).toLocaleString()}</strong></span>
                <span className="font-bold">Fee: KES 0</span>
              </div>
            )}

            {sendFeedback && (
              <div className={`text-sm px-4 py-3 rounded-xl border font-medium ${sendFeedback.type === 'error'
                ? 'bg-red-50 text-red-700 border-red-200'
                : 'bg-green-50 text-green-800 border-green-200'
                }`}>
                {sendFeedback.text}
              </div>
            )}

            <button
              type="submit"
              disabled={
                sendSubmitting ||
                lookingUpRecipient ||
                !sendRecipientInput.trim() ||
                !sendAmount ||
                Number(sendAmount) < 10 ||
                Number(sendAmount) > wallet.balance
              }
              className="w-full bg-indigo-600 text-white py-3 rounded-xl text-sm font-semibold hover:bg-indigo-700 disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed transition flex items-center justify-center gap-2"
            >
              <Send size={15} />
              {sendSubmitting ? 'Sending...' : `Send Money${sendAmount ? ` — KES ${Number(sendAmount).toLocaleString()}` : ''}`}
            </button>
          </form>
        </div>
      )}

      {/* ── Earnings Transfer Modal (Per-Role) ───────────────────────── */}
      {showConvertModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-gray-900 text-base flex items-center gap-2">
                <Repeat size={18} className="text-purple-600" />
                Transfer Role Earnings to Main Wallet
              </h3>
              <button
                onClick={() => setShowConvertModal(false)}
                className="text-gray-400 hover:text-gray-600 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleConvertSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Source Role Wallet
                </label>
                <select
                  value={convertRole || ''}
                  onChange={e => {
                    const nextRole = e.target.value;
                    setConvertRole(nextRole);
                    const nextAvail = Number(wallet.generatedBreakdown[nextRole]?.withdrawable || 0);
                    setConvertAmount(nextAvail > 0 ? String(nextAvail) : '');
                    setConvertMessage(null);
                  }}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-purple-500 focus:outline-none font-medium"
                >
                  {earnerRolesWithFunds.map(roleKey => {
                    const avail = Number(wallet.generatedBreakdown[roleKey]?.withdrawable || 0);
                    return (
                      <option key={roleKey} value={roleKey}>
                        {ROLE_NAMES[roleKey] || roleKey} — KES {avail.toLocaleString()}
                      </option>
                    );
                  })}
                </select>
              </div>

              <p className="text-xs text-gray-600">
                Transfer cleared funds from your <strong>{ROLE_NAMES[convertRole] || convertRole}</strong> wallet into your Main Wallet (0 fees).
              </p>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-gray-700">
                    Amount to Transfer (Max: KES {Number(wallet.generatedBreakdown[convertRole]?.withdrawable || 0).toLocaleString()})
                  </label>
                  <button
                    type="button"
                    onClick={() => setConvertAmount(String(wallet.generatedBreakdown[convertRole]?.withdrawable || 0))}
                    className="text-[11px] font-bold text-purple-600 hover:underline"
                  >
                    Max
                  </button>
                </div>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs text-gray-500 font-bold">KES</span>
                  <input
                    type="number"
                    min="1"
                    max={wallet.generatedBreakdown[convertRole]?.withdrawable || 0}
                    step="any"
                    value={convertAmount}
                    onChange={e => setConvertAmount(e.target.value)}
                    required
                    className="w-full pl-12 pr-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none"
                  />
                </div>
              </div>

              {convertMessage && (
                <div className={`text-xs p-3 rounded-lg border ${convertMessage.type === 'success'
                  ? 'bg-green-50 text-green-800 border-green-200'
                  : 'bg-red-50 text-red-700 border-red-200'
                  }`}>
                  {convertMessage.text}
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowConvertModal(false)}
                  className="flex-1 py-2 text-sm font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={convertSubmitting || !convertAmount || Number(convertAmount) <= 0 || Number(convertAmount) > Number(wallet.generatedBreakdown[convertRole]?.withdrawable || 0)}
                  className="flex-1 py-2 text-sm font-semibold text-white bg-purple-600 hover:bg-purple-700 rounded-lg disabled:opacity-50"
                >
                  {convertSubmitting ? 'Transferring...' : 'Confirm Transfer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Deposit Form ──────────────────────────────────── */}
      {showDepositForm && (
        <div className="bg-white border border-emerald-200 rounded-xl p-5 shadow-sm space-y-4">
          <h3 className="font-semibold text-gray-800 flex items-center gap-2">
            <ArrowDownCircle size={18} className="text-emerald-600" />
            Fund Your Wallet via Deposit
          </h3>

          {loadingDepositMethods ? (
            <div className="text-sm text-gray-500 py-2">Loading payment options...</div>
          ) : depositPaymentMethods.length === 0 ? (
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 text-sm text-yellow-800 flex gap-2">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <span>No deposit methods are currently available. Please contact support.</span>
            </div>
          ) : (
            <>
              {/* Payment method selector */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {depositPaymentMethods.map(method => (
                  <button
                    key={method.code}
                    type="button"
                    onClick={() => { setDepositMethod(method.code); setDepositSuccess(null); setStkPaymentId(null); setProofFile(null); setProofPreview(null); setDepositProofUrl(''); if (proofInputRef.current) proofInputRef.current.value = ''; }}
                    className={`flex items-center gap-3 p-3 rounded-xl border-2 text-left transition ${depositMethod === method.code
                      ? 'border-emerald-500 bg-emerald-50'
                      : 'border-gray-200 bg-white hover:border-emerald-300'
                      }`}
                  >
                    <span className="w-8 h-8 rounded-lg bg-emerald-100 flex items-center justify-center shrink-0">
                      {method.type === 'automated_gateway' ? <Zap size={16} className="text-emerald-600" /> :
                        method.code?.includes('bank') ? <Building2 size={16} className="text-blue-600" /> :
                          method.code?.includes('mpesa') || method.code?.includes('stk') ? <Smartphone size={16} className="text-green-600" /> :
                            <Banknote size={16} className="text-gray-600" />}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-gray-900 truncate">{method.name}</p>
                      {method.badgeText && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 font-bold">{method.badgeText}</span>
                      )}
                    </div>
                  </button>
                ))}
              </div>

              {/* Selected method details */}
              {selectedDepositMethod && (
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-sm text-blue-900 space-y-1">
                  {isSTK ? (
                    <div className="flex gap-2 items-start">
                      <Zap size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                      <span>Enter the amount below and your M-Pesa phone number. You'll receive an STK push prompt — enter your PIN to complete the top-up instantly.</span>
                    </div>
                  ) : (
                    <>
                      <div className="flex gap-2 items-start">
                        <Info size={16} className="shrink-0 mt-0.5" />
                        <div>
                          {selectedDepositMethod.paybillOrTill && (
                            <p>
                              Send to <strong>{selectedDepositMethod.accountName || 'COMRADES360'}</strong>
                              {' '}({selectedDepositMethod.paybillOrTill.length <= 6 ? 'Till' : 'Paybill'}: <strong>{selectedDepositMethod.paybillOrTill}</strong>)
                              {selectedDepositMethod.accountNumber && <>, Account: <strong>{selectedDepositMethod.accountNumber}</strong></>}
                            </p>
                          )}
                          {selectedDepositMethod.instructions && (
                            <p className="mt-1 whitespace-pre-line text-blue-800">{selectedDepositMethod.instructions}</p>
                          )}
                          {!selectedDepositMethod.paybillOrTill && !selectedDepositMethod.instructions && (
                            <p>Use this method to fund your wallet. Submit your payment reference after sending.</p>
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}

              <form onSubmit={handleDepositSubmit} className="space-y-3">
                {/* Amount */}
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Amount (KES)</label>
                  <input
                    type="number" min="10" step="1"
                    value={depositAmount}
                    onChange={e => setDepositAmount(e.target.value)}
                    required
                    placeholder="e.g. 500"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400"
                  />
                </div>

                {/* STK Push: phone number field */}
                {isSTK && (
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">M-Pesa Phone Number</label>
                    <input
                      type="tel"
                      value={depositPhone}
                      onChange={e => setDepositPhone(e.target.value)}
                      placeholder="07XXXXXXXX or 01XXXXXXXX"
                      required
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400"
                    />
                  </div>
                )}

                {/* Manual: reference code + proof upload */}
                {!isSTK && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">
                        {selectedDepositMethod?.code?.includes('bank') ? 'Transaction / Reference Number' : 'M-Pesa / Reference Code'}
                      </label>
                      <input
                        type="text"
                        value={depositRef}
                        onChange={e => setDepositRef(e.target.value)}
                        placeholder="e.g. QKL1ABCDEF"
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400"
                      />
                      <p className="text-xs text-gray-500 mt-1">From your payment confirmation SMS or receipt</p>
                    </div>

                    {/* Proof upload — shown for all manual methods; required only if flagged */}
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">
                        📷 Payment Screenshot{' '}
                        {selectedDepositMethod?.requireProofUpload
                          ? <span className="text-red-500">*</span>
                          : <span className="text-gray-400">(recommended)</span>}
                      </label>

                      {/* Hidden file input */}
                      <input
                        ref={proofInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif,.pdf"
                        className="hidden"
                        onChange={handleProofFileChange}
                      />

                      {/* Drop zone / picker button */}
                      {!proofPreview ? (
                        <button
                          type="button"
                          onClick={() => proofInputRef.current?.click()}
                          className="w-full border-2 border-dashed border-gray-300 hover:border-emerald-400 rounded-xl py-6 flex flex-col items-center gap-2 text-gray-500 hover:text-emerald-600 transition cursor-pointer bg-gray-50 hover:bg-emerald-50"
                        >
                          <Upload size={22} />
                          <span className="text-sm font-medium">Click to upload screenshot</span>
                          <span className="text-xs text-gray-400">JPG, PNG, WEBP or PDF · Max 10 MB</span>
                        </button>
                      ) : (
                        <div className="relative rounded-xl overflow-hidden border border-emerald-300 bg-emerald-50">
                          <img
                            src={proofPreview}
                            alt="Payment proof preview"
                            className="w-full max-h-48 object-contain"
                          />
                          {uploadingProof && (
                            <div className="absolute inset-0 bg-white/70 flex items-center justify-center">
                              <div className="flex items-center gap-2 text-sm text-emerald-700 font-semibold">
                                <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                                </svg>
                                Uploading...
                              </div>
                            </div>
                          )}
                          <div className="flex items-center justify-between px-3 py-2 bg-emerald-50 border-t border-emerald-200">
                            <span className="text-xs text-emerald-700 font-medium truncate max-w-[70%]">
                              {proofFile?.name}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setProofFile(null);
                                setProofPreview(null);
                                setDepositProofUrl('');
                                if (proofInputRef.current) proofInputRef.current.value = '';
                              }}
                              className="text-xs text-red-500 hover:text-red-700 font-semibold flex items-center gap-1"
                            >
                              ✕ Remove
                            </button>
                          </div>
                        </div>
                      )}

                      {!proofFile && !depositProofUrl && selectedDepositMethod?.requireProofUpload && (
                        <p className="text-xs text-red-500 mt-1">A payment screenshot is required for this method.</p>
                      )}
                      {!proofFile && !depositProofUrl && !selectedDepositMethod?.requireProofUpload && (
                        <p className="text-xs text-gray-400 mt-1">Uploading a screenshot speeds up verification.</p>
                      )}
                    </div>
                  </>
                )}

                {depositSuccess && (
                  <div className={`text-sm px-3 py-2 rounded-lg ${depositSuccess.startsWith('❌')
                    ? 'bg-red-50 text-red-700 border border-red-200'
                    : 'bg-green-50 text-green-800 border border-green-200'
                    }`}>
                    {depositSuccess}
                    {stkPolling && <span className="ml-2 text-xs text-gray-500 animate-pulse">Waiting for confirmation...</span>}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={
                    depositSubmitting ||
                    stkPolling ||
                    uploadingProof ||
                    !depositAmount ||
                    !depositMethod ||
                    (!isSTK && selectedDepositMethod?.requireProofUpload && !proofFile && !depositProofUrl)
                  }
                  className="w-full bg-emerald-600 text-white py-2.5 rounded-lg text-sm font-semibold hover:bg-emerald-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition"
                >
                  {uploadingProof ? 'Uploading screenshot...' :
                    depositSubmitting ? 'Processing...' :
                      stkPolling ? 'Waiting for M-Pesa confirmation...' :
                        isSTK ? '📲 Send M-Pesa Prompt' : 'Submit Deposit Request'}
                </button>
              </form>
            </>
          )}
        </div>
      )}

      {/* ── Withdrawal Form ───────────────────────────────── */}
      {showWithdrawForm && (
        <div className="bg-white border border-blue-200 rounded-xl p-5 shadow-sm space-y-5">
          <h3 className="font-semibold text-gray-800 flex items-center gap-2">
            <ArrowUpCircle size={18} className="text-blue-600" />
            Withdraw Available Balance
          </h3>

          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-sm text-blue-800 flex gap-2">
            <Info size={16} className="shrink-0 mt-0.5" />
            <span>
              Available: <strong>KES {Number(wallet.balance).toLocaleString()}</strong> · Minimum withdrawal is KES 100.
              Funds will be sent to your chosen account within 24 hours.
            </span>
          </div>

          <form onSubmit={handleWithdrawSubmit} className="space-y-5">
            {/* Amount */}
            <div>
              <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-1">Amount (KES)</label>
              <input
                type="number" min="100" max={wallet.balance} step="1"
                value={withdrawAmount}
                onChange={e => setWithdrawAmount(e.target.value)}
                required
                placeholder="e.g. 500"
                className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
              />
              {withdrawAmount && Number(withdrawAmount) > wallet.balance && (
                <p className="text-xs text-red-500 mt-1">Amount exceeds available balance.</p>
              )}
            </div>

            {/* Fee breakdown — shown when amount is valid */}
            {withdrawAmount && Number(withdrawAmount) >= 100 && (
              <div className={`rounded-xl border px-4 py-3 text-sm transition-all ${withdrawFee > 0 ? 'bg-orange-50 border-orange-200' : 'bg-green-50 border-green-200'}`}>
                {fetchingFee ? (
                  <p className="text-xs text-gray-400 animate-pulse">Calculating fee...</p>
                ) : (
                  <div className="flex flex-wrap gap-4 items-center justify-between">
                    <div className="flex items-center gap-4 flex-wrap">
                      <div>
                        <p className="text-[10px] text-gray-400 uppercase font-semibold tracking-wide">Withdraw</p>
                        <p className="font-bold text-gray-800">KES {Number(withdrawAmount).toLocaleString()}</p>
                      </div>
                      {withdrawFee > 0 && (
                        <>
                          <span className="text-gray-300 text-lg">−</span>
                          <div>
                            <p className="text-[10px] text-orange-500 uppercase font-semibold tracking-wide">Transaction fee</p>
                            <p className="font-bold text-orange-600">KES {Number(withdrawFee).toLocaleString()}</p>
                          </div>
                          <span className="text-gray-300 text-lg">=</span>
                        </>
                      )}
                      <div>
                        <p className="text-[10px] text-green-600 uppercase font-semibold tracking-wide">You receive</p>
                        <p className="font-black text-green-700 text-base">KES {Number(withdrawNet).toLocaleString()}</p>
                      </div>
                    </div>
                    {withdrawFee === 0 && (
                      <span className="text-xs text-green-600 font-semibold">✓ No fee</span>
                    )}
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2">
                How would you like to receive the money?
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  {
                    code: 'mpesa',
                    label: 'M-Pesa',
                    sub: 'Send to mobile number',
                    icon: '📱',
                  },
                  {
                    code: 'bank',
                    label: 'Bank Transfer',
                    sub: 'Direct to bank account',
                    icon: '🏦',
                  },
                  {
                    code: 'mpesa_paybill',
                    label: 'M-Pesa Paybill',
                    sub: 'Send to paybill account',
                    icon: '🧾',
                  },
                ].map(opt => (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => { setWithdrawMethod(opt.code); setWithdrawSuccess(null); }}
                    className={`flex items-center gap-3 p-3 rounded-xl border-2 text-left transition ${withdrawMethod === opt.code
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-gray-200 bg-white hover:border-blue-300'
                      }`}
                  >
                    <span className="text-2xl">{opt.icon}</span>
                    <div>
                      <p className="text-sm font-semibold text-gray-800">{opt.label}</p>
                      <p className="text-xs text-gray-500">{opt.sub}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Dynamic fields per method */}
            {withdrawMethod === 'mpesa' && (
              <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-3">
                <p className="text-xs font-semibold text-gray-700 uppercase tracking-wide">M-Pesa Details</p>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">M-Pesa Phone Number <span className="text-red-500">*</span></label>
                  <input
                    type="tel"
                    value={withdrawPhone}
                    onChange={e => setWithdrawPhone(e.target.value)}
                    required
                    placeholder="07XXXXXXXX or 2547XXXXXXXX"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                  />
                  <p className="text-xs text-gray-400 mt-1">The registered M-Pesa number that will receive the funds.</p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Account Holder Name <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    value={withdrawAccountName}
                    onChange={e => setWithdrawAccountName(e.target.value)}
                    required
                    placeholder="Full name as registered on M-Pesa"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                  />
                </div>
              </div>
            )}

            {withdrawMethod === 'mpesa_paybill' && (
              <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-3">
                <p className="text-xs font-semibold text-gray-700 uppercase tracking-wide">M-Pesa Paybill Details</p>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Paybill Number <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    value={withdrawPhone}
                    onChange={e => setWithdrawPhone(e.target.value)}
                    required
                    placeholder="e.g. 123456"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Account Number <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    value={withdrawBankAccount}
                    onChange={e => setWithdrawBankAccount(e.target.value)}
                    required
                    placeholder="Account number for the paybill"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Account Holder Name <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    value={withdrawAccountName}
                    onChange={e => setWithdrawAccountName(e.target.value)}
                    required
                    placeholder="Name on the paybill account"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                  />
                </div>
              </div>
            )}

            {withdrawMethod === 'bank' && (
              <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-3">
                <p className="text-xs font-semibold text-gray-700 uppercase tracking-wide">Bank Transfer Details</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Bank Name <span className="text-red-500">*</span></label>
                    <input
                      type="text"
                      value={withdrawBankName}
                      onChange={e => setWithdrawBankName(e.target.value)}
                      required
                      placeholder="e.g. Equity Bank, KCB, Co-op"
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Account Number <span className="text-red-500">*</span></label>
                    <input
                      type="text"
                      value={withdrawBankAccount}
                      onChange={e => setWithdrawBankAccount(e.target.value)}
                      required
                      placeholder="e.g. 0123456789"
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Account Holder Name <span className="text-red-500">*</span></label>
                    <input
                      type="text"
                      value={withdrawAccountName}
                      onChange={e => setWithdrawAccountName(e.target.value)}
                      required
                      placeholder="Full name as on bank account"
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Branch (optional)</label>
                    <input
                      type="text"
                      value={withdrawBankBranch}
                      onChange={e => setWithdrawBankBranch(e.target.value)}
                      placeholder="e.g. Westlands Branch"
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                    />
                  </div>
                </div>
              </div>
            )}

            {withdrawSuccess && (
              <div className={`text-sm px-4 py-3 rounded-xl border font-medium ${withdrawSuccess.startsWith('❌')
                ? 'bg-red-50 text-red-700 border-red-200'
                : 'bg-green-50 text-green-800 border-green-200'
                }`}>
                {withdrawSuccess}
              </div>
            )}

            <button
              type="submit"
              disabled={
                withdrawSubmitting ||
                !withdrawAmount ||
                !withdrawMethod ||
                Number(withdrawAmount) > wallet.balance ||
                Number(withdrawAmount) < 100 ||
                (withdrawMethod === 'mpesa' && (!withdrawPhone.trim() || !withdrawAccountName.trim())) ||
                (withdrawMethod === 'mpesa_paybill' && (!withdrawPhone.trim() || !withdrawBankAccount.trim() || !withdrawAccountName.trim())) ||
                (withdrawMethod === 'bank' && (!withdrawBankName.trim() || !withdrawBankAccount.trim() || !withdrawAccountName.trim()))
              }
              className="w-full bg-blue-600 text-white py-3 rounded-xl text-sm font-semibold hover:bg-blue-700 disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed transition"
            >
              {withdrawSubmitting ? 'Submitting request...' : `Request Withdrawal${withdrawAmount && withdrawMethod ? ` — KES ${Number(withdrawAmount).toLocaleString()}` : ''}`}
            </button>
          </form>
        </div>
      )}

      {/* ── Transaction History ───────────────────────────── */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between">
          <h3 className="font-bold text-gray-900 text-sm">Customer Wallet Ledger</h3>
          <span className="text-xs text-gray-500 font-mono">{transactions.length} records</span>
        </div>

        {transactions.length === 0 ? (
          <div className="py-12 text-center text-gray-500">
            <WalletIcon size={32} className="mx-auto mb-2 opacity-30" />
            <p className="text-sm font-medium">No transactions yet</p>
            <p className="text-xs text-gray-400 mt-1">Fund your wallet or transfer system earnings to get started</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-50">
            {transactions.map(tx => (
              <div key={tx.id} className="flex items-center justify-between px-5 py-3 hover:bg-gray-50 transition">
                <div className="flex items-center gap-3">
                  <div className={`rounded-full p-2 ${tx.type === 'credit' ? 'bg-green-100' : 'bg-red-100'}`}>
                    {tx.type === 'credit'
                      ? <ArrowDownCircle size={16} className="text-green-600" />
                      : <ArrowUpCircle size={16} className="text-red-500" />
                    }
                  </div>
                  <div>
                    <p className="text-sm text-gray-900 font-semibold line-clamp-1">{tx.description || 'Transaction'}</p>
                    <p className="text-xs text-gray-500">
                      {new Date(tx.createdAt).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className={`text-sm font-bold ${tx.type === 'credit' ? 'text-green-700' : 'text-red-600'}`}>
                    {tx.type === 'credit' ? '+' : '-'}KES {Number(tx.amount).toLocaleString()}
                  </span>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${TX_STATUS_STYLES[tx.status] || 'bg-gray-100 text-gray-600'}`}>
                    {TX_STATUS_LABELS[tx.status] || tx.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
