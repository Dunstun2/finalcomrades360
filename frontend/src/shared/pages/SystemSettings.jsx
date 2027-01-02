import React, { useEffect, useState, useCallback } from 'react';
import api from '@/shared/services/api';
import { QRCodeSVG } from 'qrcode.react';
import useRealtimeSync from '@/hooks/useRealtimeSync';
import { toast } from 'react-toastify';
import { FaSave, FaSyncAlt, FaTimes } from 'react-icons/fa';
import { resolveImageUrl } from '@/utils/imageUtils';
import { useAuth } from '@/contexts/AuthContext';

export default function SystemSettings() {
  const { user } = useAuth();
  const [settings, setSettings] = useState({
    platform: { siteName: 'Comrades360', siteLogo: '', siteDescription: 'Your trusted marketplace', contactEmail: 'admin@comrades360.com', supportPhone: '+254700000000', currency: 'KES', timezone: 'Africa/Nairobi' },
    mpesa_config: { consumerKey: '', consumerSecret: '', passkey: '', shortcode: '174379', stkTimeout: 60, mockMode: false },
    mpesa_manual_instructions: { paybill: '714888', accountNumber: '223052' },
    airtel_config: { clientId: '', clientSecret: '', callbackUrl: '' },
    sms_config: { username: '', apiKey: '', provider: 'africastalking' },
    whatsapp_config: {
      method: 'local',
      metaAccessToken: '',
      metaPhoneNumberId: '',
      templates: {
        orderPlaced: `Hello {name}, your order #{orderNumber} has been placed successfully! 🛍️\n\nItems:\n{itemsList}\n\nTotal: KES {total}\nPayment: {paymentMethod}\n\nDelivery Information:\nMethod: {deliveryMethod}\nLocation: {deliveryLocation}\n\nThank you for shopping with Comrades360!`,
        sellerConfirmed: `Hello {name}, good news! 🥗\n\nYour order #{orderNumber} has been confirmed by {sellerName} and is now being prepared.\n\nWe will notify you as soon as it is handed over to our delivery agent.\n\nThank you for choosing Comrades360!`,
        orderInTransit: `Your order #{orderNumber} is on its way! 🚚\n\nHello {name}, your package has been collected by {agentName} ({agentPhone}) and is in transit.\n\nDelivery Information:\nMethod: {deliveryMethod}\nLocation: {deliveryAddress}\n\nPlease stay reachable for a smooth delivery!`,
        orderReadyPickup: `Your order #{orderNumber} is ready for collection! 📦\n\nHello {name}, your items have arrived at the pickup location and are ready for you.\n\nPickup Details:\nStation: {stationName}\nLocation: {stationLocation}\nContact: {stationPhone}\n\nSee you soon at Comrades360!`,
        orderDelivered: 'Hi {name}, your order #{orderNumber} has been delivered. Thank you!',
        orderThankYou: `Hello {name}, thank you for shopping with Comrades360! 🌟\n\nYour order #{orderNumber} has been delivered.{suffix}\n\n⭐ Rate & review your items:\n{reviewUrl}\n\nWe value your support and look forward to serving you again soon!`,
        orderCancelled: `Order Notification: Cancellation ❌\n\nHello {name}, we regret to inform you that order #{orderNumber} has been cancelled.\n\nCancellation Details:\nReason: {reason}\n\nWe apologize for the inconvenience and hope to serve you again soon.`,
        agentArrived: 'Your delivery agent {agentName} has arrived at your location! 📍 Please meet them to collect order #{orderNumber}.',
        agentTaskAssigned: 'You have been assigned a new delivery task for order #{orderNumber}. Type: {deliveryType}',
        agentTaskReassigned: 'A delivery task for order #{orderNumber} has been reassigned to you.',
        adminTaskRejected: 'Delivery agent {agentName} rejected task for order #{orderNumber}. Reason: {reason}',
        phoneVerification: 'Your Comrades360 verification OTP is {otp}. It expires in 10 minutes.',
        registrationOtp: 'Your Comrades360 registration code is: {otp}. It expires in {minutes} minutes.',
        passwordReset: 'Your Comrades360 password reset code is {otp}. It expires in {minutes} minutes.',
        withdrawalStatus: 'Your withdrawal of KES {amount} has been processed successfully! 💰',
        withdrawalSuccessEmailSubject: 'Withdrawal Processed',
        withdrawalSuccessEmailBody: 'Hi {name}, your withdrawal of {amount} has been processed successfully. It should reflect in your account shortly.',
        walletDepositRequested: `Hello {name}, your deposit request of KES {amount} via {method} has been received. ✅\n\n{refLine}Our team will verify and credit your wallet shortly.\n\n💼 View your wallet: {walletUrl}`,
        walletDepositConfirmed: `Hello {name}, great news! 🎉\n\nYour deposit of KES {amount} has been verified and credited to your wallet.\n{adjustNote}\n💼 View your wallet balance: {walletUrl}`,
        walletDepositRejected: `Hello {name}, unfortunately your deposit request of KES {amount} has been rejected. ❌\n\n{reasonLine}\n\nIf you believe this is an error, please contact our support team.\n🛟 Support: {supportUrl}`,
        walletWithdrawalRequested: `Hello {name}, your {method} withdrawal request for KES {amount} has been received. 📤\n\n{feeLine}\n\nWe'll process this shortly. You'll be notified once the transfer is complete.\n\n💼 View your wallet: {walletUrl}`,
        walletWithdrawalApproved: `Hello {name}, your withdrawal of KES {amount} has been approved and processed! ✅\n\nNet amount sent to your account: KES {netAmount}\n{refLine}\n\nPlease allow a few minutes for the funds to reflect in your account.`,
        walletWithdrawalRejected: `Hello {name}, your withdrawal request of KES {amount} has been rejected and the amount has been refunded to your wallet. ❌\n\n{reasonLine}\n\n💼 Your wallet has been restored. Check your balance here: {walletUrl}`,
        WELCOME_MARKETER_CREATED: 'Hello {name}, your account has been created by {marketerName}. Your temporary password is: {tempPassword}. Please login at {loginUrl} and change your password immediately.',
        idVerificationApproved: `Hello {name},\n\nGreat news! Your identity has been verified and your Comrades360 account is now fully activated.\n\nYou can now access all features including applying for seller, delivery, or service provider roles.\n\nWelcome to the verified community!\n\n— Comrades360 Team`,
        idVerificationRejected: `Hello {name},\n\nWe regret to inform you that your identity verification was not successful.\n\nReason: {rejectionReason}\n\nPlease log in and re-upload a clear, valid National ID document to try again.\n\nIf you believe this is an error, contact our support team.\n\n— Comrades360 Team`,
        roleApplicationSubmitted: `Hello {name},\n\nThank you for applying for the {role} role{jobContext} on Comrades360! 📋\n\nWe have received your application (Ref: #{applicationId}) and our team is reviewing your details.\n\nYou will be notified via Email, SMS, and WhatsApp once a decision has been made.\n\n— Comrades360 Team`,
        roleApplicationApproved: `Hello {name},\n\nCongratulations! 🎉 Your application for the {role} role{jobContext} (Ref: #{applicationId}) has been APPROVED!\n\n{notesSection}{nextSteps}\n\nWelcome to the Comrades360 team!\n\n— Comrades360 Team`,
        roleApplicationRejected: `Hello {name},\n\nThank you for applying for the {role} role{jobContext} on Comrades360 (Ref: #{applicationId}).\n\nAfter careful review, we regret to inform you that your application was not approved at this time.\n\n{notesSection}If you have any questions or would like to apply again in the future, please contact our support team.\n\n— Comrades360 Team`,
        subscriptionPaymentApproved: `Hello {name}, great news! 🎉\n\nYour payment for the \"{planName}\" subscription plan has been verified and approved!\n\nYour subscription is now ACTIVE and you can start enjoying all the benefits immediately.\n\nThank you for choosing Comrades360!`,
        subscriptionPaymentRejected: `Hello {name}, we regret to inform you that your payment for the \"{planName}\" subscription plan could not be verified. ❌\n\nReason: {reason}\n\nPlease re-submit a valid payment proof or try a different payment method. If you believe this is a mistake, please contact our support team.\n\n— Comrades360 Team`,
        voucherPurchasePending: `✅ *Voucher Purchase Received*\n\nHi {name},\n\nYour payment for voucher *{voucherCode}* (KES {amount}) for "{packageName}" has been received and is pending admin verification.\n\n{proofStatus}\n\nYour voucher will be activated within 24 hours once payment is confirmed. You'll receive a notification.\n\n_Comrades360_`,
        voucherPurchaseReady: `🎉 *Your Comrades360 Voucher is Ready!*\n\nHi {name},\n\nYour voucher is active and ready to use!\n\n💰 Value: *KES {value}*\n💳 Balance: *KES {balance}*\n📅 Expires: *{expiresAt}*\n🎯 Valid for: *{scope}*\n\n🛍️ *Ready to Shop?*\n👉 Tap here to redeem:\n{redeemUrl}\n\nOr manually enter code: *{voucherCode}*\n\n📌 _Save this message for future use_`,
        voucherGiftReceived: `🎁 *You received a Gift Voucher!*\n\nHi {recipientName},\n{buyerName} sent you a Comrades360 voucher worth *KES {value}*!\n\n💰 Balance: *KES {balance}*\n📅 Expires: *{expiresAt}*\n{giftMessage}\n🛍️ *Ready to Shop?*\n👉 Tap here to redeem:\n{redeemUrl}\n\nOr manually enter code: *{voucherCode}*\n\n📌 _Save this message for future use_`,
        voucherGiftBuyerActivated: `✅ *Gift Voucher Activated!*\n\nHi {buyerName},\n\nYour gift voucher *{voucherCode}* (KES {value}) for {recipientName} has been activated and sent to them!\n\n📅 Valid Until: {expiresAt}\n\n_Comrades360_`,
        voucherPaymentRejected: `❌ *Voucher Payment Rejected*\n\nHi {name},\n\nUnfortunately, we could not verify your payment for voucher *{voucherCode}*.\n\nReason: {reason}\n\nPlease contact support if you believe this is an error or try purchasing again at comrades360.co.ke\n\n_Comrades360_`,
        voucherAdminPendingAlert: `🔔 *New Manual Payment Voucher*\n\nVoucher: {voucherCode}\nBuyer: {buyerName} ({buyerPhone})\nPackage: {packageName}\nAmount: KES {amount}\n{proofStatus}\n\nPlease verify in Admin → Voucher Management → Pending Verification.`,
        voucherBalanceAdjusted: `💳 *Voucher Balance Updated*\n\nHi {name},\n\nThe balance on your voucher *{voucherCode}* has been updated by an administrator.\n\nPrevious Balance: KES {previousBalance}\nNew Balance: *KES {newBalance}*\nReason: {reason}\n\n📅 Expires: {expiresAt}\n👉 Redeem here: {redeemUrl}\n\n_Comrades360_`,
        voucherExpiryExtended: `📅 *Voucher Expiry Extended*\n\nHi {name},\n\nGood news! The expiry date for your voucher *{voucherCode}* has been updated.\n\nPrevious Expiry: {previousExpiry}\nNew Expiry: *{expiresAt}*\n💳 Available Balance: *KES {balance}*\n👉 Redeem here: {redeemUrl}\n\n_Comrades360_`,
        voucherRevoked: `🚫 *Voucher Revoked*\n\nHi {name},\n\nYour voucher *{voucherCode}* has been revoked by an administrator and can no longer be used.\n\nReason: {reason}\n\nIf you believe this is an error, please contact Comrades360 support.\n\n_Comrades360_`,
        voucherRestored: `✅ *Voucher Restored*\n\nHi {name},\n\nGood news! Your voucher *{voucherCode}* has been restored and its status is now *{status}*.\n\n💳 Balance: *KES {balance}*\n📅 Expires: *{expiresAt}*\nReason: {reason}\n👉 Redeem here: {redeemUrl}\n\n_Comrades360_`
      }
    },
    finance_settings: {
      referralSplit: { primary: 0.6, secondary: 0.4 },
      minPayout: { seller: 1000, marketer: 500, delivery_agent: 200, station_manager: 500, warehouse_manager: 1000, service_provider: 500 },
      withdrawalTiers: []
    },
    logistic_settings: { warehouseHours: { open: '08:00', close: '20:00' }, autoCancelUnpaidHours: 24, deliveryFeeBuffer: 0, fastfoodTaskExpiryMinutes: 5, productTaskExpiryMinutes: 30, stuckDeliveryHours: 3, autoDispatchOrders: false, autoApproveRequests: false },
    seo_settings: { title: 'Comrades360', description: 'Student Marketplace', keywords: 'university, marketplace', socialLinks: { facebook: '', instagram: '', twitter: '' } },
    maintenance_settings: {
      enabled: false,
      message: 'System is currently under maintenance.',
      dashboards: {
        admin: { enabled: false, message: 'Admin dashboard is under maintenance.' },
        seller: { enabled: false, message: 'Seller portal is under maintenance.' },
        marketer: { enabled: false, message: 'Marketer hub is under maintenance.' },
        delivery: { enabled: false, message: 'Delivery system is under maintenance.' },
        station: { enabled: false, message: 'Station operations are under maintenance.' },
        ops: { enabled: false, message: 'Operations dashboard is under maintenance.' },
        logistics: { enabled: false, message: 'Logistics dashboard is under maintenance.' },
        finance: { enabled: false, message: 'Finance dashboard is under maintenance.' },
        provider: { enabled: false, message: 'Provider portal is under maintenance.' }
      },
      sections: {
        products: { enabled: false },
        services: { enabled: false },
        fastfood: { enabled: false }
      }
    },
    security: { sessionTimeout: 30, passwordMinLength: 8, twoFactorEnabled: false, loginAttempts: 5, ipWhitelist: [] },
    notifications: { emailNotifications: true, smsNotifications: true, pushNotifications: false, orderConfirmations: true, deliveryUpdates: true },
    system_env: { server: { port: 5002, nodeEnv: 'production', baseUrl: 'https://comrades360.co.ke', apiUrl: '/api' }, app: { frontendUrl: 'https://comrades360.co.ke', supportEmail: 'support@comrades360.co.ke' }, database: { dialect: 'sqlite', storage: './database.sqlite' } },
    delivery_fee_agent_share: 70,
    delivery_fee_station_share: 10,
    seller_delivery_handling_fee: 20,
    direct_delivery_agent_share: 80,
    delivery_route_fees: {
      seller_to_warehouse: { fee: 50, label: 'Seller to Warehouse' },
      warehouse_to_seller: { fee: 50, label: 'Warehouse to Seller' },
      seller_to_pickup_station: { fee: 40, label: 'Seller to Pickup Station' },
      pickup_station_to_seller: { fee: 40, label: 'Pickup Station to Seller' },
      warehouse_to_pickup_station: { fee: 30, label: 'Warehouse to Pickup Station' }
    }
  });

  const [whatsappStatus, setWhatsappStatus] = useState({ isReady: false, status: 'initializing', qr: null, pairingCode: null });
  const [isRestarting, setIsRestarting] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [showPairingMode, setShowPairingMode] = useState(false);
  const [pairingPhone, setPairingPhone] = useState('');
  const [pairingCodeResult, setPairingCodeResult] = useState('');
  const [isRequestingPairing, setIsRequestingPairing] = useState(false);
  const [qrSecondsLeft, setQrSecondsLeft] = useState(null);
  const qrCountdownRef = React.useRef(null);

  const [showLogoDeleteDialog, setShowLogoDeleteDialog] = useState(false);
  const [adminPasswordInput, setAdminPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [isVerifyingPassword, setIsVerifyingPassword] = useState(false);

  const handleConfirmLogoDelete = async () => {
    if (!adminPasswordInput) {
      setPasswordError('Please enter your password');
      return;
    }

    try {
      setIsVerifyingPassword(true);
      const identifier = user?.email || user?.phone || 'admin@comrades360.com';
      await api.post('/auth/login', {
        identifier,
        password: adminPasswordInput
      });

      setSettings(p => ({ ...p, platform: { ...p.platform, siteLogo: '' } }));
      setShowLogoDeleteDialog(false);
      setAdminPasswordInput('');
      setPasswordError('');
    } catch (error) {
      setPasswordError('Incorrect password');
    } finally {
      setIsVerifyingPassword(false);
    }
  };

  const handleLogoUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      toast.error('File is too large. Max size is 10MB.');
      return;
    }

    setUploadingLogo(true);
    try {
      let canvas;

      if (file.type === 'application/pdf') {
        // Load PDF.js dynamically
        const pdfjsLib = await new Promise((resolve, reject) => {
          if (window.pdfjsLib) {
            resolve(window.pdfjsLib);
            return;
          }
          const script = document.createElement('script');
          script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.min.js';
          script.onload = () => {
            window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.worker.min.js';
            resolve(window.pdfjsLib);
          };
          script.onerror = () => reject(new Error('Failed to load PDF converter library.'));
          document.head.appendChild(script);
        });

        const arrayBuffer = await file.arrayBuffer();
        const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
        const pdf = await loadingTask.promise;
        if (pdf.numPages < 1) {
          throw new Error('The PDF has no pages.');
        }
        const page = await pdf.getPage(1);

        // Render at 3.0 scale for high resolution
        const viewport = page.getViewport({ scale: 3.0 });
        canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext('2d');

        await page.render({
          canvasContext: ctx,
          viewport: viewport
        }).promise;
      } else {
        // Standard image load
        canvas = await new Promise((resolve, reject) => {
          const img = new Image();
          const objectUrl = URL.createObjectURL(file);
          img.onload = () => {
            const tempCanvas = document.createElement('canvas');
            tempCanvas.width = img.naturalWidth;
            tempCanvas.height = img.naturalHeight;
            const ctx = tempCanvas.getContext('2d');
            ctx.drawImage(img, 0, 0);
            URL.revokeObjectURL(objectUrl);
            resolve(tempCanvas);
          };
          img.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            reject(new Error('Failed to load image.'));
          };
          img.src = objectUrl;
        });
      }

      // Autocrop / Trim white and transparent borders around the logo content
      const trimmedCanvas = (() => {
        const ctx = canvas.getContext('2d');
        const width = canvas.width;
        const height = canvas.height;
        const imgData = ctx.getImageData(0, 0, width, height);
        const data = imgData.data;

        let minX = width, minY = height, maxX = 0, maxY = 0;
        let foundContent = false;

        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const idx = (y * width + x) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            const a = data[idx + 3];

            // Content if not transparent and not close to pure white (r,g,b > 240)
            const isTransparent = a < 10;
            const isWhite = r > 240 && g > 240 && b > 240;

            if (!isTransparent && !isWhite) {
              foundContent = true;
              if (x < minX) minX = x;
              if (y < minY) minY = y;
              if (x > maxX) maxX = x;
              if (y > maxY) maxY = y;
            }
          }
        }

        if (!foundContent) {
          return canvas; // Blank or fully white page
        }

        // Add padding around content
        minX = Math.max(0, minX - 8);
        minY = Math.max(0, minY - 8);
        maxX = Math.min(width - 1, maxX + 8);
        maxY = Math.min(height - 1, maxY + 8);

        const trimW = maxX - minX + 1;
        const trimH = maxY - minY + 1;

        const tc = document.createElement('canvas');
        tc.width = trimW;
        tc.height = trimH;
        const tCtx = tc.getContext('2d');
        tCtx.drawImage(canvas, minX, minY, trimW, trimH, 0, 0, trimW, trimH);
        return tc;
      })();

      // Scale logo to fit nicely within a high-res box (keeping correct aspect ratio)
      const scaledCanvas = (() => {
        const MAX_W = 600;
        const MAX_H = 150;
        const curW = trimmedCanvas.width;
        const curH = trimmedCanvas.height;

        const scale = Math.min(1, Math.min(MAX_W / curW, MAX_H / curH));
        if (scale === 1) return trimmedCanvas;

        const sc = document.createElement('canvas');
        sc.width = Math.round(curW * scale);
        sc.height = Math.round(curH * scale);
        const sCtx = sc.getContext('2d');
        sCtx.drawImage(trimmedCanvas, 0, 0, sc.width, sc.height);
        return sc;
      })();

      const convertedFile = await new Promise((resolve, reject) => {
        scaledCanvas.toBlob((blob) => {
          if (!blob) return reject(new Error('Image conversion failed.'));
          resolve(new File([blob], 'site-logo.png', { type: 'image/png' }));
        }, 'image/png');
      });

      const fd = new FormData();
      fd.append('file', convertedFile);
      const { default: api } = await import('@/shared/services/api');
      const res = await api.post('/upload?skipCompress=1', fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      const logoUrl = res.data.url;

      setSettings(p => ({
        ...p,
        platform: {
          ...p.platform,
          siteLogo: logoUrl
        }
      }));
      toast.success('Logo processed to transparent PNG and uploaded! Click "Apply Changes" to save.');
    } catch (err) {
      console.error('Failed to upload logo:', err);
      toast.error(err.response?.data?.message || err.message || 'Failed to upload logo.');
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  };

  const [isRefreshingStatus, setIsRefreshingStatus] = useState(false);

  const fetchWhatsAppStatus = useCallback(async () => {
    try {
      const { data } = await api.get('/platform/whatsapp/status');
      setWhatsappStatus(data);
    } catch (err) {
      console.error('Failed to fetch WhatsApp status');
    }
  }, []);

  const handleManualRefreshStatus = async () => {
    setIsRefreshingStatus(true);
    await fetchWhatsAppStatus();
    setIsRefreshingStatus(false);
  };

  useEffect(() => {
    fetchWhatsAppStatus();
    // Fast polling while waiting for QR — 1.5s so the new QR appears as soon as Baileys generates it.
    // Medium polling (5s) while disconnected/initializing.
    // Slow polling (30s) once fully connected.
    const isConnected = whatsappStatus.status === 'ready' || whatsappStatus.status === 'cloud_active';
    const isWaitingForQR = whatsappStatus.status === 'qr_ready' || whatsappStatus.status === 'initializing';
    const pollInterval = isConnected ? 30000 : isWaitingForQR ? 1500 : 5000;

    const interval = setInterval(() => {
      fetchWhatsAppStatus();
    }, pollInterval);
    return () => clearInterval(interval);
  }, [whatsappStatus.status, fetchWhatsAppStatus]);

  // Start a 20s countdown whenever a fresh QR arrives; reset it when QR changes
  const prevQrRef = React.useRef(null);
  useEffect(() => {
    if (whatsappStatus.qr && whatsappStatus.qr !== prevQrRef.current) {
      prevQrRef.current = whatsappStatus.qr;
      setQrSecondsLeft(20);
      if (qrCountdownRef.current) clearInterval(qrCountdownRef.current);
      qrCountdownRef.current = setInterval(() => {
        setQrSecondsLeft(s => {
          if (s <= 1) {
            clearInterval(qrCountdownRef.current);
            return 0;
          }
          return s - 1;
        });
      }, 1000);
    }
    if (!whatsappStatus.qr) {
      prevQrRef.current = null;
      setQrSecondsLeft(null);
      if (qrCountdownRef.current) clearInterval(qrCountdownRef.current);
    }
    return () => { if (qrCountdownRef.current) clearInterval(qrCountdownRef.current); };
  }, [whatsappStatus.qr]);

  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleSaveAllSplits = async () => {
    // Validation
    const s1 = (settings.delivery_fee_agent_share || 0) + (settings.delivery_fee_station_share || 0);
    const s2 = (settings.delivery_fee_agent_share || 0) + (settings.seller_delivery_handling_fee || 0);
    const s3 = (settings.direct_delivery_agent_share || 0);

    if (s1 > 100 || s2 > 100 || s3 > 100) {
      toast.error('Percentages cannot exceed 100% in any scenario.');
      return;
    }

    setLoading(true);
    try {
      await Promise.all([
        api.post('/admin/config/delivery_fee_agent_share', { value: settings.delivery_fee_agent_share }),
        api.post('/admin/config/delivery_fee_station_share', { value: settings.delivery_fee_station_share }),
        api.post('/admin/config/seller_delivery_handling_fee', { value: settings.seller_delivery_handling_fee }),
        api.post('/admin/config/direct_delivery_agent_share', { value: settings.direct_delivery_agent_share })
      ]);
      toast.success('All logistics splits updated successfully');
    } catch (err) {
      toast.error('Failed to save splits');
    } finally {
      setLoading(false);
    }
  };

  const handleRestartWhatsApp = async () => {
    if (!window.confirm('Reconnect WhatsApp service? This will attempt to restore a stuck connection without logging you out.')) return;
    setIsRestarting(true);
    try {
      await api.post('/platform/whatsapp/restart');
      toast.info('Reconnection initiated...');
      setTimeout(fetchWhatsAppStatus, 2000);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to reconnect WhatsApp service');
    } finally {
      setIsRestarting(false);
    }
  };

  const handleLogoutWhatsApp = async () => {
    if (!window.confirm('WARNING: This will permanently disconnect your WhatsApp and delete the session. You will need to scan the QR code again. Proceed?')) return;
    setIsLoggingOut(true);
    try {
      await api.post('/platform/whatsapp/logout');
      toast.warning('WhatsApp disconnected and session cleared');
      setTimeout(fetchWhatsAppStatus, 2000);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to disconnect WhatsApp');
    } finally {
      setIsLoggingOut(false);
    }
  };

  const handleRequestPairingCode = async (e) => {
    e?.preventDefault();
    if (!pairingPhone || pairingPhone.trim().length < 9) {
      toast.error('Please enter a valid phone number (e.g. 0712345678 or 254712345678)');
      return;
    }
    setIsRequestingPairing(true);
    setPairingCodeResult('');
    try {
      const { data } = await api.post('/platform/whatsapp/pairing-code', { phoneNumber: pairingPhone.trim() });
      if (data.pairingCode) {
        setPairingCodeResult(data.pairingCode);
        toast.success(`Pairing code: ${data.pairingCode}`);
      } else {
        toast.info(data.message || 'Pairing initiated');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Failed to request pairing code');
    } finally {
      setIsRequestingPairing(false);
    }
  };

  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [activeTab, setActiveTab] = useState('platform');

  const resetAlerts = () => { setError(''); setSuccess(''); };

  const loadSettings = useCallback(async () => {
    setFetching(true);
    try {
      const keys = [
        'platform_settings',
        'mpesa_config',
        'mpesa_manual_instructions',
        'airtel_config',
        'sms_config',
        'whatsapp_config',
        'finance_settings',
        'logistic_settings',
        'seo_settings',
        'seo_pages',
        'maintenance_settings',
        'security_settings',
        'notification_settings',
        'system_env',
        'delivery_fee_agent_share',
        'delivery_fee_station_share',
        'seller_delivery_handling_fee',
        'direct_delivery_agent_share',
        'delivery_route_fees'
      ];

      const results = await Promise.all(
        keys.map(key => api.get(`/admin/config/${key}`).catch(err => {
          console.warn(`[SystemSettings] Failed to fetch ${key}:`, err.message);
          return { data: { success: false } };
        }))
      );

      setSettings(prev => {
        const next = { ...prev };
        keys.forEach((key, index) => {
          const res = results[index];
          if (res.data?.success && res.data?.data) {
            const stateKey = key === 'platform_settings' ? 'platform'
              : key === 'security_settings' ? 'security'
                : key === 'notification_settings' ? 'notifications'
                  : key === 'seo_settings' ? 'seo_settings'
                    : key === 'seo_pages' ? 'seo_pages'
                      : key;

            const incomingData = typeof res.data.data === 'string' ? JSON.parse(res.data.data) : res.data.data;

            const PRIMITIVE_KEYS = ['delivery_fee_agent_share', 'delivery_fee_station_share', 'seller_delivery_handling_fee', 'direct_delivery_agent_share'];

            // Special deep merge for whatsapp_config.templates and finance_settings.minPayout
            if (PRIMITIVE_KEYS.includes(stateKey)) {
              next[stateKey] = Number(incomingData);
            } else if (stateKey === 'whatsapp_config' && incomingData.templates) {
              next[stateKey] = { ...prev[stateKey], ...incomingData, templates: { ...prev[stateKey].templates, ...incomingData.templates } };
            } else if (stateKey === 'finance_settings') {
              next[stateKey] = {
                ...prev[stateKey],
                ...incomingData,
                minPayout: { ...(prev[stateKey].minPayout || {}), ...(incomingData.minPayout || {}) },
                withdrawalTiers: incomingData.withdrawalTiers || prev[stateKey].withdrawalTiers || []
              };
            } else if (typeof incomingData === 'object' && incomingData !== null && !Array.isArray(incomingData)) {
              next[stateKey] = { ...prev[stateKey], ...incomingData };
            } else {
              next[stateKey] = incomingData;
            }
          }
        });
        return next;
      });
    } catch (e) {
      console.error('Failed to load settings:', e);
      setError('Failed to load settings');
    } finally {
      setFetching(false);
    }
  }, []); // No dependencies — reads from API, not from state

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  // Real-time synchronization: listen for config updates from the server
  useRealtimeSync(['platform_settings', 'maintenance_settings', 'whatsapp_config', 'finance_settings', 'notification_settings'], loadSettings);

  const updateSettings = async (section, data) => {
    resetAlerts();
    setLoading(true);
    try {
      const keyMap = {
        platform: 'platform_settings',
        mpesa_config: 'mpesa_config',
        mpesa_manual_instructions: 'mpesa_manual_instructions',
        airtel_config: 'airtel_config',
        sms_config: 'sms_config',
        whatsapp_config: 'whatsapp_config',
        finance_settings: 'finance_settings',
        logistic_settings: 'logistic_settings',
        seo_settings: 'seo_settings',
        seo_pages: 'seo_pages',
        maintenance_settings: 'maintenance_settings',
        security: 'security_settings',
        notifications: 'notification_settings',
        delivery_fee_agent_share: 'delivery_fee_agent_share',
        delivery_fee_station_share: 'delivery_fee_station_share',
        seller_delivery_handling_fee: 'seller_delivery_handling_fee',
        direct_delivery_agent_share: 'direct_delivery_agent_share',
        delivery_route_fees: 'delivery_route_fees'
      };

      const dbKey = keyMap[section] || section;
      await api.post(`/admin/config/${dbKey}`, { value: data });

      // Real-time synchronization for maintenance settings
      if (section === 'maintenance_settings') {
        localStorage.setItem('maintenance_settings', JSON.stringify(data));
        // Note: Manual dispatch removed. Updates now flow through WebSockets
        // to ensure all users (not just current tab) see changes instantly.
      }

      setSettings(prev => ({ ...prev, [section]: data }));
      setSuccess(`${section.replace(/_/g, ' ').toUpperCase()} updated successfully`);
    } catch (e) {
      console.error(`Failed to update ${section} settings:`, e);
      const data = e.response?.data
      let msg = data?.message || e.message || 'Failed to update settings'

      if (data?.details?.fields) {
        msg = `Validation failed for fields: ${data.details.fields.join(', ')}`
      } else if (data?.errors && Array.isArray(data.errors)) {
        msg = data.errors.map(err => err.message || err).join('. ')
      }

      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  // SEO page editor state
  const [selectedSeoPage, setSelectedSeoPage] = useState('');
  const [customSeoUrl, setCustomSeoUrl] = useState('');
  const [pageMeta, setPageMeta] = useState({});

  const handleSelectSeoPage = (val) => {
    setSelectedSeoPage(val);
    if (val && settings.seo_pages && settings.seo_pages[val]) {
      setPageMeta(settings.seo_pages[val]);
      setCustomSeoUrl(settings.seo_pages[val].url || '');
    } else {
      setPageMeta({});
      if (val !== 'custom') setCustomSeoUrl('');
    }
  };

  const handleSaveSeoPage = async () => {
    if (!selectedSeoPage) return;
    const key = selectedSeoPage === 'custom' ? (customSeoUrl || '').trim() : selectedSeoPage;
    if (!key) {
      setError('Custom URL required for custom page');
      return;
    }

    const newPages = { ...(settings.seo_pages || {}) };
    newPages[key] = { ...pageMeta };
    if (selectedSeoPage === 'custom') newPages[key].url = customSeoUrl;

    await updateSettings('seo_pages', newPages);
    setSettings(p => ({ ...p, seo_pages: newPages }));
    setSuccess('Page SEO saved');
  };

  const handleClearSeoEditor = () => {
    setSelectedSeoPage('');
    setCustomSeoUrl('');
    setPageMeta({});
    setError('');
  };

  const loadSeoEntryIntoEditor = (key) => {
    const meta = settings.seo_pages?.[key] || {};
    // If the key looks like a URL path, consider it custom
    if (key.startsWith('/')) {
      setSelectedSeoPage('custom');
      setCustomSeoUrl(key);
    } else {
      setSelectedSeoPage(key);
    }
    setPageMeta(meta);
  };

  const handleDeleteSeoEntry = async (key) => {
    if (!confirm(`Delete SEO entry for "${key}"? This cannot be undone.`)) return;
    const newPages = { ...(settings.seo_pages || {}) };
    delete newPages[key];
    await updateSettings('seo_pages', newPages);
    setSettings(p => ({ ...p, seo_pages: newPages }));
    setSuccess('Page SEO entry deleted');
  };

  const tabs = [
    { id: 'platform', name: 'Platform', icon: '🏢' },
    { id: 'payment', name: 'Payments', icon: '💳' },
    { id: 'messaging', name: 'Messaging', icon: '📱' },
    { id: 'finance', name: 'Finance', icon: '💰' },
    { id: 'logistics', name: 'Logistics', icon: '🚚' },
    { id: 'security', name: 'Security', icon: '🔒' },
    { id: 'environment', name: 'Environment', icon: '🌐' }
  ];

  const updateTemplateChannels = (templateKey, channels) => {
    setSettings((prev) => ({
      ...prev,
      whatsapp_config: {
        ...prev.whatsapp_config,
        channels: {
          ...(prev.whatsapp_config.channels || {}),
          [templateKey]: channels
        }
      }
    }));
  };

  if (fetching) {
    return <div className="flex justify-center items-center h-64"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div></div>;
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-20">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-800">System Settings</h1>
        <button className="btn bg-gray-100 text-gray-700 hover:bg-gray-200" onClick={loadSettings}>Refresh Data</button>
      </div>

      {/* Alerts */}
      {error && <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 animate-pulse">{error}</div>}
      {success && <div className="p-4 rounded-lg bg-green-50 border border-green-200 text-green-700">{success}</div>}

      <div className="space-y-6">
        {/* Horizontal Navigation Bar */}
        <div className="flex items-center gap-2 overflow-x-auto pb-4 no-scrollbar scroll-smooth">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-shrink-0 flex items-center gap-2 px-5 py-2.5 text-sm font-bold rounded-full transition-all border ${activeTab === tab.id
                ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-100'
                : 'bg-white text-gray-600 border-gray-100 hover:border-gray-200 hover:bg-gray-50'
                }`}
            >
              <span>{tab.icon}</span>
              {tab.name}
            </button>
          ))}
        </div>

        {/* Content Area */}
        <div className="w-full bg-white rounded-3xl shadow-sm border border-gray-100 p-6 md:p-10">


          {/* PLATFORM TAB */}
          {activeTab === 'platform' && (
            <div className="space-y-8">
              <section>
                <h3 className="text-lg font-bold text-gray-800 mb-4">General Info</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormInput label="Site Name" value={settings.platform.siteName} onChange={(v) => setSettings(p => ({ ...p, platform: { ...p.platform, siteName: v } }))} />
                  <FormInput label="Support Phone" value={settings.platform.supportPhone} onChange={(v) => setSettings(p => ({ ...p, platform: { ...p.platform, supportPhone: v } }))} />
                  <FormInput label="Contact Email" value={settings.platform.contactEmail} className="md:col-span-2" onChange={(v) => setSettings(p => ({ ...p, platform: { ...p.platform, contactEmail: v } }))} />
                </div>

                <div className="mt-6">
                  <label className="block text-sm font-semibold text-gray-600 mb-2">Site Logo</label>
                  <div className="flex flex-col sm:flex-row items-center gap-6 p-5 bg-gray-50 rounded-2xl border border-gray-250">
                    {settings.platform.siteLogo ? (
                      <div className="relative group flex-shrink-0 bg-white p-3 rounded-xl border border-gray-200 shadow-sm flex items-center justify-center min-w-[150px] min-h-[80px]">
                        <img
                          src={resolveImageUrl(settings.platform.siteLogo)}
                          alt="Site Logo Preview"
                          className="h-12 w-auto object-contain max-w-[200px]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowLogoDeleteDialog(true)}
                          className="absolute -top-2 -right-2 bg-red-500 hover:bg-red-600 text-white rounded-full p-1.5 shadow-md transition-all hover:scale-110 active:scale-95"
                          title="Remove logo"
                        >
                          <FaTimes size={10} />
                        </button>
                      </div>
                    ) : (
                      <div className="h-20 w-40 border-2 border-dashed border-gray-200 rounded-xl flex items-center justify-center bg-gray-100/50 text-xs font-semibold text-gray-400 select-none">
                        No Logo Uploaded
                      </div>
                    )}

                    <div className="flex-1 space-y-3 text-center sm:text-left">
                      <p className="text-xs text-gray-500 font-medium leading-relaxed">
                        Upload a custom branding logo for Comrades360 headers (replaces site name text). <br />
                        Any image format or PDF accepted — automatically converted and cropped to transparent PNG.
                      </p>
                      <div className="flex flex-wrap justify-center sm:justify-start items-center gap-3">
                        <label className="relative cursor-pointer bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs py-2.5 px-4 rounded-xl transition-all shadow-sm active:scale-95 inline-flex items-center gap-2">
                          {uploadingLogo ? (
                            <>
                              <svg className="animate-spin h-3.5 w-3.5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                              Uploading...
                            </>
                          ) : (
                            'Upload Brand Logo'
                          )}
                          <input
                            type="file"
                            accept="image/*,application/pdf"
                            className="hidden"
                            disabled={uploadingLogo}
                            onChange={handleLogoUpload}
                          />
                        </label>
                        {settings.platform.siteLogo && (
                          <span className="text-xs text-green-600 font-bold bg-green-50 border border-green-200 px-3 py-1.5 rounded-xl flex items-center gap-1">
                            ✓ Active Logo Selected
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="mt-4">
                  <label className="block text-sm font-semibold text-gray-600 mb-1">Site Description</label>
                  <textarea className="w-full border rounded-xl p-3 focus:ring-2 focus:ring-blue-500 outline-none transition-all" rows={3} value={settings.platform.siteDescription} onChange={(e) => setSettings(p => ({ ...p, platform: { ...p.platform, siteDescription: e.target.value } }))} />
                </div>
                <SaveButton onClick={() => updateSettings('platform', settings.platform)} loading={loading} />
              </section>

              <hr className="border-gray-100" />

              <section>
                <h3 className="text-lg font-bold text-red-600 mb-4 flex items-center gap-2">🚨 Maintenance Mode (Global)</h3>
                <div className="p-4 bg-red-50 rounded-xl border border-red-100">
                  <div className="flex items-center gap-4 mb-4">
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input type="checkbox" className="sr-only peer" checked={settings.maintenance_settings.enabled} onChange={(e) => setSettings(p => ({ ...p, maintenance_settings: { ...p.maintenance_settings, enabled: e.target.checked } }))} />
                      <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-red-600"></div>
                      <span className="ml-3 text-sm font-bold text-red-800">{settings.maintenance_settings.enabled ? 'SYSTEM LOCKED' : 'SYSTEM ONLINE'}</span>
                    </label>
                  </div>
                  <label className="block text-sm font-semibold text-red-700 mb-1">Broadcast Message</label>
                  <textarea className="w-full border-red-200 rounded-xl p-3 focus:ring-2 focus:ring-red-500 outline-none h-24" value={settings.maintenance_settings.message} onChange={(e) => setSettings(p => ({ ...p, maintenance_settings: { ...p.maintenance_settings, message: e.target.value } }))} />
                  <SaveButton onClick={() => updateSettings('maintenance_settings', settings.maintenance_settings)} loading={loading} variant="red" />
                </div>
              </section>

              <hr className="border-gray-100" />

              <section>
                <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">🛠️ Granular Maintenance Controls</h3>
                <p className="text-sm text-gray-500 mb-6 font-medium">Take specific dashboards or public sections offline without affecting the entire platform.</p>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                  {/* Dashboard Toggles */}
                  <div className="space-y-4">
                    <h4 className="text-sm font-black text-gray-400 uppercase tracking-widest border-b pb-2">User Dashboards</h4>
                    {Object.entries(settings.maintenance_settings.dashboards || {}).map(([key, config]) => (
                      <div key={key} className="flex items-center justify-between p-3 bg-gray-50 rounded-xl border border-gray-100">
                        <div className="flex items-center gap-3">
                          <span className="text-xl">{
                            key === 'admin' ? '🔒' : key === 'seller' ? '🏪' : key === 'marketer' ? '📢' :
                              key === 'delivery' ? '🛵' : key === 'station' ? '📦' : key === 'ops' ? '⚙️' :
                                key === 'logistics' ? '🚚' : key === 'finance' ? '💰' : '🛠️'
                          }</span>
                          <span className="text-sm font-bold text-gray-700 capitalize">{key} Dashboard</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className={`text-[10px] font-black px-2 py-0.5 rounded ${config.enabled ? 'bg-orange-100 text-orange-700' : 'bg-green-100 text-green-700'}`}>
                            {config.enabled ? 'OFFLINE' : 'ONLINE'}
                          </span>
                          <label className="relative inline-flex items-center cursor-pointer">
                            <input
                              type="checkbox"
                              className="sr-only peer"
                              checked={config.enabled}
                              onChange={(e) => {
                                const newDashboards = { ...settings.maintenance_settings.dashboards };
                                newDashboards[key] = { ...config, enabled: e.target.checked };
                                setSettings(p => ({
                                  ...p,
                                  maintenance_settings: {
                                    ...p.maintenance_settings,
                                    dashboards: newDashboards
                                  }
                                }));
                              }}
                            />
                            <div className="w-10 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-orange-600"></div>
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Public Section Toggles */}
                  <div className="space-y-4">
                    <h4 className="text-sm font-black text-gray-400 uppercase tracking-widest border-b pb-2">Public Sections</h4>
                    {Object.entries(settings.maintenance_settings.sections || {}).map(([key, config]) => (
                      <div key={key} className="flex items-center justify-between p-3 bg-gray-50 rounded-xl border border-gray-100">
                        <div className="flex items-center gap-3">
                          <span className="text-xl">{
                            key === 'products' ? '🛒' : key === 'services' ? '🛠️' : '🍔'
                          }</span>
                          <span className="text-sm font-bold text-gray-700 capitalize">{key} Section</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className={`text-[10px] font-black px-2 py-0.5 rounded ${config.enabled ? 'bg-orange-100 text-orange-700' : 'bg-green-100 text-green-700'}`}>
                            {config.enabled ? 'OFFLINE' : 'ONLINE'}
                          </span>
                          <label className="relative inline-flex items-center cursor-pointer">
                            <input
                              type="checkbox"
                              className="sr-only peer"
                              checked={config.enabled}
                              onChange={(e) => {
                                const newSections = { ...settings.maintenance_settings.sections };
                                newSections[key] = { ...config, enabled: e.target.checked };
                                setSettings(p => ({
                                  ...p,
                                  maintenance_settings: {
                                    ...p.maintenance_settings,
                                    sections: newSections
                                  }
                                }));
                              }}
                            />
                            <div className="w-10 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-orange-600"></div>
                          </label>
                        </div>
                      </div>
                    ))}

                    <div className="mt-6 bg-orange-50 p-4 rounded-xl border border-orange-100 italic text-xs text-orange-800">
                      💡 Hiding a section will remove it from the homepage and navigation menus for non-admin users.
                    </div>
                  </div>
                </div>
                <SaveButton onClick={() => updateSettings('maintenance_settings', settings.maintenance_settings)} loading={loading} />
              </section>

              <hr className="border-gray-100" />

              <section>
                <h3 className="text-lg font-bold text-gray-800 mb-4">SEO & Metadata</h3>
                <div className="space-y-4">
                  <FormInput label="SEO Page Title" value={settings.seo_settings.title} onChange={(v) => setSettings(p => ({ ...p, seo_settings: { ...p.seo_settings, title: v } }))} />
                  <FormInput label="Keywords (Comma separated)" value={settings.seo_settings.keywords} onChange={(v) => setSettings(p => ({ ...p, seo_settings: { ...p.seo_settings, keywords: v } }))} />
                  <div>
                    <label className="block text-sm font-semibold text-gray-600 mb-1">Meta Description</label>
                    <textarea className="w-full border rounded-xl p-3 focus:ring-2 focus:ring-blue-500 outline-none transition-all" rows={3} value={settings.seo_settings.description} onChange={(e) => setSettings(p => ({ ...p, seo_settings: { ...p.seo_settings, description: e.target.value } }))} />
                  </div>
                  <SaveButton onClick={() => updateSettings('seo_settings', settings.seo_settings)} loading={loading} />
                </div>

                <div className="mt-8 pt-6 border-t">
                  <h4 className="text-md font-bold text-gray-800 mb-3">Per-Page SEO</h4>
                  <p className="text-sm text-gray-500 mb-4">Create page-specific metadata overrides (title, keywords, description). Saved entries are stored as `seo_pages` and applied when rendering those pages.</p>

                  {/* Editor */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-semibold text-gray-600 mb-1">Select Page</label>
                      <select className="w-full border rounded-xl p-2.5 outline-none" value={selectedSeoPage} onChange={(e) => handleSelectSeoPage(e.target.value)}>
                        <option value="">-- Choose Page --</option>
                        <option value="homepage">Homepage</option>
                        <option value="product">Product Page (template)</option>
                        <option value="category">Category Page (template)</option>
                        <option value="blog">Blog Post</option>
                        <option value="about">About</option>
                        <option value="contact">Contact</option>
                        <option value="custom">Custom URL</option>
                      </select>
                    </div>
                    {selectedSeoPage === 'custom' && (
                      <FormInput label="Custom URL (path)" value={customSeoUrl} onChange={(v) => setCustomSeoUrl(v)} />
                    )}

                    <FormInput label="Meta Title" value={pageMeta.title || ''} onChange={(v) => setPageMeta(pm => ({ ...pm, title: v }))} />
                    <FormInput label="Keywords (comma separated)" value={pageMeta.keywords || ''} onChange={(v) => setPageMeta(pm => ({ ...pm, keywords: v }))} />
                    <div className="md:col-span-2">
                      <label className="block text-sm font-semibold text-gray-600 mb-1">Meta Description</label>
                      <textarea className="w-full border rounded-xl p-3 focus:ring-2 focus:ring-blue-500 outline-none transition-all" rows={3} value={pageMeta.description || ''} onChange={(e) => setPageMeta(pm => ({ ...pm, description: e.target.value }))} />
                    </div>

                    <div className="md:col-span-2 flex items-center gap-3">
                      <button onClick={handleSaveSeoPage} disabled={loading || !selectedSeoPage} className={`px-6 py-3 rounded-xl font-bold bg-blue-600 text-white hover:bg-blue-700 transition-all ${loading ? 'opacity-60' : ''}`}>Save Page SEO</button>
                      <button onClick={handleClearSeoEditor} className="px-4 py-2 rounded-xl border border-gray-200 bg-white">Clear</button>
                    </div>
                  </div>

                  {/* Existing entries */}
                  <div className="mt-6">
                    <h5 className="text-sm font-bold text-gray-700 mb-2">Existing Page SEO Entries</h5>
                    <div className="space-y-3">
                      {Object.keys(settings.seo_pages || {}).length === 0 && <div className="text-xs text-gray-400">No per-page SEO entries yet.</div>}
                      {Object.entries(settings.seo_pages || {}).map(([key, meta]) => (
                        <div key={key} className="p-3 bg-gray-50 rounded-xl border border-gray-100 flex items-start justify-between">
                          <div>
                            <div className="text-sm font-bold text-gray-800">{key}{meta.url ? ` — ${meta.url}` : ''}</div>
                            <div className="text-xs text-gray-500">{meta.title || meta.description}</div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button className="text-sm text-blue-600" onClick={() => loadSeoEntryIntoEditor(key)}>Edit</button>
                            <button className="text-sm text-red-600" onClick={() => handleDeleteSeoEntry(key)}>Delete</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* PAYMENTS TAB */}
          {activeTab === 'payment' && (
            <div className="space-y-10">
              <section>
                <h3 className="text-lg font-bold text-gray-800 mb-1">M-Pesa STK Push (Express)</h3>
                <p className="text-sm text-gray-500 mb-6">Manage API keys for automated STK push payments.</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormInput label="Consumer Key" value={settings.mpesa_config.consumerKey} onChange={(v) => setSettings(p => ({ ...p, mpesa_config: { ...p.mpesa_config, consumerKey: v } }))} />
                  <FormInput label="Consumer Secret" value={settings.mpesa_config.consumerSecret} type="password" onChange={(v) => setSettings(p => ({ ...p, mpesa_config: { ...p.mpesa_config, consumerSecret: v } }))} />
                  <FormInput label="Passkey" value={settings.mpesa_config.passkey} onChange={(v) => setSettings(p => ({ ...p, mpesa_config: { ...p.mpesa_config, passkey: v } }))} />
                  <FormInput label="Shortcode" value={settings.mpesa_config.shortcode} onChange={(v) => setSettings(p => ({ ...p, mpesa_config: { ...p.mpesa_config, shortcode: v } }))} />
                  <FormInput label="STK Timeout (Seconds)" value={settings.mpesa_config.stkTimeout} type="number" onChange={(v) => setSettings(p => ({ ...p, mpesa_config: { ...p.mpesa_config, stkTimeout: v } }))} />
                  <div className="flex items-center gap-3 h-full pt-6">
                    <input type="checkbox" id="mpesa-mock" checked={settings.mpesa_config.mockMode} onChange={(e) => setSettings(p => ({ ...p, mpesa_config: { ...p.mpesa_config, mockMode: e.target.checked } }))} />
                    <label htmlFor="mpesa-mock" className="text-sm font-bold text-blue-700">Enable Mock Mode (Sandbox)</label>
                  </div>
                </div>
                <SaveButton onClick={() => updateSettings('mpesa_config', settings.mpesa_config)} loading={loading} />
              </section>

              <hr className="border-gray-100" />

              <section>
                <h3 className="text-lg font-bold text-gray-800 mb-4">M-Pesa Manual (Paybill/Till)</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormInput label="Paybill / Buy Goods Number" value={settings.mpesa_manual_instructions.paybill} onChange={(v) => setSettings(p => ({ ...p, mpesa_manual_instructions: { ...p.mpesa_manual_instructions, paybill: v } }))} />
                  <FormInput label="Account Number (Required for Paybill)" value={settings.mpesa_manual_instructions.accountNumber} onChange={(v) => setSettings(p => ({ ...p, mpesa_manual_instructions: { ...p.mpesa_manual_instructions, accountNumber: v } }))} />
                </div>
                <SaveButton onClick={() => updateSettings('mpesa_manual_instructions', settings.mpesa_manual_instructions)} loading={loading} />
              </section>

              <hr className="border-gray-100" />

              <section>
                <h3 className="text-lg font-bold text-gray-800 mb-4">Airtel Money API</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormInput label="Client ID" value={settings.airtel_config.clientId} onChange={(v) => setSettings(p => ({ ...p, airtel_config: { ...p.airtel_config, clientId: v } }))} />
                  <FormInput label="Client Secret" value={settings.airtel_config.clientSecret} type="password" onChange={(v) => setSettings(p => ({ ...p, airtel_config: { ...p.airtel_config, clientSecret: v } }))} />
                </div>
                <SaveButton onClick={() => updateSettings('airtel_config', settings.airtel_config)} loading={loading} />
              </section>

              <hr className="border-gray-100" />

              <section>
                <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">💬 Payment Notifications</h3>
                <div className="max-w-xl space-y-6">
                  <div>
                    <TemplateInput label="Order Received Template" templateKey="orderPlaced" value={settings.whatsapp_config.templates?.orderPlaced} onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, orderPlaced: v } } }))} channels={settings.whatsapp_config.channels?.orderPlaced || { whatsapp: true, sms: true, email: true, in_app: true }} onChannelChange={(ch) => updateTemplateChannels('orderPlaced', ch)} />
                    <p className="mt-2 text-xs text-blue-600">Placeholders: {"{name}, {orderNumber}, {total}"}</p>
                  </div>
                  <div>
                    <TemplateInput label="Subscription Payment Approved" templateKey="subscriptionPaymentApproved" value={settings.whatsapp_config.templates?.subscriptionPaymentApproved} onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, subscriptionPaymentApproved: v } } }))} channels={settings.whatsapp_config.channels?.subscriptionPaymentApproved || { whatsapp: true, sms: true, email: true, in_app: true }} onChannelChange={(ch) => updateTemplateChannels('subscriptionPaymentApproved', ch)} />
                    <p className="mt-2 text-xs text-blue-600">Placeholders: {"{name}, {planName}"}</p>
                  </div>
                  <div>
                    <TemplateInput label="Subscription Payment Rejected" templateKey="subscriptionPaymentRejected" value={settings.whatsapp_config.templates?.subscriptionPaymentRejected} onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, subscriptionPaymentRejected: v } } }))} channels={settings.whatsapp_config.channels?.subscriptionPaymentRejected || { whatsapp: true, sms: true, email: true, in_app: true }} onChannelChange={(ch) => updateTemplateChannels('subscriptionPaymentRejected', ch)} />
                    <p className="mt-2 text-xs text-blue-600">Placeholders: {"{name}, {planName}, {reason}"}</p>
                  </div>
                </div>

                <div className="mt-8 pt-8 border-t border-gray-100 max-w-xl space-y-6">
                  <h4 className="text-sm font-black text-gray-500 uppercase tracking-widest">🎟️ Voucher Notifications</h4>
                  <div>
                    <TemplateInput label="Voucher Purchase Received (Pending Verification)" templateKey="voucherPurchasePending" value={settings.whatsapp_config.templates?.voucherPurchasePending} onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, voucherPurchasePending: v } } }))} channels={settings.whatsapp_config.channels?.voucherPurchasePending || { whatsapp: true, sms: true, email: true, in_app: true }} onChannelChange={(ch) => updateTemplateChannels('voucherPurchasePending', ch)} />
                    <p className="mt-2 text-xs text-blue-600">Placeholders: {"{name}, {voucherCode}, {packageName}, {amount}, {proofStatus}"}</p>
                  </div>
                  <div>
                    <TemplateInput label="Voucher Ready / Activated (Buyer)" templateKey="voucherPurchaseReady" value={settings.whatsapp_config.templates?.voucherPurchaseReady} onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, voucherPurchaseReady: v } } }))} channels={settings.whatsapp_config.channels?.voucherPurchaseReady || { whatsapp: true, sms: true, email: true, in_app: true }} onChannelChange={(ch) => updateTemplateChannels('voucherPurchaseReady', ch)} />
                    <p className="mt-2 text-xs text-blue-600">Placeholders: {"{name}, {voucherCode}, {amount}, {value}, {balance}, {expiresAt}, {scope}, {redeemUrl}"}</p>
                  </div>
                  <div>
                    <TemplateInput label="Gift Voucher Received (Recipient)" templateKey="voucherGiftReceived" value={settings.whatsapp_config.templates?.voucherGiftReceived} onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, voucherGiftReceived: v } } }))} channels={settings.whatsapp_config.channels?.voucherGiftReceived || { whatsapp: true, sms: true, email: true, in_app: true }} onChannelChange={(ch) => updateTemplateChannels('voucherGiftReceived', ch)} />
                    <p className="mt-2 text-xs text-blue-600">Placeholders: {"{recipientName}, {buyerName}, {voucherCode}, {value}, {balance}, {expiresAt}, {giftMessage}, {redeemUrl}"}</p>
                  </div>
                  <div>
                    <TemplateInput label="Gift Voucher Activated (Buyer Copy)" templateKey="voucherGiftBuyerActivated" value={settings.whatsapp_config.templates?.voucherGiftBuyerActivated} onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, voucherGiftBuyerActivated: v } } }))} channels={settings.whatsapp_config.channels?.voucherGiftBuyerActivated || { whatsapp: true, sms: true, email: true, in_app: true }} onChannelChange={(ch) => updateTemplateChannels('voucherGiftBuyerActivated', ch)} />
                    <p className="mt-2 text-xs text-blue-600">Placeholders: {"{buyerName}, {recipientName}, {voucherCode}, {value}, {expiresAt}"}</p>
                  </div>
                  <div>
                    <TemplateInput label="Voucher Payment Rejected" templateKey="voucherPaymentRejected" value={settings.whatsapp_config.templates?.voucherPaymentRejected} onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, voucherPaymentRejected: v } } }))} channels={settings.whatsapp_config.channels?.voucherPaymentRejected || { whatsapp: true, sms: true, email: true, in_app: true }} onChannelChange={(ch) => updateTemplateChannels('voucherPaymentRejected', ch)} />
                    <p className="mt-2 text-xs text-blue-600">Placeholders: {"{name}, {voucherCode}, {reason}"}</p>
                  </div>
                  <div>
                    <TemplateInput label="New Manual Voucher Alert (Admin)" templateKey="voucherAdminPendingAlert" value={settings.whatsapp_config.templates?.voucherAdminPendingAlert} onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, voucherAdminPendingAlert: v } } }))} channels={settings.whatsapp_config.channels?.voucherAdminPendingAlert || { whatsapp: true, sms: true, email: true, in_app: false }} onChannelChange={(ch) => updateTemplateChannels('voucherAdminPendingAlert', ch)} />
                    <p className="mt-2 text-xs text-blue-600">Placeholders: {"{voucherCode}, {buyerName}, {buyerPhone}, {packageName}, {amount}, {proofStatus}"}</p>
                  </div>
                  <div>
                    <TemplateInput label="Voucher Balance Adjusted" templateKey="voucherBalanceAdjusted" value={settings.whatsapp_config.templates?.voucherBalanceAdjusted} onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, voucherBalanceAdjusted: v } } }))} channels={settings.whatsapp_config.channels?.voucherBalanceAdjusted || { whatsapp: true, sms: true, email: true, in_app: true }} onChannelChange={(ch) => updateTemplateChannels('voucherBalanceAdjusted', ch)} />
                    <p className="mt-2 text-xs text-blue-600">Placeholders: {"{name}, {voucherCode}, {previousBalance}, {newBalance}, {reason}, {expiresAt}, {redeemUrl}"}</p>
                  </div>
                  <div>
                    <TemplateInput label="Voucher Expiry Extended" templateKey="voucherExpiryExtended" value={settings.whatsapp_config.templates?.voucherExpiryExtended} onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, voucherExpiryExtended: v } } }))} channels={settings.whatsapp_config.channels?.voucherExpiryExtended || { whatsapp: true, sms: true, email: true, in_app: true }} onChannelChange={(ch) => updateTemplateChannels('voucherExpiryExtended', ch)} />
                    <p className="mt-2 text-xs text-blue-600">Placeholders: {"{name}, {voucherCode}, {previousExpiry}, {expiresAt}, {balance}, {redeemUrl}"}</p>
                  </div>
                  <div>
                    <TemplateInput label="Voucher Revoked" templateKey="voucherRevoked" value={settings.whatsapp_config.templates?.voucherRevoked} onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, voucherRevoked: v } } }))} channels={settings.whatsapp_config.channels?.voucherRevoked || { whatsapp: true, sms: true, email: true, in_app: true }} onChannelChange={(ch) => updateTemplateChannels('voucherRevoked', ch)} />
                    <p className="mt-2 text-xs text-blue-600">Placeholders: {"{name}, {voucherCode}, {reason}"}</p>
                  </div>
                  <div>
                    <TemplateInput label="Voucher Restored" templateKey="voucherRestored" value={settings.whatsapp_config.templates?.voucherRestored} onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, voucherRestored: v } } }))} channels={settings.whatsapp_config.channels?.voucherRestored || { whatsapp: true, sms: true, email: true, in_app: true }} onChannelChange={(ch) => updateTemplateChannels('voucherRestored', ch)} />
                    <p className="mt-2 text-xs text-blue-600">Placeholders: {"{name}, {voucherCode}, {status}, {balance}, {expiresAt}, {reason}, {redeemUrl}"}</p>
                  </div>
                </div>
                <SaveButton onClick={() => updateSettings('whatsapp_config', settings.whatsapp_config)} loading={loading} />
              </section>
            </div>
          )}

          {/* MESSAGING TAB */}
          {activeTab === 'messaging' && (
            <div className="space-y-10">
              <section>
                <h3 className="text-lg font-bold text-gray-800 mb-2">Africa's Talking (SMS Gateway)</h3>
                <p className="text-sm text-gray-500 mb-6">Manage API keys for automated SMS communications.</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormInput label="Africatalking Username" value={settings.sms_config.username} onChange={(v) => setSettings(p => ({ ...p, sms_config: { ...p.sms_config, username: v } }))} />
                  <FormInput label="Africatalking API Key" value={settings.sms_config.apiKey} type="password" onChange={(v) => setSettings(p => ({ ...p, sms_config: { ...p.sms_config, apiKey: v } }))} />
                  <FormInput label="Sender ID (Optional)" value={settings.sms_config.senderId} onChange={(v) => setSettings(p => ({ ...p, sms_config: { ...p.sms_config, senderId: v } }))} placeholder="e.g. AFRICASTK" />
                </div>
                <SaveButton onClick={() => updateSettings('sms_config', settings.sms_config)} loading={loading} />
              </section>

              <hr className="border-gray-100" />

              <section>
                <h3 className="text-lg font-bold text-gray-800 mb-2">WhatsApp Configuration</h3>
                <p className="text-sm text-gray-500 mb-6">Set the integration method for all platform WhatsApp messages.</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-gray-600 mb-1">Integration Method</label>
                    <select className="w-full border rounded-xl p-2.5 outline-none" value={settings.whatsapp_config.method} onChange={(e) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, method: e.target.value } }))}>
                      <option value="local">Local WhatsApp (Web.js)</option>
                      <option value="cloud">Meta Cloud API (Official)</option>
                    </select>
                  </div>
                </div>

                {settings.whatsapp_config.method === 'cloud' && (
                  <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4 p-6 bg-blue-50/50 rounded-2xl border border-blue-100">
                    <div className="md:col-span-2">
                      <h4 className="text-sm font-bold text-blue-800 mb-2 flex items-center gap-2">🔗 Meta Cloud API Credentials</h4>
                      <p className="text-xs text-blue-600 mb-4">Enter the Access Token and Phone Number ID from your Meta Developer Portal.</p>
                    </div>
                    <FormInput
                      label="Meta Access Token"
                      value={settings.whatsapp_config.metaAccessToken}
                      type="password"
                      placeholder="EAA..."
                      onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, metaAccessToken: v } }))}
                    />
                    <FormInput
                      label="Meta Phone Number ID"
                      value={settings.whatsapp_config.metaPhoneNumberId}
                      placeholder="1234567890..."
                      onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, metaPhoneNumberId: v } }))}
                    />
                  </div>
                )}

                <div className="md:col-span-2 flex justify-between items-center bg-blue-50/50 p-4 rounded-2xl border border-blue-100 mt-4">
                  <div className="text-sm text-blue-700">
                    <p className="font-bold">WhatsApp Action Needed:</p>
                    <p className="opacity-80">Click save to apply changes and {settings.whatsapp_config.method === 'local' ? 'start the QR engine.' : 'activate Cloud API.'}</p>
                  </div>
                  <button
                    onClick={() => updateSettings('whatsapp_config', settings.whatsapp_config)}
                    className={`px-8 py-3 rounded-xl font-bold bg-blue-600 text-white hover:bg-blue-700 transition-all shadow-lg active:scale-95 flex items-center gap-2 ${loading ? 'opacity-50' : ''}`}
                  >
                    {loading ? 'Saving...' : <>💾 Save WhatsApp Configuration</>}
                  </button>
                </div>
                <div className="mt-6 border border-gray-100 rounded-2xl overflow-hidden bg-white shadow-sm">
                  <div className="bg-gray-50 px-6 py-4 border-b border-gray-100 flex justify-between items-center">
                    <div>
                      <h4 className="text-sm font-bold text-gray-800">WhatsApp Connection Status</h4>
                      <p className="text-[11px] text-gray-500 uppercase font-bold tracking-tighter mt-0.5">Local Open-Source Gateway</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${whatsappStatus.status === 'ready' || whatsappStatus.status === 'cloud_active' ? 'bg-green-100 text-green-700' :
                        whatsappStatus.status === 'qr_ready' ? 'bg-orange-100 text-orange-700' :
                          whatsappStatus.status === 'initializing' ? 'bg-blue-100 text-blue-700' :
                            'bg-red-100 text-red-700'
                        }`}>
                        {whatsappStatus.status.replace('_', ' ')}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={handleManualRefreshStatus}
                          disabled={isRefreshingStatus}
                          className="text-[10px] bg-gray-100 text-gray-700 hover:bg-gray-200 px-3 py-1.5 rounded-lg font-bold transition-all border border-gray-200 disabled:opacity-50 flex items-center gap-1"
                          title="Refresh status immediately"
                        >
                          <FaSyncAlt className={isRefreshingStatus ? 'animate-spin' : ''} /> {isRefreshingStatus ? 'Checking...' : 'Refresh'}
                        </button>
                        <button
                          onClick={handleRestartWhatsApp}
                          disabled={isRestarting || isLoggingOut}
                          className="text-[10px] bg-blue-50 text-blue-600 hover:bg-blue-100 px-3 py-1.5 rounded-lg font-bold transition-all border border-blue-100 disabled:opacity-50 flex items-center gap-1"
                          title="Soft reset the connection without logging out"
                        >
                          {isRestarting ? 'Connecting...' : '🔄 Reconnect'}
                        </button>
                        <button
                          onClick={handleLogoutWhatsApp}
                          disabled={isRestarting || isLoggingOut}
                          className="text-[10px] bg-red-50 text-red-600 hover:bg-red-100 px-3 py-1.5 rounded-lg font-bold transition-all border border-red-100 disabled:opacity-50 flex items-center gap-1"
                          title="Log out and clear session (forces QR scan)"
                        >
                          {isLoggingOut ? 'Logging out...' : '🚪 Disconnect'}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="p-8 flex flex-col items-center justify-center text-center">
                    {settings.whatsapp_config.method === 'cloud' ? (
                      <div className="py-10">
                        <div className="w-20 h-20 bg-blue-50 rounded-full flex items-center justify-center mx-auto mb-4 border-4 border-blue-100">
                          <span className="text-3xl">☁️</span>
                        </div>
                        <h5 className="font-bold text-gray-800 text-lg">Cloud API Active</h5>
                        <p className="text-sm text-gray-500 max-w-xs mx-auto">Messages are being sent directly via Meta's infrastructure. No QR code or mobile link is required for this method.</p>
                        <div className="mt-6 flex flex-col gap-2">
                          <span className={`px-3 py-1 rounded-full text-xs font-bold inline-block mx-auto ${settings.whatsapp_config.metaAccessToken && settings.whatsapp_config.metaPhoneNumberId
                            ? 'bg-green-100 text-green-700'
                            : 'bg-red-100 text-red-700'
                            }`}>
                            {settings.whatsapp_config.metaAccessToken && settings.whatsapp_config.metaPhoneNumberId
                              ? 'Credentials Configured'
                              : 'Missing Credentials'}
                          </span>
                        </div>
                      </div>
                    ) : whatsappStatus.status === 'ready' ? (
                      <div className="py-10">
                        <div className="w-20 h-20 bg-green-50 rounded-full flex items-center justify-center mx-auto mb-4 border-4 border-green-100">
                          <span className="text-3xl">✅</span>
                        </div>
                        <h5 className="font-bold text-gray-800 text-lg">System Connected</h5>
                        <p className="text-sm text-gray-500 max-w-xs mx-auto">Your WhatsApp service is live and authenticated. Notifications are being dispatched normally.</p>
                      </div>
                    ) : (whatsappStatus.status === 'qr_ready' && (whatsappStatus.qr || whatsappStatus.pairingCode)) || showPairingMode ? (
                      <div className="space-y-4">
                        {/* Toggle between QR scan and Phone Pairing Code */}
                        <div className="flex justify-center border-b border-gray-100 pb-2 mb-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setShowPairingMode(false)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${!showPairingMode ? 'bg-blue-600 text-white shadow-sm' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                              }`}
                          >
                            📷 Scan QR Code
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowPairingMode(true)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${showPairingMode ? 'bg-blue-600 text-white shadow-sm' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                              }`}
                          >
                            🔢 Link with Phone Number (Pairing Code)
                          </button>
                        </div>

                        {!showPairingMode ? (
                          <>
                            {whatsappStatus.qr ? (
                              <div className="relative">
                                <div className={`bg-white p-6 rounded-3xl border-4 shadow-inner flex items-center justify-center transition-all ${qrSecondsLeft !== null && qrSecondsLeft <= 5 ? 'border-red-300 opacity-60' : 'border-blue-50'}`}>
                                  <QRCodeSVG
                                    value={whatsappStatus.qr}
                                    size={256}
                                    level="M"
                                    includeMargin={true}
                                  />
                                </div>
                                {qrSecondsLeft !== null && (
                                  <div className={`mt-2 text-center text-xs font-bold ${qrSecondsLeft <= 5 ? 'text-red-500' : qrSecondsLeft <= 10 ? 'text-orange-500' : 'text-green-600'}`}>
                                    {qrSecondsLeft > 0
                                      ? `⏱ Scan within ${qrSecondsLeft}s — refreshing automatically`
                                      : '🔄 QR expired — fetching new one...'}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="py-8">
                                <div className="animate-spin w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full mx-auto mb-3"></div>
                                <p className="text-xs text-gray-500">Generating fresh QR code...</p>
                              </div>
                            )}
                            <div>
                              <h5 className="font-bold text-gray-800">Scan QR to Connect</h5>
                              <p className="text-sm text-gray-500 max-w-xs mx-auto">Open WhatsApp on your phone {'>'} Linked Devices {'>'} Link a Device. Scan the code above to start the service.</p>
                            </div>
                          </>
                        ) : (
                          <div className="bg-blue-50/50 p-6 rounded-3xl border border-blue-100 max-w-sm mx-auto text-left space-y-3">
                            <div>
                              <label className="block text-xs font-bold text-gray-700 mb-1">WhatsApp Phone Number</label>
                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  placeholder="e.g. 0712345678 or 254712345678"
                                  value={pairingPhone}
                                  onChange={(e) => setPairingPhone(e.target.value)}
                                  className="w-full text-sm px-3 py-2 border rounded-xl bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={handleRequestPairingCode}
                                  disabled={isRequestingPairing}
                                  className="px-4 py-2 bg-blue-600 text-white font-bold text-xs rounded-xl hover:bg-blue-700 whitespace-nowrap disabled:opacity-50"
                                >
                                  {isRequestingPairing ? 'Generating...' : 'Get Code'}
                                </button>
                              </div>
                              <p className="text-[10px] text-gray-500 mt-1">Use the number registered to the WhatsApp account you want to connect.</p>
                            </div>

                            {(pairingCodeResult || whatsappStatus.pairingCode) && (
                              <div className="bg-white p-4 rounded-2xl border-2 border-green-200 text-center">
                                <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block">Your 8-Digit Pairing Code</span>
                                <span className="text-2xl font-mono font-bold text-green-700 tracking-widest block my-1">
                                  {pairingCodeResult || whatsappStatus.pairingCode}
                                </span>
                                <p className="text-[11px] text-gray-600">
                                  Open WhatsApp on your phone {'>'} Linked Devices {'>'} Link with phone number {'>'} enter this 8-digit code.
                                </p>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ) : whatsappStatus.status === 'worker_offline' ? (
                      <div className="py-10 max-w-md mx-auto">
                        <div className="w-20 h-20 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-4 border-4 border-red-100">
                          <span className="text-3xl">🔌</span>
                        </div>
                        <h5 className="font-bold text-red-700 text-lg">WhatsApp Worker Offline</h5>
                        <p className="text-sm text-gray-600 mt-1 mb-4">
                          {whatsappStatus.message || 'The isolated WhatsApp worker service (port 5005) is not running on this server.'}
                        </p>
                        <div className="bg-gray-900 text-green-400 text-xs font-mono p-3 rounded-xl text-left overflow-x-auto mb-4">
                          cd backend && pm2 start ecosystem.config.js --only comrades-whatsapp
                        </div>
                        <button
                          onClick={handleManualRefreshStatus}
                          disabled={isRefreshingStatus}
                          className="px-4 py-2 bg-gray-100 text-gray-700 rounded-xl text-xs font-bold hover:bg-gray-200 disabled:opacity-50"
                        >
                          {isRefreshingStatus ? 'Checking...' : '🔄 Check Again'}
                        </button>
                      </div>
                    ) : whatsappStatus.status === 'error' || whatsappStatus.status === 'disconnected' ? (
                      <div className="py-10 max-w-md mx-auto">
                        <div className="w-20 h-20 bg-amber-50 rounded-full flex items-center justify-center mx-auto mb-4 border-4 border-amber-100">
                          <span className="text-3xl">⚠️</span>
                        </div>
                        <h5 className="font-bold text-gray-800 text-lg">
                          {whatsappStatus.status === 'error' ? 'WhatsApp Connection Failed' : 'WhatsApp Disconnected'}
                        </h5>
                        <p className="text-sm text-gray-500 mt-1 mb-5">
                          {whatsappStatus.message || 'The WhatsApp session failed or was logged out. Use Hard Reset to purge stale credentials and generate a fresh QR code.'}
                        </p>
                        <div className="flex gap-2 justify-center">
                          <button onClick={handleRestartWhatsApp} disabled={isRestarting || isLoggingOut} className="px-4 py-2 bg-blue-50 text-blue-600 rounded-xl text-xs font-bold hover:bg-blue-100 disabled:opacity-50">🔄 Soft Restart</button>
                          <button onClick={handleLogoutWhatsApp} disabled={isRestarting || isLoggingOut} className="px-4 py-2 bg-red-50 text-red-600 rounded-xl text-xs font-bold hover:bg-red-100 disabled:opacity-50">🔥 Hard Reset & New QR</button>
                        </div>
                      </div>
                    ) : (
                      <div className="py-10">
                        <div className="animate-spin w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full mx-auto mb-6"></div>
                        <h5 className="font-bold text-gray-800">Starting WhatsApp Engine...</h5>
                        <p className="text-sm text-gray-500 max-w-xs mx-auto mb-6">The system is initializing the WhatsApp socket and generating a QR code. This usually takes 10-30 seconds.</p>

                        <div className="flex flex-col gap-2 items-center">
                          <p className="text-[10px] text-gray-400 font-bold uppercase">Stuck? Try a recovery action:</p>
                          <div className="flex gap-2">
                            <button onClick={handleRestartWhatsApp} className="px-3 py-1.5 bg-gray-100 text-gray-600 rounded-lg text-xs font-bold hover:bg-gray-200">🔄 Soft Restart</button>
                            <button onClick={handleLogoutWhatsApp} className="px-3 py-1.5 bg-red-50 text-red-600 rounded-lg text-xs font-bold hover:bg-red-100">🔥 Hard Reset</button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-8 bg-blue-50 p-4 rounded-xl border border-blue-100 flex gap-3 text-xs text-blue-800">
                  <span className="text-lg">💡</span>
                  <div>
                    <p className="font-bold mb-1 uppercase tracking-wider text-[10px]">Messaging Status</p>
                    <p>Gateway credentials are used for all automated communications. Message templates are now conveniently managed within their respective tabs (Payments, Finance, Logistics, etc.) for better context.</p>
                  </div>
                </div>

                <hr className="my-8 border-gray-100" />

                <section className="mt-8">
                  <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">📢 Customer & Marketing Notifications</h3>
                  <div className="max-w-xl">
                    <TemplateInput
                      label="Welcome (Marketer Created) Template"
                      templateKey="WELCOME_MARKETER_CREATED"
                      value={settings.whatsapp_config.templates?.WELCOME_MARKETER_CREATED}
                      onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, WELCOME_MARKETER_CREATED: v } } }))}
                      channels={settings.whatsapp_config.channels?.WELCOME_MARKETER_CREATED || { whatsapp: true, sms: true, email: true, in_app: true }}
                      onChannelChange={(ch) => updateTemplateChannels('WELCOME_MARKETER_CREATED', ch)}
                    />
                    <p className="mt-2 text-xs text-blue-600">Placeholders: {"{name}, {marketerName}, {tempPassword}, {loginUrl}"}</p>
                  </div>
                </section>

                <SaveButton onClick={() => updateSettings('whatsapp_config', settings.whatsapp_config)} loading={loading} />
              </section>

              <hr className="border-gray-100" />

              {/* TEMPLATE QUICK OVERVIEW */}
              <section>
                <h3 className="text-lg font-bold text-gray-800 mb-4 font-mono">📜 Quick Template Review</h3>
                <p className="text-sm text-gray-500 mb-6">A summary of the current messages being sent. Click "Edit" to jump to the corresponding tab.</p>
                <div className="space-y-4">
                  {[
                    { label: 'Order Received', key: 'orderPlaced', tab: 'payment', icon: '💳' },
                    { label: 'Welcome (Marketer Created)', key: 'WELCOME_MARKETER_CREATED', tab: 'messaging', icon: '📢' },
                    { label: 'Withdrawal Status', key: 'withdrawalStatus', tab: 'finance', icon: '💰' },
                    { label: 'In Transit', key: 'orderInTransit', tab: 'logistics', icon: '🚚' },
                    { label: 'Ready for Pickup', key: 'orderReadyPickup', tab: 'logistics', icon: '📦' },
                    { label: 'Registration Code', key: 'registrationOtp', tab: 'security', icon: '🛡️' },
                    { label: 'OTP Verification', key: 'phoneVerification', tab: 'security', icon: '🔒' },
                    { label: 'Password Reset', key: 'passwordReset', tab: 'security', icon: '🔐' },
                    { label: 'ID Approved', key: 'idVerificationApproved', tab: 'security', icon: '✅' },
                    { label: 'ID Rejected', key: 'idVerificationRejected', tab: 'security', icon: '❌' },
                  ].map(item => (
                    <div key={item.key} className="bg-gray-50 p-4 rounded-2xl border border-gray-100 flex items-start justify-between gap-4">
                      <div className="flex-1">
                        <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-1 flex items-center gap-1">
                          <span>{item.icon}</span> {item.label}
                        </p>
                        <p className="text-sm text-gray-700 italic">"{(settings.whatsapp_config.templates?.[item.key] || 'No template set')}"</p>
                      </div>
                      <button
                        onClick={() => setActiveTab(item.tab)}
                        className="text-xs font-bold text-blue-600 hover:text-blue-800 bg-white px-3 py-1.5 rounded-lg border border-gray-200 shadow-sm transition-all"
                      >
                        Edit in {item.tab.toUpperCase()}
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {/* FINANCE TAB */}
          {activeTab === 'finance' && (
            <div className="space-y-10">
              <section>
                <h3 className="text-lg font-bold text-gray-800 mb-4">Referral Commission Splitting</h3>
                <div className="p-5 bg-blue-50 rounded-2xl border border-blue-100 flex flex-col md:flex-row gap-6 items-center">
                  <div className="flex-1 w-full">
                    <label className="block text-sm font-bold text-blue-800 mb-2">Primary Referrer Share: {Math.round(settings.finance_settings.referralSplit?.primary * 100)}%</label>
                    <input type="range" min="0" max="1" step="0.05" className="w-full h-2 bg-blue-200 rounded-lg appearance-none cursor-pointer" value={settings.finance_settings.referralSplit?.primary || 0.6} onChange={(e) => {
                      const primary = parseFloat(e.target.value);
                      const secondary = Math.max(0, 1 - primary);
                      setSettings(p => ({ ...p, finance_settings: { ...p.finance_settings, referralSplit: { primary, secondary: Number(secondary.toFixed(2)) } } }))
                    }} />
                    <div className="flex justify-between text-xs text-blue-600 mt-2 font-medium">
                      <span>Primary: {Math.round(settings.finance_settings.referralSplit?.primary * 100)}%</span>
                      <span>Secondary: {Math.round(settings.finance_settings.referralSplit?.secondary * 100)}%</span>
                    </div>
                  </div>
                  <div className="w-full md:w-32 p-3 bg-white rounded-xl shadow-sm border border-blue-200 text-center">
                    <span className="text-xs text-gray-500 block uppercase font-bold tracking-wider">Total</span>
                    <span className="text-xl font-black text-blue-700">100%</span>
                  </div>
                </div>
                <SaveButton onClick={() => updateSettings('finance_settings', settings.finance_settings)} loading={loading} />
              </section>

              <hr className="border-gray-100" />

              <section>
                <h3 className="text-lg font-bold text-gray-800 mb-4">💰 Role-Based Withdrawal Thresholds</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <FormInput label="Seller Min Payout" value={settings.finance_settings.minPayout?.seller} type="number" onChange={(v) => setSettings(p => ({ ...p, finance_settings: { ...p.finance_settings, minPayout: { ...p.finance_settings.minPayout, seller: v } } }))} />
                  <FormInput label="Marketer Min Payout" value={settings.finance_settings.minPayout?.marketer} type="number" onChange={(v) => setSettings(p => ({ ...p, finance_settings: { ...p.finance_settings, minPayout: { ...p.finance_settings.minPayout, marketer: v } } }))} />
                  <FormInput label="Agent Min Payout" value={settings.finance_settings.minPayout?.delivery_agent} type="number" onChange={(v) => setSettings(p => ({ ...p, finance_settings: { ...p.finance_settings, minPayout: { ...p.finance_settings.minPayout, delivery_agent: v } } }))} />
                  <FormInput label="Station Mgr Min Payout" value={settings.finance_settings.minPayout?.station_manager} type="number" onChange={(v) => setSettings(p => ({ ...p, finance_settings: { ...p.finance_settings, minPayout: { ...p.finance_settings.minPayout, station_manager: v } } }))} />
                  <FormInput label="Warehouse Mgr Min Payout" value={settings.finance_settings.minPayout?.warehouse_manager} type="number" onChange={(v) => setSettings(p => ({ ...p, finance_settings: { ...p.finance_settings, minPayout: { ...p.finance_settings.minPayout, warehouse_manager: v } } }))} />
                  <FormInput label="Service Provider Min" value={settings.finance_settings.minPayout?.service_provider} type="number" onChange={(v) => setSettings(p => ({ ...p, finance_settings: { ...p.finance_settings, minPayout: { ...p.finance_settings.minPayout, service_provider: v } } }))} />
                </div>
                <p className="mt-3 text-xs text-gray-400">Values in KES. Requests below these amounts will be blocked at the withdrawal stage.</p>
                <SaveButton onClick={() => updateSettings('finance_settings', settings.finance_settings)} loading={loading} />
              </section>

              <hr className="border-gray-100" />

              <section>
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h3 className="text-lg font-bold text-gray-800">📊 Withdrawal Fee Tiers</h3>
                    <p className="text-sm text-gray-500 font-medium">Define transaction fees based on the user's requested withdrawal amount. Supports flat KES fees or percentage of amount.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const newTiers = [...(settings.finance_settings.withdrawalTiers || [])];
                      const lastMax = newTiers.length > 0 ? newTiers[newTiers.length - 1].max : 0;
                      newTiers.push({ min: lastMax + 1, max: lastMax + 5000, feeType: 'flat', fee: 50, feePercent: 0 });
                      setSettings(p => ({ ...p, finance_settings: { ...p.finance_settings, withdrawalTiers: newTiers } }));
                    }}
                    className="flex items-center gap-2 px-4 py-2 bg-blue-50 text-blue-600 rounded-xl text-xs font-black uppercase tracking-widest hover:bg-blue-100 transition-all border border-blue-100"
                  >
                    <span>+</span> Add Tier
                  </button>
                </div>

                <div className="overflow-hidden border border-gray-100 rounded-3xl">
                  <table className="w-full text-left">
                    <thead className="bg-gray-50 border-b border-gray-100">
                      <tr>
                        <th className="px-4 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">Min (KES)</th>
                        <th className="px-4 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">Max (KES)</th>
                        <th className="px-4 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">Fee Type</th>
                        <th className="px-4 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">Fee Value</th>
                        <th className="px-4 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest text-center">Preview (KES 1000)</th>
                        <th className="px-4 py-4 text-right"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {(settings.finance_settings.withdrawalTiers || []).map((tier, idx) => {
                        const previewFee = tier.feeType === 'percent'
                          ? Math.round((parseFloat(tier.feePercent || 0) / 100) * 1000)
                          : parseFloat(tier.fee || 0);
                        return (
                          <tr key={idx} className="hover:bg-gray-50/50 transition-colors">
                            <td className="px-3 py-2">
                              <input
                                type="number"
                                className="w-full bg-white border border-gray-100 rounded-xl px-3 py-2 text-sm font-bold focus:ring-2 focus:ring-blue-500 outline-none"
                                value={tier.min}
                                onChange={(e) => {
                                  const newTiers = [...settings.finance_settings.withdrawalTiers];
                                  newTiers[idx] = { ...newTiers[idx], min: Number(e.target.value) };
                                  setSettings(p => ({ ...p, finance_settings: { ...p.finance_settings, withdrawalTiers: newTiers } }));
                                }}
                              />
                            </td>
                            <td className="px-3 py-2">
                              <input
                                type="number"
                                className="w-full bg-white border border-gray-100 rounded-xl px-3 py-2 text-sm font-bold focus:ring-2 focus:ring-blue-500 outline-none"
                                value={tier.max}
                                onChange={(e) => {
                                  const newTiers = [...settings.finance_settings.withdrawalTiers];
                                  newTiers[idx] = { ...newTiers[idx], max: Number(e.target.value) };
                                  setSettings(p => ({ ...p, finance_settings: { ...p.finance_settings, withdrawalTiers: newTiers } }));
                                }}
                              />
                            </td>
                            <td className="px-3 py-2">
                              <select
                                value={tier.feeType || 'flat'}
                                onChange={(e) => {
                                  const newTiers = [...settings.finance_settings.withdrawalTiers];
                                  newTiers[idx] = { ...newTiers[idx], feeType: e.target.value };
                                  setSettings(p => ({ ...p, finance_settings: { ...p.finance_settings, withdrawalTiers: newTiers } }));
                                }}
                                className="w-full bg-white border border-gray-100 rounded-xl px-3 py-2 text-sm font-bold focus:ring-2 focus:ring-blue-500 outline-none"
                              >
                                <option value="flat">Flat (KES)</option>
                                <option value="percent">Percent (%)</option>
                              </select>
                            </td>
                            <td className="px-3 py-2">
                              {(tier.feeType || 'flat') === 'flat' ? (
                                <div className="relative">
                                  <span className="absolute left-3 top-2 text-xs text-gray-400 font-bold">KES</span>
                                  <input
                                    type="number"
                                    className="w-full bg-blue-50 border border-blue-100 rounded-xl pl-10 pr-3 py-2 text-sm font-black text-blue-700 focus:ring-2 focus:ring-blue-500 outline-none"
                                    value={tier.fee || 0}
                                    onChange={(e) => {
                                      const newTiers = [...settings.finance_settings.withdrawalTiers];
                                      newTiers[idx] = { ...newTiers[idx], fee: Number(e.target.value) };
                                      setSettings(p => ({ ...p, finance_settings: { ...p.finance_settings, withdrawalTiers: newTiers } }));
                                    }}
                                  />
                                </div>
                              ) : (
                                <div className="relative">
                                  <input
                                    type="number" min="0" max="100" step="0.1"
                                    className="w-full bg-purple-50 border border-purple-100 rounded-xl px-3 pr-8 py-2 text-sm font-black text-purple-700 focus:ring-2 focus:ring-purple-500 outline-none"
                                    value={tier.feePercent || 0}
                                    onChange={(e) => {
                                      const newTiers = [...settings.finance_settings.withdrawalTiers];
                                      newTiers[idx] = { ...newTiers[idx], feePercent: Number(e.target.value) };
                                      setSettings(p => ({ ...p, finance_settings: { ...p.finance_settings, withdrawalTiers: newTiers } }));
                                    }}
                                  />
                                  <span className="absolute right-3 top-2 text-xs text-purple-400 font-bold">%</span>
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-2 text-center">
                              <span className={`text-xs font-black px-2 py-1 rounded-lg ${previewFee > 0 ? 'bg-orange-50 text-orange-700' : 'bg-gray-100 text-gray-400'}`}>
                                KES {previewFee} fee → net KES {1000 - previewFee}
                              </span>
                            </td>
                            <td className="px-4 py-2 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  const newTiers = settings.finance_settings.withdrawalTiers.filter((_, i) => i !== idx);
                                  setSettings(p => ({ ...p, finance_settings: { ...p.finance_settings, withdrawalTiers: newTiers } }));
                                }}
                                className="p-2 text-red-500 hover:bg-red-50 rounded-xl transition-all"
                                title="Delete Tier"
                              >
                                🗑️
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {(settings.finance_settings.withdrawalTiers || []).length === 0 && (
                    <div className="p-10 text-center text-gray-400 flex flex-col items-center gap-2">
                      <span className="text-2xl">📊</span>
                      <p className="text-xs font-bold uppercase tracking-widest">No fee tiers defined. Platform will charge 0 fee.</p>
                    </div>
                  )}
                </div>
                <p className="mt-4 text-[10px] text-gray-400 italic">💡 The system finds the tier matching the withdrawal amount. If no tier matches, the last tier's fee applies. Percentage fees are rounded to the nearest KES.</p>
                <SaveButton onClick={() => updateSettings('finance_settings', settings.finance_settings)} loading={loading} />
              </section>

              <hr className="border-gray-100" />

              <section>
                <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">💬 Financial Notifications</h3>
                <div className="max-w-xl">
                  <TemplateInput label="Withdrawal Processed Template" templateKey="withdrawalStatus" value={settings.whatsapp_config.templates?.withdrawalStatus} onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, withdrawalStatus: v } } }))} channels={settings.whatsapp_config.channels?.withdrawalStatus || { whatsapp: true, sms: true, email: true, in_app: true }} onChannelChange={(ch) => updateTemplateChannels('withdrawalStatus', ch)} />
                  <p className="mt-2 text-xs text-blue-600">Placeholders: {"{amount}"}</p>
                </div>
                <SaveButton onClick={() => updateSettings('whatsapp_config', settings.whatsapp_config)} loading={loading} />
              </section>
            </div>
          )}

          {/* LOGISTICS TAB */}
          {activeTab === 'logistics' && (
            <div className="space-y-10">
              <section>
                <h3 className="text-lg font-bold text-gray-800 mb-4">Warehouse & Hub Hours</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-lg">
                  <FormInput label="Opens At" value={settings.logistic_settings.warehouseHours?.open} type="time" onChange={(v) => setSettings(p => ({ ...p, logistic_settings: { ...p.logistic_settings, warehouseHours: { ...p.logistic_settings.warehouseHours, open: v } } }))} />
                  <FormInput label="Closes At" value={settings.logistic_settings.warehouseHours?.close} type="time" onChange={(v) => setSettings(p => ({ ...p, logistic_settings: { ...p.logistic_settings, warehouseHours: { ...p.logistic_settings.warehouseHours, close: v } } }))} />
                </div>
                <SaveButton onClick={() => updateSettings('logistic_settings', settings.logistic_settings)} loading={loading} />
              </section>

              <hr className="border-gray-100" />

              <section>
                <h3 className="text-lg font-bold text-gray-800 mb-4">Order Expiration Policy</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div>
                    <FormInput label="Cancel unpaid orders after (Hours)" value={settings.logistic_settings.autoCancelUnpaidHours} type="number" onChange={(v) => setSettings(p => ({ ...p, logistic_settings: { ...p.logistic_settings, autoCancelUnpaidHours: v } }))} />
                    <p className="mt-2 text-xs text-gray-400">Affects 'M-Pesa Manual' and 'Airtel' orders that remain in PENDING status.</p>
                  </div>
                  <div>
                    <FormInput label="Fast Food Acceptance Timeout (Minutes)" value={settings.logistic_settings.fastfoodTaskExpiryMinutes} type="number" onChange={(v) => setSettings(p => ({ ...p, logistic_settings: { ...p.logistic_settings, fastfoodTaskExpiryMinutes: v } }))} />
                    <p className="mt-2 text-xs text-orange-500">Time for agent to accept Fast Food orders before auto-expiry &amp; reassignment (e.g. 5 mins).</p>
                  </div>
                  <div>
                    <FormInput label="Product Acceptance Timeout (Minutes)" value={settings.logistic_settings.productTaskExpiryMinutes} type="number" onChange={(v) => setSettings(p => ({ ...p, logistic_settings: { ...p.logistic_settings, productTaskExpiryMinutes: v } }))} />
                    <p className="mt-2 text-xs text-blue-600">Time for agent to accept Product orders before auto-expiry &amp; reassignment (e.g. 30 mins).</p>
                  </div>
                  <div>
                    <FormInput label="Stuck Delivery Threshold (Hours)" value={settings.logistic_settings.stuckDeliveryHours} type="number" onChange={(v) => setSettings(p => ({ ...p, logistic_settings: { ...p.logistic_settings, stuckDeliveryHours: v } }))} />
                    <p className="mt-2 text-xs text-orange-500">Alert admin if a delivery is in-progress for longer than this without completion.</p>
                  </div>
                </div>
                <SaveButton onClick={() => updateSettings('logistic_settings', settings.logistic_settings)} loading={loading} />
              </section>

              <hr className="border-gray-100" />

              <section>
                <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">🤖 Smart Logistics & Automation</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 bg-blue-50/30 p-6 rounded-2xl border border-blue-100/50">
                  <div className="flex items-start gap-4">
                    <div className="pt-1">
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          className="sr-only peer"
                          checked={settings.logistic_settings.autoDispatchOrders}
                          onChange={(e) => setSettings(p => ({ ...p, logistic_settings: { ...p.logistic_settings, autoDispatchOrders: e.target.checked } }))}
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                      </label>
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-gray-800">Auto Dispatch Orders (Smart Mode)</h4>
                      <p className="text-xs text-gray-500 mt-1">Automatically assigns orders to the best available delivery agent based on proximity, rating, and current workload. Handles re-assignment if agent rejects or times out.</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-4">
                    <div className="pt-1">
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          className="sr-only peer"
                          checked={settings.logistic_settings.autoApproveRequests}
                          onChange={(e) => setSettings(p => ({ ...p, logistic_settings: { ...p.logistic_settings, autoApproveRequests: e.target.checked } }))}
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                      </label>
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-gray-800">Auto-Approve Agent Requests</h4>
                      <p className="text-xs text-gray-500 mt-1">If an agent manually requests an available order, the system will approve it immediately without admin intervention.</p>
                    </div>
                  </div>
                </div>
                <div className="mt-4 flex items-center gap-2 bg-blue-50 px-4 py-2 rounded-lg inline-flex">
                  <span className="text-sm">💡</span>
                  <p className="text-[10px] font-bold text-blue-700 uppercase tracking-widest">Tip: Use Smart Mode for faster campus fulfillment.</p>
                </div>
                <SaveButton onClick={() => updateSettings('logistic_settings', settings.logistic_settings)} loading={loading} />
              </section>

              <hr className="border-gray-100" />

              <section>
                <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">💰 Delivery Payout Splits</h3>
                <p className="text-sm text-gray-500 mb-6 font-medium">Define how delivery fees are shared between the Agent, Station, and Platform for each logistics scenario.</p>

                <div className="space-y-6">
                  {/* Scenario 1 */}
                  <div className="bg-slate-50 p-6 rounded-3xl border border-slate-200/50">
                    <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                      <span className="w-5 h-5 bg-blue-600 text-white rounded-full flex items-center justify-center text-[8px]">1</span>
                      Standard Hub Delivery (Customer Paid)
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                      <FormInput label="Agent Share %" value={settings.delivery_fee_agent_share} type="number" onChange={(v) => setSettings(p => ({ ...p, delivery_fee_agent_share: v }))} />
                      <FormInput label="Station Share %" value={settings.delivery_fee_station_share} type="number" onChange={(v) => setSettings(p => ({ ...p, delivery_fee_station_share: v }))} />
                      <div className="bg-white p-3 rounded-xl border border-slate-200 h-[52px] flex flex-col justify-center">
                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-tight">Platform Share (Rem.)</p>
                        <p className="text-sm font-black text-slate-900">{Math.max(0, 100 - Number(settings.delivery_fee_agent_share || 0) - Number(settings.delivery_fee_station_share || 0))}%</p>
                      </div>
                      <div className={`h-[52px] flex items-center justify-center rounded-xl font-black text-[10px] uppercase tracking-widest ${Math.abs(Number(settings.delivery_fee_agent_share || 0) + Number(settings.delivery_fee_station_share || 0) - 100) <= 0.01 ? 'text-blue-600 bg-blue-50/50' : 'text-red-600 bg-red-50'}`}>
                        {Number(settings.delivery_fee_agent_share || 0) + Number(settings.delivery_fee_station_share || 0) > 100 ? '⚠️ OVER 100%' : 'TOTAL: 100%'}
                      </div>
                    </div>
                  </div>

                  {/* Scenario 2 */}
                  <div className="bg-slate-50 p-6 rounded-3xl border border-slate-200/50">
                    <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                      <span className="w-5 h-5 bg-blue-600 text-white rounded-full flex items-center justify-center text-[8px]">2</span>
                      First-Mile to Hub (Seller Paid)
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                      <div className="p-3 bg-white/50 rounded-xl border border-slate-200 h-[52px] flex flex-col justify-center opacity-70">
                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-tight">Agent Share (Global)</p>
                        <p className="text-sm font-black text-slate-900">{String(settings.delivery_fee_agent_share)}%</p>
                      </div>
                      <FormInput label="Platform Share %" value={settings.seller_delivery_handling_fee} type="number" onChange={(v) => setSettings(p => ({ ...p, seller_delivery_handling_fee: v }))} />
                      <div className="bg-white p-3 rounded-xl border border-slate-200 h-[52px] flex flex-col justify-center">
                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-tight">Station Share (Rem.)</p>
                        <p className="text-sm font-black text-slate-900">{Math.max(0, 100 - Number(settings.delivery_fee_agent_share || 0) - Number(settings.seller_delivery_handling_fee || 0))}%</p>
                      </div>
                      <div className={`h-[52px] flex items-center justify-center rounded-xl font-black text-[10px] uppercase tracking-widest ${Number(settings.delivery_fee_agent_share || 0) + Number(settings.seller_delivery_handling_fee || 0) <= 100 ? 'text-blue-600 bg-blue-50/50' : 'text-red-600 bg-red-50'}`}>
                        {Number(settings.delivery_fee_agent_share || 0) + Number(settings.seller_delivery_handling_fee || 0) > 100 ? '⚠️ OVER 100%' : 'TOTAL: 100%'}
                      </div>
                    </div>
                  </div>

                  {/* Scenario 3 */}
                  <div className="bg-slate-50 p-6 rounded-3xl border border-slate-200/50">
                    <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                      <span className="w-5 h-5 bg-blue-600 text-white rounded-full flex items-center justify-center text-[8px]">3</span>
                      Direct Delivery (Seller to Customer)
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                      <FormInput label="Agent Share %" value={settings.direct_delivery_agent_share} type="number" onChange={(v) => setSettings(p => ({ ...p, direct_delivery_agent_share: v }))} />
                      <div className="bg-white p-3 rounded-xl border border-slate-200 h-[52px] flex flex-col justify-center">
                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-tight">Platform Share (Rem.)</p>
                        <p className="text-sm font-black text-slate-900">{Math.max(0, 100 - Number(settings.direct_delivery_agent_share || 0))}%</p>
                      </div>
                      <div className="md:col-span-2 h-[52px] flex items-center justify-center rounded-xl font-black text-[10px] uppercase tracking-widest text-blue-600 bg-blue-50/50">
                        TOTAL: 100%
                      </div>
                    </div>
                  </div>
                </div>

                <button
                  onClick={handleSaveAllSplits}
                  disabled={loading}
                  className="mt-8 w-full md:w-auto px-10 py-4 bg-slate-900 text-white rounded-[2rem] font-black text-[10px] uppercase tracking-widest shadow-2xl hover:bg-slate-800 transition-all flex items-center justify-center gap-3 active:scale-95 disabled:opacity-50"
                >
                  {loading ? (
                    <span className="flex items-center gap-2">
                      <svg className="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                      Syncing Splits...
                    </span>
                  ) : (
                    <>💾 Save All Logistics Splits</>
                  )}
                </button>
              </section>

              <hr className="border-gray-100" />

              <section>
                <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">📍 Route Pricing Manager</h3>
                <p className="text-sm text-gray-500 mb-6 font-medium">Set fixed base fees for internal logistics transfers between Sellers and Hubs.</p>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 bg-orange-50/20 p-6 rounded-3xl border border-orange-100/50">
                  {Object.entries(settings.delivery_route_fees || {})
                    .filter(([key]) => !['seller_to_customer', 'warehouse_to_customer', 'pickup_station_to_customer', 'fastfood_pickup_point', 'last_mile'].includes(key))
                    .map(([key, config]) => (
                      <div key={key} className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm transition-all hover:shadow-md">
                        <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">{config.label || key.replace(/_/g, ' ')}</label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-bold text-xs">KES</span>
                          <input
                            type="number"
                            value={config.fee}
                            onChange={(e) => setSettings(p => ({
                              ...p,
                              delivery_route_fees: {
                                ...p.delivery_route_fees,
                                [key]: { ...config, fee: parseFloat(e.target.value) || 0 }
                              }
                            }))}
                            className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-100 rounded-xl text-sm font-bold text-gray-800 focus:ring-2 focus:ring-orange-500 outline-none transition-all"
                          />
                        </div>
                      </div>
                    ))}
                </div>

                <div className="mt-6 flex items-center gap-3 bg-white p-4 rounded-2xl border border-gray-100">
                  <div className="w-10 h-10 bg-orange-100 text-orange-600 rounded-full flex items-center justify-center text-sm">💡</div>
                  <p className="text-[11px] text-gray-500 leading-relaxed">
                    <strong>Pro Tip:</strong> These fees determine the <span className="text-orange-600 font-bold">Base Payout</span> for delivery agents handling internal legs. Sellers are typically invoiced for "First-Mile" legs using these prices.
                  </p>
                </div>

                <button
                  onClick={() => updateSettings('delivery_route_fees', settings.delivery_route_fees)}
                  disabled={loading}
                  className="mt-6 px-8 py-3 bg-orange-600 text-white rounded-xl font-bold text-xs uppercase tracking-widest hover:bg-orange-700 transition-all flex items-center gap-2 shadow-lg shadow-orange-100 disabled:opacity-50"
                >
                  <FaSave /> Save Route Pricing
                </button>
              </section>

              <hr className="border-gray-100" />

              <section>
                <h4 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">💬 Delivery Notifications</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <h5 className="font-bold text-xs text-blue-600 uppercase mb-3 text-[10px] tracking-widest">Customer Updates</h5>
                    <div className="space-y-4">
                      <TemplateInput label="Seller Confirmed" value={settings.whatsapp_config.templates?.sellerConfirmed} onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, sellerConfirmed: v } } }))} templateKey="sellerConfirmed" channels={settings.whatsapp_config.channels?.sellerConfirmed || { whatsapp: true, sms: true, email: true, in_app: true }} onChannelChange={(ch) => updateTemplateChannels('sellerConfirmed', ch)} />
                      <TemplateInput label="Out for Delivery" value={settings.whatsapp_config.templates?.orderInTransit} onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, orderInTransit: v } } }))} templateKey="orderInTransit" channels={settings.whatsapp_config.channels?.orderInTransit || { whatsapp: true, sms: true, email: true, in_app: true }} onChannelChange={(ch) => updateTemplateChannels('orderInTransit', ch)} />
                      <TemplateInput label="Delivery Update (Generic)" value={settings.whatsapp_config.templates?.deliveryUpdate} onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, deliveryUpdate: v } } }))} templateKey="deliveryUpdate" channels={settings.whatsapp_config.channels?.deliveryUpdate || { whatsapp: true, sms: true, email: true, in_app: true }} onChannelChange={(ch) => updateTemplateChannels('deliveryUpdate', ch)} />
                      <TemplateInput label="Ready for Pickup" value={settings.whatsapp_config.templates?.orderReadyPickup} onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, orderReadyPickup: v } } }))} templateKey="orderReadyPickup" channels={settings.whatsapp_config.channels?.orderReadyPickup || { whatsapp: true, sms: true, email: true, in_app: true }} onChannelChange={(ch) => updateTemplateChannels('orderReadyPickup', ch)} />
                      <TemplateInput label="Delivery Success" value={settings.whatsapp_config.templates?.orderDelivered} onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, orderDelivered: v } } }))} templateKey="orderDelivered" channels={settings.whatsapp_config.channels?.orderDelivered || { whatsapp: true, sms: true, email: true, in_app: true }} onChannelChange={(ch) => updateTemplateChannels('orderDelivered', ch)} />
                      <TemplateInput label="Midnight Thank You & Review Link" value={settings.whatsapp_config.templates?.orderThankYou} onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, orderThankYou: v } } }))} templateKey="orderThankYou" channels={settings.whatsapp_config.channels?.orderThankYou || { whatsapp: true, sms: true, email: true, in_app: true }} onChannelChange={(ch) => updateTemplateChannels('orderThankYou', ch)} />
                      <TemplateInput label="Order Cancelled" value={settings.whatsapp_config.templates?.orderCancelled} onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, orderCancelled: v } } }))} templateKey="orderCancelled" channels={settings.whatsapp_config.channels?.orderCancelled || { whatsapp: true, sms: true, email: true, in_app: true }} onChannelChange={(ch) => updateTemplateChannels('orderCancelled', ch)} />
                      <TemplateInput label="Agent Arrived" value={settings.whatsapp_config.templates?.agentArrived} onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, agentArrived: v } } }))} templateKey="agentArrived" channels={settings.whatsapp_config.channels?.agentArrived || { whatsapp: true, sms: true, email: true, in_app: true }} onChannelChange={(ch) => updateTemplateChannels('agentArrived', ch)} />
                    </div>
                  </div>
                  <div>
                    <h5 className="font-bold text-xs text-orange-600 uppercase mb-3 text-[10px] tracking-widest">Agent & Admin Updates</h5>
                    <div className="space-y-4">
                      <TemplateInput label="Task Assigned" value={settings.whatsapp_config.templates?.agentTaskAssigned} onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, agentTaskAssigned: v } } }))} templateKey="agentTaskAssigned" channels={settings.whatsapp_config.channels?.agentTaskAssigned || { whatsapp: true, sms: true, email: true, in_app: true }} onChannelChange={(ch) => updateTemplateChannels('agentTaskAssigned', ch)} />
                      <TemplateInput label="Task Reassigned" value={settings.whatsapp_config.templates?.agentTaskReassigned} onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, agentTaskReassigned: v } } }))} templateKey="agentTaskReassigned" channels={settings.whatsapp_config.channels?.agentTaskReassigned || { whatsapp: true, sms: true, email: true, in_app: true }} onChannelChange={(ch) => updateTemplateChannels('agentTaskReassigned', ch)} />
                      <TemplateInput label="Task Rejected (to Admin)" value={settings.whatsapp_config.templates?.adminTaskRejected} onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, adminTaskRejected: v } } }))} templateKey="adminTaskRejected" channels={settings.whatsapp_config.channels?.adminTaskRejected || { whatsapp: true, sms: true, email: true, in_app: true }} onChannelChange={(ch) => updateTemplateChannels('adminTaskRejected', ch)} />
                    </div>
                  </div>
                </div>
                <p className="mt-4 text-[10px] text-gray-400 font-medium">Available Placeholders: {"{name}, {orderNumber}, {suffix}, {reviewUrl}, {agentName}, {stationName}, {deliveryType}, {reason}"}</p>
                <SaveButton onClick={() => updateSettings('whatsapp_config', settings.whatsapp_config)} loading={loading} />
              </section>
            </div>
          )}

          {/* SECURITY TAB */}
          {activeTab === 'security' && (
            <div className="space-y-10">
              <section>
                <h3 className="text-lg font-bold text-gray-800 mb-4">Advanced Security</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormInput label="Session Timeout (Min)" value={settings.security.sessionTimeout} type="number" onChange={(v) => setSettings(p => ({ ...p, security: { ...p.security, sessionTimeout: v } }))} />
                  <FormInput label="Password Min Length" value={settings.security.passwordMinLength} type="number" onChange={(v) => setSettings(p => ({ ...p, security: { ...p.security, passwordMinLength: v } }))} />
                  <FormInput label="Lock account after (Failed Attempts)" value={settings.security.loginAttempts} type="number" onChange={(v) => setSettings(p => ({ ...p, security: { ...p.security, loginAttempts: v } }))} />
                </div>
                <SaveButton onClick={() => updateSettings('security', settings.security)} loading={loading} />
              </section>

              <hr className="border-gray-100" />

              <section>
                <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">💬 Security Notifications</h3>
                <div className="max-w-xl">
                  <TemplateInput label="OTP Verification Template" templateKey="phoneVerification" value={settings.whatsapp_config.templates?.phoneVerification} onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, phoneVerification: v } } }))} channels={settings.whatsapp_config.channels?.phoneVerification || { whatsapp: true, sms: true, email: true, in_app: true }} onChannelChange={(ch) => updateTemplateChannels('phoneVerification', ch)} />
                  <p className="mt-2 text-xs text-blue-600">Placeholders: {"{otp}"}</p>
                  <div className="mt-4" />
                  <TemplateInput label="Registration Code Template" templateKey="registrationOtp" value={settings.whatsapp_config.templates?.registrationOtp} onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, registrationOtp: v } } }))} channels={settings.whatsapp_config.channels?.registrationOtp || { whatsapp: true, sms: true, email: true, in_app: false }} onChannelChange={(ch) => updateTemplateChannels('registrationOtp', ch)} />
                  <p className="mt-2 text-xs text-blue-600">Placeholders: {"{otp}, {minutes}"}</p>
                  <div className="mt-4" />
                  <TemplateInput label="Password Reset Code Template" templateKey="passwordReset" value={settings.whatsapp_config.templates?.passwordReset} onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, passwordReset: v } } }))} channels={settings.whatsapp_config.channels?.passwordReset || { whatsapp: false, sms: true, email: true, in_app: false }} onChannelChange={(ch) => updateTemplateChannels('passwordReset', ch)} />
                  <p className="mt-2 text-xs text-blue-600">Placeholders: {"{otp}, {code}, {token}, {minutes}"}</p>

                  <div className="mt-8 pt-8 border-t border-gray-100">
                    <h4 className="text-sm font-black text-gray-400 uppercase tracking-widest mb-4">Identity Verification</h4>
                    <div className="space-y-6">
                      <TemplateInput
                        label="ID Approved Template"
                        templateKey="idVerificationApproved"
                        value={settings.whatsapp_config.templates?.idVerificationApproved}
                        onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, idVerificationApproved: v } } }))}
                        channels={settings.whatsapp_config.channels?.idVerificationApproved || { whatsapp: true, sms: true, email: true, in_app: true }}
                        onChannelChange={(ch) => updateTemplateChannels('idVerificationApproved', ch)}
                      />
                      <TemplateInput
                        label="ID Rejected Template"
                        templateKey="idVerificationRejected"
                        value={settings.whatsapp_config.templates?.idVerificationRejected}
                        onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, idVerificationRejected: v } } }))}
                        channels={settings.whatsapp_config.channels?.idVerificationRejected || { whatsapp: true, sms: true, email: true, in_app: true }}
                        onChannelChange={(ch) => updateTemplateChannels('idVerificationRejected', ch)}
                      />
                    </div>
                    <p className="mt-4 text-[10px] text-gray-400 font-medium">Available Placeholders: {"{name}, {rejectionReason}"}</p>
                  </div>

                  <div className="mt-8 pt-8 border-t border-gray-100">
                    <h4 className="text-sm font-black text-gray-400 uppercase tracking-widest mb-4">Role Applications</h4>
                    <div className="space-y-6">
                      <TemplateInput
                        label="Application Submitted Template"
                        templateKey="roleApplicationSubmitted"
                        value={settings.whatsapp_config.templates?.roleApplicationSubmitted}
                        onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, roleApplicationSubmitted: v } } }))}
                        channels={settings.whatsapp_config.channels?.roleApplicationSubmitted || { whatsapp: true, sms: true, email: true, in_app: true }}
                        onChannelChange={(ch) => updateTemplateChannels('roleApplicationSubmitted', ch)}
                      />
                      <TemplateInput
                        label="Application Approved Template"
                        templateKey="roleApplicationApproved"
                        value={settings.whatsapp_config.templates?.roleApplicationApproved}
                        onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, roleApplicationApproved: v } } }))}
                        channels={settings.whatsapp_config.channels?.roleApplicationApproved || { whatsapp: true, sms: true, email: true, in_app: true }}
                        onChannelChange={(ch) => updateTemplateChannels('roleApplicationApproved', ch)}
                      />
                      <TemplateInput
                        label="Application Rejected Template"
                        templateKey="roleApplicationRejected"
                        value={settings.whatsapp_config.templates?.roleApplicationRejected}
                        onChange={(v) => setSettings(p => ({ ...p, whatsapp_config: { ...p.whatsapp_config, templates: { ...p.whatsapp_config.templates, roleApplicationRejected: v } } }))}
                        channels={settings.whatsapp_config.channels?.roleApplicationRejected || { whatsapp: true, sms: true, email: true, in_app: true }}
                        onChannelChange={(ch) => updateTemplateChannels('roleApplicationRejected', ch)}
                      />
                    </div>
                    <p className="mt-4 text-[10px] text-gray-400 font-medium">Available Placeholders: {"{name}, {role}, {jobTitle}, {jobContext}, {applicationId}, {notesSection}, {nextSteps}, {loginDetailsSection}, {loginIdentifier}, {tempPassword}, {reason}, {adminNotes}, {loginUrl}"}</p>
                  </div>
                </div>
                <SaveButton onClick={() => updateSettings('whatsapp_config', settings.whatsapp_config)} loading={loading} />
              </section>
            </div>
          )}

          {/* ENVIRONMENT TAB */}
          {activeTab === 'environment' && (
            <div className="space-y-10">
              <section>
                <h3 className="text-lg font-bold text-gray-800 mb-4">Server Configuration</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormInput label="Port" value={settings.system_env.server?.port} type="number" onChange={(v) => setSettings(p => ({ ...p, system_env: { ...p.system_env, server: { ...p.system_env.server, port: v } } }))} />
                  <FormInput label="Node Environment" value={settings.system_env.server?.nodeEnv} onChange={(v) => setSettings(p => ({ ...p, system_env: { ...p.system_env, server: { ...p.system_env.server, nodeEnv: v } } }))} />
                  <FormInput label="Base URL (Backend)" value={settings.system_env.server?.baseUrl} className="md:col-span-2" onChange={(v) => setSettings(p => ({ ...p, system_env: { ...p.system_env, server: { ...p.system_env.server, baseUrl: v } } }))} />
                  <FormInput label="API Path" value={settings.system_env.server?.apiUrl} placeholder="/api" onChange={(v) => setSettings(p => ({ ...p, system_env: { ...p.system_env, server: { ...p.system_env.server, apiUrl: v } } }))} />
                </div>
                <SaveButton onClick={() => updateSettings('system_env', settings.system_env)} loading={loading} />
              </section>

              <hr className="border-gray-100" />

              <section>
                <h3 className="text-lg font-bold text-gray-800 mb-4">Frontend & App Links</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormInput label="Frontend URL" value={settings.system_env.app?.frontendUrl} onChange={(v) => setSettings(p => ({ ...p, system_env: { ...p.system_env, app: { ...p.system_env.app, frontendUrl: v } } }))} />
                  <FormInput label="Support Email" value={settings.system_env.app?.supportEmail} onChange={(v) => setSettings(p => ({ ...p, system_env: { ...p.system_env, app: { ...p.system_env.app, supportEmail: v } } }))} />
                </div>
                <SaveButton onClick={() => updateSettings('system_env', settings.system_env)} loading={loading} />
              </section>

              <hr className="border-gray-100" />

              <section>
                <h3 className="text-lg font-bold text-gray-800 mb-4">System Paths & Records</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormInput label="Database Dialect" value={settings.system_env.database?.dialect} onChange={(v) => setSettings(p => ({ ...p, system_env: { ...p.system_env, database: { ...p.system_env.database, dialect: v } } }))} disabled />
                  <FormInput label="Storage Path" value={settings.system_env.database?.storage} onChange={(v) => setSettings(p => ({ ...p, system_env: { ...p.system_env, database: { ...p.system_env.database, storage: v } } }))} />
                </div>
                <p className="mt-3 text-xs text-orange-600 font-medium">⚠️ Changing database paths may require a data migration or manual file move.</p>
                <SaveButton onClick={() => updateSettings('system_env', settings.system_env)} loading={loading} />
              </section>
            </div>
          )}

        </div>
      </div>

      {/* Password Modal for Logo Deletion */}
      {showLogoDeleteDialog && (
        <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-xl animate-in fade-in zoom-in duration-200">
            <h3 className="text-xl font-bold text-gray-900 mb-2">Authorization Required</h3>
            <p className="text-sm text-gray-600 mb-4">Please enter the admin password to remove the site logo.</p>

            <input
              type="password"
              placeholder="Enter Admin Password"
              className="w-full px-4 py-3 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 mb-2"
              value={adminPasswordInput}
              onChange={(e) => {
                setAdminPasswordInput(e.target.value);
                setPasswordError('');
              }}
              onKeyDown={(e) => e.key === 'Enter' && handleConfirmLogoDelete()}
            />

            {passwordError && <p className="text-red-500 text-xs font-semibold mb-2">{passwordError}</p>}

            <div className="flex gap-3 mt-4">
              <button
                onClick={() => {
                  setShowLogoDeleteDialog(false);
                  setAdminPasswordInput('');
                  setPasswordError('');
                }}
                className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-800 font-semibold rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmLogoDelete}
                disabled={isVerifyingPassword}
                className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-xl transition-colors shadow-md disabled:opacity-50"
              >
                {isVerifyingPassword ? 'Verifying...' : 'Remove'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

const FormInput = ({ label, value, onChange, type = "text", className = "", placeholder = "" }) => {
  const [show, setShow] = useState(false);
  const isPassword = type === 'password';

  return (
    <div className={className}>
      <label className="block text-sm font-semibold text-gray-600 mb-1">{label}</label>
      <div className="relative">
        <input
          type={isPassword ? (show ? 'text' : 'password') : type}
          className="w-full border border-gray-200 rounded-xl p-3 focus:ring-2 focus:ring-blue-500 outline-none transition-all placeholder-gray-300 pr-12"
          value={value || ''}
          placeholder={placeholder}
          onChange={(e) => onChange(type === 'number' ? parseFloat(e.target.value) : e.target.value)}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShow(!show)}
            className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-gray-400 hover:text-blue-600 transition-colors"
            title={show ? "Hide" : "Show"}
          >
            {show ? '👁️' : '🕶️'}
          </button>
        )}
      </div>
    </div>
  );
};

const TemplateInput = ({ label, value, onChange, templateKey, channels, onChannelChange }) => {
  const defaults = {
    orderPlaced: `Hello {name}, your order #{orderNumber} has been placed successfully! 🛍️\n\nItems:\n{itemsList}\n\nTotal: KES {total}\nPayment: {paymentMethod}\n\nDelivery Information:\nMethod: {deliveryMethod}\nLocation: {deliveryLocation}`,
    sellerConfirmed: `Hello {name}, good news! 🥗\n\nYour order #{orderNumber} has been confirmed by {sellerName} and is now being prepared.\n\nWe will notify you as soon as it is handed over to our delivery agent.\n\nThank you for choosing Comrades360!`,
    orderInTransit: `Your order #{orderNumber} is on its way! 🚚\n\nHello {name}, your package has been collected by {agentName} ({agentPhone}) and is in transit.\n\nDelivery Information:\nMethod: {deliveryMethod}\nLocation: {deliveryAddress}\n\nPlease stay reachable for a smooth delivery!`,
    orderReadyPickup: `Your order #{orderNumber} is ready for collection! 📦\n\nHello {name}, your items have arrived at the pickup location and are ready for you.\n\nPickup Details:\nStation: {stationName}\nLocation: {stationLocation}\nContact: {stationPhone}\n\nSee you soon at Comrades360!`,
    orderDelivered: `Order Delivered Successfully! ✅\n\nHello {name}, your order #{orderNumber} has been delivered. Enjoy your purchase!\n\nThank you for choosing Comrades360!`,
    orderThankYou: `Hello {name}, thank you for shopping with Comrades360! 🌟\n\nYour order #{orderNumber} has been delivered.{suffix}\n\n⭐ Rate & review your items:\n{reviewUrl}\n\nWe value your support and look forward to serving you again soon!`,
    deliveryUpdate: 'Hello, your order #{orderNumber} status has been updated to: {status}. {message}',
    orderCancelled: `Order Notification: Cancellation ❌\n\nHello {name}, we regret to inform you that order #{orderNumber} has been cancelled.\n\nCancellation Details:\nReason: {reason}\n\nWe apologize for the inconvenience and hope to serve you again soon.`,
    agentArrived: 'Your delivery agent {agentName} has arrived at your location! 📍 Please meet them to collect order #{orderNumber}.\nAgent Phone: {phone}',
    agentTaskAssigned: 'You have been assigned a new delivery task for order #{orderNumber}. Type: {deliveryType}',
    agentTaskReassigned: 'A delivery task for order #{orderNumber} has been reassigned to you.',
    adminTaskRejected: 'Delivery agent {agentName} rejected task for order #{orderNumber}. Reason: {reason}',
    phoneVerification: 'Your Comrades360 verification OTP is {otp}. It expires in 10 minutes.',
    registrationOtp: 'Your Comrades360 registration code is: {otp}. It expires in {minutes} minutes.',
    passwordReset: 'Your Comrades360 password reset code is {otp}. It expires in {minutes} minutes.',
    withdrawalStatus: 'Your withdrawal of KES {amount} has been processed successfully! 💰',
    WELCOME_MARKETER_CREATED: 'Hello {name}, your account has been created by {marketerName}. Your temporary password is: {tempPassword}. Please login at {loginUrl} and change your password immediately.',
    idVerificationApproved: `Hello {name},\n\nGreat news! Your identity has been verified and your Comrades360 account is now fully activated.\n\nYou can now access all features including applying for seller, delivery, or service provider roles.\n\nWelcome to the verified community!\n\n— Comrades360 Team`,
    idVerificationRejected: `Hello {name},\n\nWe regret to inform you that your identity verification was not successful.\n\nReason: {rejectionReason}\n\nPlease log in and re-upload a clear, valid National ID document to try again.\n\nIf you believe this is an error, contact our support team.\n\n— Comrades360 Team`,
    roleApplicationSubmitted: `Hello {name},\n\nThank you for applying for the {role} role{jobContext} on Comrades360! 📋\n\nWe have received your application (Ref: #{applicationId}) and our team is reviewing your details.\n\nYou will be notified via Email, SMS, and WhatsApp once a decision has been made.\n\n— Comrades360 Team`,
    roleApplicationApproved: `Hello {name},\n\nCongratulations! 🎉 Your application for the {role} role{jobContext} (Ref: #{applicationId}) has been APPROVED!\n\n{notesSection}{nextSteps}\n\nWelcome to the Comrades360 team!\n\n— Comrades360 Team`,
    roleApplicationRejected: `Hello {name},\n\nThank you for applying for the {role} role{jobContext} on Comrades360 (Ref: #{applicationId}).\n\nAfter careful review, we regret to inform you that your application was not approved at this time.\n\n{notesSection}If you have any questions or would like to apply again in the future, please contact our support team.\n\n— Comrades360 Team`,
    voucherPurchasePending: `✅ *Voucher Purchase Received*\n\nHi {name},\n\nYour payment for voucher *{voucherCode}* (KES {amount}) for "{packageName}" has been received and is pending admin verification.\n\n{proofStatus}\n\nYour voucher will be activated within 24 hours once payment is confirmed. You'll receive a notification.\n\n_Comrades360_`,
    voucherPurchaseReady: `🎉 *Your Comrades360 Voucher is Ready!*\n\nHi {name},\n\nYour voucher is active and ready to use!\n\n💰 Value: *KES {value}*\n💳 Balance: *KES {balance}*\n📅 Expires: *{expiresAt}*\n🎯 Valid for: *{scope}*\n\n🛍️ *Ready to Shop?*\n👉 Tap here to redeem:\n{redeemUrl}\n\nOr manually enter code: *{voucherCode}*\n\n📌 _Save this message for future use_`,
    voucherGiftReceived: `🎁 *You received a Gift Voucher!*\n\nHi {recipientName},\n{buyerName} sent you a Comrades360 voucher worth *KES {value}*!\n\n💰 Balance: *KES {balance}*\n📅 Expires: *{expiresAt}*\n{giftMessage}\n🛍️ *Ready to Shop?*\n👉 Tap here to redeem:\n{redeemUrl}\n\nOr manually enter code: *{voucherCode}*\n\n📌 _Save this message for future use_`,
    voucherGiftBuyerActivated: `✅ *Gift Voucher Activated!*\n\nHi {buyerName},\n\nYour gift voucher *{voucherCode}* (KES {value}) for {recipientName} has been activated and sent to them!\n\n📅 Valid Until: {expiresAt}\n\n_Comrades360_`,
    voucherPaymentRejected: `❌ *Voucher Payment Rejected*\n\nHi {name},\n\nUnfortunately, we could not verify your payment for voucher *{voucherCode}*.\n\nReason: {reason}\n\nPlease contact support if you believe this is an error or try purchasing again at comrades360.co.ke\n\n_Comrades360_`,
    voucherAdminPendingAlert: `🔔 *New Manual Payment Voucher*\n\nVoucher: {voucherCode}\nBuyer: {buyerName} ({buyerPhone})\nPackage: {packageName}\nAmount: KES {amount}\n{proofStatus}\n\nPlease verify in Admin → Voucher Management → Pending Verification.`,
    voucherBalanceAdjusted: `💳 *Voucher Balance Updated*\n\nHi {name},\n\nThe balance on your voucher *{voucherCode}* has been updated by an administrator.\n\nPrevious Balance: KES {previousBalance}\nNew Balance: *KES {newBalance}*\nReason: {reason}\n\n📅 Expires: {expiresAt}\n👉 Redeem here: {redeemUrl}\n\n_Comrades360_`,
    voucherExpiryExtended: `📅 *Voucher Expiry Extended*\n\nHi {name},\n\nGood news! The expiry date for your voucher *{voucherCode}* has been updated.\n\nPrevious Expiry: {previousExpiry}\nNew Expiry: *{expiresAt}*\n💳 Available Balance: *KES {balance}*\n👉 Redeem here: {redeemUrl}\n\n_Comrades360_`,
    voucherRevoked: `🚫 *Voucher Revoked*\n\nHi {name},\n\nYour voucher *{voucherCode}* has been revoked by an administrator and can no longer be used.\n\nReason: {reason}\n\nIf you believe this is an error, please contact Comrades360 support.\n\n_Comrades360_`,
    voucherRestored: `✅ *Voucher Restored*\n\nHi {name},\n\nGood news! Your voucher *{voucherCode}* has been restored and its status is now *{status}*.\n\n💳 Balance: *KES {balance}*\n📅 Expires: *{expiresAt}*\nReason: {reason}\n👉 Redeem here: {redeemUrl}\n\n_Comrades360_`
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-1">
        <label className="block text-xs font-bold text-gray-500 uppercase tracking-tighter">{label}</label>
        <button
          onClick={() => onChange(defaults[templateKey] || '')}
          className="text-[10px] font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1 bg-white border border-blue-50 px-2 py-0.5 rounded-full shadow-sm hover:shadow-md transition-all"
        >
          🔄 Restore Default
        </button>
      </div>
      <textarea
        className="w-full border border-gray-100 bg-gray-50 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all h-20"
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Type message template..."
      />

      <div className="flex flex-wrap gap-2 mt-1">
        {['{name}', '{orderNumber}', '{total}', '{itemsList}', '{paymentMethod}', '{deliveryMethod}', '{deliveryLocation}', '{deliveryAddress}', '{sellerName}', '{agentName}', '{agentPhone}', '{stationName}', '{stationLocation}', '{stationPhone}', '{otp}', '{amount}', '{reason}', '{marketerName}', '{tempPassword}', '{loginUrl}'].map(tag => (
          <span key={tag} className="text-[10px] bg-white border border-gray-200 px-1.5 py-0.5 rounded text-gray-400 cursor-pointer hover:text-blue-600 hover:border-blue-200" onClick={() => onChange((value || '') + ' ' + tag)}>{tag}</span>
        ))}
      </div>
      {channels && onChannelChange && (
        <div className="flex flex-wrap gap-4 mt-3 mb-1 border-t border-gray-100 pt-3">
          <span className="text-[10px] font-bold text-blue-600 uppercase tracking-tighter w-full block">Send via:</span>
          {['whatsapp', 'sms', 'email', 'in_app'].map(ch => (
            <label key={ch} className="flex items-center gap-1.5 text-[11px] font-semibold text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                checked={channels[ch] !== false}
                onChange={(e) => onChannelChange({ ...channels, [ch]: e.target.checked })}
                className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 h-3 w-3"
              />
              {ch.replace('_', '-').toUpperCase()}
            </label>
          ))}
        </div>
      )}
    </div>
  );
};

const SaveButton = ({ onClick, loading, variant = "blue" }) => (
  <button
    className={`mt-6 px-6 py-3 rounded-xl font-bold text-white transition-all shadow-md active:transform active:scale-95 disabled:opacity-50 ${variant === 'red' ? 'bg-red-600 hover:bg-red-700 shadow-red-100' : 'bg-blue-600 hover:bg-blue-700 shadow-blue-100'
      }`}
    disabled={loading}
    onClick={onClick}
  >
    {loading ? (
      <span className="flex items-center gap-2">
        <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
        Saving Changes...
      </span>
    ) : (
      'Apply Changes'
    )}
  </button>
);