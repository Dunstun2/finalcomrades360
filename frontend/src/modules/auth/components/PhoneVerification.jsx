import React, { useState, useEffect } from 'react';
import api from '@/shared/services/api';
import { getSocket } from '@/shared/services/socket';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'react-toastify';
import useWebOTP from '@/hooks/useWebOTP';

const PHONE_VERIFY_DRAFT_KEY = 'comrades360_phone_verify_draft_v1';
const PHONE_VERIFY_TTL_MS = 15 * 60 * 1000;

const readPhoneVerifyDraft = (mode) => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${PHONE_VERIFY_DRAFT_KEY}_${mode}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || (parsed.savedAt && Date.now() - parsed.savedAt > PHONE_VERIFY_TTL_MS)) {
      localStorage.removeItem(`${PHONE_VERIFY_DRAFT_KEY}_${mode}`);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
};

const isPlaceholderUserEmail = (email) => {
  const lower = String(email || '').trim().toLowerCase();
  return !lower || lower.startsWith('noemail_') || lower.includes('@placeholder.local') || lower.includes('@comrades360.placeholder');
};

const PhoneVerification = ({ currentPhone, onVerified, mode = 'authenticated' }) => {
  const { user } = useAuth();
  const initialDraft = readPhoneVerifyDraft(mode);
  const defaultRealEmail = !isPlaceholderUserEmail(user?.email) ? user.email : '';
  const [phoneNumber, setPhoneNumber] = useState(initialDraft?.phoneNumber || currentPhone || '');
  const [emailAddress, setEmailAddress] = useState(initialDraft?.emailAddress || defaultRealEmail);
  const [verificationCode, setVerificationCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(initialDraft?.step === 2 ? 2 : 1); // 1: Input Phone, 2: Input OTP
  const [method, setMethod] = useState(initialDraft?.method || 'whatsapp'); // 'sms' | 'whatsapp' | 'email'
  const [showDndHint, setShowDndHint] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(`${PHONE_VERIFY_DRAFT_KEY}_${mode}`, JSON.stringify({
        savedAt: Date.now(),
        step,
        phoneNumber,
        emailAddress,
        method
      }));
    } catch (_) { }
  }, [step, phoneNumber, emailAddress, method, mode]);
  
  // ── Web OTP API — auto-capture SMS code on mobile ─────────────────────────
  useWebOTP({
    enabled: step === 2 && method === 'sms',
    onCapture: (capturedCode) => {
      setVerificationCode(capturedCode);
      handleVerifyDirect(capturedCode);
    }
  });

  // ── Multi-channel OTP monitoring (SMS, WhatsApp, Email) ──────────────────
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const handleOtpReceived = (data) => {
      console.log('[OTP-Monitor] Received code via socket:', data);
      if (data.otp && (data.type === 'phoneVerification' || data.type === 'phoneChange')) {
        setVerificationCode(data.otp.toString());
        // Automatically trigger verification
        handleVerifyDirect(data.otp.toString());
      }
    };

    socket.on('otp:received', handleOtpReceived);
    return () => socket.off('otp:received', handleOtpReceived);
  }, [step]);

  const handleVerifyDirect = async (code) => {
    if (!code || code.length < 6) return;
    setLoading(true);
    try {
      let formattedPhone = phoneNumber.trim();
      if (!formattedPhone.startsWith('+')) {
         formattedPhone = `+254${formattedPhone.replace(/^0/, '')}`;
      }
      const endpoint = mode === 'guest' ? '/verification/verify-guest-otp' : '/users/me/phone-otp/confirm';
      const response = await api.post(endpoint, { 
        otp: code,
        phone: formattedPhone
      });
      if (response.data) {
        try { localStorage.removeItem(`${PHONE_VERIFY_DRAFT_KEY}_${mode}`); } catch (_) { }
        toast.success("Phone verified successfully!");
        if (onVerified) onVerified(phoneNumber);
      }
    } catch (error) {
      console.error("Error verifying OTP:", error);
      const msg = error.response?.data?.message || "Invalid or expired verification code";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (e, overrideMethod = null, forceResend = false) => {
    if (e && e.preventDefault) e.preventDefault();
    setErrorMsg('');
    if (!phoneNumber) {
      setErrorMsg("Please enter a phone number");
      return toast.error("Please enter a phone number");
    }

    const activeMethod = overrideMethod || method;
    if (activeMethod === 'email') {
      const cleanEmail = String(emailAddress || defaultRealEmail || '').trim();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setErrorMsg("Please enter a valid email address to receive the OTP via email");
        return toast.error("Please enter a valid email address");
      }
    }
    if (overrideMethod) {
      setMethod(overrideMethod);
    }

    setLoading(true);
    try {
      // Normalize number
      let formattedPhone = phoneNumber.trim();
      if (!formattedPhone.startsWith('+')) {
         formattedPhone = `+254${formattedPhone.replace(/^0/, '')}`;
      }

      console.log(`Attempting to send OTP via ${activeMethod} to:`, activeMethod === 'email' ? emailAddress : formattedPhone);
      
      const socket = getSocket();
      // Join specialized room for this contact to support cross-device prefilling
      const { joinOtpRoom } = await import('@/shared/services/socket');
      joinOtpRoom(formattedPhone);

      const cleanEmail = String(emailAddress || defaultRealEmail || '').trim();
      const endpoint = mode === 'guest' ? '/verification/request-guest-otp' : '/users/me/phone-otp/request';
      const payload = mode === 'guest' 
        ? { phone: formattedPhone, email: cleanEmail || undefined, method: activeMethod, socketId: socket?.connected ? socket.id : null, forceResend }
        : { newPhone: formattedPhone, email: cleanEmail || undefined, method: activeMethod, socketId: socket?.connected ? socket.id : null, forceResend };

      const response = await api.post(endpoint, payload);

      if (response.data) {
        setStep(2);
        const targetLabel = activeMethod === 'email' ? `Email (${cleanEmail})` : (activeMethod === 'whatsapp' ? 'WhatsApp' : 'SMS');
        toast.info(response.data.message || `Verification code sent via ${targetLabel}!`);
        // Show DND hint after a delay if they stay on this screen
        setTimeout(() => setShowDndHint(true), 15000);
      }
    } catch (error) {
      console.error("Error sending OTP:", error);
      const msg = error.response?.data?.message || "Failed to send verification code.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    if (!verificationCode) {
      setErrorMsg("Please enter the verification code");
      return toast.error("Please enter the verification code");
    }

    setLoading(true);
    try {
      // Normalize number just like in the request step
      let formattedPhone = phoneNumber.trim();
      if (!formattedPhone.startsWith('+')) {
         formattedPhone = `+254${formattedPhone.replace(/^0/, '')}`;
      }

      const endpoint = mode === 'guest' ? '/verification/verify-guest-otp' : '/users/me/phone-otp/confirm';
      const response = await api.post(endpoint, { 
        otp: verificationCode,
        phone: formattedPhone
      });

      if (response.data) {
        try { localStorage.removeItem(`${PHONE_VERIFY_DRAFT_KEY}_${mode}`); } catch (_) { }
        toast.success("Phone verified successfully!");
        if (onVerified) onVerified(phoneNumber);
      }
    } catch (error) {
      console.error("Error verifying OTP:", error);
      const msg = error.response?.data?.message || "Invalid or expired verification code";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const resetFlow = () => {
      setStep(1);
      setVerificationCode('');
      setShowDndHint(false);
      setErrorMsg('');
      try { localStorage.removeItem(`${PHONE_VERIFY_DRAFT_KEY}_${mode}`); } catch (_) { }
  };

  const handleKeyDown = (e, callback) => {
    if (e.key === 'Enter') {
      callback();
    }
  };

  return (
    <div className="max-w-md mx-auto p-6 bg-white rounded-xl shadow-md border border-gray-100 mt-4">
      <h2 className="text-xl font-bold text-gray-800 mb-4 flex items-center gap-2">
        <span className="p-2 bg-blue-50 rounded-lg text-blue-600">📱</span>
        Phone Verification
      </h2>
      
      {step === 1 ? (
        <div className="space-y-4">
          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">Phone Number</label>
            <input
              type="tel"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              onKeyDown={(e) => handleKeyDown(e, handleSendOtp)}
              placeholder="+254712345678"
              className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 transition-all outline-none"
            />
          </div>

          <div className="flex gap-1.5 p-1 bg-gray-100 rounded-lg">
            <button
               type="button"
               onClick={() => setMethod('sms')}
               className={`flex-1 py-2 px-2 rounded-md text-[10px] font-bold uppercase transition-all ${
                 method === 'sms' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:bg-gray-200'
               }`}
            >
               SMS
            </button>
            <button
               type="button"
               onClick={() => setMethod('whatsapp')}
               className={`flex-1 py-2 px-2 rounded-md text-[10px] font-bold uppercase transition-all ${
                 method === 'whatsapp' ? 'bg-white text-green-600 shadow-sm' : 'text-gray-500 hover:bg-gray-200'
               }`}
            >
               WhatsApp
            </button>
            <button
               type="button"
               onClick={() => setMethod('email')}
               className={`flex-1 py-2 px-2 rounded-md text-[10px] font-bold uppercase transition-all ${
                 method === 'email' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-500 hover:bg-gray-200'
               }`}
            >
               Email
            </button>
          </div>

          {method === 'email' && (
            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">Email Address (Receives Code)</label>
              <input
                type="email"
                value={emailAddress}
                onChange={(e) => setEmailAddress(e.target.value)}
                onKeyDown={(e) => handleKeyDown(e, handleSendOtp)}
                placeholder="you@example.com"
                className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 transition-all outline-none"
              />
            </div>
          )}

          <button
            type="button"
            onClick={handleSendOtp}
            disabled={loading}
            className={`w-full py-3 px-4 rounded-xl text-white font-bold uppercase tracking-widest text-[11px] transition-all ${
              loading
                ? 'bg-blue-300 cursor-not-allowed'
                : method === 'whatsapp'
                  ? 'bg-green-600 hover:bg-green-700'
                  : method === 'email'
                    ? 'bg-indigo-600 hover:bg-indigo-700'
                    : 'bg-blue-600 hover:bg-blue-700'
            } shadow-lg shadow-gray-100`}
          >
            {loading ? 'Sending...' : `Send Code via ${method === 'whatsapp' ? 'WhatsApp' : method === 'email' ? 'Email' : 'SMS'}`}
          </button>
        </div>
      ) : (
        <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2">
          <div className="text-center mb-2">
             <p className="text-[11px] text-gray-500 italic">
                {method === 'email'
                  ? <>Sent to <strong>{emailAddress}</strong> for <strong>{phoneNumber}</strong></>
                  : <>Sent to <strong>{phoneNumber}</strong> via <strong>{method.toUpperCase()}</strong></>
                }
             </p>
          </div>
          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1 text-center">Enter 6-Digit Code</label>
            <input
              type="text"
              value={verificationCode}
              onChange={(e) => setVerificationCode(e.target.value)}
              onKeyDown={(e) => handleKeyDown(e, handleVerifyOtp)}
              placeholder="123456"
              autoComplete="one-time-code"
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 transition-all outline-none text-center text-2xl font-black tracking-[0.5em]"
              maxLength="6"
            />
          </div>
          <button
            type="button"
            onClick={handleVerifyOtp}
            disabled={loading}
            className={`w-full py-3 px-4 rounded-xl text-white font-bold uppercase tracking-widest text-[11px] transition-all ${
              loading ? 'bg-green-300 cursor-not-allowed' : 'bg-green-600 hover:bg-green-700 shadow-lg shadow-green-100'
            }`}
          >
            {loading ? 'Verifying...' : 'Verify & Continue'}
          </button>
          
          <button
            type="button"
            onClick={resetFlow}
            className="w-full text-[10px] font-black uppercase tracking-widest text-gray-400 hover:text-blue-600 transition-colors"
          >
            Resend or Change Method
          </button>

          {showDndHint && (
            <div className="mt-4 p-3 bg-amber-50 rounded-lg border border-amber-100 animate-in fade-in zoom-in-95">
              <p className="text-[10px] text-amber-800 leading-tight">
                <strong>Still haven&apos;t received it?</strong> 
                {method === 'sms' ? (
                  <>
                    <br/> Dial <strong>*456*9*5#</strong> (Safaricom) or <strong>*100#</strong> (Airtel) to unblock messages.
                    <br/> Or switch to <strong>WhatsApp</strong> or <strong>Email</strong> instead.
                  </>
                ) : method === 'email' ? (
                  <>
                    <br/> Check your Spam / Junk folder for the code sent to <strong>{emailAddress}</strong>, or try SMS/WhatsApp.
                  </>
                ) : (
                  <>
                    <br/> Ensure you have an active internet connection and that <strong>{phoneNumber}</strong> is active on WhatsApp, or switch to <strong>Email</strong>.
                  </>
                )}
              </p>
            </div>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-[13px] leading-tight text-red-700 animate-in fade-in zoom-in font-medium flex items-start gap-2">
           <svg className="w-4 h-4 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
           <span>{errorMsg}</span>
        </div>
      )}
    </div>
  );
};

export default PhoneVerification;
