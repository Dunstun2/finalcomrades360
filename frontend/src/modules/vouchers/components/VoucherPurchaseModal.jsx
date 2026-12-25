import React, { useState, useEffect, useRef } from 'react';
import {
  X, Check, Copy, Gift, ShieldCheck, Smartphone, Wallet,
  Sparkles, Clock, AlertCircle, ArrowRight, Loader2, CheckCircle2,
  Upload, Eye, FileImage, Phone, Info
} from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import voucherApi from '../services/voucherApi';
import api from '../../../services/api';
import paymentMethodApi from '@/shared/services/paymentMethodApi';
import { compressImage } from '@/utils/compression';

const VoucherPurchaseModal = ({ pkg, isOpen, onClose, initialIsGift = false }) => {
  const { user } = useAuth();
  const [isGift, setIsGift] = useState(initialIsGift);
  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');

  // Gift fields
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [giftMessage, setGiftMessage] = useState('');

  const [paymentMethod, setPaymentMethod] = useState('mpesa_manual');
  const [walletBalance, setWalletBalance] = useState(null);
  const [step, setStep] = useState('form'); // 'form' | 'processing' | 'success' | 'error' | 'pending_verification'
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [purchasedVoucher, setPurchasedVoucher] = useState(null);
  const [copied, setCopied] = useState(false);

  // Manual payment fields
  const [proofFile, setProofFile] = useState(null);
  const [proofPreview, setProofPreview] = useState(null);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [proofUrl, setProofUrl] = useState(null);
  const [proofUploadError, setProofUploadError] = useState('');
  const fileInputRef = useRef(null);
  const uploadSeqRef = useRef(0);
  const uploadPromiseRef = useRef(null);

  const pollIntervalRef = useRef(null);

  // M-Pesa till/paybill info — fallback defaults
  const MPESA_TILL = process.env.REACT_APP_MPESA_TILL || '174379';
  const MPESA_PAYBILL = process.env.REACT_APP_MPESA_PAYBILL || '400200';

  const [availableMethods, setAvailableMethods] = useState([]);
  const [loadingMethods, setLoadingMethods] = useState(true);

  // Load active payment methods for vouchers dynamically
  useEffect(() => {
    if (!isOpen || !pkg) return;
    let isMounted = true;
    setLoadingMethods(true);
    paymentMethodApi.getAvailable({ scope: 'vouchers', amount: pkg.purchasePrice })
      .then(res => {
        if (isMounted && res.data?.success && res.data.data) {
          const fetched = res.data.data;
          setAvailableMethods(fetched);
          if (fetched.length > 0) {
            const hasManual = fetched.some(m => m.type === 'manual_verification' || m.code === 'mpesa_till' || m.code === 'mpesa_paybill');
            if (hasManual) {
              setPaymentMethod('mpesa_manual');
            } else if (fetched.some(m => m.code === 'wallet')) {
              setPaymentMethod('wallet');
            } else {
              setPaymentMethod(fetched[0].code);
            }
          }
        }
      })
      .catch(err => {
        console.error('Failed to load voucher payment methods:', err);
      })
      .finally(() => {
        if (isMounted) setLoadingMethods(false);
      });
    return () => { isMounted = false; };
  }, [isOpen, pkg?.id, pkg?.purchasePrice]);

  const activeManualMethod = availableMethods.find(m => m.type === 'manual_verification' || m.code === 'mpesa_till' || m.code === 'mpesa_paybill') || availableMethods[0];
  const activeTill = activeManualMethod?.paybillOrTill || MPESA_TILL;
  const activeAccountName = activeManualMethod?.accountName || 'COMRADES360';
  const isWalletEnabled = availableMethods.length === 0 || availableMethods.some(m => m.code === 'wallet');
  const isManualEnabled = availableMethods.length === 0 || availableMethods.some(m => m.type === 'manual_verification' || m.code === 'mpesa_till' || m.code === 'mpesa_paybill');

  // Prefill user details if available
  useEffect(() => {
    if (user) {
      setBuyerName(user.name || `${user.firstName || ''} ${user.lastName || ''}`.trim() || '');
      setBuyerPhone(user.phone || '');
      setBuyerEmail(user.email || '');

      // Fetch wallet balance
      api.get('/wallet')
        .then(res => {
          const bal = res.data?.balance ?? res.data?.data?.balance ?? 0;
          setWalletBalance(Number(bal) || 0);
        })
        .catch(() => { });
    }
  }, [user]);

  useEffect(() => {
    setIsGift(initialIsGift);
  }, [initialIsGift]);

  useEffect(() => {
    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, []);

  if (!isOpen || !pkg) return null;

  const bonusAmount = Number((pkg.spendingValue - pkg.purchasePrice).toFixed(2));

  const startProofUpload = (file, seq) => {
    const promise = (async () => {
      if (seq === uploadSeqRef.current) {
        setUploadingProof(true);
        setProofUploadError('');
      }
      try {
        let fileToUpload = file;
        let skipServerCompress = false;

        if (file.type?.startsWith('image/') && !file.type.includes('gif')) {
          try {
            fileToUpload = await compressImage(file, {
              maxSizeMB: 0.25,
              maxWidthOrHeight: 1400,
              quality: 0.8,
              preferWebP: false
            });
            skipServerCompress = fileToUpload.size <= 400 * 1024;
          } catch {
            fileToUpload = file;
          }
        }

        const formData = new FormData();
        formData.append('file', fileToUpload);
        formData.append('folder', 'voucher-payments');

        const query = skipServerCompress ? '?skipCompress=1' : '';
        const res = await api.post(`/upload${query}`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
          timeout: 25000
        });
        const url = res.data?.url || res.data?.data?.url || res.data?.filePath || null;
        if (!url) throw new Error('Upload succeeded without file URL.');

        if (seq === uploadSeqRef.current) {
          setProofUrl(url);
        }
        return url;
      } catch (err) {
        console.warn('Screenshot upload failed:', err.message);
        if (seq === uploadSeqRef.current) {
          setProofUploadError('Screenshot upload failed — will retry on submit.');
        }
        return null;
      } finally {
        if (seq === uploadSeqRef.current) {
          setUploadingProof(false);
        }
      }
    })();

    uploadPromiseRef.current = promise;
    return promise;
  };

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/') && file.type !== 'application/pdf') {
      setErrorMessage('Please upload an image file (JPG, PNG) or PDF.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMessage('File size must be under 10MB.');
      return;
    }

    const seq = ++uploadSeqRef.current;
    setProofFile(file);
    setProofUrl(null);
    setProofUploadError('');
    setErrorMessage('');

    // Create preview for images
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        if (seq === uploadSeqRef.current) setProofPreview(ev.target.result);
      };
      reader.readAsDataURL(file);
    } else {
      setProofPreview(null);
    }

    // Compress and begin uploading immediately so Submit is near-instant
    startProofUpload(file, seq);
  };

  const handleStartPurchase = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    if (!buyerName.trim()) {
      setErrorMessage('Please enter your full name.');
      return;
    }
    if (!buyerPhone.trim()) {
      setErrorMessage('Please enter your phone number.');
      return;
    }
    if (isGift && (!recipientName.trim() || !recipientPhone.trim())) {
      setErrorMessage('Please provide recipient name and phone number for the gift.');
      return;
    }

    if (paymentMethod === 'wallet' && (walletBalance === null || walletBalance < pkg.purchasePrice)) {
      setErrorMessage(`Insufficient wallet balance (KES ${walletBalance || 0}). Please select M-Pesa.`);
      return;
    }

    if (paymentMethod === 'mpesa_manual' && !proofFile) {
      setErrorMessage('Please upload your M-Pesa payment screenshot before submitting.');
      return;
    }

    setLoading(true);
    setStep('processing');
    setStatusMessage(
      paymentMethod === 'wallet'
        ? 'Processing wallet payment...'
        : (proofUrl ? 'Submitting voucher purchase...' : 'Uploading payment screenshot...')
    );

    try {
      let uploadedProofUrl = proofUrl;

      // For manual payment, await pre-upload or upload now if not yet uploaded
      if (paymentMethod === 'mpesa_manual' && proofFile && !uploadedProofUrl) {
        setStatusMessage('Uploading payment screenshot...');
        uploadedProofUrl = uploadPromiseRef.current
          ? await uploadPromiseRef.current
          : null;
        if (!uploadedProofUrl) {
          uploadedProofUrl = await startProofUpload(proofFile, uploadSeqRef.current);
        }
        if (!uploadedProofUrl) {
          setStep('error');
          setErrorMessage('Could not upload payment screenshot. Please check your connection and try again.');
          setLoading(false);
          return;
        }
      }

      setStatusMessage('Submitting payment for verification...');

      const payload = {
        packageId: pkg.id,
        buyerName: buyerName.trim(),
        buyerPhone: buyerPhone.trim(),
        buyerEmail: buyerEmail.trim() || null,
        isGift,
        recipientName: isGift ? recipientName.trim() : null,
        recipientPhone: isGift ? recipientPhone.trim() : null,
        recipientEmail: isGift ? (recipientEmail.trim() || null) : null,
        giftMessage: isGift ? (giftMessage.trim() || null) : null,
        paymentMethod,
        ...(paymentMethod === 'mpesa_manual' && { paymentProofUrl: uploadedProofUrl })
      };

      const res = await voucherApi.initiatePurchase(payload);

      if (res.data?.success) {
        if (paymentMethod === 'wallet') {
          setPurchasedVoucher(res.data.data);
          setStep('success');
          setLoading(false);
        } else {
          setPurchasedVoucher(res.data.data);
          setStep('pending_verification');
          setLoading(false);
        }
      } else {
        setStep('error');
        setErrorMessage(res.data?.message || 'Failed to initiate purchase.');
        setLoading(false);
      }
    } catch (err) {
      setStep('error');
      setErrorMessage(err.response?.data?.message || err.message || 'Error processing purchase.');
      setLoading(false);
    }
  };

  const copyVoucherCode = () => {
    if (purchasedVoucher?.code) {
      navigator.clipboard.writeText(purchasedVoucher.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-100 dark:border-slate-800 overflow-hidden max-h-[90vh] flex flex-col">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400">
              {isGift ? <Gift className="w-5 h-5" /> : <Sparkles className="w-5 h-5" />}
            </span>
            <div>
              <h3 className="font-semibold text-slate-900 dark:text-white text-base">
                {isGift ? 'Gift a Voucher to Friend' : 'Purchase Stored-Value Voucher'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">{pkg.name}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5">
          {step === 'form' && (
            <form onSubmit={handleStartPurchase} className="space-y-4">

              {/* Value Summary Card */}
              <div className="p-4 rounded-xl bg-gradient-to-br from-emerald-500/10 via-teal-500/5 to-cyan-500/10 border border-emerald-500/20">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">You Pay</span>
                    <p className="text-xl font-bold text-slate-900 dark:text-white">KES {Number(pkg.purchasePrice).toLocaleString()}</p>
                  </div>
                  <div className="text-center">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300">
                      +{pkg.bonusRate}% FREE
                    </span>
                    <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold mt-0.5">
                      +KES {bonusAmount.toLocaleString()} Bonus
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Spending Value</span>
                    <p className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400">KES {Number(pkg.spendingValue).toLocaleString()}</p>
                  </div>
                </div>
              </div>

              {/* Mode Toggle */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                <button
                  type="button"
                  onClick={() => setIsGift(false)}
                  className={`py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 ${!isGift
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                >
                  <Sparkles className="w-3.5 h-3.5" /> For Myself
                </button>
                <button
                  type="button"
                  onClick={() => setIsGift(true)}
                  className={`py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 ${isGift
                    ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                >
                  <Gift className="w-3.5 h-3.5" /> Gift to Friend
                </button>
              </div>

              {/* Buyer Details */}
              <div className="space-y-3">
                <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  Your Details (Buyer)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Your Full Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Brian Ochieng"
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Phone Number *</label>
                    <input
                      type="tel"
                      required
                      placeholder="0712345678"
                      value={buyerPhone}
                      onChange={(e) => setBuyerPhone(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Email Address (Optional)</label>
                  <input
                    type="email"
                    placeholder="brian@gmail.com"
                    value={buyerEmail}
                    onChange={(e) => setBuyerEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>
              </div>

              {/* Gift Details (Conditional) */}
              {isGift && (
                <div className="space-y-3 p-4 bg-emerald-50/50 dark:bg-emerald-950/20 rounded-xl border border-emerald-500/20 animate-fadeIn">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">
                    <Gift className="w-4 h-4" /> Recipient Details
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Friend's Name *</label>
                      <input
                        type="text"
                        required={isGift}
                        placeholder="e.g. Stacy Mwangi"
                        value={recipientName}
                        onChange={(e) => setRecipientName(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Friend's WhatsApp / Phone *</label>
                      <input
                        type="tel"
                        required={isGift}
                        placeholder="0798765432"
                        value={recipientPhone}
                        onChange={(e) => setRecipientPhone(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Gift Message (Optional)</label>
                    <textarea
                      rows={2}
                      placeholder="Happy Birthday! Enjoy lunch or shopping on me!"
                      value={giftMessage}
                      onChange={(e) => setGiftMessage(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 outline-none resize-none"
                    />
                  </div>
                </div>
              )}

              {/* Payment Method Selector */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  Payment Method
                </label>
                <div className={`grid ${user && isWalletEnabled ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'} gap-2.5`}>
                  {/* M-Pesa Manual / Till Payment */}
                  {isManualEnabled && (
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('mpesa_manual')}
                      className={`p-3 rounded-xl border text-left transition-all flex items-center gap-2.5 ${paymentMethod === 'mpesa_manual'
                        ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-100 ring-2 ring-emerald-500/20'
                        : 'border-slate-200 dark:border-slate-700 hover:border-slate-300'
                        }`}
                    >
                      <div className="flex-shrink-0 w-8 h-8 flex items-center justify-center rounded-xl bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-400">
                        <Upload className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-white">
                          {activeManualMethod?.name || 'M-Pesa Buy Goods Till'}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Till {activeTill} {activeAccountName ? `• ${activeAccountName}` : ''} & upload receipt
                        </p>
                      </div>
                    </button>
                  )}

                  {/* Wallet Balance (for logged in users) */}
                  {user && isWalletEnabled && (
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('wallet')}
                      disabled={walletBalance !== null && walletBalance < pkg.purchasePrice}
                      className={`p-3 rounded-xl border text-left transition-all flex items-center gap-2.5 ${paymentMethod === 'wallet'
                        ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-100 ring-2 ring-emerald-500/20'
                        : 'border-slate-200 dark:border-slate-700 hover:border-slate-300'
                        } ${walletBalance !== null && walletBalance < pkg.purchasePrice ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      <div className="flex-shrink-0 w-8 h-8 flex items-center justify-center rounded-xl bg-teal-100 dark:bg-teal-900/50 text-teal-600 dark:text-teal-400">
                        <Wallet className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-white">Wallet Balance</p>
                        <p className="text-[11px] text-slate-500">
                          {walletBalance !== null ? `KES ${Number(walletBalance).toLocaleString()}` : 'Loading...'}
                        </p>
                      </div>
                    </button>
                  )}
                </div>
              </div>

              {/* Manual Payment Instructions (shown when mpesa_manual selected) */}
              {paymentMethod === 'mpesa_manual' && isManualEnabled && (
                <div className="space-y-3 p-4 rounded-xl border border-amber-200 dark:border-amber-800/50 bg-amber-50/50 dark:bg-amber-950/20 animate-fadeIn">
                  <div className="flex items-center gap-1.5">
                    <Phone className="w-4 h-4 text-amber-600" />
                    <span className="text-xs font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wider">
                      {activeManualMethod?.name || 'M-Pesa Payment'} Instructions
                    </span>
                  </div>

                  <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                    <div className="flex items-start gap-2">
                      <span className="flex-shrink-0 w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 font-bold text-[10px] flex items-center justify-center">1</span>
                      <span>Open <strong>M-Pesa</strong> → <strong>Lipa na M-Pesa</strong> → <strong>Buy Goods</strong></span>
                    </div>
                    <div className="flex items-start gap-2">
                      <span className="flex-shrink-0 w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 font-bold text-[10px] flex items-center justify-center">2</span>
                      <span>Enter Till Number: <strong className="text-emerald-700 dark:text-emerald-400 font-mono text-sm">{activeTill}</strong></span>
                    </div>
                    {activeAccountName && (
                      <div className="flex items-start gap-2 bg-emerald-50 dark:bg-emerald-950/40 p-2 rounded-lg border border-emerald-200 dark:border-emerald-800">
                        <span className="flex-shrink-0 w-5 h-5 rounded-full bg-emerald-600 text-white font-bold text-[10px] flex items-center justify-center">✓</span>
                        <span className="text-emerald-950 dark:text-emerald-200 font-medium">
                          Verify Recipient Name shows: <strong className="font-bold underline text-emerald-900 dark:text-emerald-100">{activeAccountName}</strong>
                        </span>
                      </div>
                    )}
                    <div className="flex items-start gap-2">
                      <span className="flex-shrink-0 w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 font-bold text-[10px] flex items-center justify-center">3</span>
                      <span>Amount: <strong className="text-emerald-700 dark:text-emerald-400">KES {Number(pkg.purchasePrice).toLocaleString()}</strong></span>
                    </div>
                    <div className="flex items-start gap-2">
                      <span className="flex-shrink-0 w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 font-bold text-[10px] flex items-center justify-center">4</span>
                      <span>Take a <strong>screenshot</strong> of the confirmation message showing <strong>{activeAccountName}</strong> and upload below</span>
                    </div>
                  </div>

                  {/* File Upload */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                      Upload Payment Screenshot *
                    </label>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*,.pdf"
                      onChange={handleFileSelect}
                      className="hidden"
                    />

                    {!proofFile ? (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full p-4 rounded-xl border-2 border-dashed border-amber-300 dark:border-amber-700 hover:border-amber-400 dark:hover:border-amber-600 text-center transition-colors bg-white dark:bg-slate-800"
                      >
                        <FileImage className="w-8 h-8 text-amber-400 mx-auto mb-2" />
                        <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Click to upload screenshot</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">JPG, PNG or PDF • Max 5MB</p>
                      </button>
                    ) : (
                      <div className="relative rounded-xl border border-emerald-200 dark:border-emerald-800 overflow-hidden bg-white dark:bg-slate-800">
                        {proofPreview ? (
                          <img src={proofPreview} alt="Payment proof" className="w-full max-h-40 object-contain p-2" />
                        ) : (
                          <div className="flex items-center gap-3 p-3">
                            <FileImage className="w-8 h-8 text-emerald-500" />
                            <div>
                              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 truncate max-w-[200px]">{proofFile.name}</p>
                              <p className="text-[11px] text-slate-400">{(proofFile.size / 1024).toFixed(0)} KB</p>
                            </div>
                          </div>
                        )}
                        <div className="absolute top-2 right-2 flex gap-1">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="p-1.5 rounded-lg bg-white/90 dark:bg-slate-900/90 text-slate-600 hover:text-slate-900 shadow text-[10px] font-bold"
                          >
                            Change
                          </button>
                          <button
                            type="button"
                            onClick={() => { uploadSeqRef.current++; uploadPromiseRef.current = null; setProofFile(null); setProofPreview(null); setProofUrl(null); setProofUploadError(''); setUploadingProof(false); }}
                            className="p-1.5 rounded-lg bg-white/90 dark:bg-slate-900/90 text-rose-500 hover:text-rose-700 shadow"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/30 border-t border-emerald-100 dark:border-emerald-900">
                          {uploadingProof ? (
                            <>
                              <Loader2 className="w-3 h-3 text-amber-600 animate-spin" />
                              <span className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">Optimizing & uploading screenshot...</span>
                            </>
                          ) : proofUrl ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">Screenshot uploaded & ready</span>
                            </>
                          ) : proofUploadError ? (
                            <>
                              <AlertCircle className="w-3 h-3 text-amber-600" />
                              <span className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">{proofUploadError}</span>
                            </>
                          ) : (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">Screenshot selected</span>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex items-start gap-2 p-2.5 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900">
                    <Info className="w-3.5 h-3.5 text-blue-500 flex-shrink-0 mt-0.5" />
                    <p className="text-[11px] text-blue-700 dark:text-blue-300">
                      Your voucher will be activated within 24 hours after admin verifies your payment. You'll receive a WhatsApp notification.
                    </p>
                  </div>
                </div>
              )}

              {/* Error Message */}
              {errorMessage && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Submit Button */}
              <button
                type="submit"
                disabled={loading || (paymentMethod === 'mpesa_manual' && !proofFile)}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold text-sm shadow-lg shadow-emerald-500/25 transition-all flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {paymentMethod === 'mpesa_manual' ? (
                  <>
                    <Upload className="w-4 h-4" />
                    <span>Submit Payment Proof</span>
                  </>
                ) : (
                  <>
                    <span>Pay KES {Number(pkg.purchasePrice).toLocaleString()} & Activate Voucher</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <div className="flex items-center justify-center gap-2 text-[11px] text-slate-400">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                <span>
                  {paymentMethod === 'mpesa_manual'
                    ? `Manual verification • Admin-approved activation • Valid for ${pkg.validityDays || 90} days`
                    : `Instant activation • 100% balance protected • Valid for ${pkg.validityDays || 90} days`
                  }
                </span>
              </div>
            </form>
          )}

          {/* Processing State */}
          {step === 'processing' && (
            <div className="py-12 text-center space-y-4">
              <div className="relative w-16 h-16 mx-auto">
                <div className="absolute inset-0 rounded-full border-4 border-emerald-200 dark:border-emerald-950 animate-ping opacity-75"></div>
                <div className="relative w-16 h-16 rounded-full border-4 border-emerald-500 border-t-transparent animate-spin flex items-center justify-center">
                  {paymentMethod === 'wallet'
                    ? <Wallet className="w-6 h-6 text-teal-600 dark:text-teal-400 animate-pulse" />
                    : <Upload className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
                  }
                </div>
              </div>
              <div className="space-y-1">
                <h4 className="text-base font-bold text-slate-900 dark:text-white">
                  {paymentMethod === 'wallet' ? 'Processing Wallet Payment...' : 'Submitting Payment Proof...'}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                  {statusMessage}
                </p>
              </div>
              <p className="text-[11px] text-slate-400">Please do not close this window.</p>
            </div>
          )}

          {/* Error State */}
          {step === 'error' && (
            <div className="py-8 text-center space-y-4">
              <div className="w-14 h-14 rounded-full bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
                <AlertCircle className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h4 className="text-base font-bold text-slate-900 dark:text-white">Payment Incomplete</h4>
                <p className="text-xs text-rose-600 dark:text-rose-400 max-w-xs mx-auto">{errorMessage}</p>
              </div>
              <button
                type="button"
                onClick={() => { setStep('form'); setErrorMessage(''); }}
                className="py-2.5 px-6 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold text-xs hover:opacity-90"
              >
                Try Again
              </button>
            </div>
          )}

          {/* Pending Verification State (Manual Payment) */}
          {step === 'pending_verification' && (
            <div className="py-4 space-y-5 animate-fadeIn">
              <div className="text-center space-y-1">
                <div className="w-14 h-14 rounded-full bg-amber-100 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
                  <Clock className="w-8 h-8" />
                </div>
                <h4 className="text-lg font-bold text-slate-900 dark:text-white">Payment Proof Submitted!</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                  {isGift
                    ? `Your gift voucher for ${purchasedVoucher?.recipientName || 'your friend'} will be activated after admin verifies your payment.`
                    : 'Your voucher will be activated within 24 hours after admin verifies your payment.'}
                </p>
              </div>

              {/* Locked Voucher Card */}
              <div className="p-5 rounded-2xl bg-gradient-to-br from-slate-500 via-slate-600 to-slate-800 text-white shadow-xl relative overflow-hidden opacity-80">
                <div className="absolute top-0 right-0 p-8 -mr-6 -mt-6 bg-white/10 rounded-full blur-xl pointer-events-none"></div>
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="bg-black/40 backdrop-blur-sm rounded-xl px-4 py-2 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-amber-400" />
                    <span className="text-xs font-bold text-amber-300">Pending Verification</span>
                  </div>
                </div>

                <div className="flex justify-between items-start mb-4 opacity-50">
                  <div>
                    <span className="text-[10px] tracking-widest uppercase opacity-75">Comrades360 Stored Credit</span>
                    <h5 className="font-extrabold text-lg text-slate-300">{pkg.name}</h5>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-white/20">
                    {pkg.applicableScope?.toUpperCase() || 'ALL STORE'}
                  </span>
                </div>

                <div className="bg-black/30 backdrop-blur-md rounded-xl p-3 text-center my-3 border border-white/10 opacity-50">
                  <span className="text-[10px] text-slate-300/80 uppercase tracking-widest block mb-0.5">Voucher Code</span>
                  <p className="font-mono text-2xl font-black tracking-wider text-slate-300">
                    {purchasedVoucher?.code || '••••-••••'}
                  </p>
                </div>

                <div className="flex justify-between items-center text-xs pt-1 border-t border-white/10 opacity-50">
                  <div>
                    <span className="block text-[10px] opacity-75">Balance (Pending)</span>
                    <span className="font-bold text-sm">KES {Number(pkg.spendingValue).toLocaleString()}</span>
                  </div>
                  <div className="text-right">
                    <span className="block text-[10px] opacity-75">Will Be Active In</span>
                    <span className="font-semibold text-xs text-amber-300">≤ 24 hours</span>
                  </div>
                </div>
              </div>

              {/* Info Steps */}
              <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900 space-y-2">
                <p className="text-xs font-bold text-blue-800 dark:text-blue-300">What happens next?</p>
                <div className="space-y-1.5 text-[11px] text-blue-700 dark:text-blue-400">
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0 mt-0.5" />
                    <span>Admin will verify your M-Pesa payment screenshot</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <Clock className="w-3.5 h-3.5 text-amber-500 flex-shrink-0 mt-0.5" />
                    <span>Voucher activated within <strong>24 hours</strong></span>
                  </div>
                  <div className="flex items-start gap-2">
                    <Smartphone className="w-3.5 h-3.5 text-blue-500 flex-shrink-0 mt-0.5" />
                    <span>You'll receive a <strong>WhatsApp notification</strong> once activated</span>
                  </div>
                </div>
              </div>

              {/* Copy code button (even though pending) */}
              {purchasedVoucher?.code && (
                <button
                  type="button"
                  onClick={copyVoucherCode}
                  className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'Code Copied!' : `Save Voucher Code: ${purchasedVoucher.code}`}</span>
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-slate-700 hover:opacity-90 text-white font-bold text-xs flex items-center justify-center gap-1.5"
              >
                <span>Got it, I'll Wait for Activation</span>
              </button>
            </div>
          )}

          {/* Success State */}
          {step === 'success' && purchasedVoucher && (
            <div className="py-4 space-y-5 animate-fadeIn">
              <div className="text-center space-y-1">
                <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <h4 className="text-lg font-bold text-slate-900 dark:text-white">Voucher Activated!</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {purchasedVoucher.isGift
                    ? `Gift sent to ${purchasedVoucher.recipientName}! They also received SMS & WhatsApp notification.`
                    : 'Your voucher is active and ready to spend at checkout.'}
                </p>
              </div>

              {/* Unique Voucher Code Card */}
              <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-600 via-teal-700 to-slate-900 text-white shadow-xl relative overflow-hidden">
                <div className="absolute top-0 right-0 p-8 -mr-6 -mt-6 bg-white/10 rounded-full blur-xl pointer-events-none"></div>

                <div className="flex justify-between items-start mb-4">
                  <div>
                    <span className="text-[10px] tracking-widest uppercase opacity-75">Comrades360 Stored Credit</span>
                    <h5 className="font-extrabold text-lg text-emerald-300">{pkg.name}</h5>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-white/20 backdrop-blur-sm">
                    {purchasedVoucher.applicableScope?.toUpperCase() || 'ALL STORE'}
                  </span>
                </div>

                <div className="bg-black/30 backdrop-blur-md rounded-xl p-3 text-center my-3 border border-white/10">
                  <span className="text-[10px] text-emerald-200/80 uppercase tracking-widest block mb-0.5">Your Unique Voucher Code</span>
                  <p className="font-mono text-2xl font-black tracking-wider text-emerald-300 select-all">
                    {purchasedVoucher.code}
                  </p>
                </div>

                <div className="flex justify-between items-center text-xs pt-1 border-t border-white/10 opacity-90">
                  <div>
                    <span className="block text-[10px] opacity-75">Available Balance</span>
                    <span className="font-bold text-sm">KES {Number(purchasedVoucher.currentBalance || pkg.spendingValue).toLocaleString()}</span>
                  </div>
                  <div className="text-right">
                    <span className="block text-[10px] opacity-75">Valid Until</span>
                    <span className="font-semibold text-xs">
                      {purchasedVoucher.expiresAt
                        ? new Date(purchasedVoucher.expiresAt).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' })
                        : '—'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={copyVoucherCode}
                  className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'Voucher Code Copied!' : 'Copy Voucher Code'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    window.location.href = purchasedVoucher.applicableScope === 'fastfood' ? '/fastfood' : '/marketplace';
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-1.5"
                >
                  <span>Start Shopping Now</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default VoucherPurchaseModal;
