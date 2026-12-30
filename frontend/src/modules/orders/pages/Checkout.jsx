import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { useCart } from '@/contexts/CartContext';
import { useAuth } from '@/contexts/AuthContext';
import LoadingSpinner from '@/shared/components/LoadingSpinner';
import userService from '@/modules/users/services/userService';
import paymentService from '@/modules/services/services/paymentService';
import { FaMapMarkerAlt, FaStore, FaEdit, FaSearch, FaArrowLeft, FaCheckCircle, FaPhone, FaShieldAlt, FaTrash, FaHome, FaShoppingBag } from 'react-icons/fa';
import api from '@/shared/services/api';
import { resolveImageUrl } from '@/utils/imageUtils';
import { formatPrice } from '@/utils/currency';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/shared/components/dialog';
import { formatKenyanPhoneInput, validateKenyanPhone, PHONE_VALIDATION_ERROR } from '@/utils/validation';
import { fastFoodService } from '@/modules/fastfood/services/fastFoodService';
import { findVariant, getVariantLabel, isSku } from '@/utils/variantUtils';
import PhoneVerification from '@/modules/auth/components/PhoneVerification';
import MpesaManualInstructions from '@/shared/components/MpesaManualInstructions';
import { getSocket } from '@/shared/services/socket';
import { calculateFastFoodSellerIncrementalFee } from '@/utils/deliveryFeeHelpers';
import { getFastFoodDeliveryFee } from '@/utils/fastFoodDeliveryFee';
import { useAlert } from '@/hooks/useAlert';
import AlertDialog from '@/shared/components/AlertDialog';
import paymentMethodApi from '@/shared/services/paymentMethodApi';
const getFastFoodSellerKey = (item) => {
  const fastFood = item?.fastFood || {};
  return fastFood.vendor || fastFood.vendorId || fastFood.sellerId || fastFood.userId || item.fastFoodId || item.id;
};

const getFastFoodBaseDeliveryFee = (item, systemRouteFee = null) => {
  if (item?.fastFood) {
    return getFastFoodDeliveryFee(item.fastFood, item.preparationChoice, systemRouteFee);
  }
  return Number(item?.deliveryFee ?? 0);
};

const buildFastFoodSellerQuantityMap = (items = []) => {
  const quantities = new Map();
  items
    .filter((item) => item.itemType === 'fastfood')
    .forEach((item) => {
      const sellerKey = `fastfood:${getFastFoodSellerKey(item)}`;
      const qty = Number(item.quantity || 0);
      quantities.set(sellerKey, (quantities.get(sellerKey) || 0) + qty);
    });
  return quantities;
};

const calculateFastFoodPickupPointTotal = (items = [], baseFee = 0) => {
  const fastFoodItems = items.filter((item) => item.itemType === 'fastfood' || item.type === 'fastfood');
  const x = fastFoodItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  if (x === 0) return 0;
  return baseFee + (baseFee * 0.55 * Math.max(0, x - 1));
};

const calculateFastFoodHomeDeliveryTotal = (items = [], routeFees = null) => {
  const sellerQuantities = buildFastFoodSellerQuantityMap(items);
  const sellerFees = new Map();
  const systemRouteFee = routeFees?.seller_to_customer?.fee !== undefined
    ? parseFloat(routeFees.seller_to_customer.fee)
    : null;

  items
    .filter((item) => item.itemType === 'fastfood')
    .forEach((item) => {
      const sellerKey = `fastfood:${getFastFoodSellerKey(item)}`;
      const modeFee = getFastFoodBaseDeliveryFee(item, systemRouteFee);
      if (!sellerFees.has(sellerKey)) {
        sellerFees.set(sellerKey, modeFee);
      } else {
        sellerFees.set(sellerKey, Math.max(sellerFees.get(sellerKey), modeFee));
      }
    });

  let total = 0;
  sellerQuantities.forEach((qty, sellerKey) => {
    total += calculateFastFoodSellerIncrementalFee(sellerFees.get(sellerKey) || 0, qty);
  });

  return total;
};

const calculateGroupedDeliveryFee = (items = [], routeFees = null) => {
  const hasFastFood = items.some((item) => item.itemType === 'fastfood');
  if (hasFastFood) {
    return calculateFastFoodHomeDeliveryTotal(items, routeFees);
  }

  const baseTotal = items.reduce((sum, item) => {
    return sum + Number(item.deliveryFee || 0);
  }, 0);

  if (baseTotal === 0 && routeFees?.seller_to_customer?.fee !== undefined) {
    return parseFloat(routeFees.seller_to_customer.fee);
  }

  return baseTotal;
};

const CHECKOUT_DRAFT_STORAGE_KEY = 'comrades360_checkout_guest_draft_v1';
const OTP_DRAFT_TTL_MS = 15 * 60 * 1000;

