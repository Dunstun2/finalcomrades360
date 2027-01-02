const { getIO } = require('../realtime/socket');

/**
 * Mirror an OTP to a specific socket room (based on contact) for automatic prefilling.
 * Enables cross-device prefilling if multiple devices are listening for the same contact.
 * 
 * @param {string} contact - The email or phone number receiving the OTP.
 * @param {string} otp - The 6-digit OTP code.
 * @param {string} [type='registration'] - The type of OTP (for frontend context).
 * @param {string} [socketId] - Optional specific socketId to also target directly.
 */
const mirrorOtp = (contact, otp, type = 'registration', socketId = null) => {
  // CRITICAL SECURITY FIX: 
  // We NEVER send the actual OTP back to the frontend over WebSockets.
  // If we do, a malicious user can request an OTP for someone else's email/phone 
  // and the backend will hand them the OTP instantly via the socket, bypassing verification.
  // 
  // Auto-filling is now STRICTLY handled by the WebOTP API on the frontend 
  // (which intercepts actual SMS messages securely via the OS).
  console.log(`[OTP-Mirror] Blocked insecure socket mirror attempt for type: ${type}`);
  return;
};

const ALLOWED_WEBOTP_HOSTS = new Set([
  'comrades360.co.ke',
  'www.comrades360.co.ke',
  'comrades360.shop',
  'www.comrades360.shop'
]);

/**
 * Resolve the active domain for Android WebOTP (@domain #otp) from the incoming request
 * so SMS autofill works independently on both comrades360.co.ke and comrades360.shop.
 */
const getWebOtpDomain = (req = null) => {
  const candidates = [
    req?.get?.('origin'),
    req?.get?.('referer'),
    req?.get?.('x-forwarded-host'),
    req?.get?.('host'),
    process.env.FRONTEND_URL
  ].filter(Boolean);

  for (const raw of candidates) {
    try {
      const urlStr = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
      const host = new URL(urlStr).hostname.toLowerCase().replace(/^www\./, '');
      if (ALLOWED_WEBOTP_HOSTS.has(host)) {
        return host;
      }
    } catch {
      // Ignore invalid header format
    }
  }

  try {
    const envHost = new URL(process.env.FRONTEND_URL || 'https://comrades360.co.ke').hostname.toLowerCase();
    return envHost.replace(/^www\./, '') || 'comrades360.co.ke';
  } catch {
    return 'comrades360.co.ke';
  }
};

module.exports = {
  mirrorOtp,
  mirrorOtpToSocket: mirrorOtp, // Maintain backward compatibility for a transition period if needed
  getWebOtpDomain
};
