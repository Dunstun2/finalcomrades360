import React, { useState, useEffect } from 'react';
import { FaPhone, FaTimes, FaCheckCircle, FaExclamationTriangle, FaSms, FaWhatsapp, FaEnvelope } from 'react-icons/fa';
import api from '@/shared/services/api';
import { validateKenyanPhone } from '@/utils/validation';

export const usePhoneVerification = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [verifyData, setVerifyData] = useState({ phone: '', email: '' });
  const [verificationPromise, setVerificationPromise] = useState(null);

  // phone: applicant phone string, email: applicant email string (optional)
  const verifyPhones = async (phone, email = '') => {
    return new Promise(async (resolve) => {
      if (!phone || !validateKenyanPhone(phone)) {
        resolve(true);
        return;
      }

      // Check if already verified
      try {
        const res = await api.get(`/verification/check-phone?phone=${encodeURIComponent(phone)}`);
        if (res.data.isVerified) {
          resolve(true);
          return;
        }
      } catch (err) {
        console.error('Phone verification check failed:', err);
        // Fail-safe: proceed to verify
      }

      setVerifyData({ phone, email });
      setIsOpen(true);
      setVerificationPromise({ resolve });
    });
  };

  const handleVerificationComplete = (success) => {
    setIsOpen(false);
    if (verificationPromise) {
      verificationPromise.resolve(success);
      setVerificationPromise(null);
    }
  };

  // Keep legacy phonesToVerify shape for the modal prop
  return {
    verifyPhones,
    isOpen,
    phonesToVerify: verifyData,
    handleVerificationComplete
  };
};

const CHANNELS = [
  { id: 'sms', label: 'SMS', icon: FaSms, color: 'blue', desc: 'Text message to your phone' },
  { id: 'whatsapp', label: 'WhatsApp', icon: FaWhatsapp, color: 'green', desc: 'WhatsApp message' },
  { id: 'email', label: 'Email', icon: FaEnvelope, color: 'purple', desc: 'Code sent to your email' },
];

export const GlobalPhoneVerifierModal = ({ isOpen, phonesToVerify, onComplete }) => {
  // phonesToVerify is now { phone, email }
  const { phone, email } = phonesToVerify || {};

  const [step, setStep] = useState('choose'); // 'choose' | 'verify'
  const [channel, setChannel] = useState('');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setStep('choose');
      setChannel('');
      setOtp('');
      setError('');
    }
  }, [isOpen]);

  const availableChannels = CHANNELS.filter(c => {
    if (c.id === 'email') return Boolean(email && email.trim());
    return true; // sms and whatsapp always available if phone exists
  });

  const sendOtp = async (selectedChannel) => {
    setLoading(true);
    setError('');
    try {
      const payload = { method: selectedChannel };
      if (selectedChannel === 'email') {
        payload.email = email;
        payload.phone = phone;
      } else {
        payload.phone = phone;
      }
      await api.post('/verification/request-guest-otp', payload);
      setChannel(selectedChannel);
      setStep('verify');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async (e) => {
    e.preventDefault();
    if (!otp.trim()) { setError('Please enter the code'); return; }

    setLoading(true);
    setError('');
    try {
      const payload = { otp };
      if (channel === 'email') {
        payload.email = email;
        payload.phone = phone;
      } else {
        payload.phone = phone;
      }
      await api.post('/verification/verify-guest-otp', payload);
      onComplete(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid or expired code. Try again.');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen || !phone) return null;

  const selectedChannelInfo = CHANNELS.find(c => c.id === channel);
  const deliveredTo = channel === 'email' ? email : phone;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">

        {/* Header */}
        <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/70">
          <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
            <FaPhone className="text-indigo-600" />
            Verify Your Identity
          </h2>
          <button
            onClick={() => onComplete(false)}
            className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
          >
            <FaTimes />
          </button>
        </div>

        <div className="p-6">
          {/* Error */}
          {error && (
            <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-4">
              <FaExclamationTriangle className="shrink-0" />
              {error}
            </div>
          )}

          {/* Step 1 — Choose channel */}
          {step === 'choose' && (
            <div className="space-y-4">
              <p className="text-gray-600 text-sm">
                We need to verify <strong className="text-indigo-600">{phone}</strong> before submitting your application.
                How would you like to receive your verification code?
              </p>

              <div className="space-y-3 mt-4">
                {availableChannels.map(({ id, label, icon: Icon, color, desc }) => (
                  <button
                    key={id}
                    onClick={() => sendOtp(id)}
                    disabled={loading}
                    className={`w-full flex items-center gap-4 p-4 border-2 rounded-xl transition-all hover:border-${color}-400 hover:bg-${color}-50 disabled:opacity-50 text-left`}
                  >
                    <div className={`w-10 h-10 rounded-full bg-${color}-100 flex items-center justify-center shrink-0`}>
                      <Icon className={`text-${color}-600 text-lg`} />
                    </div>
                    <div>
                      <div className="font-semibold text-gray-800">{loading ? 'Sending...' : label}</div>
                      <div className="text-xs text-gray-500">{id === 'email' ? email : desc}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Step 2 — Enter code */}
          {step === 'verify' && selectedChannelInfo && (
            <div className="space-y-4">
              <p className="text-gray-600 text-sm">
                A 6-digit code was sent via <strong>{selectedChannelInfo.label}</strong> to{' '}
                <strong className="text-indigo-600">{deliveredTo}</strong>. Enter it below.
              </p>

              <form onSubmit={verifyOtp} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-gray-700">Enter Code</label>
                  <input
                    type="text"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="6-digit code"
                    className="w-full px-4 py-3 border-2 border-indigo-100 rounded-xl focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/20 text-center tracking-widest text-xl font-bold transition-all outline-none"
                    autoFocus
                  />
                </div>

                <div className="flex gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => { setStep('choose'); setOtp(''); setError(''); }}
                    disabled={loading}
                    className="flex-1 px-4 py-3 border-2 border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 font-medium transition-colors disabled:opacity-50 text-sm"
                  >
                    Change Method
                  </button>
                  <button
                    type="button"
                    onClick={() => sendOtp(channel)}
                    disabled={loading}
                    className="flex-1 px-4 py-3 border-2 border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 font-medium transition-colors disabled:opacity-50 text-sm"
                  >
                    {loading ? 'Sending...' : 'Resend Code'}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={loading || otp.length !== 6}
                  className="w-full px-4 py-3 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 font-medium transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {loading ? 'Verifying...' : <><FaCheckCircle /> Verify</>}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