const readCheckoutDraft = () => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CHECKOUT_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.savedAt && Date.now() - parsed.savedAt > OTP_DRAFT_TTL_MS) {
      localStorage.removeItem(CHECKOUT_DRAFT_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
};

function Checkout() {
  const initialCheckoutDraft = useMemo(() => readCheckoutDraft(), []);
  const { cart, loading: cartLoading, removeFromCart, clearCart, processQueue, queuedItems } = useCart();
  const { user } = useAuth();
  const { showAlert, alertState, closeAlert } = useAlert();
  const checkoutFormRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();
  const [loading, setLoading] = useState(false);
  const [userProfile, setUserProfile] = useState(null);
  const [paymentCompleted, setPaymentCompleted] = useState(false);
  const [paymentId, setPaymentId] = useState(null);
  const [pollingPayment, setPollingPayment] = useState(false);
  const [isSuccessDialogOpen, setIsSuccessDialogOpen] = useState(false);
  const [createdOrder, setCreatedOrder] = useState(null);
  const [rawPaymentMethods, setRawPaymentMethods] = useState(() => {
    try {
      const scopeKey = new URLSearchParams(window.location.search).get('scope') === 'fastfood' ? 'fastfood' : 'marketplace';
      const cached = sessionStorage.getItem(`pm_cache_${scopeKey}`);
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [loadingPaymentMethods, setLoadingPaymentMethods] = useState(() => {
    try {
      const scopeKey = new URLSearchParams(window.location.search).get('scope') === 'fastfood' ? 'fastfood' : 'marketplace';
      const cached = sessionStorage.getItem(`pm_cache_${scopeKey}`);
      const parsed = cached ? JSON.parse(cached) : [];
      return !Array.isArray(parsed) || parsed.length === 0;
    } catch {
      return true;
    }
  });
  const [loyaltyConfig, setLoyaltyConfig] = useState({ pointsAmount: 10, kesAmount: 1 }); // Default: 10 points = 1 KES

  const [formData, setFormData] = useState(() => ({
    deliveryMethod: initialCheckoutDraft?.formData?.deliveryMethod || 'home_delivery',
    pickStation: initialCheckoutDraft?.formData?.pickStation || '',
    deliveryAddress: initialCheckoutDraft?.formData?.deliveryAddress || '',
    paymentMethod: initialCheckoutDraft?.formData?.paymentMethod || '',
    paymentSubMethod: initialCheckoutDraft?.formData?.paymentSubMethod || '',
    mobileMoneyPhone: initialCheckoutDraft?.formData?.mobileMoneyPhone || '',
    referralCode: initialCheckoutDraft?.formData?.referralCode || '',
    isEditingAddress: false,
    editedCounty: '',
    editedTown: '',
    editedEstate: '',
    editedHouseNumber: '',
    customerName: initialCheckoutDraft?.formData?.customerName || '',
    customerPhone: initialCheckoutDraft?.formData?.customerPhone || '',
    customerEmail: initialCheckoutDraft?.formData?.customerEmail || '',
    customerAddress: initialCheckoutDraft?.formData?.customerAddress || '',
    specialInstructions: initialCheckoutDraft?.formData?.specialInstructions || '',
    paymentProofUrl: initialCheckoutDraft?.formData?.paymentProofUrl || '',
    deliveryTimePreference: initialCheckoutDraft?.formData?.deliveryTimePreference || ''
  }));

  // Process queued items on successful order placement
  useEffect(() => {
    if (isSuccessDialogOpen && queuedItems.length > 0) {
      console.log('🚀 [Checkout] Order successful, processing queued items:', queuedItems.length);
      processQueue();
    }
  }, [isSuccessDialogOpen, queuedItems.length, processQueue]);
  const [isSearchingCustomer, setIsSearchingCustomer] = useState(false);
  const [isLookupUsed, setIsLookupUsed] = useState(false);
  const [searchedCustomer, setSearchedCustomer] = useState(null);
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState(null);
  const [applyingPromo, setApplyingPromo] = useState(false);
  const [promoError, setPromoError] = useState('');

  // ── Voucher Credit & 2FA State ──────────────────────────────────────────────
  const initialVerifiedVoucher = typeof window !== 'undefined'
    ? (() => {
      try {
        const raw = sessionStorage.getItem('verifiedAppliedVoucher');
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    })()
    : null;
  const initialPendingVoucher = typeof window !== 'undefined' && sessionStorage.getItem('autoApplyVoucher') === 'true'
    ? (sessionStorage.getItem('pendingVoucherCode') || '').trim().toUpperCase()
    : '';
  const initialVoucherInfo = typeof window !== 'undefined' && sessionStorage.getItem('autoApplyVoucher') === 'true'
    ? (() => {
      try {
        const raw = sessionStorage.getItem('voucherInfo');
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    })()
    : null;

  const [voucherCodeInput, setVoucherCodeInput] = useState(initialVerifiedVoucher?.code || initialPendingVoucher);
  const [appliedVoucher, setAppliedVoucher] = useState(initialVerifiedVoucher);
  const [applyingVoucher, setApplyingVoucher] = useState(Boolean(initialPendingVoucher && !initialVerifiedVoucher));
  const [voucherError, setVoucherError] = useState('');
  const [userVouchers, setUserVouchers] = useState([]);
  const [voucherOtpSent, setVoucherOtpSent] = useState(() => Boolean(initialCheckoutDraft?.voucherOtpSent && !initialVerifiedVoucher));
  const [voucherOtpCode, setVoucherOtpCode] = useState('');
  const [isVerifyingVoucherOtp, setIsVerifyingVoucherOtp] = useState(false);
  const [voucherMaskedPhone, setVoucherMaskedPhone] = useState(() => initialCheckoutDraft?.voucherMaskedPhone || '');
  const [voucherOtpMethod, setVoucherOtpMethod] = useState(() => initialCheckoutDraft?.voucherOtpMethod || 'whatsapp');
  const [voucherCooldown, setVoucherCooldown] = useState(0);
  const [voucherOtpError, setVoucherOtpError] = useState('');
  const [pendingVoucherCode, setPendingVoucherCode] = useState(initialVerifiedVoucher?.code || initialPendingVoucher || initialCheckoutDraft?.pendingVoucherCode || '');
  const autoTriggeredVoucherRef = useRef(Boolean(initialCheckoutDraft?.voucherOtpSent));

  // Check if user came from voucher redemption link
  const [isVoucherRedemptionFlow, setIsVoucherRedemptionFlow] = useState(Boolean(initialPendingVoucher || initialVerifiedVoucher));
  const [voucherInfo, setVoucherInfo] = useState(initialVoucherInfo);
  const checkoutGroupId = useMemo(() => `GRP-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`, []);
  const fileBase = useMemo(() => (api.defaults.baseURL || '').replace(/\/?api\/?$/, ''), []);
  const cartScope = useMemo(() => {
    const scope = new URLSearchParams(location.search).get('scope');
    return scope === 'fastfood' ? 'fastfood' : 'products';
  }, [location.search]);
  const isFastFoodScope = cartScope === 'fastfood';
  const pickupLabel = isFastFoodScope ? 'Fast Food Pickup Point' : 'Pick Station';
  const pickupLabelPlural = isFastFoodScope ? 'Fast Food Pickup Points' : 'Pick Stations';
  const checkoutBackTarget = (typeof location.state?.from === 'string' && location.state.from)
    ? location.state.from
    : `/cart?scope=${cartScope}`;

  const totalQuantity = useMemo(() => {
    return (cart?.items || [])
      .filter((item) => (cartScope === 'fastfood' ? item.itemType === 'fastfood' : item.itemType !== 'fastfood'))
      .reduce((acc, item) => acc + (item.quantity || 0), 0);
  }, [cart?.items, cartScope]);

  const scopedItems = useMemo(() => {
    const items = Array.isArray(cart?.items) ? cart.items : [];
    return items.filter((item) => (cartScope === 'fastfood' ? item.itemType === 'fastfood' : item.itemType !== 'fastfood'));
  }, [cart?.items, cartScope]);

  const userHasVerifiedPhone = useMemo(() => {
    if (!user) return false;
    const phone = userProfile?.phone || user?.phone;
    if (!phone) return false;
    if (String(phone).startsWith('nophone_') || String(phone).startsWith('placeholder-')) return false;
    // Explicit verification flags from either userProfile or user (AuthContext)
    if (userProfile?.phoneVerified || user?.phoneVerified || userProfile?.isVerified || user?.isVerified) {
      return true;
    }
    // Any registered customer with a valid phone number (at least 9 digits) is verified
    const digitsOnly = String(phone).replace(/\D/g, '');
    return digitsOnly.length >= 9;
  }, [user, userProfile]);

  const [routeFees, setRouteFees] = useState(null);

  const scopedSummary = useMemo(() => {
    const subtotal = scopedItems.reduce((sum, item) => sum + Number(item.total || 0), 0);
    const deliveryFee = calculateGroupedDeliveryFee(scopedItems, routeFees);
    const totalCommission = scopedItems.reduce((sum, item) => sum + Number(item.itemCommission || 0), 0);

    const preDiscountTotal = subtotal + deliveryFee;
    let discountAmount = 0;
    if (appliedPromo) {
      let discountableSubtotal = 0;
      let promoProductIds = appliedPromo.applicableProductIds || [];
      if (typeof promoProductIds === 'string') {
        try { promoProductIds = JSON.parse(promoProductIds); } catch (e) { promoProductIds = []; }
      }

      if (Array.isArray(promoProductIds) && promoProductIds.length > 0) {
        scopedItems.forEach(item => {
          const actualProductId = item.productId || item.fastFoodId || item.product?.id || item.fastFood?.id;
          const typePrefixId = `${item.itemType || item.type}_${actualProductId}`;
          const itemIdStr = String(actualProductId);
          if (promoProductIds.some(promoId => promoId === itemIdStr || promoId === typePrefixId || promoId.startsWith(typePrefixId + ':') || promoId.startsWith(itemIdStr + ':'))) {
            discountableSubtotal += Number(item.total || 0);
          }
        });
      } else {
        discountableSubtotal = subtotal; // If no specific items, apply to all items
      }

      // Calculate discount on the discountable subtotal only (not including delivery fees)
      discountAmount = (discountableSubtotal * appliedPromo.discountPercentage) / 100;
      if (appliedPromo.maxDiscountAmount && discountAmount > appliedPromo.maxDiscountAmount) {
        discountAmount = appliedPromo.maxDiscountAmount;
      }
    }

    return {
      itemCount: scopedItems.length,
      subtotal,
      deliveryFee,
      totalCommission,
      discountAmount,
      total: preDiscountTotal - discountAmount
    };
  }, [scopedItems, routeFees, appliedPromo]);

  // Automatically remove promo code if it doesn't apply to any items
  useEffect(() => {
    if (appliedPromo && scopedSummary.discountAmount === 0) {
      setPromoError('This promo code is not applicable to any items in your cart.');
      setAppliedPromo(null);
      setPromoCodeInput('');
    }
  }, [appliedPromo, scopedSummary.discountAmount]);

  // Load user vouchers if logged in
  useEffect(() => {
    if (user) {
      import('../../vouchers/services/voucherApi').then(({ voucherApi }) => {
        voucherApi.getMyVouchers()
          .then(res => {
            if (res.data?.success) {
              const active = (res.data.data || []).filter(v =>
                (v.status === 'active' || v.status === 'partially_redeemed') && Number(v.currentBalance) > 0
              );
              setUserVouchers(active);
            }
          })
          .catch(() => { });
      });
    }
  }, [user]);

  // Trigger voucher OTP once immediately when arriving with an auto-apply voucher
  useEffect(() => {
    if (
      autoTriggeredVoucherRef.current ||
      !isVoucherRedemptionFlow ||
      !pendingVoucherCode ||
      appliedVoucher ||
      cartLoading ||
      scopedItems.length === 0
    ) {
      return;
    }

    autoTriggeredVoucherRef.current = true;
    handleApplyVoucher(pendingVoucherCode);
  }, [isVoucherRedemptionFlow, pendingVoucherCode, appliedVoucher, cartLoading, scopedItems.length]);


  const [internalWalletBalance, setInternalWalletBalance] = useState(null);
  const [loadingWalletBalance, setLoadingWalletBalance] = useState(false);

  // Load user internal wallet balance if logged in
  useEffect(() => {
    if (user) {
      setLoadingWalletBalance(true);
      api.get('/wallet')
        .then(res => {
          const raw = res.data?.balance ?? res.data?.spendableBalance ?? res.balance;
          const bal = raw != null ? Number(raw) : 0;
          setInternalWalletBalance(isNaN(bal) ? 0 : bal);
        })
        .catch(() => { setInternalWalletBalance(0); })
        .finally(() => setLoadingWalletBalance(false));
    } else {
      setInternalWalletBalance(null);
    }
  }, [user]);

  // Cooldown countdown for voucher OTP resend
  useEffect(() => {
    let timer;
    if (voucherCooldown > 0) {
      timer = setTimeout(() => setVoucherCooldown(prev => prev - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [voucherCooldown]);

  const voucherCoverageAmount = useMemo(() => {
    if (!appliedVoucher) return 0;
    return Math.min(Number(appliedVoucher.balance || 0), scopedSummary.total);
  }, [appliedVoucher, scopedSummary.total]);

  const remainingVoucherBalance = useMemo(() => {
    if (!appliedVoucher) return 0;
    return Math.max(0, Number((Number(appliedVoucher.balance || 0) - voucherCoverageAmount).toFixed(2)));
  }, [appliedVoucher, voucherCoverageAmount]);

  const finalPayableTotal = Math.max(0, Number((scopedSummary.total - voucherCoverageAmount).toFixed(2)));
  const isOrderFullyCoveredByVoucher = Boolean(appliedVoucher && finalPayableTotal === 0 && scopedSummary.total > 0);

  // Dynamic Payment Methods loaded once per scope/user from Admin Configuration
  // and filtered instantaneously client-side when finalPayableTotal updates.
  const paymentMethodScope = isFastFoodScope ? 'fastfood' : 'marketplace';
  const authRoleKey = user?.id ? `${user.id}:${user.role || 'customer'}` : 'guest';

  useEffect(() => {
    let isMounted = true;
    const cacheKey = `pm_cache_${paymentMethodScope}`;
    let hasCached = false;

    try {
      const cached = sessionStorage.getItem(cacheKey);
      const parsed = cached ? JSON.parse(cached) : null;
      if (Array.isArray(parsed) && parsed.length > 0) {
        hasCached = true;
        setRawPaymentMethods(parsed);
        setLoadingPaymentMethods(false);
      }
    } catch (_) { }

    if (!hasCached) {
      setLoadingPaymentMethods(true);
    }

    paymentMethodApi.getAvailable({
      scope: paymentMethodScope,
      amount: 0
    })
      .then(res => {
        if (isMounted && res.data?.success && Array.isArray(res.data.data)) {
          const fetched = res.data.data;
          setRawPaymentMethods(fetched);
          try {
            sessionStorage.setItem(cacheKey, JSON.stringify(fetched));
          } catch (_) { }
        }
      })
      .catch(err => {
        console.error('Failed to load available payment methods:', err);
      })
      .finally(() => {
        if (isMounted) setLoadingPaymentMethods(false);
      });
    return () => { isMounted = false; };
  }, [paymentMethodScope, authRoleKey]);

  const availablePaymentMethods = useMemo(() => {
    const amt = Number(finalPayableTotal) || 0;
    return rawPaymentMethods.filter(m => {
      if (amt > 0 && m.minOrderAmount && amt < Number(m.minOrderAmount)) return false;
      if (amt > 0 && m.maxOrderAmount !== null && m.maxOrderAmount !== undefined && amt > Number(m.maxOrderAmount)) return false;
      return true;
    });
  }, [rawPaymentMethods, finalPayableTotal]);

  useEffect(() => {
    if (availablePaymentMethods.length === 0) return;
    const preferredVoucher = sessionStorage.getItem('preferredPaymentMethod') === 'voucher';
    const voucherOption = preferredVoucher ? availablePaymentMethods.find(m => m.code === 'voucher') : null;
    setFormData(prev => {
      if (voucherOption && prev.paymentMethod !== 'voucher') {
        return {
          ...prev,
          paymentMethod: 'voucher',
          paymentSubMethod: 'voucher'
        };
      }
      const currentValid = prev.paymentMethod && availablePaymentMethods.some(m => m.code === prev.paymentMethod);
      if (prev.paymentMethod && !currentValid) {
        return {
          ...prev,
          paymentMethod: '',
          paymentSubMethod: ''
        };
      }
      return prev;
    });
  }, [availablePaymentMethods]);

  // Load Loyalty Points Configuration
  useEffect(() => {
    const fetchLoyaltyConfig = async () => {
      try {
        const res = await api.get('/loyalty/config');
        if (res.data?.data) {
          const config = res.data.data;
          setLoyaltyConfig({
            pointsAmount: config.pointsAmount || 10,
            kesAmount: config.kesAmount || 1
          });
          console.log('✅ Loyalty config loaded:', { pointsAmount: config.pointsAmount, kesAmount: config.kesAmount });
        }
      } catch (error) {
        console.error('Failed to load loyalty config, using defaults:', error);
        // Keep default: 10 points = 1 KES
      }
    };
    fetchLoyaltyConfig();
  }, []);

  const selectedPaymentMethodObj = formData.paymentMethod
    ? (availablePaymentMethods.find(m => m.code === formData.paymentMethod) || null)
    : null;
  const isCodAvailable = availablePaymentMethods.some(m => m.code === 'cash_on_delivery');
  const isPrepayAvailable = availablePaymentMethods.some(m => m.code !== 'cash_on_delivery');
  const activePrepayMethod = availablePaymentMethods.find(m => m.code === 'mpesa_till' || m.code === 'mpesa_paybill' || m.type === 'manual_verification') || selectedPaymentMethodObj;

  const handleApplyVoucher = async (codeToUse, overrideMethod = null) => {
    const code = (codeToUse || voucherCodeInput).trim().toUpperCase();
    if (!code) return;
    setApplyingVoucher(true);
    setVoucherError('');
    setVoucherOtpError('');
    const method = overrideMethod || voucherOtpMethod || 'whatsapp';

    try {
      const { voucherApi } = await import('../../vouchers/services/voucherApi');
      const res = await voucherApi.requestRedemptionOtp({
        code,
        method,
        orderTotal: scopedSummary.total,
        orderScope: cartScope,
        customerPhone: formData.mobileMoneyPhone || formData.customerPhone || user?.phone
      });

      if (res.data?.success) {
        setPendingVoucherCode(code);
        setVoucherCodeInput(code);
        setVoucherOtpSent(true);
        setVoucherMaskedPhone(res.data.maskedPhone || 'registered phone');
        setVoucherOtpMethod(res.data.method || method);
        setVoucherCooldown(60);
      } else {
        setVoucherError(res.data?.message || 'Failed to request verification code.');
      }
    } catch (err) {
      setVoucherError(err.response?.data?.message || 'Failed to request verification code.');
    } finally {
      setApplyingVoucher(false);
    }
  };

  const showVerifiedPlaceOrderModal = useCallback((message) => {
    showAlert(message, 'success', 'Success', {
      confirmText: 'Place Order',
      onConfirm: () => {
        setTimeout(() => checkoutFormRef.current?.requestSubmit(), 0);
      }
    });
  }, [showAlert]);

  const handleVerifyVoucherOtp = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const code = (pendingVoucherCode || voucherCodeInput).trim().toUpperCase();
    const otp = voucherOtpCode.trim();
    if (!code) {
      setVoucherOtpError('Voucher code is missing. Please try again.');
      return;
    }
    if (!otp || otp.length < 4) {
      setVoucherOtpError('Please enter the 6-digit verification code.');
      return;
    }

    setIsVerifyingVoucherOtp(true);
    setVoucherOtpError('');
    try {
      const { voucherApi } = await import('../../vouchers/services/voucherApi');
      const res = await voucherApi.verifyRedemptionOtp({
        code,
        otp,
        orderTotal: scopedSummary.total,
        orderScope: cartScope,
        customerPhone: formData.mobileMoneyPhone || formData.customerPhone || user?.phone
      });

      if (res.data?.success) {
        const verifiedData = res.data.data;
        setAppliedVoucher(verifiedData);
        setVoucherCodeInput(verifiedData.code);
        setVoucherOtpSent(false);
        setVoucherOtpCode('');
        setVoucherOtpError('');
        setIsGuestVerified(true);

        // Pre-fill guest contact fields from verified voucher holder when available
        setFormData(prev => ({
          ...prev,
          customerName: prev.customerName?.trim() ? prev.customerName : (verifiedData.holderName || prev.customerName),
          customerPhone: prev.customerPhone?.trim()
            ? prev.customerPhone
            : (verifiedData.holderPhone ? formatKenyanPhoneInput(verifiedData.holderPhone) : prev.customerPhone)
        }));

        // Persist verified voucher in sessionStorage so logging in from Checkout preserves it
        sessionStorage.setItem('verifiedAppliedVoucher', JSON.stringify(verifiedData));
        sessionStorage.setItem('preferredPaymentMethod', 'voucher');
        sessionStorage.removeItem('autoApplyVoucher');
        sessionStorage.removeItem('pendingVoucherCode');

        showVerifiedPlaceOrderModal('Voucher successfully verified and applied to your order!');
      } else {
        setVoucherOtpError(res.data?.message || 'Invalid verification code.');
      }
    } catch (err) {
      setVoucherOtpError(err.response?.data?.message || 'Invalid verification code. Please check and try again.');
    } finally {
      setIsVerifyingVoucherOtp(false);
    }
  };

  const handleCancelVoucherOtp = (dismissFlow = false) => {
    setVoucherOtpSent(false);
    setVoucherOtpCode('');
    setVoucherOtpError('');
    setVoucherError('');
    if (dismissFlow) {
      setIsVoucherRedemptionFlow(false);
      setPendingVoucherCode('');
      sessionStorage.removeItem('autoApplyVoucher');
      sessionStorage.removeItem('pendingVoucherCode');
      sessionStorage.removeItem('preferredPaymentMethod');
      sessionStorage.removeItem('voucherInfo');
      sessionStorage.removeItem('verifiedAppliedVoucher');
    } else {
      setPendingVoucherCode('');
    }
  };

  // Auto-select voucher payment method when voucher is applied and covers full order
  useEffect(() => {
    if (appliedVoucher && isOrderFullyCoveredByVoucher && availablePaymentMethods.length > 0) {
      const voucherMethod = availablePaymentMethods.find(m => m.code === 'voucher');
      if (voucherMethod && formData.paymentMethod !== 'voucher') {
        console.log('💳 Auto-selecting voucher payment method (order fully covered)');
        setFormData(prev => ({
          ...prev,
          paymentMethod: 'voucher',
          paymentSubMethod: 'voucher'
        }));
      }
    } else if (appliedVoucher && !isOrderFullyCoveredByVoucher) {
      // If voucher doesn't cover full order, check if user preferred voucher from redemption page
      const preferredMethod = sessionStorage.getItem('preferredPaymentMethod');
      if (preferredMethod === 'voucher') {
        console.log('💳 User came from voucher redemption page, keeping payment method flexible');
        // Don't auto-select, let user choose how to pay the remaining balance
      }
    }
  }, [appliedVoucher, isOrderFullyCoveredByVoucher, availablePaymentMethods]);
  const [isSavingAddress, setIsSavingAddress] = useState(false);
  const [batchSystemEnabled, setBatchSystemEnabled] = useState(false);
  const [activeBatches, setActiveBatches] = useState([]);
  const [selectedOrderBatchId, setSelectedOrderBatchId] = useState('');
  const [loadingBatches, setLoadingBatches] = useState(false);


  const [pickStations, setPickStations] = useState([]);
  const [loadingStations, setLoadingStations] = useState(false);
  const [selectedStation, setSelectedStation] = useState(null);
  const [isReferralLocked, setIsReferralLocked] = useState(!!localStorage.getItem('referrerCode'));

  // Guest Verification States (restored across mobile app-switch/tab-discard so OTP screen does not reset)
  const [otpSent, setOtpSent] = useState(() => Boolean(initialCheckoutDraft?.otpSent && !initialCheckoutDraft?.isGuestVerified && !initialVerifiedVoucher));
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [isGuestVerified, setIsGuestVerified] = useState(() => Boolean(initialVerifiedVoucher || initialCheckoutDraft?.isGuestVerified));
  const [otpCode, setOtpCode] = useState('');
  const [otpError, setOtpError] = useState('');
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [verificationMethod, setVerificationMethod] = useState(() => initialCheckoutDraft?.verificationMethod || 'whatsapp'); // 'sms' or 'whatsapp'
  const prevGuestPhoneRef = useRef(initialCheckoutDraft?.otpPhone || initialCheckoutDraft?.formData?.customerPhone || '');

  // Persist guest contact form + OTP verification step in localStorage across mobile app switches (e.g. checking WhatsApp/SMS)
  useEffect(() => {
    try {
      const payload = {
        savedAt: Date.now(),
        otpSent,
        otpPhone: formData.customerPhone || '',
        verificationMethod,
        isGuestVerified,
        voucherOtpSent,
        voucherMaskedPhone,
        voucherOtpMethod,
        pendingVoucherCode,
        formData: {
          deliveryMethod: formData.deliveryMethod,
          pickStation: formData.pickStation,
          deliveryAddress: formData.deliveryAddress,
          paymentMethod: formData.paymentMethod,
          paymentSubMethod: formData.paymentSubMethod,
          mobileMoneyPhone: formData.mobileMoneyPhone,
          referralCode: formData.referralCode,
          customerName: formData.customerName,
          customerPhone: formData.customerPhone,
          customerEmail: formData.customerEmail,
          customerAddress: formData.customerAddress,
          specialInstructions: formData.specialInstructions,
          paymentProofUrl: formData.paymentProofUrl,
          deliveryTimePreference: formData.deliveryTimePreference,
        }
      };
      localStorage.setItem(CHECKOUT_DRAFT_STORAGE_KEY, JSON.stringify(payload));
    } catch (_) { }
  }, [
    otpSent,
    verificationMethod,
    isGuestVerified,
    voucherOtpSent,
    voucherMaskedPhone,
    voucherOtpMethod,
    pendingVoucherCode,
    formData.deliveryMethod,
    formData.pickStation,
    formData.deliveryAddress,
    formData.paymentMethod,
    formData.paymentSubMethod,
    formData.mobileMoneyPhone,
    formData.referralCode,
    formData.customerName,
    formData.customerPhone,
    formData.customerEmail,
    formData.customerAddress,
    formData.specialInstructions,
    formData.paymentProofUrl,
    formData.deliveryTimePreference,
  ]);

  // Reset guest OTP state ONLY when user edits the phone number to a different valid value
  useEffect(() => {
    const cleanPhone = String(formData.customerPhone || '').trim();
    const prevPhone = String(prevGuestPhoneRef.current || '').trim();
    if (prevPhone && cleanPhone !== prevPhone) {
      setOtpSent(false);
      setIsGuestVerified(false);
      setOtpCode('');
      setOtpError('');
    }
    prevGuestPhoneRef.current = cleanPhone;
  }, [formData.customerPhone]);

  // On initial mount/return for guest phone, check backend whether OTP is already active or already verified
  useEffect(() => {
    if (user || !formData.customerPhone || !validateKenyanPhone(formData.customerPhone)) return;
    let active = true;
    api.get(`/verification/check-phone?phone=${encodeURIComponent(formData.customerPhone)}`)
      .then((res) => {
        if (!active || !res.data?.success) return;
        if (res.data.hasActiveOtp && !isGuestVerified) {
          setOtpSent(true);
        }
      })
      .catch(() => { });
    return () => { active = false; };
  }, []);

  // Fetch pick stations from API
  useEffect(() => {
    const fetchPickStations = async () => {
      setLoadingStations(true);
      try {
        if (isFastFoodScope) {
          const response = await api.get('/fastfood/pickup-points/list');
          if (response.data.success) {
            const normalizedPoints = (response.data.data || []).map((point) => ({
              id: point.id,
              name: point.name,
              location: point.address || 'No address provided',
              price: Number(point.deliveryFee || 0),
            }));
            setPickStations(normalizedPoints);
          }
        } else {
          const response = await api.get('/pickup-stations?activeOnly=true');
          if (response.data.success) {
            setPickStations(response.data.stations);
          }
        }
      } catch (error) {
        console.error(`Failed to fetch ${pickupLabelPlural.toLowerCase()}:`, error);
      } finally {
        setLoadingStations(false);
      }
    };

    fetchPickStations();
  }, [isFastFoodScope, pickupLabelPlural]);

  // Fetch Batch System Config
  useEffect(() => {
    const fetchBatchConfig = async () => {
      try {
        const res = await fastFoodService.getPublicBatchSystemConfig();
        if (res.success) {
          const enabled = res.data === true || String(res.data).toLowerCase() === 'true';
          setBatchSystemEnabled(enabled);
        }
      } catch (err) {
        console.error('Failed to fetch batch config:', err);
      }
    };
    fetchBatchConfig();
  }, []);

  // Fetch Delivery Route Fees
  useEffect(() => {
    const fetchRouteFees = async () => {
      try {
        const res = await api.get('/platform/config/delivery_route_fees');
        if (res.data) {
          setRouteFees(res.data);
        }
      } catch (err) {
        console.error('Failed to fetch route fees:', err);
      }
    };
    fetchRouteFees();
  }, []);

  useEffect(() => {
    const fetchActiveBatches = async () => {
      if (!isFastFoodScope || !batchSystemEnabled) {
        setActiveBatches([]);
        setSelectedOrderBatchId('');
        return;
      }

      setLoadingBatches(true);
      try {
        const res = await fastFoodService.getActiveBatches();
        let batches = res?.success && Array.isArray(res.batches) ? res.batches : [];

        // Filter batches that fall within the current time
        const now = new Date();
        const currentMinutes = now.getHours() * 60 + now.getMinutes();

        batches = batches.filter(batch => {
          if (!batch.startTime || !batch.endTime) return true;

          const parseTime = (timeStr) => {
            const [hours, minutes] = timeStr.split(':').map(Number);
            return (hours || 0) * 60 + (minutes || 0);
          };

          const startMinutes = parseTime(batch.startTime);
          const endMinutes = parseTime(batch.endTime);

          if (startMinutes <= endMinutes) {
            return currentMinutes >= startMinutes && currentMinutes <= endMinutes;
          } else {
            // Handles cases where batch time crosses midnight (e.g. 22:00 - 02:00)
            return currentMinutes >= startMinutes || currentMinutes <= endMinutes;
          }
        });

        setActiveBatches(batches);

        const cartBatchIds = [...new Set(
          scopedItems
            .map((item) => (item?.batchId ? String(item.batchId) : ''))
            .filter(Boolean)
        )];

        // No auto-selection. User must manually choose.
      } catch (err) {
        console.error('Failed to fetch active batches:', err);
        setActiveBatches([]);
      } finally {
        setLoadingBatches(false);
      }
    };

    fetchActiveBatches();
  }, [isFastFoodScope, batchSystemEnabled, scopedItems, selectedOrderBatchId]);

  // Extract referral code from URL parameters or localStorage and set it in the form
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const refCodeFromUrl = params.get('ref');

    let refCode = refCodeFromUrl;
    if (!refCode) {
      try {
        refCode = localStorage.getItem('referrerCode') || '';
      } catch (_) {
        refCode = '';
      }
    }

    if (refCode && !formData.referralCode) {
      console.log('🔗 Referral Link Detected: Pre-filling code', refCode);
      setFormData(prev => ({
        ...prev,
        referralCode: refCode
      }));
      setIsReferralLocked(true);
    }
  }, [formData.referralCode]);

  // Load user profile for address auto-fill
  useEffect(() => {
    const loadUserProfile = async () => {
      if (user) {
        try {
          const profile = await userService.getProfile();
          setUserProfile(profile);

          if (profile.phone && !profile.phone.startsWith('nophone_') && !profile.phone.startsWith('placeholder-')) {
            setFormData(prev => ({
              ...prev,
              customerPhone: profile.phone
            }));
          }

          const isMarketingMode = localStorage.getItem('marketing_mode') === 'true';

          // Auto-fill address for home delivery ONLY if not in marketing mode
          if (!isMarketingMode && (profile.county || profile.town || profile.estate || profile.houseNumber || profile.name || profile.phone)) {
            const addressParts = [
              profile.county,
              profile.town,
              profile.estate,
              profile.houseNumber
            ].filter(Boolean);
            setFormData(prev => ({
              ...prev,
              deliveryAddress: prev.deliveryAddress?.trim() || prev.customerAddress?.trim() || addressParts.join(', '),
              editedCounty: profile.county || '',
              editedTown: profile.town || '',
              editedEstate: profile.estate || '',
              editedHouseNumber: profile.houseNumber || ''
            }));
          }
        } catch (error) {
          console.error('Failed to load user profile:', error);
        }
      } else {
        // GUEST MODE: Clear profile and ensure editing is enabled for address entry
        setUserProfile(null);
        setFormData(prev => ({
          ...prev,
          isEditingAddress: true, // Guests must enter address manually
          deliveryMethod: 'home_delivery' // Default for guests
        }));
      }
    };

    loadUserProfile();
  }, [user]);

  // Update edited fields when user profile changes
  useEffect(() => {
    const isMarketingMode = localStorage.getItem('marketing_mode') === 'true';
    if (userProfile && !isMarketingMode) {
      setFormData(prev => ({
        ...prev,
        editedCounty: userProfile.county || '',
        editedTown: userProfile.town || '',
        editedEstate: userProfile.estate || '',
        editedHouseNumber: userProfile.houseNumber || ''
      }));
    }
  }, [userProfile]);

  // Marketing Mode: Auto-fill referral code with the marketer's own code
  // Marketing Mode: Auto-fill referral code for Marketers/Admins if not already set
  useEffect(() => {
    const isMarketingMode = localStorage.getItem('marketing_mode') === 'true';
    const storedReferrer = localStorage.getItem('referrerCode');

    // 1. If we already have a specific referrer from the URL/Storage, respect it. Don't overwrite.
    if (storedReferrer) return;

    // 3. If no referrer is set, and we are a Marketer/Admin in marketing mode, assume self-referral
    const allowedRoles = ['marketer', 'marketing', 'admin', 'superadmin', 'super_admin'];
    const userRole = user?.role || 'customer';

    if (isMarketingMode && userProfile?.referralCode && allowedRoles.includes(userRole) && !formData.referralCode) {
      console.log('📢 Marketing Mode Active: Auto-filling marketer code', userProfile.referralCode);
      setFormData(prev => ({
        ...prev,
        referralCode: userProfile.referralCode
      }));
    }
  }, [userProfile, user, formData.referralCode]);

  // Real-time payment updates via Socket.io
  useEffect(() => {
    // Allow guest users to access checkout without authentication

    const socket = getSocket();

    const handleStatusUpdate = (data) => {
      console.log('📡 Payment status update received:', data);
      if (data.status === 'completed') {
        setPaymentCompleted(true);
        setPollingPayment(false);
        showVerifiedPlaceOrderModal('Payment verified successfully! Ready to place your order.');
      } else if (data.status === 'failed') {
        setPollingPayment(false);
        setPaymentId(null);
        showAlert('Payment failed. Please try again.', 'error');
      }
    };

    socket.on('paymentStatusUpdate', handleStatusUpdate);

    return () => {
      socket.off('paymentStatusUpdate', handleStatusUpdate);
    };
  }, [user, showVerifiedPlaceOrderModal, showAlert]);

  // Poll payment status for prepay orders (as fallback)
  useEffect(() => {
    if (paymentId && pollingPayment && !paymentCompleted) {
      const pollInterval = setInterval(async () => {
        try {
          const statusResponse = await paymentService.checkPaymentStatus(paymentId);
          if (statusResponse.success && statusResponse.payment) {
            if (statusResponse.payment.status === 'completed') {
              setPaymentCompleted(true);
              setPollingPayment(false);
              showVerifiedPlaceOrderModal('Payment verified successfully! Ready to place your order.');
            } else if (statusResponse.payment.status === 'failed') {
              setPollingPayment(false);
              setPaymentId(null);
            }
          }
        } catch (error) {
          console.error('Error polling payment status:', error);
        }
      }, 5000); // Poll every 5 seconds as a fallback

      return () => clearInterval(pollInterval);
    }
  }, [paymentId, pollingPayment, paymentCompleted]);

  useEffect(() => {
    // We no longer redirect to login. Guests are welcome!
    console.log('👤 Checkout Auth State:', user ? `Logged in as ${user.name}` : 'Guest User');
  }, [user, cartLoading]);

  // ── Multi-channel OTP monitoring (SMS, WhatsApp, Email) ──────────────────
  useEffect(() => {
    if (!otpSent || isGuestVerified) return;

    const socket = getSocket();
    if (!socket) return;

    const handleOtpReceived = (data) => {
      console.log('[OTP-Monitor] Received code via socket:', data);
      if (data.otp && data.type === 'guestCheckout') {
        setOtpCode(data.otp.toString());
        // Automatically trigger verification
        handleVerifyGuestOtpDirect(data.otp.toString());
      }
    };

    socket.on('otp:received', handleOtpReceived);
    return () => socket.off('otp:received', handleOtpReceived);
  }, [otpSent, isGuestVerified]);

  const handleVerifyGuestOtpDirect = async (code) => {
    if (!code || code.length < 4) return;
    setIsVerifyingOtp(true);
    setOtpError('');
    try {
      const res = await api.post('/verification/verify-guest-otp', {
        phone: formData.customerPhone,
        otp: code
      });
      if (res.data.success) {
        setIsGuestVerified(true);
        setOtpSent(false);
      }
    } catch (err) {
      setOtpError(err.response?.data?.message || 'Invalid code');
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const selectedOrderBatch = useMemo(() => {
    if (!selectedOrderBatchId) return null;
    return activeBatches.find((batch) => String(batch.id) === String(selectedOrderBatchId)) || null;
  }, [activeBatches, selectedOrderBatchId]);

  // Redirect if cart is empty (but not if we just placed an order)
  useEffect(() => {
    if (!cartLoading && !isSuccessDialogOpen && (!cart || !cart.items || scopedItems.length === 0)) {
      navigate(`/cart?scope=${cartScope}`);
    }
  }, [cart, cartLoading, navigate, isSuccessDialogOpen, scopedItems.length, cartScope]);

  useEffect(() => {
    const fetchAutoApplyPromo = async () => {
      try {
        const { data } = await api.get(`/promo-codes/auto-apply?orderType=${cartScope}`);
        if (data?.success && data?.data) {
          setPromoCodeInput(data.data.code);
        }
      } catch (error) {
        console.error('Failed to fetch auto-apply promo code:', error);
      }
    };
    fetchAutoApplyPromo();
  }, [cartScope]);

  if (cartLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingSpinner size="lg" message="Loading checkout..." />
      </div>
    );
  }

  if (!isSuccessDialogOpen && (!cart || !cart.items || scopedItems.length === 0)) {
    // Special message for voucher redemption flow
    if (isVoucherRedemptionFlow) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-gradient-to-br from-emerald-50 to-blue-50">
          <div className="max-w-md bg-white rounded-3xl shadow-2xl p-8 text-center">
            <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-6">
              <span className="text-4xl">🛒</span>
            </div>
            <h2 className="text-3xl font-black text-slate-900 mb-3">Your Cart is Empty</h2>
            <p className="text-slate-600 mb-2">
              Your voucher is ready and will be automatically applied at checkout!
            </p>
            {voucherInfo && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 my-4">
                <div className="text-sm font-semibold text-emerald-900 mb-1">Your Voucher</div>
                <div className="text-lg font-black font-mono text-emerald-700">{voucherCodeInput || pendingVoucherCode}</div>
                <div className="text-sm text-emerald-600 mt-1">Balance: KES {Number(voucherInfo.balance || 0).toLocaleString()}</div>
              </div>
            )}
            <p className="text-sm text-slate-500 mb-6">
              Add some items to your cart first, then come back to checkout to use your voucher.
            </p>
            <Link
              to="/"
              className="inline-block w-full px-6 py-4 bg-gradient-to-r from-emerald-500 to-emerald-600 text-white font-bold rounded-xl hover:from-emerald-600 hover:to-emerald-700 transition-all shadow-lg mb-3"
            >
              🛍️ Start Shopping
            </Link>
            <Link
              to={`/cart?scope=${cartScope}`}
              className="inline-block text-sm text-slate-600 hover:text-emerald-600 font-semibold"
            >
              View Cart
            </Link>
          </div>
        </div>
      );
    }

    // Regular empty cart message
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4">
        <h2 className="text-2xl font-bold mb-4">Your cart is empty</h2>
        <Link to="/" className="bg-blue-600 text-white px-6 py-2 rounded-lg">Start Shopping</Link>
      </div>
    );
  }

  const handleCustomerLookup = async (query) => {
    if (!query || typeof query !== 'string' || !query.trim()) {
      showAlert('Please enter a name, phone, or email to search', 'warning');
      return;
    }

    setIsSearchingCustomer(true);
    try {
      const response = await api.get(`/marketing/customer-lookup?query=${encodeURIComponent(query.trim())}`);
      if (response.data.success) {
        const { customer } = response.data;
        setFormData(prev => ({
          ...prev,
          customerName: customer.name || prev.customerName,
          customerPhone: customer.phone || prev.customerPhone,
          customerEmail: customer.email || prev.customerEmail,
          customerAddress: customer.address || prev.customerAddress
        }));
        setIsLookupUsed(true);
        setSearchedCustomer(customer);
        showAlert(`Found customer: ${customer.name}. Details have been auto-filled.`, 'success');
      }
    } catch (error) {
      console.error('Customer lookup failed:', error);
      showAlert(error.response?.data?.message || 'No customer found matching that name or phone.', 'error');
    } finally {
      setIsSearchingCustomer(false);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleResetCustomerDetails = () => {
    setFormData(prev => ({
      ...prev,
      customerName: '',
      customerPhone: '',
      customerEmail: '',
      customerAddress: ''
    }));
    setOtpSent(false);
    setIsGuestVerified(false);
    setOtpCode('');
    setOtpError('');
    setIsLookupUsed(false);
    setSearchedCustomer(null);
    try { localStorage.removeItem(CHECKOUT_DRAFT_STORAGE_KEY); } catch (_) { }
    const lookupInput = document.getElementById('customer-lookup-input');
    if (lookupInput) lookupInput.value = '';
  };

  const handleRequestGuestOtp = async (forceResend = false, overrideMethod = null) => {
    const channel = overrideMethod || verificationMethod;
    if (!formData.customerPhone || !validateKenyanPhone(formData.customerPhone)) {
      showAlert(`Invalid Phone Number: ${PHONE_VALIDATION_ERROR}`, 'warning');
      return;
    }

    if (channel === 'email') {
      const cleanEmail = String(formData.customerEmail || '').trim();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        showAlert('Please enter a valid Email address to receive your verification code via Email.', 'warning');
        return;
      }
    }

    if (overrideMethod) {
      setVerificationMethod(overrideMethod);
    }

    setIsSendingOtp(true);
    setOtpError('');
    try {
      const res = await api.post('/verification/request-guest-otp', {
        phone: formData.customerPhone,
        email: formData.customerEmail?.trim() || undefined,
        method: channel,
        socketId: getSocket()?.id,
        forceResend: forceResend === true
      });
      if (res.data.success) {
        if (res.data.alreadyVerified) {
          setIsGuestVerified(true);
          setOtpSent(false);
        } else {
          setOtpSent(true);
        }
      }
    } catch (err) {
      setOtpError(err.response?.data?.message || 'Failed to send OTP');
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleVerifyGuestOtp = async () => {
    if (!otpCode || otpCode.length < 4) {
      setOtpError('Please enter the verification code');
      return;
    }

    setIsVerifyingOtp(true);
    setOtpError('');
    try {
      const res = await api.post('/verification/verify-guest-otp', {
        phone: formData.customerPhone,
        otp: otpCode
      });
      if (res.data.success) {
        setIsGuestVerified(true);
        // alert('Phone number verified successfully!');
      }
    } catch (err) {
      setOtpError(err.response?.data?.message || 'Verification failed');
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const handleRemoveItem = async (item) => {
    try {
      // Determine the item type
      const itemType = item.itemType || item.type || 'product';

      // Get the appropriate ID based on type
      let productId;
      if (itemType === 'fastfood') {
        productId = item.fastFoodId || item.id;
      } else if (itemType === 'service') {
        productId = item.serviceId || item.id;
      } else {
        productId = item.productId || item.id;
      }

      // Build options object
      const options = {
        cartItemId: item.id, // The cart item ID for precise removal
        variantId: item.variantId || null,
        comboId: item.comboId || null,
        batchId: item.batchId || null
      };

      await removeFromCart(productId, itemType, options);
      // Item removed silently - no alert shown
    } catch (error) {
      console.error('Failed to remove item:', error);
      showAlert('Failed to remove item. Please try again.', 'error');
    }
  };


  const handleApplyPromo = async () => {
    if (!promoCodeInput) return;
    setApplyingPromo(true);
    setPromoError('');
    try {
      const res = await api.post('/promo-codes/apply', {
        code: promoCodeInput,
        orderType: cartScope,
        customerPhone: formData.customerPhone
      });
      if (res.data.success) {
        setAppliedPromo(res.data.data);
        // Removed success alert for smoother UX
      }
    } catch (err) {
      setAppliedPromo(null);
      setPromoError(err.response?.data?.message || 'Invalid promo code');
    } finally {
      setApplyingPromo(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Step 1: Frontend Validation
    console.log('🛒 Step 1: Starting frontend validation...');

    if (batchSystemEnabled && isFastFoodScope && activeBatches.length > 0) {
      if (!selectedOrderBatchId && !formData.deliveryTimePreference) {
        showAlert('Please select an active batch OR specify your preferred delivery time.', 'warning', 'Batch or Time Required');
        return;
      }

      if (!selectedOrderBatchId && formData.deliveryTimePreference) {
        // Validate that the specified time is >= the earliest active batch endTime
        const [prefHours, prefMinutes] = formData.deliveryTimePreference.split(':').map(Number);
        const prefDate = new Date();
        prefDate.setHours(prefHours, prefMinutes, 0, 0);

        let earliestBatchDate = null;
        let earliestBatchLabel = null;

        for (const batch of activeBatches) {
          if (batch.endTime) {
            const [bHours, bMinutes] = batch.endTime.split(':').map(Number);
            const bDate = new Date();
            bDate.setHours(bHours, bMinutes, 0, 0);
            if (!earliestBatchDate || bDate < earliestBatchDate) {
              earliestBatchDate = bDate;
              earliestBatchLabel = batch.endTime;
            }
          }
        }

        if (earliestBatchDate && prefDate < earliestBatchDate) {
          showAlert(`Your custom delivery time must be from the earliest batch's end time (${earliestBatchLabel}) and beyond.`, 'warning', 'Invalid Delivery Time');
          return;
        }
      }
    } else if (formData.deliveryTimePreference) {
      // General validation for future time when no batches are active
      const [prefHours, prefMinutes] = formData.deliveryTimePreference.split(':').map(Number);
      const prefDate = new Date();
      prefDate.setHours(prefHours, prefMinutes, 0, 0);
      const now = new Date();
      if (prefDate < now) {
        showAlert('Please select a future time for delivery.', 'warning', 'Invalid Time');
        return;
      }
    }

    const isMarketingMode = localStorage.getItem('marketing_mode') === 'true';

    // Validate delivery method and address
    if (formData.deliveryMethod === 'pick_station' && !formData.pickStation) {
      showAlert(`Please select a ${pickupLabel.toLowerCase()} location to continue with your order.`, 'warning', `${pickupLabel} Required`);
      return;
    }

    if (formData.deliveryMethod === 'home_delivery') {
      const effectiveAddress = (isMarketingMode ? formData.customerAddress : (formData.deliveryAddress || formData.customerAddress)).trim();
      if (!effectiveAddress) {
        showAlert('Please enter your place of delivery to continue.', 'warning', 'Place of Delivery Required');
        const addressField = document.querySelector('textarea[name="customerAddress"], textarea[name="deliveryAddress"], input[name="deliveryAddress"]');
        if (addressField) { addressField.focus(); addressField.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        return;
      }
    }

    // Validate payment method selection
    if (!formData.paymentMethod) {
      showAlert('Please select a payment method', 'warning');
      return;
    }

    if (!formData.paymentSubMethod) {
      showAlert('Please select a payment sub-method', 'warning');
      return;
    }

    // Validate mobile money phone number
    if ((formData.paymentSubMethod === 'airtel_money') &&
      !formData.mobileMoneyPhone.trim()) {
      showAlert('Please enter your mobile money phone number', 'warning');
      return;
    }

    if (formData.mobileMoneyPhone.trim() && !validateKenyanPhone(formData.mobileMoneyPhone.trim())) {
      showAlert(`Mobile Money Phone: ${PHONE_VALIDATION_ERROR}`, 'warning');
      return;
    }

    // Validate customer details in marketing mode OR guest checkout OR logged-in checkout
    if (isMarketingMode) {
      if (!formData.customerName.trim()) {
        showAlert('Please enter your full name', 'warning');
        return;
      }
      if (!formData.customerPhone.trim()) {
        showAlert('Please enter your phone number', 'warning');
        return;
      }
      if (formData.customerPhone.trim() && !validateKenyanPhone(formData.customerPhone.trim())) {
        showAlert(`Phone Number: ${PHONE_VALIDATION_ERROR}`, 'warning');
        return;
      }
      if (!formData.customerAddress.trim()) {
        showAlert('Please enter the customer delivery address', 'warning');
        return;
      }
    } else if (!user) {
      if (!formData.customerName.trim()) {
        showAlert('Please enter your full name', 'warning');
        return;
      }
      if (!formData.customerPhone.trim()) {
        showAlert('Please enter your phone number', 'warning');
        return;
      }
      if (formData.customerPhone.trim() && !validateKenyanPhone(formData.customerPhone.trim())) {
        showAlert(`Phone Number: ${PHONE_VALIDATION_ERROR}`, 'warning');
        return;
      }

      // Enforcement: Guest must be verified (unless already verified via voucher OTP)
      if (!isGuestVerified && !appliedVoucher) {
        showAlert('Please verify your phone number via OTP before placing the order.', 'warning');
        const verifyBtn = document.getElementById('request-otp-btn');
        if (verifyBtn) verifyBtn.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
    } else {
      // Enforcement: Logged in customer must have a verified phone number
      if (!userHasVerifiedPhone) {
        showAlert('A verified phone number is required to place your order. Please add and verify your phone number in the section below.', 'warning');
        const phoneSection = document.getElementById('checkout-phone-verification-section');
        if (phoneSection) {
          phoneSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        return;
      }
    }

    // Validate cart items are still valid
    if (!cart || !cart.items || scopedItems.length === 0) {
      showAlert('Your cart is empty', 'warning');
      return;
    }

    console.log('✅ Frontend validation passed');

    setLoading(true);

    try {
      if (formData.paymentMethod === 'voucher' && !appliedVoucher) {
        showAlert('Please apply a voucher first to use Stored-Value Voucher payment.', 'warning');
        setLoading(false);
        return;
      }
      if (formData.paymentMethod === 'loyalty_points' && (!user?.loyaltyPoints || user.loyaltyPoints < Math.ceil(finalPayableTotal * (loyaltyConfig.pointsAmount / loyaltyConfig.kesAmount)))) {
        const pointsNeeded = Math.ceil(finalPayableTotal * (loyaltyConfig.pointsAmount / loyaltyConfig.kesAmount));
        showAlert(`You need ${pointsNeeded} loyalty points to pay by points. You have ${user?.loyaltyPoints || 0} points.`, 'warning');
        setLoading(false);
        return;
      }
      if (formData.paymentMethod === 'prepay' && !paymentCompleted && !isOrderFullyCoveredByVoucher) {
        showAlert('Please initiate and complete your payment first.', 'warning');
        setLoading(false);
        return;
      } else {
        // Step 2: Prepare order data (for cash on delivery or completed prepay)
        if (user && batchSystemEnabled && isFastFoodScope) {
          const activeCartType = localStorage.getItem('marketing_mode') === 'true' ? 'marketing' : 'personal';
          if (selectedOrderBatchId) {
            await api.patch('/cart/fastfood/batch', {
              batchId: Number(selectedOrderBatchId),
              cartType: activeCartType
            });
          } else {
            await api.patch('/cart/fastfood/batch', {
              batchId: null,
              cartType: activeCartType
            });
          }
        }

        const subtotal = scopedSummary.subtotal || 0;
        const chargedFastFoodSellers = new Set();
        const fastFoodSellerQuantities = buildFastFoodSellerQuantityMap(scopedItems);
        const deliveryFee = formData.deliveryMethod === 'home_delivery'
          ? (scopedSummary.deliveryFee || 0)
          : formData.deliveryMethod === 'pick_station'
            ? (isFastFoodScope
              ? calculateFastFoodPickupPointTotal(scopedItems, selectedStation?.price || 0)
              : ((selectedStation?.price || 0) * totalQuantity))
            : 0;
        const total = subtotal + deliveryFee;

        const orderData = {
          checkoutGroupId,
          deliveryMethod: formData.deliveryMethod,
          deliveryAddress: formData.deliveryMethod === 'home_delivery'
            ? (isMarketingMode ? formData.customerAddress.trim() : (formData.deliveryAddress || formData.customerAddress).trim())
            : null,
          pickStation: formData.deliveryMethod === 'pick_station' ? formData.pickStation : null,
          pickStationId: formData.deliveryMethod === 'pick_station' ? (formData.pickStationId || null) : null,
          paymentMethod: formData.paymentMethod === 'voucher'
            ? (appliedVoucher ? `Stored-Value Voucher (${appliedVoucher.code})` : 'Stored-Value Voucher')
            : formData.paymentMethod === 'loyalty_points'
              ? 'Loyalty Points'
              : formData.paymentMethod === 'wallet'
                ? 'wallet'
                : `${(formData.paymentMethod || 'cash_on_delivery').replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())} - ${(formData.paymentSubMethod || 'default').replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}`,
          paymentType: formData.paymentMethod === 'cash_on_delivery' ? 'cash_on_delivery' : (formData.paymentMethod === 'voucher' || formData.paymentMethod === 'loyalty_points' ? 'prepay' : 'prepay'),
          paymentSubType: formData.paymentMethod === 'wallet' ? 'wallet' : formData.paymentMethod === 'loyalty_points' ? 'loyalty_points' : (formData.paymentSubMethod || formData.paymentMethod),
          paymentId: paymentId, // Attach payment ID for prepay
          primaryReferralCode: formData.referralCode.trim() || null, // Include referral code if provided (order-specific)
          promoCode: appliedPromo?.code || null, // Include applied promo code
          voucherCode: appliedVoucher?.code || null, // Stored-value voucher credit
          cartType: isMarketingMode ? 'marketing' : 'personal',
          deliveryTimePreference: formData.deliveryTimePreference || null, // New field
          items: scopedItems.map((item, idx) => {
            // Determine item-level delivery fee
            let itemDeliveryFee = 0;
            if (formData.deliveryMethod === 'pick_station') {
              if (isFastFoodScope) {
                const sellerKey = `fastfood:${getFastFoodSellerKey(item)}`;
                if (chargedFastFoodSellers.has(sellerKey)) {
                  itemDeliveryFee = 0;
                } else {
                  const sellerItemCount = fastFoodSellerQuantities.get(sellerKey) || 0;
                  itemDeliveryFee = calculateFastFoodSellerIncrementalFee(selectedStation?.price || 0, sellerItemCount);
                }
                chargedFastFoodSellers.add(sellerKey);
              } else {
                itemDeliveryFee = (selectedStation?.price || 0) * item.quantity;
              }
            } else if (formData.deliveryMethod === 'home_delivery') {
              if (isFastFoodScope) {
                const sellerKey = `fastfood:${getFastFoodSellerKey(item)}`;
                if (chargedFastFoodSellers.has(sellerKey)) {
                  itemDeliveryFee = 0;
                } else {
                  const sellerItemCount = fastFoodSellerQuantities.get(sellerKey) || 0;
                  const systemRouteFee = routeFees?.seller_to_customer?.fee !== undefined
                    ? parseFloat(routeFees.seller_to_customer.fee)
                    : null;
                  const sellerBaseFee = scopedItems
                    .filter((sItem) => `fastfood:${getFastFoodSellerKey(sItem)}` === sellerKey)
                    .reduce((maxFee, sItem) => Math.max(maxFee, getFastFoodBaseDeliveryFee(sItem, systemRouteFee)), 0);
                  itemDeliveryFee = calculateFastFoodSellerIncrementalFee(sellerBaseFee, sellerItemCount);
                }
                chargedFastFoodSellers.add(sellerKey);
              } else {
                let unitFee = parseFloat(item.product?.deliveryFee || item.deliveryFee || 0);
                if (unitFee === 0 && routeFees?.seller_to_customer?.fee !== undefined) {
                  unitFee = parseFloat(routeFees.seller_to_customer.fee) / (scopedItems.length || 1);
                  // Note: This is a bit tricky since itemDeliveryFee is per item. 
                  // If we want the total to be 150, we should probably handle it in the summary or split it.
                }
                itemDeliveryFee = unitFee * item.quantity;
              }
            }

            const mappedItem = {
              productId: item.fastFoodId || item.product?.id || item.productId || item.id,
              type: item.itemType || (item.fastFoodId ? 'fastfood' : 'product'),
              quantity: item.quantity,
              price: item.price,
              total: item.total,
              deliveryFee: itemDeliveryFee, // Pass item-level fee to backend
              batchId: (isFastFoodScope && batchSystemEnabled) ? (selectedOrderBatchId ? Number(selectedOrderBatchId) : null) : (item.batchId || null),
              variantId: item.variantId || item.variant_id || null,
              comboId: item.comboId || item.combo_id || null,
              preparationChoice: item.preparationChoice || null
            };
            console.log(`🛒 [Checkout Debug] Mapping Item ${idx}:`, mappedItem);
            return mappedItem;
          }),
          subtotal,
          deliveryFee,
          total,
          isMarketingOrder: localStorage.getItem('marketing_mode') === 'true',
          isGuestOrder: !user,
          customerName: (isMarketingMode || !user) ? formData.customerName : (userProfile?.name || formData.customerName),
          customerPhone: (isMarketingMode || !user)
            ? (formData.customerPhone || formData.mobileMoneyPhone)
            : (userProfile?.phone || formData.customerPhone || formData.mobileMoneyPhone),
          customerEmail: (isMarketingMode || !user) ? formData.customerEmail : (userProfile?.email || formData.customerEmail),
          marketingDeliveryAddress: isMarketingMode ? formData.customerAddress : formData.deliveryAddress,
          deliveryInstructions: isFastFoodScope ? (formData.specialInstructions?.trim() || null) : null,
          totalCommission: scopedSummary.totalCommission || 0,
          paymentProofUrl: formData.paymentProofUrl || null
        };

        console.log('📦 [Checkout Debug] Final Order Data Payload:', JSON.stringify(orderData, null, 2));

        // Step 3: Send order creation request to backend
        console.log('🚀 Step 3: Sending order creation request...');

        // Use axios client configured in ../services/api to hit the API base URL
        const response = await api.post('/orders', orderData);
        const data = response.data;

        if (data.success || response.status === 200) {
          console.log('✅ Step 4: Order created successfully');

          // AUTO-SAVE ADDRESS TO PROFILE: 
          // If the user is logged in and NOT in marketing mode, automatically save their 
          // delivery details to their permanent profile so they don't have to enter them next time.
          if (!isMarketingMode && user && formData.deliveryMethod === 'home_delivery') {
            const addressData = {
              county: formData.editedCounty,
              town: formData.editedTown,
              estate: formData.editedEstate,
              houseNumber: formData.editedHouseNumber
            };

            // Only trigger if at least the core location fields are present
            if (addressData.county && addressData.town) {
              console.log('💾 [Checkout] Auto-saving address to user profile...', addressData);
              userService.updateAddress(addressData).catch(err => {
                console.warn('[Checkout] Background address auto-save failed:', err.message);
              });
            }
          }

          // Step 5: Show success dialog immediately to prevent "empty cart" redirect
          // Only use voucher data confirmed by the backend — do not fall back to local
          // appliedVoucher state, which may be stale and would corrupt the payment label
          // for wallet/loyalty_points orders.
          const fallbackVoucherCode = data.order?.voucherCode || null;
          const fallbackVoucherAmount = Number(data.order?.amountPaidByVoucher ?? data.order?.voucherAmount ?? 0);
          setCreatedOrder({
            ...data.order,
            voucherCode: fallbackVoucherCode,
            voucherAmount: fallbackVoucherAmount
          });
          if (data.order?.voucherRemainingBalance != null) {
            setAppliedVoucher(prev => prev ? { ...prev, balance: Number(data.order.voucherRemainingBalance) } : prev);
          }
          if (data.order?.walletRemainingBalance != null) {
            setInternalWalletBalance(Number(data.order.walletRemainingBalance) || 0);
          }
          setIsSuccessDialogOpen(true);
          // Show confirmation modal immediately instead of waiting on cart clear & profile refreshes
          setLoading(false);

          setPaymentCompleted(false);
          setPaymentId(null);
          setPollingPayment(false);

          // Clear persisted voucher & guest checkout draft state now that the order succeeded
          sessionStorage.removeItem('verifiedAppliedVoucher');
          sessionStorage.removeItem('autoApplyVoucher');
          sessionStorage.removeItem('pendingVoucherCode');
          sessionStorage.removeItem('preferredPaymentMethod');
          sessionStorage.removeItem('voucherInfo');
          try { localStorage.removeItem(CHECKOUT_DRAFT_STORAGE_KEY); } catch (_) { }

          const postOrderTasks = [
            clearCart(cartScope).catch(err => console.warn('⚠️ Background clearCart failed:', err.message))
          ];
          if (user) {
            postOrderTasks.push(
              api.get('/auth/me')
                .then(meRes => {
                  localStorage.setItem('user', JSON.stringify(meRes.data));
                  console.log('✅ User data refreshed after order placement');
                })
                .catch(err => console.warn('⚠️ Failed to refresh user data after order:', err.message)),
              api.get('/wallet')
                .then(walletRes => {
                  const newBal = walletRes.data?.balance ?? 0;
                  setInternalWalletBalance(Number(newBal) || 0);
                })
                .catch(err => console.warn('⚠️ Failed to refresh wallet balance after order:', err.message))
            );
          }
          Promise.allSettled(postOrderTasks);

        } else {
          console.error('❌ Order creation failed:', data?.message);
          showAlert(`Checkout failed: ${data?.message || 'Unknown error'}`, 'error');
        }
      }
    } catch (error) {
      // Axios error handling
      const message = error.response?.data?.message || error.message || 'Checkout failed. Please try again.';
      console.error('❌ Checkout failed:', message);
      showAlert(message, 'error');
    } finally {
      setLoading(false);
    }
  };

  // Helper function to get payment instructions
  const getPaymentInstructions = (paymentSubMethod, paymentInfo = null) => {
    switch (paymentSubMethod) {
      case 'mpesa':
      case 'airtel_money':
        return 'Please follow the manual payment instructions provided below and upload your payment proof to continue.';
      default:
        return 'Please complete payment as per instructions provided.';
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-4 md:py-8">
      <div className="max-w-[1400px] mx-auto px-0 md:px-4">
        <div className="flex items-center justify-between mb-4 md:mb-8 border-b border-gray-100 pb-4 px-4 md:px-0">
          <Link
            to={checkoutBackTarget}
            className="flex items-center text-blue-600 hover:text-blue-800 font-medium transition-colors"
          >
            <FaArrowLeft className="mr-2" /> Back to Cart
          </Link>
          {loading && (
            <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black/60 backdrop-blur-sm transition-all duration-300">
              <div className="bg-white p-8 rounded-2xl shadow-2xl flex flex-col items-center max-w-xs w-full">
                <LoadingSpinner size="xl" message="Processing Order" />
                <p className="text-gray-500 text-center text-sm mb-4">
                  Please wait while we finalize your order. Do not refresh or close this page.
                </p>
                <div className="w-full bg-gray-100 h-1.5 rounded-full overflow-hidden">
                  <div className="bg-orange-500 h-full animate-pulse transition-all duration-500" style={{ width: '80%' }}></div>
                </div>
              </div>
            </div>
          )}
        </div>

        <form ref={checkoutFormRef} onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Column 1: Order Summary */}
          <div className="space-y-6 order-1 lg:order-1">
            <div className="bg-white md:rounded-lg shadow-sm border-0 md:border border-gray-100 p-4 md:p-6 sticky top-4">
              <h2 className="text-xl font-semibold mb-4">Order Summary</h2>

              {/* Order Items */}
              <div className="space-y-4 mb-6 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
                {scopedItems.map((item) => {
                  // Unified Variant/Combo Resolution
                  let variantName = (item.variantName && !isSku(item.variantName)) ? item.variantName : null;
                  let comboName = item.comboName || null;

                  if ((item.itemType === 'fastfood' || item.type === 'fastfood') && item.fastFood) {
                    if (item.variantId && !variantName) {
                      const variants = typeof item.fastFood.sizeVariants === 'string'
                        ? JSON.parse(item.fastFood.sizeVariants || '[]')
                        : (item.fastFood.sizeVariants || []);
                      const v = variants.find(v => (String(v.id) === String(item.variantId) || v.name === item.variantId || v.size === item.variantId));
                      variantName = v?.size || v?.name || item.variantId;
                    }
                    if (item.comboId && !comboName) {
                      const combos = typeof item.fastFood.comboOptions === 'string'
                        ? JSON.parse(item.fastFood.comboOptions || '[]')
                        : (item.fastFood.comboOptions || []);
                      const c = combos.find(c => (String(c.id) === String(item.comboId) || c.name === item.comboId));
                      comboName = c?.name || item.comboId;
                    }
                  } else if ((item.itemType === 'product' || item.type === 'product' || !item.itemType) && item.product) {
                    if (item.variantId && !variantName) {
                      const variant = findVariant(item.product, item.variantId);
                      variantName = getVariantLabel(variant);
                    }
                  }

                  const getSafeImageUrl = (it) => {
                    if (it.itemImage) return it.itemImage;
                    const prod = it.product || it.fastFood || it.service || {};

                    if (prod.coverImage) return prod.coverImage;
                    if (prod.mainImage) return prod.mainImage;
                    if (prod.image) return prod.image;

                    const parseImageArray = (value) => {
                      if (Array.isArray(value)) return value;
                      if (typeof value !== 'string') return [];
                      try {
                        const parsed = JSON.parse(value.replace(/'/g, '"'));
                        return Array.isArray(parsed) ? parsed : [];
                      } catch (_) {
                        return [];
                      }
                    };

                    const imgs = parseImageArray(prod.images || prod.galleryImages);
                    if (imgs.length > 0) return imgs[0]?.url || imgs[0]?.imageUrl || imgs[0];

                    return null;
                  };

                  return (
                    <div key={item.id} className="flex items-start space-x-3 sm:space-x-4 border-b border-gray-100 pb-4 last:border-b-0 last:pb-0">
                      <div className="w-16 h-16 sm:w-20 sm:h-20 bg-gray-100 rounded-lg overflow-hidden flex-shrink-0">
                        <img
                          src={resolveImageUrl(getSafeImageUrl(item), fileBase)}
                          alt={item.itemName || item.product?.name || item.fastFood?.name || item.name}
                          className="w-full h-full object-cover"
                          onError={(e) => { e.currentTarget.src = '/placeholder.jpg'; }}
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-bold text-gray-900 text-[11px] sm:text-xs leading-tight mb-0.5">
                          {item.itemName || item.product?.name || item.fastFood?.name || item.service?.title || item.name || 'Unnamed Item'}
                        </h3>
                        <p className="text-[9px] text-gray-500 mb-1">
                          Seller: <span className="font-semibold text-gray-700">{item.sellerBusinessName || 'Direct Seller'}</span>
                        </p>
                        {/* Display variant/combo names for all items */}
                        {(variantName || comboName || item.variantName) && (
                          <div className="flex flex-wrap gap-1 mt-0.5">
                            {(variantName || item.variantName) && item.variantName !== '0-0' && variantName !== '0-0' && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-medium bg-blue-50 text-blue-700 border border-blue-100">
                                {item.variantName || variantName}
                              </span>
                            )}
                            {comboName && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-medium bg-purple-50 text-purple-700 border border-purple-100">
                                {comboName}
                              </span>
                            )}
                          </div>
                        )}

                        <p className="text-xs text-gray-600 mt-1">Qty: {item.quantity}</p>
                      </div>
                      <div className="flex flex-col items-end justify-between flex-shrink-0 self-stretch">
                        <p className="text-xs font-bold text-gray-900">{formatPrice(item.total)}</p>
                        {/* Remove Item Button */}
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(item)}
                          className="p-2 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-all mt-auto"
                          title="Remove item"
                        >
                          <FaTrash className="text-sm" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Add More Items Button */}
              <div className="mb-6">
                <Link
                  to={isFastFoodScope ? "/fastfood" : "/"}
                  className="flex items-center justify-center gap-2 w-full px-4 py-2.5 bg-gradient-to-r from-blue-500 to-blue-600 text-white font-semibold rounded-lg hover:from-blue-600 hover:to-blue-700 transition-all shadow-sm"
                >
                  <FaShoppingBag className="text-sm" />
                  <span className="text-sm">Add More Items</span>
                </Link>
              </div>


              {/* Order Totals */}
              <div className="border-t pt-4 space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Subtotal</span>
                  <span className="font-medium">{formatPrice(scopedSummary.subtotal || 0)}</span>
                </div>

                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Delivery Fee</span>
                  <span className="font-medium">
                    {formData.deliveryMethod === 'pick_station' ? (
                      selectedStation?.price > 0
                        ? formatPrice(isFastFoodScope
                          ? calculateFastFoodPickupPointTotal(scopedItems, selectedStation?.price || 0)
                          : selectedStation.price * totalQuantity)
                        : <span className="text-green-600">FREE</span>
                    ) : formData.deliveryMethod === 'home_delivery' ? (
                      scopedSummary.deliveryFee === 0
                        ? <span className="text-green-600">FREE</span>
                        : formatPrice(scopedSummary.deliveryFee || 0)
                    ) : (
                      <span className="text-green-600">FREE</span>
                    )}
                  </span>
                </div>

                {appliedPromo && scopedSummary.discountAmount > 0 && (
                  <div className="flex justify-between text-sm text-green-600 font-bold">
                    <span>Discount ({appliedPromo.discountPercentage}%)</span>
                    <span>-{formatPrice(scopedSummary.discountAmount)}</span>
                  </div>
                )}

                {(() => {
                  const computedGrossOrderAmount = Math.max(0, (formData.deliveryMethod === 'home_delivery'
                    ? (scopedSummary.subtotal + scopedSummary.deliveryFee)
                    : formData.deliveryMethod === 'pick_station'
                      ? (scopedSummary.subtotal + (isFastFoodScope
                        ? calculateFastFoodPickupPointTotal(scopedItems, selectedStation?.price || 0)
                        : (selectedStation?.price || 0) * totalQuantity))
                      : scopedSummary.subtotal) - (appliedPromo ? scopedSummary.discountAmount : 0));
                  const usingOrderSnapshot = Boolean(createdOrder && scopedItems.length === 0);
                  const grossOrderAmount = usingOrderSnapshot
                    ? Number(createdOrder.grossOrderTotal ?? (Number(createdOrder.total || 0) + Number(createdOrder.voucherAmount || 0)))
                    : computedGrossOrderAmount;
                  const effectiveVoucherCovered = usingOrderSnapshot
                    ? Number(createdOrder.amountPaidByVoucher ?? createdOrder.voucherAmount ?? 0)
                    : voucherCoverageAmount;
                  const effectiveVoucherRemaining = usingOrderSnapshot && createdOrder.voucherRemainingBalance != null
                    ? Number(createdOrder.voucherRemainingBalance)
                    : remainingVoucherBalance;
                  const hasAppliedVoucher = Boolean((appliedVoucher || (usingOrderSnapshot && createdOrder.voucherCode)) && effectiveVoucherCovered > 0);
                  const balanceDueAmount = usingOrderSnapshot
                    ? Number(createdOrder.total || 0)
                    : Math.max(0, Number((grossOrderAmount - effectiveVoucherCovered).toFixed(2)));

                  if (!hasAppliedVoucher) {
                    return (
                      <div className="border-t border-gray-100 pt-3">
                        <div className="flex justify-between text-xl font-bold text-blue-900 leading-none">
                          <span>Order Amount</span>
                          <span>{formatPrice(grossOrderAmount)}</span>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div className="border-t border-gray-200 pt-3 space-y-2">
                      <div className="flex justify-between text-base font-bold text-gray-900">
                        <span>Order Amount</span>
                        <span>{formatPrice(grossOrderAmount)}</span>
                      </div>
                      <div className="flex justify-between text-sm text-emerald-700 font-bold bg-emerald-50 px-2.5 py-1.5 rounded-lg border border-emerald-200">
                        <span>🎟️ Paid by Voucher ({appliedVoucher?.code || createdOrder?.voucherCode})</span>
                        <span>-{formatPrice(effectiveVoucherCovered)}</span>
                      </div>
                      {effectiveVoucherRemaining > 0 && (
                        <div className="flex justify-between text-xs text-emerald-700 font-semibold px-1">
                          <span>Voucher Balance Remaining</span>
                          <span>{formatPrice(effectiveVoucherRemaining)}</span>
                        </div>
                      )}
                      <div className="border-t border-gray-200 pt-2.5">
                        <div className={`flex justify-between text-lg font-extrabold leading-none ${balanceDueAmount === 0 ? 'text-emerald-700' : formData.paymentMethod === 'cash_on_delivery' ? 'text-orange-600' : 'text-blue-900'}`}>
                          <span>
                            {balanceDueAmount === 0
                              ? 'Balance Due'
                              : formData.paymentMethod === 'cash_on_delivery'
                                ? 'Balance Due on Delivery'
                                : 'Balance to Pay'}
                          </span>
                          <span>{formatPrice(balanceDueAmount)}</span>
                        </div>
                        {balanceDueAmount === 0 && (
                          <p className="text-[11px] text-emerald-600 font-semibold mt-1 text-right">
                            ✓ 100% Covered by Voucher Balance
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Batch selection visibility fixed */}
              {isFastFoodScope && batchSystemEnabled && (activeBatches.length > 0 || loadingBatches) && (
                <div className="mt-6 pt-6 border-t border-gray-100 transition-all animate-in fade-in slide-in-from-top-2">
                  <h3 className="text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-2">
                    Select Order Batch *
                  </h3>
                  <p className="text-[10px] text-gray-500 mb-3">
                    Choose one active batch for this fastfood order.
                  </p>

                  {loadingBatches ? (
                    <div className="text-[10px] text-gray-500 italic">Loading active batches...</div>
                  ) : activeBatches.length === 0 ? (
                    <div className="text-[10px] text-red-600 bg-red-50 border border-red-100 rounded p-2 font-medium">
                      No active batches are available right now.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {activeBatches.map((batch) => {
                        const checked = String(selectedOrderBatchId) === String(batch.id);
                        return (
                          <label
                            key={batch.id}
                            className={`flex items-start gap-2 p-2.5 border rounded-md cursor-pointer transition-all select-none ${checked ? 'border-orange-400 bg-orange-50/50 shadow-sm' : 'border-gray-100 bg-white hover:border-gray-200'}`}
                          >
                            <input
                              type="radio"
                              name="orderBatch"
                              checked={checked}
                              onChange={() => {
                                setSelectedOrderBatchId(String(batch.id));
                                if (batch.expectedDelivery && /^([01]\d|2[0-3]):([0-5]\d)$/.test(batch.expectedDelivery)) {
                                  setFormData(prev => ({ ...prev, deliveryTimePreference: batch.expectedDelivery }));
                                }
                              }}
                              className="mt-0.5 h-3.5 w-3.5 accent-orange-500"
                            />
                            <div className="flex-1">
                              <div className="font-bold text-[11px] text-gray-900 leading-tight">{batch.name || `Batch #${batch.id}`}</div>
                              <div className="flex flex-col gap-0 mt-0.5">
                                <div className="text-[9px] text-gray-500 font-medium">Within: {batch.startTime} - {batch.endTime}</div>
                                {batch.expectedDelivery && (
                                  <div className="text-[9px] text-orange-600 font-bold uppercase tracking-tight">Delivery by {batch.expectedDelivery}</div>
                                )}
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  )}

                  {selectedOrderBatch ? (
                    <p className="mt-2 text-[10px] text-green-700 font-medium">
                      Selected: <span className="font-bold">{selectedOrderBatch.name || `Batch #${selectedOrderBatch.id}`}</span>
                    </p>
                  ) : null}
                </div>
              )}

              {isFastFoodScope && (
                <div className="mt-6 pt-6 border-t border-gray-100 transition-all animate-in fade-in slide-in-from-top-2">
                  <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-2">
                    Preferred Delivery Time (Optional)
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <input
                        type="time"
                        name="deliveryTimePreference"
                        value={formData.deliveryTimePreference}
                        onChange={(e) => {
                          const newTime = e.target.value;
                          if (newTime) {
                            // Clear batch selection if user types a custom time
                            setSelectedOrderBatchId(null);
                          }
                          handleInputChange(e);
                        }}
                        className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all bg-white"
                      />
                    </div>
                    {activeBatches.length === 0 && (
                      <button
                        type="button"
                        onClick={() => setFormData(prev => ({ ...prev, deliveryTimePreference: '' }))}
                        className="text-[10px] text-gray-400 hover:text-red-500 font-bold uppercase transition-colors px-2"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <p className="text-[9px] text-gray-500 mt-2 italic leading-tight">
                    {activeBatches.length > 0
                      ? `* You must select either an active batch above OR specify a custom time here (must be beyond the earliest batch).`
                      : `* We'll do our best to deliver around this time. Please choose a future time.`
                    }
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Column 2: Delivery Information */}
          <div className="space-y-6 order-2 lg:order-2">
            <div className="bg-white md:rounded-lg shadow-sm border-0 md:border border-gray-100 p-4 md:p-6">
              <h2 className="text-xl font-semibold mb-4 text-gray-800">Delivery Information</h2>
              <div className="space-y-4">
                {/* Delivery Method Selection */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-4">
                    Delivery Method *
                  </label>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div
                      onClick={() => setFormData(prev => ({ ...prev, deliveryMethod: 'home_delivery' }))}
                      className={`relative p-4 border-2 rounded-lg cursor-pointer transition-all duration-200 ${formData.deliveryMethod === 'home_delivery'
                        ? 'border-blue-500 bg-blue-50 ring-2 ring-blue-200'
                        : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                        }`}
                    >
                      <div className="flex items-center">
                        <div className={`w-4 h-4 rounded-full border-2 mr-3 flex items-center justify-center ${formData.deliveryMethod === 'home_delivery'
                          ? 'border-blue-500 bg-blue-500'
                          : 'border-gray-300'
                          }`}>
                          {formData.deliveryMethod === 'home_delivery' && (
                            <div className="w-2 h-2 rounded-full bg-white"></div>
                          )}
                        </div>
                        <FaMapMarkerAlt className="text-blue-600 mr-3" size={18} />
                        <div>
                          <div className="font-medium text-gray-900">Home Delivery</div>
                          <div className="text-sm text-gray-600">Delivered to your door</div>
                        </div>
                      </div>
                    </div>

                    <div
                      onClick={() => setFormData(prev => ({ ...prev, deliveryMethod: 'pick_station' }))}
                      className={`relative p-4 border-2 rounded-lg cursor-pointer transition-all duration-200 ${formData.deliveryMethod === 'pick_station'
                        ? 'border-blue-500 bg-blue-50 ring-2 ring-blue-200'
                        : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                        }`}
                    >
                      <div className="flex items-center">
                        <div className={`w-4 h-4 rounded-full border-2 mr-3 flex items-center justify-center ${formData.deliveryMethod === 'pick_station'
                          ? 'border-blue-500 bg-blue-500'
                          : 'border-gray-300'
                          }`}>
                          {formData.deliveryMethod === 'pick_station' && (
                            <div className="w-2 h-2 rounded-full bg-white"></div>
                          )}
                        </div>
                        <FaStore className="text-green-600 mr-3" size={18} />
                        <div>
                          <div className="font-medium text-gray-900">{pickupLabel}</div>
                          <div className="text-sm text-gray-600">
                            {isFastFoodScope ? 'Collect from fast food pickup points' : 'Collect from our pickup stations'}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Pick Station Selection */}
                {formData.deliveryMethod === 'pick_station' && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Select {pickupLabel} *
                    </label>
                    <select
                      name="pickStation"
                      value={selectedStation ? String(selectedStation.id) : ''}
                      onChange={(e) => {
                        const stationId = e.target.value;
                        const station = pickStations.find(s => String(s.id) === stationId) || null;
                        setSelectedStation(station);
                        setFormData(prev => ({
                          ...prev,
                          pickStation: station ? `${station.name} - ${station.location}` : '',
                          pickStationId: stationId || null,
                        }));
                      }}
                      className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      required={formData.deliveryMethod === 'pick_station'}
                      disabled={loadingStations}
                    >
                      <option value="">{loadingStations ? `Loading ${pickupLabelPlural.toLowerCase()}...` : `Choose a ${pickupLabel.toLowerCase()}`}</option>
                      {pickStations.map(station => (
                        <option key={station.id} value={String(station.id)}>
                          {station.name} - {station.location} {station.price > 0 ? `(KES ${station.price})` : '(Free)'}
                        </option>
                      ))}
                    </select>
                  </div>
                )}



                {/* Home Delivery Address */}
                {formData.deliveryMethod === 'home_delivery' && (() => {
                  const isMarketingModeActive = localStorage.getItem('marketing_mode') === 'true';
                  const isVoucherMode = Boolean(isVoucherRedemptionFlow || appliedVoucher);

                  return (
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <label className="block text-sm font-medium text-gray-700">
                          {isVoucherMode && !isMarketingModeActive ? 'Place of Delivery *' : 'Delivery Address *'}{' '}
                          <span className="text-red-500 text-xs font-normal">(Required)</span>
                        </label>
                        {!isMarketingModeActive && user && !isVoucherMode && (
                          <button
                            type="button"
                            onClick={() => setFormData(prev => ({ ...prev, isEditingAddress: !prev.isEditingAddress }))}
                            className="text-sm text-blue-600 hover:text-blue-800 flex items-center"
                          >
                            <FaEdit className="mr-1" size={12} />
                            {formData.isEditingAddress ? 'Use Simple Input' : 'Edit Saved Profile Address'}
                          </button>
                        )}
                        {!isMarketingModeActive && !user && (
                          <Link
                            to="/login"
                            state={{ from: { pathname: location.pathname, search: location.search } }}
                            className="text-xs font-bold text-blue-600 hover:underline"
                          >
                            Have an account? Login
                          </Link>
                        )}
                      </div>

                      {/* Simple Voucher Checkout Flow: Compact Recipient + Single Place of Delivery Only */}
                      {isVoucherMode && !isMarketingModeActive ? (
                        <div className="space-y-4">
                          {!user && (
                            <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-bold text-emerald-900 uppercase tracking-wider">
                                  Recipient Contact Details
                                </span>
                                {(appliedVoucher || isGuestVerified) && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                                    <FaCheckCircle className="w-3 h-3" />
                                    Verified via Voucher (No extra OTP needed)
                                  </span>
                                )}
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div>
                                  <label className="block text-xs font-medium text-gray-700 mb-1">Recipient Full Name *</label>
                                  <input
                                    type="text"
                                    name="customerName"
                                    value={formData.customerName}
                                    onChange={handleInputChange}
                                    placeholder="Enter your full name"
                                    className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
                                    required
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs font-medium text-gray-700 mb-1">Contact Phone Number *</label>
                                  <input
                                    type="tel"
                                    name="customerPhone"
                                    value={formData.customerPhone}
                                    onInput={(e) => e.target.value = formatKenyanPhoneInput(e.target.value)}
                                    onChange={handleInputChange}
                                    placeholder="e.g. 0712345678"
                                    className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
                                    required
                                  />
                                </div>
                              </div>
                            </div>
                          )}

                          <div>
                            <label className="block text-xs font-medium text-gray-700 mb-1">
                              Place of Delivery *
                            </label>
                            <textarea
                              name={!user ? 'customerAddress' : 'deliveryAddress'}
                              value={!user ? formData.customerAddress : formData.deliveryAddress}
                              onChange={(e) => {
                                const val = e.target.value;
                                setFormData(prev => ({
                                  ...prev,
                                  deliveryAddress: val,
                                  customerAddress: val
                                }));
                              }}
                              placeholder="Enter where we should deliver (e.g. Gate A, Nyayo Hostels Room 12, Kahawa West)"
                              rows="2"
                              className="w-full border border-gray-300 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
                              required
                            />
                          </div>
                        </div>
                      ) : (
                        <>
                          {/* Address requirement hint */}
                          <div className="mb-3 p-2 bg-blue-50 border-l-4 border-blue-500 rounded">
                            <p className="text-xs text-blue-800">
                              <strong>📍 Required:</strong> Please provide your delivery place to ensure accurate delivery of your order.
                            </p>
                          </div>

                          {/* Guest Checkout Indicator (standard non-voucher checkout) */}
                          {!user && (
                            <div className="mb-4 p-4 bg-orange-50 border border-orange-200 rounded-lg flex items-center justify-between">
                              <div>
                                <p className="text-sm font-bold text-orange-800">Checkout as Guest</p>
                                <p className="text-xs text-orange-700">You don't need an account to place this order.</p>
                              </div>
                              <Link
                                to="/login"
                                state={{ from: { pathname: location.pathname, search: location.search } }}
                                className="text-xs font-bold text-blue-600 underline"
                              >
                                Login instead?
                              </Link>
                            </div>
                          )}

                          {/* Marketing Mode Lookup Section */}
                          {localStorage.getItem('marketing_mode') === 'true' && (
                            <div className={`bg-orange-50 p-4 rounded-lg border border-orange-100 mb-4 transition-all ${(!isLookupUsed && (formData.customerName || formData.customerPhone || formData.customerAddress)) ? 'opacity-50 grayscale pointer-events-none' : ''}`}>
                              <div className="flex justify-between items-center mb-2">
                                <label className="block text-xs font-bold text-orange-800 uppercase tracking-wider">
                                  Lookup Existing Customer
                                </label>
                                {isLookupUsed && (
                                  <button
                                    type="button"
                                    onClick={handleResetCustomerDetails}
                                    className="text-[10px] font-bold text-orange-600 hover:text-orange-800 underline underline-offset-2"
                                  >
                                    Clear & Search Another
                                  </button>
                                )}
                              </div>
                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  id="customer-lookup-input"
                                  placeholder="Enter Name, Phone, or Email..."
                                  disabled={!isLookupUsed && (formData.customerName || formData.customerPhone || formData.customerAddress)}
                                  className="flex-1 border border-orange-200 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 bg-white disabled:bg-gray-100 disabled:cursor-not-allowed"
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleCustomerLookup(e.target.value);
                                    }
                                  }}
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const val = document.getElementById('customer-lookup-input').value;
                                    handleCustomerLookup(val);
                                  }}
                                  disabled={isSearchingCustomer || (!isLookupUsed && (formData.customerName || formData.customerPhone || formData.customerAddress))}
                                  className="px-4 py-2 bg-orange-600 text-white rounded-md hover:bg-orange-700 disabled:opacity-50 text-sm font-bold flex items-center gap-2 transition-all shadow-sm"
                                >
                                  {isSearchingCustomer ? (
                                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                  ) : (
                                    <FaSearch size={14} />
                                  )}
                                  <span>{isSearchingCustomer ? 'Searching...' : 'Search'}</span>
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Address Display - In Marketing mode, only show if searched and found */}
                          {((localStorage.getItem('marketing_mode') !== 'true' && userProfile && (userProfile.name || userProfile.phone || userProfile.county)) ||
                            (localStorage.getItem('marketing_mode') === 'true' && isLookupUsed && searchedCustomer)) && (
                              <div className="border border-gray-200 rounded-md overflow-hidden mb-4">
                                <table className="w-full">
                                  <tbody>
                                    {/* Use searchedCustomer if available (marketing mode), otherwise use userProfile */}
                                    {(() => {
                                      const displayData = (localStorage.getItem('marketing_mode') === 'true' ? searchedCustomer : userProfile) || {};
                                      return (
                                        <>
                                          <tr className="border-b border-gray-100">
                                            <td className="px-4 py-2 bg-gray-50 text-sm font-medium text-gray-700 w-1/3">Name</td>
                                            <td className="px-4 py-2 text-sm text-gray-900 font-bold">{displayData.name}</td>
                                          </tr>
                                          <tr className="border-b border-gray-100">
                                            <td className="px-4 py-2 bg-gray-50 text-sm font-medium text-gray-700">Phone</td>
                                            <td className="px-4 py-2 text-sm text-gray-900">{displayData.phone}</td>
                                          </tr>
                                          {displayData.email && (
                                            <tr className="border-b border-gray-100">
                                              <td className="px-4 py-2 bg-gray-50 text-sm font-medium text-gray-700">Email</td>
                                              <td className="px-4 py-2 text-sm text-gray-900">{displayData.email}</td>
                                            </tr>
                                          )}
                                          {displayData.county && (
                                            <tr className="border-b border-gray-100">
                                              <td className="px-4 py-2 bg-gray-50 text-sm font-medium text-gray-700">Location</td>
                                              <td className="px-4 py-2 text-sm text-gray-900">
                                                {[displayData.county, displayData.town, displayData.estate, displayData.houseNumber].filter(Boolean).join(', ')}
                                              </td>
                                            </tr>
                                          )}
                                        </>
                                      );
                                    })()}
                                  </tbody>
                                </table>
                                <p className="text-[11px] text-orange-700 bg-orange-50 px-4 py-2 italic font-medium">
                                  {localStorage.getItem('marketing_mode') === 'true'
                                    ? "Customer found! You can still refine their details below if needed."
                                    : "This is your saved address. Click \"Edit Address\" to modify if needed."}
                                </p>
                              </div>
                            )}

                          {/* Integrated Manual Entry for Marketing Mode or Guest (Consolidated) */}
                          {(localStorage.getItem('marketing_mode') === 'true' || !user) && (
                            <div className="mt-4 space-y-4 bg-orange-50/30 p-4 rounded-lg border border-orange-100 mb-6">
                              <div className="flex justify-between items-center">
                                <h3 className="text-sm font-bold text-orange-800 uppercase tracking-wider">
                                  {!user ? 'Guest Contact Details' : (isLookupUsed ? 'Refine Customer Details' : 'Manual Customer Details')}
                                </h3>
                                {(formData.customerName || formData.customerPhone || formData.customerAddress) && (
                                  <button
                                    type="button"
                                    onClick={handleResetCustomerDetails}
                                    className="text-[10px] font-bold text-orange-600 hover:text-orange-800 underline underline-offset-2"
                                  >
                                    Clear All
                                  </button>
                                )}
                              </div>
                              <p className="text-xs font-medium text-gray-500 italic">
                                {isLookupUsed ? 'Details auto-filled from lookup. Edit below if needed.' : (formData.customerName || formData.customerPhone || formData.customerAddress) ? 'Lookup disabled (manual entry started)' : 'Fill details below or use lookup above'}
                              </p>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                  <label className="block text-xs font-medium text-gray-700 mb-1">Customer Full Name *</label>
                                  <input
                                    type="text"
                                    name="customerName"
                                    value={formData.customerName}
                                    onChange={handleInputChange}
                                    placeholder="Full name"
                                    className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 bg-white"
                                    required={(localStorage.getItem('marketing_mode') === 'true' || !user)}
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs font-medium text-gray-700 mb-1">Customer Phone Number *</label>
                                  <input
                                    type="tel"
                                    name="customerPhone"
                                    value={formData.customerPhone}
                                    onInput={(e) => e.target.value = formatKenyanPhoneInput(e.target.value)}
                                    onChange={handleInputChange}
                                    placeholder="e.g., 0712345678, 0123456789, or +254712345678"
                                    className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 bg-white"
                                    required={(localStorage.getItem('marketing_mode') === 'true' || !user)}
                                  />
                                </div>
                              </div>

                              {/* Guest OTP Verification UI */}
                              {!user && localStorage.getItem('marketing_mode') !== 'true' && (
                                <div className="mt-4 p-4 bg-white rounded-lg border-2 border-orange-400 shadow-lg animate-pulse-subtle">
                                  {!isGuestVerified ? (
                                    <div className="space-y-4">
                                      <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                          <div className="w-2 h-2 rounded-full bg-orange-500 animate-ping"></div>
                                          <label className="text-[11px] font-black text-orange-800 uppercase tracking-wider">Phone Verification Required</label>
                                        </div>
                                        {otpSent && (
                                          <button
                                            type="button"
                                            onClick={() => handleRequestGuestOtp(true)}
                                            disabled={isSendingOtp}
                                            className="text-[10px] text-blue-600 font-bold hover:underline"
                                          >
                                            Resend Code
                                          </button>
                                        )}
                                      </div>

                                      <p className="text-[10px] text-gray-600 font-medium leading-relaxed">
                                        To ensure secure delivery and prevent fraudulent orders, guest customers must verify their phone number.
                                      </p>

                                      {!otpSent ? (
                                        <div className="space-y-3">
                                          <div className="flex gap-1.5 p-1 bg-gray-100 rounded-lg">
                                            <button
                                              type="button"
                                              onClick={() => setVerificationMethod('sms')}
                                              className={`flex-1 py-1.5 px-2 rounded-md text-[10px] font-bold uppercase transition-all ${verificationMethod === 'sms' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:bg-gray-200'
                                                }`}
                                            >
                                              SMS
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => setVerificationMethod('whatsapp')}
                                              className={`flex-1 py-1.5 px-2 rounded-md text-[10px] font-bold uppercase transition-all ${verificationMethod === 'whatsapp' ? 'bg-white text-green-600 shadow-sm' : 'text-gray-500 hover:bg-gray-200'
                                                }`}
                                            >
                                              WhatsApp
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => setVerificationMethod('email')}
                                              className={`flex-1 py-1.5 px-2 rounded-md text-[10px] font-bold uppercase transition-all ${verificationMethod === 'email' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-500 hover:bg-gray-200'
                                                }`}
                                            >
                                              Email
                                            </button>
                                          </div>
                                          {verificationMethod === 'email' && (
                                            <div>
                                              <input
                                                type="email"
                                                name="customerEmail"
                                                value={formData.customerEmail}
                                                onChange={handleInputChange}
                                                placeholder="Enter email address for verification code"
                                                className="w-full border border-indigo-200 rounded-md px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-indigo-50/40"
                                              />
                                            </div>
                                          )}
                                          <button
                                            type="button"
                                            id="request-otp-btn"
                                            onClick={() => handleRequestGuestOtp(false)}
                                            disabled={isSendingOtp || !formData.customerPhone || (verificationMethod === 'email' && !formData.customerEmail)}
                                            className={`w-full py-3 text-white rounded-md font-black text-xs shadow-md disabled:opacity-50 transition-all flex items-center justify-center gap-2 uppercase tracking-widest ${verificationMethod === 'whatsapp'
                                              ? 'bg-green-600 hover:bg-green-700 hover:shadow-green-200'
                                              : verificationMethod === 'email'
                                                ? 'bg-indigo-600 hover:bg-indigo-700 hover:shadow-indigo-200'
                                                : 'bg-orange-600 hover:bg-orange-700 hover:shadow-orange-200'
                                              }`}
                                          >
                                            {isSendingOtp ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : null}
                                            Verify My Number
                                          </button>
                                        </div>
                                      ) : (
                                        <div className="space-y-3">
                                          <div className="bg-blue-50 p-3 rounded text-[11px] text-blue-800 leading-relaxed border border-blue-100">
                                            {verificationMethod === 'email' ? (
                                              <>We've sent a 6-digit code to <strong>{formData.customerEmail}</strong> to verify <strong>{formData.customerPhone}</strong>. Please enter it below.</>
                                            ) : (
                                              <>We've sent a 6-digit code to <strong>{formData.customerPhone}</strong> via <strong>{verificationMethod.toUpperCase()}</strong>. Please enter it below.</>
                                            )}
                                          </div>
                                          <div className="flex gap-2">
                                            <input
                                              type="text"
                                              inputMode="numeric"
                                              autoComplete="one-time-code"
                                              value={otpCode}
                                              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                                              placeholder="000000"
                                              maxLength={6}
                                              className="flex-1 border-2 border-orange-200 rounded-md px-3 py-2 text-center font-black text-lg tracking-[0.5em] focus:border-orange-500 focus:ring-0 transition-colors placeholder:tracking-normal placeholder:font-normal placeholder:text-gray-300"
                                            />
                                            <button
                                              type="button"
                                              onClick={handleVerifyGuestOtp}
                                              disabled={isVerifyingOtp || otpCode.length < 4}
                                              className="px-6 py-2 bg-green-600 text-white rounded-md font-black text-xs hover:bg-green-700 disabled:opacity-50 transition-all flex items-center justify-center min-w-[100px] uppercase tracking-widest shadow-md"
                                            >
                                              {isVerifyingOtp ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : 'Confirm'}
                                            </button>
                                          </div>
                                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-gray-100 text-[10px]">
                                            <span className="text-gray-500 font-medium">Didn&apos;t receive it? Try another channel:</span>
                                            <div className="flex items-center gap-2">
                                              {verificationMethod !== 'whatsapp' && (
                                                <button type="button" disabled={isSendingOtp} onClick={() => handleRequestGuestOtp(true, 'whatsapp')} className="font-bold text-green-600 hover:underline">
                                                  WhatsApp
                                                </button>
                                              )}
                                              {verificationMethod !== 'sms' && (
                                                <button type="button" disabled={isSendingOtp} onClick={() => handleRequestGuestOtp(true, 'sms')} className="font-bold text-blue-600 hover:underline">
                                                  SMS
                                                </button>
                                              )}
                                              {verificationMethod !== 'email' && (
                                                <button
                                                  type="button"
                                                  disabled={isSendingOtp}
                                                  onClick={() => {
                                                    if (!formData.customerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.customerEmail.trim())) {
                                                      setVerificationMethod('email');
                                                      setOtpSent(false);
                                                    } else {
                                                      handleRequestGuestOtp(true, 'email');
                                                    }
                                                  }}
                                                  className="font-bold text-indigo-600 hover:underline"
                                                >
                                                  Email
                                                </button>
                                              )}
                                            </div>
                                          </div>
                                        </div>
                                      )}
                                      {otpError && <p className="text-[10px] text-red-600 font-bold bg-red-50 p-2 rounded border border-red-100">{otpError}</p>}
                                    </div>
                                  ) : (
                                    <div className="flex items-center gap-3 text-green-700 bg-green-50 p-3 rounded-lg border border-green-200">
                                      <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center text-green-600 shrink-0">
                                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7"></path>
                                        </svg>
                                      </div>
                                      <div>
                                        <p className="text-xs font-black uppercase tracking-tight">Number Verified</p>
                                        <p className="text-[10px] opacity-80 font-medium">You can now proceed to place your order securely.</p>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              )}
                              <div>
                                <label className="block text-xs font-medium text-gray-700 mb-1">Customer Email (Optional)</label>
                                <input
                                  type="email"
                                  name="customerEmail"
                                  value={formData.customerEmail}
                                  onChange={handleInputChange}
                                  placeholder="Email address"
                                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 bg-white"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-medium text-gray-700 mb-1">Customer Delivery Address *</label>
                                <textarea
                                  name="customerAddress"
                                  value={formData.customerAddress}
                                  onChange={handleInputChange}
                                  placeholder="Precise delivery details (Estate, House No, Town)"
                                  rows="2"
                                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 bg-white"
                                  required={(localStorage.getItem('marketing_mode') === 'true' || !user)}
                                />
                              </div>
                            </div>
                          )}

                          {localStorage.getItem('marketing_mode') !== 'true' && user && (
                            formData.isEditingAddress ? (
                              <div className="space-y-4">
                                {/* Basic info (read-only) */}
                                {userProfile?.name && (
                                  <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
                                    <input
                                      type="text"
                                      value={userProfile.name}
                                      readOnly
                                      className="w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-50 text-gray-600"
                                    />
                                  </div>
                                )}
                                {userProfile?.phone && (
                                  <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                                    <input
                                      type="tel"
                                      value={userProfile.phone}
                                      readOnly
                                      className="w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-50 text-gray-600"
                                    />
                                  </div>
                                )}
                                {userProfile?.additionalPhone && (
                                  <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Additional Phone</label>
                                    <input
                                      type="tel"
                                      value={userProfile.additionalPhone}
                                      readOnly
                                      className="w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-50 text-gray-600"
                                    />
                                  </div>
                                )}

                                {/* Editable customer address fields */}
                                <div>
                                  <label className="block text-sm font-medium text-gray-700 mb-1">County *</label>
                                  <select
                                    value={formData.editedCounty}
                                    onChange={(e) => setFormData(prev => ({ ...prev, editedCounty: e.target.value }))}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                    required
                                  >
                                    <option value="">Select County</option>
                                    {[
                                      'Baringo', 'Bomet', 'Bungoma', 'Busia', 'Elgeyo-Marakwet', 'Embu', 'Garissa', 'Homa Bay',
                                      'Isiolo', 'Kajiado', 'Kakamega', 'Kericho', 'Kiambu', 'Kilifi', 'Kirinyaga', 'Kisii',
                                      'Kisumu', 'Kitui', 'Kwale', 'Laikipia', 'Lamu', 'Machakos', 'Makueni', 'Mandera',
                                      'Marsabit', 'Meru', 'Migori', 'Mombasa', 'Murang\'a', 'Nairobi City', 'Nakuru',
                                      'Nandi', 'Narok', 'Nyamira', 'Nyandarua', 'Nyeri', 'Samburu', 'Siaya', 'Taita-Taveta',
                                      'Tana River', 'Tharaka-Nithi', 'Trans Nzoia', 'Turkana', 'Uasin Gishu', 'Vihiga',
                                      'Wajir', 'West Pokot'
                                    ].map(county => (
                                      <option key={county} value={county}>{county}</option>
                                    ))}
                                  </select>
                                </div>

                                <div>
                                  <label className="block text-sm font-medium text-gray-700 mb-1">Town/City/Institution *</label>
                                  <input
                                    type="text"
                                    value={formData.editedTown}
                                    onChange={(e) => setFormData(prev => ({ ...prev, editedTown: e.target.value }))}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                    placeholder="Enter town, city, or institution name"
                                    required
                                  />
                                </div>

                                <div>
                                  <label className="block text-sm font-medium text-gray-700 mb-1">Estate/Building/Hostel *</label>
                                  <input
                                    type="text"
                                    value={formData.editedEstate}
                                    onChange={(e) => setFormData(prev => ({ ...prev, editedEstate: e.target.value }))}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                    placeholder="Enter estate, building, or hostel name"
                                    required
                                  />
                                </div>

                                <div>
                                  <label className="block text-sm font-medium text-gray-700 mb-1">House/Room Number (Optional)</label>
                                  <input
                                    type="text"
                                    value={formData.editedHouseNumber}
                                    onChange={(e) => setFormData(prev => ({ ...prev, editedHouseNumber: e.target.value }))}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                    placeholder="e.g. House 12, Room 4, or Door B"
                                  />
                                </div>

                                {/* Save Button */}
                                <div className="flex justify-end pt-4 border-t">
                                  <button
                                    type="button"
                                    disabled={isSavingAddress}
                                    onClick={async () => {
                                      try {
                                        setIsSavingAddress(true);
                                        const addressData = {
                                          county: formData.editedCounty,
                                          town: formData.editedTown,
                                          estate: formData.editedEstate,
                                          houseNumber: formData.editedHouseNumber
                                        };

                                        await userService.updateAddress(addressData);

                                        // Update local user profile state
                                        setUserProfile(prev => ({
                                          ...prev,
                                          county: formData.editedCounty,
                                          town: formData.editedTown,
                                          estate: formData.editedEstate,
                                          houseNumber: formData.editedHouseNumber
                                        }));

                                        // Update delivery address
                                        const addressParts = [
                                          userProfile?.name,
                                          userProfile?.phone,
                                          userProfile?.additionalPhone,
                                          formData.editedCounty,
                                          formData.editedTown,
                                          formData.editedEstate,
                                          formData.editedHouseNumber
                                        ].filter(Boolean);

                                        setFormData(prev => ({
                                          ...prev,
                                          deliveryAddress: addressParts.join(', '),
                                          isEditingAddress: false // Automatically close edit mode on success
                                        }));

                                        showAlert('Address saved successfully!', 'success');
                                      } catch (error) {
                                        console.error('Error saving address:', error);
                                        showAlert('Failed to save address. Please try again.', 'error');
                                      } finally {
                                        setIsSavingAddress(false);
                                      }
                                    }}
                                    className="px-6 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                                  >
                                    {isSavingAddress && <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
                                    <span>{isSavingAddress ? 'Saving...' : 'Save Address'}</span>
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="relative">
                                <textarea
                                  name="deliveryAddress"
                                  value={formData.deliveryAddress}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setFormData(prev => ({ ...prev, deliveryAddress: val, customerAddress: val }));
                                  }}
                                  placeholder="Enter your place of delivery (e.g. Gate A, Kahawa West)"
                                  className="w-full border border-gray-300 rounded-md px-3 py-2 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                  rows="2"
                                  required={formData.deliveryMethod === 'home_delivery'}
                                />
                              </div>
                            )
                          )}
                        </>
                      )}
                    </div>
                  );
                })()}

                {/* Contact & Phone Verification Section for Logged-in Users (only if phone is missing or unverified) */}
                {user && !userHasVerifiedPhone && localStorage.getItem('marketing_mode') !== 'true' && (
                  <div
                    id="checkout-phone-verification-section"
                    className="bg-white md:rounded-lg shadow-sm border-2 border-orange-400 p-4 md:p-6 mt-6 transition-all animate-in fade-in slide-in-from-top-2"
                  >
                    <div className="flex items-start gap-3 mb-4">
                      <div className="w-9 h-9 rounded-full bg-orange-100 flex items-center justify-center text-orange-600 shrink-0 mt-0.5">
                        <FaPhone className="text-base" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wide">
                            Phone Number Required
                          </h3>
                          <span className="text-[10px] bg-orange-100 text-orange-800 font-bold px-2 py-0.5 rounded-full uppercase">
                            Required
                          </span>
                        </div>
                        <p className="text-xs text-gray-600 mt-1">
                          To receive real-time delivery tracking and dispatch updates, please add and verify your phone number.
                        </p>
                      </div>
                    </div>
                    <PhoneVerification
                      mode="authenticated"
                      currentPhone={userProfile?.phone || user?.phone || ''}
                      onVerified={async (verifiedPhone) => {
                        try {
                          const updated = await userService.getProfile();
                          setUserProfile(updated);
                          setFormData(prev => ({
                            ...prev,
                            customerPhone: verifiedPhone || updated?.phone || prev.customerPhone
                          }));
                        } catch (e) {
                          console.error('Failed to refresh profile after verification:', e);
                        }
                      }}
                    />
                  </div>
                )}

                {/* Pickup Station Guest Contact Details (if guest selected pick_station) */}
                {!user && localStorage.getItem('marketing_mode') !== 'true' && formData.deliveryMethod === 'pick_station' && (
                  <div className="bg-white md:rounded-lg shadow-sm border-0 md:border border-gray-100 p-4 md:p-6 mt-6 transition-all animate-in fade-in slide-in-from-top-2">
                    <h3 className="text-sm font-bold text-gray-800 uppercase tracking-wider mb-2">
                      Pickup Contact Details
                    </h3>
                    <p className="text-xs text-gray-500 mb-4">
                      Enter the name and phone number of the person collecting this package from the pickup station.
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">Collector Name *</label>
                        <input
                          type="text"
                          name="customerName"
                          value={formData.customerName}
                          onChange={handleInputChange}
                          placeholder="Full name"
                          className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 bg-white"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">Collector Phone Number *</label>
                        <input
                          type="tel"
                          name="customerPhone"
                          value={formData.customerPhone}
                          onInput={(e) => e.target.value = formatKenyanPhoneInput(e.target.value)}
                          onChange={handleInputChange}
                          placeholder="e.g., 0712345678 or +254712345678"
                          className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 bg-white"
                          required
                        />
                      </div>
                    </div>
                    {/* Phone already verified via main guest form above */}
                    {isGuestVerified && (
                      <div className="flex items-center gap-2 text-green-700 p-2 bg-green-50 rounded-lg border border-green-200">
                        <FaCheckCircle className="text-green-600" />
                        <span className="text-xs font-bold uppercase tracking-tight">Phone Verified</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Promo Code UI */}
                <div className="bg-white md:rounded-lg shadow-sm border-0 md:border border-gray-100 p-4 md:p-6 mt-6 transition-all animate-in fade-in slide-in-from-top-2">
                  <h3 className="text-sm font-bold text-gray-700 uppercase tracking-wider mb-3">Promo Code</h3>
                  <div className="flex space-x-2">
                    <input
                      type="text"
                      className="flex-1 w-full px-3 py-2 border rounded text-sm uppercase focus:ring-2 focus:ring-orange-500 outline-none"
                      placeholder="Enter promo code"
                      value={promoCodeInput}
                      onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
                      disabled={appliedPromo || applyingPromo}
                    />
                    {!appliedPromo ? (
                      <button
                        type="button"
                        onClick={handleApplyPromo}
                        disabled={!promoCodeInput || applyingPromo}
                        className="px-6 py-2 bg-blue-600 text-white rounded text-sm font-bold hover:bg-blue-700 disabled:opacity-50"
                      >
                        {applyingPromo ? 'Applying...' : 'Apply'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setAppliedPromo(null);
                          setPromoCodeInput('');
                        }}
                        className="px-6 py-2 bg-red-600 text-white rounded text-sm font-bold hover:bg-red-700"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  {promoError && (
                    <p className="text-xs text-red-500 mt-2 font-medium">
                      {promoError}
                    </p>
                  )}
                </div>

                {/* Special Instructions for Fast Food */}
                {isFastFoodScope && (
                  <div className="bg-white md:rounded-lg shadow-sm border-0 md:border border-gray-100 p-4 md:p-6 mt-6 transition-all animate-in fade-in slide-in-from-top-2">
                    <h3 className="text-sm font-bold text-gray-700 uppercase tracking-wider mb-3">
                      Special Prep Instructions
                    </h3>
                    <div className="p-3 bg-blue-50 border-l-4 border-blue-500 rounded mb-3">
                      <p className="text-xs text-blue-800">
                        <strong>💡 Tip:</strong> Any specific prep notes? e.g., "less salt", "no onions", "extra napkins", or "separate sauce".
                      </p>
                    </div>
                    <textarea
                      name="specialInstructions"
                      value={formData.specialInstructions}
                      onChange={handleInputChange}
                      placeholder="Enter any special instructions for the kitchen or delivery agent..."
                      rows="3"
                      maxLength={280}
                      className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                    />
                    <div className="flex justify-between mt-1">
                      <p className="text-[10px] text-gray-500">Visible to both the seller and delivery agent.</p>
                      <p className="text-[10px] text-gray-400">{formData.specialInstructions?.length || 0}/280</p>
                    </div>


                  </div>
                )}

              </div>
            </div>
          </div>

          {/* Column 3: Payment Method & Bottom Actions */}
          <div className="space-y-6 order-3 lg:order-3">
            <div className="bg-white md:rounded-lg shadow-sm border-0 md:border border-gray-100 p-4 md:p-6">
              <h2 className="text-xl font-semibold mb-4 text-gray-800">Payment Method</h2>
              {isOrderFullyCoveredByVoucher ? (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-sm font-medium flex items-center gap-2">
                  <span className="text-lg">✅</span>
                  <span>This order is 100% covered by your voucher. No payment method required!</span>
                </div>
              ) : (
                <div className="space-y-6">
                  {appliedVoucher && finalPayableTotal > 0 && (
                    <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-xs text-emerald-950 space-y-1.5 shadow-sm">
                      <div className="flex justify-between font-bold text-gray-900">
                        <span>Order Amount:</span>
                        <span className="font-mono">{formatPrice(scopedSummary.total)}</span>
                      </div>
                      <div className="flex justify-between font-bold text-emerald-800">
                        <span>🎟️ Paid by Voucher ({appliedVoucher.code}):</span>
                        <span className="text-emerald-700 font-mono">-{formatPrice(voucherCoverageAmount)}</span>
                      </div>
                      {remainingVoucherBalance > 0 && (
                        <div className="flex justify-between font-semibold text-emerald-700">
                          <span>Voucher Balance Remaining:</span>
                          <span className="font-mono">{formatPrice(remainingVoucherBalance)}</span>
                        </div>
                      )}
                      <div className={`flex justify-between font-extrabold text-sm pt-1 border-t border-emerald-200 ${formData.paymentMethod === 'cash_on_delivery' ? 'text-orange-600' : 'text-blue-900'}`}>
                        <span>{formData.paymentMethod === 'cash_on_delivery' ? 'Balance Due on Delivery:' : 'Remaining Balance to Pay:'}</span>
                        <span className="font-mono">{formatPrice(finalPayableTotal)}</span>
                      </div>
                      <p className="text-[11px] text-emerald-800 pt-0.5 leading-relaxed">
                        Please select how you want to pay the remaining <strong>{formatPrice(finalPayableTotal)}</strong>: either before delivery (Prepay via M-Pesa) or upon delivery (Cash / M-Pesa to the delivery rider).
                      </p>
                    </div>
                  )}

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-4">
                      {appliedVoucher ? `Remaining Balance Payment Method (KES ${Number(finalPayableTotal).toLocaleString()}) *` : 'Payment Method *'}
                    </label>

                    {/* Dynamic Payment Method Selection */}
                    {loadingPaymentMethods ? (
                      <div className="p-6 text-center bg-gray-50 rounded-xl border border-gray-200 mb-6">
                        <div className="inline-block animate-spin w-5 h-5 border-2 border-emerald-600 border-t-transparent rounded-full mb-2"></div>
                        <p className="text-xs text-gray-500 font-medium">Checking available payment options...</p>
                      </div>
                    ) : availablePaymentMethods.length === 0 ? (
                      <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-xs mb-6">
                        No payment options are currently configured or active for this order. Please contact support.
                      </div>
                    ) : (
                      <div className="space-y-4 mb-6">
                        {/* Dynamic Grid of All Enabled Payment Methods */}
                        <div className={`grid grid-cols-1 ${availablePaymentMethods.length > 1 ? 'sm:grid-cols-2' : ''} gap-3`}>
                          {availablePaymentMethods.map((method) => {
                            const isSelected = formData.paymentMethod === method.code;
                            return (
                              <div
                                key={method.id || method.code}
                                onClick={() => setFormData(prev => ({
                                  ...prev,
                                  paymentMethod: method.code,
                                  paymentSubMethod: method.code === 'cash_on_delivery' ? 'cash' : method.code
                                }))}
                                className={`relative p-4 border-2 rounded-xl cursor-pointer transition-all duration-200 ${isSelected
                                  ? 'border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-200 shadow-xs'
                                  : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                                  }`}
                              >
                                <div className="flex items-start space-x-3">
                                  <div className={`w-4 h-4 rounded-full border-2 mt-0.5 flex items-center justify-center shrink-0 ${isSelected ? 'border-emerald-600 bg-emerald-600' : 'border-gray-300'
                                    }`}>
                                    {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white"></div>}
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="font-bold text-gray-900 text-sm">{method.name}</span>
                                      {method.badgeText && (
                                        <span className="px-2 py-0.2 text-[10px] bg-amber-100 text-amber-800 font-semibold rounded-md">
                                          {method.badgeText}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Selected Method Details / Instructions Panel */}
                        {selectedPaymentMethodObj && (
                          <div className="mt-4">
                            {/* Case 1: Cash on Delivery */}
                            {selectedPaymentMethodObj.code === 'cash_on_delivery' && (
                              <div className="bg-green-50 border border-green-200 rounded-xl p-4">
                                <h4 className="font-semibold text-green-900 mb-3 text-xs uppercase tracking-wider">
                                  Cash on Delivery Preferences
                                </h4>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  <div
                                    onClick={() => setFormData(prev => ({ ...prev, paymentSubMethod: 'cash', paymentProofUrl: '' }))}
                                    className={`p-3 border rounded-xl cursor-pointer transition-all ${formData.paymentSubMethod === 'cash' ? 'border-green-600 bg-white font-semibold shadow-xs' : 'border-gray-200 bg-white/50'
                                      }`}
                                  >
                                    <span className="text-sm">💵 Cash to Delivery Agent</span>
                                  </div>
                                  <div
                                    onClick={() => setFormData(prev => ({ ...prev, paymentSubMethod: 'mpesa', paymentProofUrl: '' }))}
                                    className={`p-3 border rounded-xl cursor-pointer transition-all ${formData.paymentSubMethod === 'mpesa' ? 'border-green-600 bg-white font-semibold shadow-xs' : 'border-gray-200 bg-white/50'
                                      }`}
                                  >
                                    <span className="text-sm">📱 Mobile Money (Pay to Rider)</span>
                                  </div>
                                </div>
                                {formData.paymentSubMethod === 'mpesa' && (
                                  <p className="mt-3 text-xs text-green-800 bg-white/80 border border-green-200 rounded-lg px-3 py-2">
                                    📱 Payment details (Till/Paybill, account name, and amount) will be sent to you right after you place your order.
                                  </p>
                                )}
                              </div>
                            )}

                            {/* Case 2: STK Push (Express) */}
                            {selectedPaymentMethodObj.code === 'stk_push' && (
                              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-3">
                                <div className="flex items-center gap-2.5">
                                  <span className="w-8 h-8 bg-emerald-600 text-white rounded-lg flex items-center justify-center font-bold text-xs">STK</span>
                                  <div>
                                    <h4 className="font-bold text-emerald-950 text-sm">Instant M-Pesa STK Prompt</h4>
                                    <p className="text-xs text-emerald-800">An automatic PIN prompt will be sent directly to your phone when placing the order.</p>
                                  </div>
                                </div>
                                <div className="bg-white p-3.5 rounded-xl border border-emerald-200 space-y-2">
                                  <label className="block text-xs font-semibold text-gray-700">M-Pesa Phone Number</label>
                                  <input
                                    type="tel"
                                    value={formData.customerPhone}
                                    onChange={(e) => setFormData(prev => ({ ...prev, customerPhone: e.target.value }))}
                                    placeholder="07XXXXXXXX or 01XXXXXXXX"
                                    className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm font-mono focus:ring-2 focus:ring-emerald-500"
                                  />
                                  <p className="text-[11px] text-gray-600">
                                    Ensure this phone is unlocked. When you click <strong>Place Order</strong>, you will enter your PIN to pay <strong className="text-gray-900">KES {Number(finalPayableTotal).toLocaleString()}</strong> to <strong className="text-emerald-800">{selectedPaymentMethodObj.accountName || 'COMRADES360'}</strong>.
                                  </p>
                                </div>
                              </div>
                            )}

                            {/* Case 3: Stored-Value Voucher */}
                            {selectedPaymentMethodObj.code === 'voucher' && (
                              <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 space-y-3">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-2.5">
                                    <span className="w-8 h-8 bg-amber-500 text-white rounded-lg flex items-center justify-center font-bold text-sm">🎟️</span>
                                    <div>
                                      <h4 className="font-bold text-amber-950 text-sm">Stored-Value Voucher Payment</h4>
                                      <p className="text-xs text-amber-800">Redeem stored credit from your Comrades360 voucher.</p>
                                    </div>
                                  </div>
                                  <a
                                    href="/vouchers"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-xs font-semibold text-emerald-700 hover:underline"
                                  >
                                    Buy Voucher & Save
                                  </a>
                                </div>

                                {appliedVoucher ? (() => {
                                  const usePlacedSnapshot = Boolean(createdOrder && scopedItems.length === 0);
                                  const displayOrderAmount = usePlacedSnapshot
                                    ? Number(createdOrder.grossOrderTotal ?? (Number(createdOrder.total || 0) + Number(createdOrder.voucherAmount || 0)))
                                    : scopedSummary.total;
                                  const displayDeducted = usePlacedSnapshot
                                    ? Number(createdOrder.amountPaidByVoucher ?? createdOrder.voucherAmount ?? 0)
                                    : voucherCoverageAmount;
                                  const displayVoucherRemaining = usePlacedSnapshot && createdOrder.voucherRemainingBalance != null
                                    ? Number(createdOrder.voucherRemainingBalance)
                                    : remainingVoucherBalance;
                                  const displayPayableRemaining = usePlacedSnapshot
                                    ? Number(createdOrder.total ?? 0)
                                    : finalPayableTotal;

                                  return (
                                    <div className="p-3.5 rounded-xl bg-white border border-emerald-300 shadow-xs space-y-1.5">
                                      <div className="flex justify-between items-center">
                                        <span className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                                          <span>✅</span>
                                          <span>Voucher Applied: <strong className="font-mono text-emerald-950">{appliedVoucher.code}</strong></span>
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setAppliedVoucher(null);
                                            setVoucherCodeInput('');
                                            setVoucherOtpSent(false);
                                            setVoucherOtpCode('');
                                            sessionStorage.removeItem('verifiedAppliedVoucher');
                                            sessionStorage.removeItem('autoApplyVoucher');
                                            sessionStorage.removeItem('pendingVoucherCode');
                                          }}
                                          className="text-xs text-red-600 hover:text-red-700 font-semibold underline"
                                        >
                                          Change / Remove
                                        </button>
                                      </div>
                                      <div className="flex justify-between text-xs font-bold text-gray-900 pt-1">
                                        <span>Order Amount:</span>
                                        <strong className="font-mono">{formatPrice(displayOrderAmount)}</strong>
                                      </div>
                                      <div className="flex justify-between text-xs text-gray-700">
                                        <span>Amount Deducted from Voucher:</span>
                                        <strong className="text-emerald-700 font-mono">-{formatPrice(displayDeducted)}</strong>
                                      </div>
                                      {displayVoucherRemaining > 0 && (
                                        <div className="flex justify-between text-xs text-emerald-700">
                                          <span>Voucher Balance Remaining:</span>
                                          <strong className="font-mono">{formatPrice(displayVoucherRemaining)}</strong>
                                        </div>
                                      )}
                                      {displayPayableRemaining === 0 ? (
                                        <p className="text-xs font-bold text-emerald-800 pt-1 border-t border-emerald-100">
                                          ✨ This order is 100% covered by your voucher! No extra payment required.
                                        </p>
                                      ) : (
                                        <div className="flex justify-between text-xs font-extrabold text-orange-600 pt-1 border-t border-amber-100">
                                          <span>{formData.paymentMethod === 'cash_on_delivery' ? 'Balance Due on Delivery:' : 'Remaining Balance to Pay:'}</span>
                                          <strong className="font-mono">{formatPrice(displayPayableRemaining)}</strong>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })() : applyingVoucher && !voucherOtpSent ? (
                                  <div className="p-4 rounded-xl bg-white border border-emerald-300 shadow-xs flex items-center gap-2.5 text-xs text-emerald-800 font-semibold">
                                    <span className="inline-block w-4 h-4 border-2 border-emerald-200 border-t-emerald-600 rounded-full animate-spin shrink-0" />
                                    <span>Sending ownership verification code for <span className="font-mono font-bold">{pendingVoucherCode || voucherCodeInput}</span>...</span>
                                  </div>
                                ) : voucherOtpSent ? (
                                  <div className="p-4 rounded-xl bg-white border border-emerald-300 shadow-xs space-y-3 animate-in fade-in slide-in-from-top-1">
                                    <div className="flex items-start justify-between">
                                      <div>
                                        <h4 className="text-xs font-black text-emerald-900 uppercase tracking-wider flex items-center gap-1.5">
                                          <span>🔐</span>
                                          <span>Voucher Ownership Verification</span>
                                        </h4>
                                        <p className="text-xs text-emerald-800 mt-1 leading-relaxed">
                                          A 6-digit code was sent to <span className="font-bold font-mono text-emerald-950">{voucherMaskedPhone}</span> (phone linked to voucher <span className="font-bold font-mono">{pendingVoucherCode || voucherCodeInput}</span>) via <span className="font-bold">{voucherOtpMethod === 'whatsapp' ? 'WhatsApp' : 'SMS'}</span>.
                                        </p>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={handleCancelVoucherOtp}
                                        className="text-gray-400 hover:text-gray-600 text-xs font-bold px-1"
                                        title="Cancel"
                                      >
                                        ✕
                                      </button>
                                    </div>

                                    <div className="space-y-3">
                                      <div className="flex gap-2">
                                        <input
                                          type="text"
                                          inputMode="numeric"
                                          maxLength={6}
                                          autoFocus
                                          placeholder="Enter 6-digit code"
                                          value={voucherOtpCode}
                                          onChange={(e) => setVoucherOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                          onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                              e.preventDefault();
                                              handleVerifyVoucherOtp(e);
                                            }
                                          }}
                                          className="flex-1 px-3 py-2 border-2 border-emerald-400 rounded-lg text-center font-mono font-black text-base tracking-widest focus:ring-2 focus:ring-emerald-500 outline-none bg-white"
                                          disabled={isVerifyingVoucherOtp}
                                        />
                                        <button
                                          type="button"
                                          onClick={handleVerifyVoucherOtp}
                                          disabled={!voucherOtpCode || voucherOtpCode.length < 4 || isVerifyingVoucherOtp}
                                          className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-xs font-bold hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap shadow-sm flex items-center gap-1.5"
                                        >
                                          {isVerifyingVoucherOtp ? (
                                            <>
                                              <span className="animate-spin">⏳</span>
                                              <span>Verifying...</span>
                                            </>
                                          ) : (
                                            'Verify & Apply'
                                          )}
                                        </button>
                                      </div>

                                      {voucherOtpError && (
                                        <p className="text-xs text-red-600 font-semibold bg-red-50 p-2 rounded border border-red-200">
                                          {voucherOtpError}
                                        </p>
                                      )}

                                      <div className="flex items-center justify-between text-xs text-gray-600 pt-1 border-t border-emerald-100">
                                        <div className="flex items-center gap-2">
                                          <span>Didn't get code?</span>
                                          <button
                                            type="button"
                                            onClick={() => handleApplyVoucher(pendingVoucherCode || voucherCodeInput, voucherOtpMethod)}
                                            disabled={voucherCooldown > 0 || applyingVoucher}
                                            className="text-emerald-700 font-bold hover:underline disabled:text-gray-400 disabled:no-underline"
                                          >
                                            {voucherCooldown > 0 ? `Resend (${voucherCooldown}s)` : 'Resend Code'}
                                          </button>
                                        </div>

                                        <button
                                          type="button"
                                          onClick={() => {
                                            const nextMethod = voucherOtpMethod === 'whatsapp' ? 'sms' : 'whatsapp';
                                            handleApplyVoucher(pendingVoucherCode || voucherCodeInput, nextMethod);
                                          }}
                                          disabled={applyingVoucher}
                                          className="text-xs text-gray-500 hover:text-emerald-700 underline font-medium"
                                        >
                                          {voucherOtpMethod === 'whatsapp' ? 'Send via SMS instead' : 'Send via WhatsApp instead'}
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="space-y-3">
                                    {userVouchers.length > 0 && !voucherOtpSent && (
                                      <div className="p-3 rounded-xl bg-white border border-amber-200 space-y-2">
                                        <p className="text-xs font-bold text-gray-800">
                                          Select one of your active vouchers to pay:
                                        </p>
                                        <div className="space-y-1.5">
                                          {userVouchers.map(uv => (
                                            <div
                                              key={uv.id}
                                              className="flex items-center justify-between p-2.5 rounded-lg bg-amber-50/50 border border-amber-200 text-xs hover:border-amber-400 transition-colors"
                                            >
                                              <div>
                                                <span className="font-mono font-bold text-emerald-900">{uv.code}</span>
                                                <span className="text-gray-600 ml-2 font-medium">(Balance: KES {Number(uv.currentBalance).toLocaleString()})</span>
                                              </div>
                                              <button
                                                type="button"
                                                onClick={() => handleApplyVoucher(uv.code)}
                                                disabled={applyingVoucher}
                                                className="px-3.5 py-1 bg-emerald-600 text-white rounded-lg text-xs font-bold hover:bg-emerald-700 disabled:opacity-50 shadow-xs"
                                              >
                                                {applyingVoucher ? 'Applying...' : 'Use This Voucher'}
                                              </button>
                                            </div>
                                          ))}
                                        </div>
                                      </div>
                                    )}

                                    <div className="bg-white p-3.5 rounded-xl border border-amber-200 space-y-2">
                                      <label className="block text-xs font-semibold text-gray-700">
                                        Enter Voucher Code (if not listed above)
                                      </label>
                                      <div className="flex gap-2">
                                        <input
                                          type="text"
                                          className="flex-1 px-3 py-2 border rounded-lg text-sm uppercase font-mono focus:ring-2 focus:ring-emerald-500 outline-none"
                                          placeholder="e.g. COM-XXXX-YYYY"
                                          value={voucherCodeInput}
                                          onChange={(e) => setVoucherCodeInput(e.target.value.toUpperCase())}
                                          disabled={applyingVoucher || voucherOtpSent}
                                        />
                                        <button
                                          type="button"
                                          onClick={() => handleApplyVoucher()}
                                          disabled={!voucherCodeInput || applyingVoucher}
                                          className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-xs font-bold hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
                                        >
                                          {applyingVoucher ? 'Sending...' : 'Apply Voucher'}
                                        </button>
                                      </div>
                                      {voucherError && !voucherOtpSent && (
                                        <p className="text-xs text-red-600 font-medium">{voucherError}</p>
                                      )}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Case 4: Comrades360 Internal Wallet */}
                            {selectedPaymentMethodObj.code === 'wallet' && (
                              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-3">
                                <div className="flex items-center justify-between flex-wrap gap-2">
                                  <div className="flex items-center gap-2.5">
                                    <span className="w-8 h-8 bg-emerald-600 text-white rounded-lg flex items-center justify-center font-bold text-xs">👛</span>
                                    <div>
                                      <h4 className="font-bold text-emerald-950 text-sm">Comrades360 Internal Wallet</h4>
                                      <p className="text-xs text-emerald-800">
                                        Payment will be deducted directly from your spendable internal wallet balance.
                                      </p>
                                    </div>
                                  </div>
                                  {user && (
                                    <div className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${loadingWalletBalance
                                      ? 'bg-gray-100 text-gray-500 border-gray-200'
                                      : internalWalletBalance != null && internalWalletBalance >= finalPayableTotal
                                        ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                        : 'bg-red-50 text-red-700 border-red-200'
                                      }`}>
                                      {loadingWalletBalance
                                        ? 'Loading balance...'
                                        : `Available Balance: KES ${(internalWalletBalance ?? 0).toLocaleString()}`}
                                    </div>
                                  )}
                                </div>

                                {!user ? (
                                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900 flex items-center gap-2">
                                    <span>⚠️</span>
                                    <span>You are checking out as a guest. Please sign in to pay using your Comrades360 Internal Wallet.</span>
                                  </div>
                                ) : loadingWalletBalance ? (
                                  <div className="text-xs text-gray-500 py-1">Checking wallet balance...</div>
                                ) : internalWalletBalance != null && internalWalletBalance < finalPayableTotal ? (
                                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900 space-y-1">
                                    <div className="flex items-center gap-1.5 font-semibold">
                                      <span>⚠️</span>
                                      <span>Insufficient Wallet Balance</span>
                                    </div>
                                    <p>
                                      You need <strong>KES {Number(finalPayableTotal).toLocaleString()}</strong>, but your wallet balance is <strong>KES {Number(internalWalletBalance).toLocaleString()}</strong>.
                                    </p>
                                    <p className="pt-1 text-[11px] text-gray-600">
                                      You can <a href="/customer/wallet" target="_blank" rel="noreferrer" className="text-emerald-700 font-bold underline">fund your wallet</a> via M-Pesa deposit or by transferring your seller/marketer/delivery earnings, or choose another payment method.
                                    </p>
                                  </div>
                                ) : (
                                  <div className="bg-emerald-100/70 border border-emerald-300 rounded-lg p-3 text-xs text-emerald-900 space-y-2">
                                    <div className="flex items-center gap-2">
                                      <span>✅</span>
                                      <span>
                                        Instant confirmation. <strong>KES {Number(finalPayableTotal).toLocaleString()}</strong> will be debited from your wallet immediately when you click <strong>Place Order</strong>.
                                      </span>
                                    </div>
                                    {!loadingWalletBalance && (
                                      <div className="border-t border-emerald-300 pt-2 space-y-1">
                                        <div className="flex justify-between">
                                          <span className="text-emerald-800">Current wallet balance:</span>
                                          <span className="font-bold">KES {Number(internalWalletBalance ?? 0).toLocaleString()}</span>
                                        </div>
                                        <div className="flex justify-between">
                                          <span className="text-emerald-800">Amount to be deducted:</span>
                                          <span className="font-bold text-red-600">− KES {Number(finalPayableTotal).toLocaleString()}</span>
                                        </div>
                                        <div className="flex justify-between border-t border-emerald-300 pt-1">
                                          <span className="text-emerald-900 font-semibold">Balance after payment:</span>
                                          <span className="font-bold text-emerald-700">KES {Number((internalWalletBalance ?? 0) - finalPayableTotal).toLocaleString()}</span>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Case 5: Loyalty Points Payment */}
                            {selectedPaymentMethodObj.code === 'loyalty_points' && (
                              <div className="bg-purple-50 border border-purple-200 rounded-xl p-4 space-y-3">
                                <div className="flex items-center gap-2.5">
                                  <span className="w-8 h-8 bg-purple-600 text-white rounded-lg flex items-center justify-center font-bold text-sm">🎁</span>
                                  <div>
                                    <h4 className="font-bold text-purple-950 text-sm">Pay with Loyalty Points</h4>
                                    <p className="text-xs text-purple-800">Convert your loyalty points directly to pay for this order.</p>
                                  </div>
                                </div>
                                <div className="bg-white p-3.5 rounded-xl border border-purple-200 space-y-3">
                                  <div className="flex justify-between items-start">
                                    <div>
                                      <p className="text-xs font-semibold text-gray-700">Your Loyalty Points</p>
                                      <p className="text-2xl font-bold text-purple-600 mt-1">{(user?.loyaltyPoints || 0).toLocaleString()}</p>
                                    </div>
                                    <div className="text-right">
                                      <p className="text-xs font-semibold text-gray-700">Order Total</p>
                                      <p className="text-2xl font-bold text-gray-900 mt-1">KES {Number(finalPayableTotal).toLocaleString()}</p>
                                    </div>
                                  </div>

                                  <div className="bg-purple-50 p-3 rounded-lg border border-purple-200 space-y-2">
                                    <p className="text-xs font-semibold text-purple-900">Conversion Rate</p>
                                    <p className="text-sm text-purple-800">
                                      <strong>{loyaltyConfig.pointsAmount} Points = KES {loyaltyConfig.kesAmount}</strong>
                                    </p>
                                    <div className="pt-2 border-t border-purple-200 space-y-1.5">
                                      <div className="flex justify-between text-xs text-gray-700">
                                        <span>Points needed for this order:</span>
                                        <span className="font-bold text-purple-600">{Math.ceil(finalPayableTotal * (loyaltyConfig.pointsAmount / loyaltyConfig.kesAmount)).toLocaleString()} points</span>
                                      </div>
                                      <div className="flex justify-between text-xs text-gray-700">
                                        <span>Points after payment:</span>
                                        <span className={`font-bold ${(user?.loyaltyPoints || 0) >= Math.ceil(finalPayableTotal * (loyaltyConfig.pointsAmount / loyaltyConfig.kesAmount)) ? 'text-green-600' : 'text-red-600'}`}>
                                          {Math.max(0, (user?.loyaltyPoints || 0) - Math.ceil(finalPayableTotal * (loyaltyConfig.pointsAmount / loyaltyConfig.kesAmount))).toLocaleString()} points
                                        </span>
                                      </div>
                                    </div>
                                  </div>

                                  {(user?.loyaltyPoints || 0) < Math.ceil(finalPayableTotal * (loyaltyConfig.pointsAmount / loyaltyConfig.kesAmount)) ? (
                                    <div className="bg-red-50 p-3 rounded-lg border border-red-200">
                                      <p className="text-xs text-red-800 font-semibold">
                                        ❌ Insufficient points! You need {(Math.ceil(finalPayableTotal * (loyaltyConfig.pointsAmount / loyaltyConfig.kesAmount)) - (user?.loyaltyPoints || 0)).toLocaleString()} more points.
                                      </p>
                                    </div>
                                  ) : (
                                    <div className="bg-green-50 p-3 rounded-lg border border-green-200">
                                      <p className="text-xs text-green-800 font-semibold">
                                        ✅ You have enough points! Click "Place Order" to complete payment.
                                      </p>
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}

                            {/* Case 6: Manual Verification Methods (Till, Paybill, Bank Transfer) */}
                            {selectedPaymentMethodObj.code !== 'cash_on_delivery' &&
                              selectedPaymentMethodObj.code !== 'stk_push' &&
                              selectedPaymentMethodObj.code !== 'voucher' &&
                              selectedPaymentMethodObj.code !== 'wallet' &&
                              selectedPaymentMethodObj.code !== 'loyalty_points' && (
                                <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
                                  <h4 className="font-semibold text-blue-900 mb-2 text-xs uppercase tracking-wider">
                                    {selectedPaymentMethodObj.name} Instructions
                                  </h4>
                                  <MpesaManualInstructions
                                    amount={finalPayableTotal}
                                    tillNumber={selectedPaymentMethodObj.paybillOrTill}
                                    accountNumber={selectedPaymentMethodObj.accountNumber}
                                    accountName={selectedPaymentMethodObj.accountName}
                                    instructions={selectedPaymentMethodObj.instructions}
                                    required={selectedPaymentMethodObj.requireProofUpload ?? true}
                                    onScreenshotUpload={(url) => {
                                      setFormData(prev => ({ ...prev, paymentProofUrl: url }));
                                      setPaymentCompleted(true);
                                      showVerifiedPlaceOrderModal('Payment proof verified and attached! Ready to place your order.');
                                    }}
                                  />
                                </div>
                              )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Mobile Money Input Section */}
                </div>
              )}
            </div>

            {/* Bottom Actions: Referral & Submit */}
            <div className="bg-orange-50 md:rounded-lg shadow-sm border border-orange-100 p-4 md:p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-orange-800 mb-1">Referral Code (Optional)</label>
                <div className="relative">
                  <input
                    type="text"
                    name="referralCode"
                    value={formData.referralCode}
                    onChange={handleInputChange}
                    readOnly={isReferralLocked || localStorage.getItem('marketing_mode') === 'true'}
                    placeholder={(isReferralLocked || localStorage.getItem('marketing_mode') === 'true') ? "Referral code locked" : "Enter code..."}
                    className={`w-full border border-orange-200 rounded-md px-3 py-2 text-sm focus:ring-2 focus:ring-orange-500 transition-colors ${(isReferralLocked || localStorage.getItem('marketing_mode') === 'true') ? 'bg-gray-50 text-gray-500 cursor-not-allowed' : 'bg-white'
                      }`}
                  />
                  {(isReferralLocked || localStorage.getItem('marketing_mode') === 'true') && formData.referralCode && (
                    <div className="absolute inset-y-0 right-3 flex items-center pointer-events-none">
                      <span className="text-[10px] uppercase font-black tracking-widest text-orange-400">Locked</span>
                    </div>
                  )}
                </div>
              </div>

              {user && !userHasVerifiedPhone && (
                <div
                  onClick={() => {
                    const phoneSection = document.getElementById('checkout-phone-verification-section');
                    if (phoneSection) phoneSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }}
                  className="mb-3 p-3 bg-orange-50 border border-orange-200 rounded-lg flex items-center justify-between text-xs text-orange-800 cursor-pointer hover:bg-orange-100 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <FaPhone className="text-orange-500 shrink-0" />
                    <span className="font-semibold">Phone verification required</span>
                  </div>
                  <span className="text-[10px] font-bold underline">Verify Above ↑</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading || (formData.paymentMethod === 'prepay' && !paymentCompleted && !isOrderFullyCoveredByVoucher) || (formData.paymentMethod === 'voucher' && !appliedVoucher) || (formData.paymentMethod === 'loyalty_points' && (!user?.loyaltyPoints || user.loyaltyPoints < Math.ceil(finalPayableTotal * (loyaltyConfig.pointsAmount / loyaltyConfig.kesAmount)))) || (formData.paymentMethod === 'wallet' && (!user || (internalWalletBalance != null && internalWalletBalance < finalPayableTotal)))}
                className={`w-full py-4 rounded-xl font-black text-xl shadow-xl transition-all transform active:scale-95 ${(formData.paymentMethod === 'prepay' && !paymentCompleted && !isOrderFullyCoveredByVoucher) || (formData.paymentMethod === 'voucher' && !appliedVoucher) || (formData.paymentMethod === 'loyalty_points' && (!user?.loyaltyPoints || user.loyaltyPoints < Math.ceil(finalPayableTotal * (loyaltyConfig.pointsAmount / loyaltyConfig.kesAmount)))) || (formData.paymentMethod === 'wallet' && (!user || (internalWalletBalance != null && internalWalletBalance < finalPayableTotal)))
                  ? 'bg-gray-300 text-gray-400 cursor-not-allowed'
                  : 'bg-gradient-to-r from-orange-500 to-orange-600 text-white hover:shadow-orange-200'
                  }`}
              >
                {loading
                  ? 'Processing...'
                  : isOrderFullyCoveredByVoucher
                    ? 'Place Order (Fully Covered by Voucher)'
                    : formData.paymentMethod === 'voucher' && !appliedVoucher
                      ? 'Apply Voucher Above to Place Order'
                      : appliedVoucher && finalPayableTotal > 0
                        ? formData.paymentMethod === 'cash_on_delivery'
                          ? `Place Order (Pay KES ${Number(finalPayableTotal).toLocaleString()} on Delivery)`
                          : `Place Order (KES ${Number(finalPayableTotal).toLocaleString()} Remaining)`
                        : 'Place Order'}
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Success Dialog */}
      <Dialog open={isSuccessDialogOpen} onOpenChange={setIsSuccessDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <div className="mx-auto w-12 h-12 bg-green-100 rounded-full flex items-center justify-center mb-4">
              <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path>
              </svg>
            </div>
            <DialogTitle className="text-center text-2xl">Order Placed Successfully!</DialogTitle>
            <DialogDescription className="text-center text-base">
              Thank you for your purchase. Your order has been received and is being processed.
            </DialogDescription>
          </DialogHeader>
          <div className="bg-gray-50 rounded-lg p-3 sm:p-4 my-4 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Order Number:</span>
              <span className="font-semibold text-gray-900">{createdOrder?.orderNumber}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Status:</span>
              <span className="font-medium inline-flex items-center px-2.5 py-0.5 rounded-full text-xs bg-blue-100 text-blue-800 capitalize">
                {createdOrder?.status === 'super_admin_confirmed' || createdOrder?.status === 'order_placed' ? 'Order Placed' : createdOrder?.status?.replace('_', ' ')}
              </span>
            </div>
            {(() => {
              const voucherPaid = Number(createdOrder?.amountPaidByVoucher ?? createdOrder?.voucherAmount ?? 0);
              const remainingDue = Number(createdOrder?.total ?? 0);
              const grossAmount = Number(createdOrder?.grossOrderTotal ?? Number((remainingDue + voucherPaid).toFixed(2)));
              const isWallet = createdOrder?.paymentMethod === 'wallet';
              const isLoyalty = createdOrder?.paymentMethod === 'loyalty_points';
              const isVoucherFull = voucherPaid > 0 && remainingDue <= 0;
              const isSettled = Boolean(createdOrder?.paymentConfirmed) || isWallet || isLoyalty || isVoucherFull;
              const paidMethodLabel = isVoucherFull
                ? 'Voucher'
                : isWallet
                  ? 'Comrades360 Wallet'
                  : isLoyalty
                    ? 'Loyalty Points'
                    : createdOrder?.paymentType === 'prepay'
                      ? 'Prepaid'
                      : (createdOrder?.paymentMethod || 'Prepaid');

              if (voucherPaid > 0) {
                return (
                  <div className="space-y-1.5 pt-1 border-t border-gray-100">
                    <div className="flex justify-between text-sm font-bold text-gray-900">
                      <span>Order Amount:</span>
                      <span>{formatPrice(grossAmount)}</span>
                    </div>
                    <div className="flex justify-between text-sm text-emerald-700 font-semibold">
                      <span>🎟️ Paid by Voucher ({createdOrder.voucherCode}):</span>
                      <span>-{formatPrice(voucherPaid)}</span>
                    </div>
                    {createdOrder?.voucherRemainingBalance != null && (
                      <div className="flex justify-between text-xs text-emerald-700">
                        <span>💳 Voucher Balance Remaining:</span>
                        <span className="font-semibold">{formatPrice(createdOrder.voucherRemainingBalance)}</span>
                      </div>
                    )}
                    {remainingDue > 0 && isSettled && (
                      <>
                        <div className="flex justify-between text-sm text-emerald-700 font-semibold pt-1 border-t border-gray-100">
                          <span>✅ Paid via {paidMethodLabel}:</span>
                          <span>-{formatPrice(remainingDue)}</span>
                        </div>
                        {isWallet && createdOrder?.walletRemainingBalance != null && (
                          <div className="flex justify-between text-xs text-emerald-700">
                            <span>💼 Wallet Balance Remaining:</span>
                            <span className="font-semibold">{formatPrice(createdOrder.walletRemainingBalance)}</span>
                          </div>
                        )}
                      </>
                    )}
                    <div className="flex justify-between text-sm pt-2 border-t border-gray-200">
                      <span className="font-semibold text-gray-700">Balance Due on Delivery:</span>
                      <span className={`font-bold ${isSettled ? 'text-emerald-700' : 'text-orange-600'}`}>
                        {isSettled
                          ? `${formatPrice(0)} (Fully Paid${isVoucherFull ? ' by Voucher' : ''})`
                          : formatPrice(remainingDue)}
                      </span>
                    </div>
                  </div>
                );
              }

              return (
                <div className="space-y-1.5 pt-1 border-t border-gray-100">
                  <div className="flex justify-between text-sm font-bold text-gray-900">
                    <span>Order Amount:</span>
                    <span>{formatPrice(grossAmount)}</span>
                  </div>
                  {isSettled && (
                    <>
                      <div className="flex justify-between text-sm text-emerald-700 font-semibold">
                        <span>✅ Amount Paid ({paidMethodLabel}):</span>
                        <span>{formatPrice(grossAmount)}</span>
                      </div>
                      {isWallet && createdOrder?.walletRemainingBalance != null && (
                        <div className="flex justify-between text-xs text-emerald-700">
                          <span>💼 Wallet Balance Remaining:</span>
                          <span className="font-semibold">{formatPrice(createdOrder.walletRemainingBalance)}</span>
                        </div>
                      )}
                    </>
                  )}
                  <div className="flex justify-between text-sm pt-2 border-t border-gray-200">
                    <span className="font-semibold text-gray-700">Balance Due on Delivery:</span>
                    <span className={`font-bold ${isSettled ? 'text-emerald-700' : 'text-gray-900'}`}>
                      {isSettled ? `${formatPrice(0)} (Fully Paid)` : formatPrice(grossAmount)}
                    </span>
                  </div>
                </div>
              );
            })()}
          </div>

          {createdOrder?.paymentType === 'cash_on_delivery' &&
            createdOrder?.paymentSubType === 'mpesa' &&
            !createdOrder?.paymentConfirmed &&
            Number(createdOrder?.total || 0) > 0 &&
            createdOrder?.mobileMoneyDetails && (
              <div className="bg-green-50 border border-green-200 rounded-lg p-3 sm:p-4 mb-4 space-y-1.5 text-sm">
                <p className="font-bold text-green-900">📱 Mobile Money Payment Details</p>
                <div className="flex justify-between">
                  <span className="text-green-800">
                    {createdOrder.mobileMoneyDetails.type === 'paybill' ? 'Paybill Number:' : 'Buy Goods Till:'}
                  </span>
                  <span className="font-bold text-gray-900">{createdOrder.mobileMoneyDetails.number}</span>
                </div>
                {createdOrder.mobileMoneyDetails.accountNumber && (
                  <div className="flex justify-between">
                    <span className="text-green-800">Account Number:</span>
                    <span className="font-bold text-gray-900">{createdOrder.mobileMoneyDetails.accountNumber}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-green-800">Account Name:</span>
                  <span className="font-bold text-gray-900">{createdOrder.mobileMoneyDetails.accountName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-green-800">Amount Due:</span>
                  <span className="font-bold text-gray-900">{formatPrice(createdOrder.mobileMoneyDetails.amount)}</span>
                </div>
                <p className="text-xs text-green-700 pt-1">
                  These payment details have also been sent to your phone, email, and notifications.
                </p>
              </div>
            )}

          <DialogFooter className="!flex-row sm:!justify-between gap-3 !space-x-0 mt-6">
            <button
              onClick={() => navigate('/')}
              className="flex-1 bg-gray-100 text-gray-700 py-2.5 px-4 rounded-lg hover:bg-gray-200 transition-colors font-medium border border-gray-200 whitespace-nowrap"
            >
              Back to Home
            </button>
            <button
              onClick={() => {
                const isMarketing = localStorage.getItem('marketing_mode') === 'true';
                const isMarketer = user?.role === 'marketer' || user?.role === 'marketing' || user?.role === 'admin' || user?.role === 'superadmin' || user?.role === 'super_admin';

                if (isMarketing && isMarketer) {
                  navigate('/marketing?tab=orders');
                } else if (user) {
                  navigate('/customer/orders');
                } else {
                  // Guest: Go to public tracking page
                  navigate(`/track/${createdOrder?.orderNumber}`);
                }
              }}
              className="flex-1 bg-orange-500 text-white py-2.5 px-4 rounded-lg hover:bg-orange-600 transition-colors font-medium whitespace-nowrap"
            >
              {user ? 'View My Orders' : 'Track My Order'}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AlertDialog
        isOpen={alertState.isOpen}
        onClose={closeAlert}
        title={alertState.title}
        message={alertState.message}
        type={alertState.type}
        confirmText={alertState.confirmText}
        onConfirm={alertState.onConfirm}
      />
    </div>
  );
}

export default Checkout;