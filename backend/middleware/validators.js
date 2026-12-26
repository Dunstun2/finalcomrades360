const isValidEmail = (email = '') => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

const validateKenyanPhone = (phone) => {
  if (!phone) return false;
  // Remove spaces, dashes, or parentheses if present
  const cleaned = String(phone).replace(/[\s\-\(\)]/g, '');

  // Strict regex: +254 OR 0, followed by 1 or 7, then EXACTLY 8 digits
  const kenyanPhoneRegex = /^((\+254)[17]\d{8}|0[17]\d{8})$/;

  return kenyanPhoneRegex.test(cleaned);
};

const normalizeKenyanPhone = (p = '') => {
  if (!p) return null;
  const s = String(p).replace(/[\s\-\(\)]/g, '');

  // 1. If it matches +254 format already (Exactly 13 chars)
  if (/^\+254[17]\d{8}$/.test(s)) return s;

  // 2. If it's a local format (01... or 07...) (Exactly 10 digits)
  if (/^0[17]\d{8}$/.test(s)) return '+254' + s.slice(1);

  // 3. Fallback: If it's 254... (12 digits) but missing +
  if (/^254[17]\d{8}$/.test(s)) return '+' + s;

  // 4. 9 digits starting with 1 or 7 (e.g. 705453550, 107289949)
  if (/^[17]\d{8}$/.test(s)) return '+254' + s;

  // If it doesn't match any, return null (invalid)
  return null;
};

/**
 * Generate all possible phone number variants for database queries.
 * Matches local (07/01), international (+254/254), and 9-digit subscriber formats.
 */
const getKenyanPhoneVariants = (input = '') => {
  if (!input) return [];
  const raw = String(input).trim();
  const cleaned = raw.replace(/[\s\-\(\)\.]/g, '');
  const variants = new Set([raw, cleaned]);

  const digits = cleaned.replace(/\D/g, '');
  const match9 = digits.match(/([17]\d{8})$/);
  if (match9) {
    const core9 = match9[1];
    variants.add(core9);            // 705453550
    variants.add(`0${core9}`);       // 0705453550
    variants.add(`+254${core9}`);    // +254705453550
    variants.add(`254${core9}`);     // 254705453550
  }

  if (cleaned.startsWith('+')) {
    variants.add(cleaned.slice(1));
  } else if (/^\d{10,15}$/.test(cleaned)) {
    variants.add(`+${cleaned}`);
  }

  return Array.from(variants).filter(Boolean);
};

module.exports = { isValidEmail, normalizeKenyanPhone, validateKenyanPhone, getKenyanPhoneVariants };
