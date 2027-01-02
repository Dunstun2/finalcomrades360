const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const { User, Referral, Order, LoginHistory, Warehouse, PickupStation, Otp, FastFoodWorker } = require('../../../database/models.registry');
const { generateUniqueReferralCode } = require('../../../utils/referralUtils');
const { Op } = require('sequelize');
const crypto = require('crypto');
const { OAuth2Client } = require('google-auth-library');
const googleClient = new OAuth2Client(); // Audience verified in method

const { isValidEmail, normalizeKenyanPhone, getKenyanPhoneVariants } = require('../../../middleware/validators');
const { sendEmail } = require('../../../utils/mailer');
const { sanitizeUserPayload } = require('../../../utils/userUtils');

const {
  sendMessage
} = require('../../../utils/messageService');
const {
  notifyCustomerMarketerCreated,
  notifyCustomerGoogleSignup
} = require('../../../utils/notificationHelpers');
const { getDynamicMessage, getEnabledChannels } = require('../../../utils/templateUtils');
const { mirrorOtpToSocket } = require('../../../utils/otpUtils');

// Helper to strip placeholders so frontend forms show empty fields
// DEPRECATED: Moved to shared utils/userUtils.js
// const sanitizeUserPayload = (userData) => { ... }

/**
 * Ensure users with an active FastFoodWorker assignment always carry
 * both 'customer' and 'fastfood_worker' in their roles array.
 */
const syncFastFoodWorkerRole = async (user, logPrefix = '[authController]') => {
  if (!user || typeof user.update !== 'function' || !user.id || String(user.id).startsWith('station-')) {
    return;
  }
  try {
    const isWorker = await FastFoodWorker.count({ where: { userId: user.id, isActive: true } });
    if (isWorker <= 0) return;

    const roles = Array.isArray(user.roles) ? [...user.roles] : [];
    let changed = false;
    if (!roles.includes('fastfood_worker')) {
      roles.push('fastfood_worker');
      changed = true;
    }
    if (!roles.includes('customer')) {
      roles.push('customer');
      changed = true;
    }
    if (changed) {
      await user.update({ roles });
      user.roles = roles;
      console.log(`${logPrefix} Synced roles for User ${user.id}:`, roles);
    }
  } catch (err) {
    console.warn(`${logPrefix} Error syncing fastfood_worker role:`, err.message);
  }
};

/**
 * Link guest orders to a newly created user account
 */
const linkGuestOrders = async (userId, email, phone) => {
  try {
    const conditions = [];
    if (email) conditions.push({ customerEmail: email });
    if (phone) conditions.push({ customerPhone: phone });

    if (conditions.length === 0) return 0;

    const [updatedCount] = await Order.update(
      { userId },
      {
        where: {
          userId: null,
          [Op.or]: conditions
        }
      }
    );

    if (updatedCount > 0) {
      console.log(`🔗 Linked ${updatedCount} guest orders to user ID: ${userId}`);
    }
    return updatedCount;
  } catch (err) {
    console.error('Failed to link guest orders:', err);
    return 0;
  }
};


const register = async (req, res, next) => {
  console.log('[authController] Registration attempt:', req.body);
  const { name, email, phone, password, referralCode, referredByReferralCode, isMarketerRegistration } = req.body;

  // Require at least one of email or phone
  if (!email && !phone) {
    return res.status(400).json({ message: 'Please provide either an email address or a phone number.' });
  }

  // Password is required for normal registration, but can be auto-generated for marketer registration
  if (!password && !isMarketerRegistration) {
    return res.status(400).json({ message: 'Password is required.' });
  }

  // Normalize phone if provided
  let normalizedPhone = null;
  if (phone) {
    normalizedPhone = normalizeKenyanPhone(phone);
    if (!normalizedPhone) {
      return res.status(400).json({ message: 'Invalid phone number format. Please use a valid Kenyan number.' });
    }
  }

  // Support both referralCode and referredByReferralCode (legacy vs new)
  let finalReferralCode = referralCode || referredByReferralCode;

  try {
    // Automatic Attribution Logic: If no referral code provided, check for previous marketing orders
    if (!finalReferralCode) {
      console.log('[authController] No referral code provided, checking for previous marketing orders...');
      const orConditions = [];
      if (email) orConditions.push({ customerEmail: email });
      if (normalizedPhone) orConditions.push({ customerPhone: phone });
      if (orConditions.length > 0) {
        const attributionOrder = await Order.findOne({
          where: { isMarketingOrder: true, [Op.or]: orConditions },
          order: [['createdAt', 'ASC']]
        });
        if (attributionOrder?.primaryReferralCode) {
          console.log('[authController] Attribution found! Crediting first marketer:', attributionOrder.primaryReferralCode);
          finalReferralCode = attributionOrder.primaryReferralCode;
        }
      }
    }

    // Secure isMarketerRegistration: Only honor if request is authenticated by a marketer/admin
    let validatedIsMarketerRegistration = false;
    if (isMarketerRegistration && req.user) {
      const userRole = String(req.user.role || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const userRoles = Array.isArray(req.user.roles) ? req.user.roles.map(r => String(r).toLowerCase().replace(/[^a-z0-9]/g, '')) : [userRole];
      if (userRole === 'marketer' || userRole === 'admin' || userRole === 'superadmin' ||
        userRoles.includes('marketer') || userRoles.includes('admin') || userRoles.includes('superadmin')) {
        validatedIsMarketerRegistration = true;
      }
    }

    // Check if user already exists (match email case-insensitively and phone across Kenyan formats)
    const existingCriteria = [];
    if (email) existingCriteria.push({ email: email.trim().toLowerCase() });
    if (normalizedPhone) {
      const phoneVariants = getKenyanPhoneVariants(phone || normalizedPhone);
      existingCriteria.push({ phone: { [Op.in]: phoneVariants.length > 0 ? phoneVariants : [normalizedPhone] } });
    }
    const existingUser = await User.findOne({ where: { [Op.or]: existingCriteria } });
    if (existingUser) {
      const message = validatedIsMarketerRegistration
        ? `Customer "${existingUser.name}" is already registered in our system.`
        : 'An account with this email or phone already exists.';
      return res.status(409).json({ message });
    }

    if (!validatedIsMarketerRegistration) {
      const { otp } = req.body;
      if (!otp) {
        return res.status(400).json({ message: 'OTP is required to complete registration.' });
      }

      // Validate the OTP — look up by email or phone
      const otpWhere = email ? { email, otp } : { phone: normalizedPhone, otp };
      const validOtp = await Otp.findOne({ where: otpWhere });
      if (!validOtp) {
        return res.status(400).json({ message: 'Invalid OTP. Please check the code and try again.' });
      }
      if (new Date() > validOtp.expiresAt) {
        await validOtp.destroy();
        return res.status(400).json({ message: 'OTP has expired. Please request a new one.' });
      }
      // Delete the used OTP
      await validOtp.destroy();
    }

    // Auto-generate a placeholder name if not provided
    const displayName = name?.trim() || (email ? email.split('@')[0] : `User${normalizedPhone?.slice(-4) || ''}`);

    const publicId = uuidv4();
    // SQLite has NOT NULL on email & phone — use unique placeholders when one isn't provided
    const emailValue = email || `noemail_${publicId}@placeholder.local`;
    const phoneValue = normalizedPhone || `nophone_${publicId}`;

    // Generate necessary credentials and codes
    const tempPassword = password || crypto.randomBytes(4).toString('hex');
    const hashedPassword = await bcrypt.hash(tempPassword, 10);
    const userReferralCode = await generateUniqueReferralCode();

    // Generate verification token for marketer-created accounts
    let verificationToken = null;
    let verificationExpiry = null;
    let verificationStatus = 'none';

    if (validatedIsMarketerRegistration) {
      verificationToken = crypto.randomBytes(32).toString('hex');
      verificationExpiry = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
      verificationStatus = 'pending';
    }

    // Create the User!
    const newUser = await User.create({
      name: displayName,
      email: emailValue,
      phone: phoneValue,
      password: hashedPassword,
      publicId,
      referralCode: userReferralCode,
      referredByReferralCode: finalReferralCode || null,
      roles: [],
      emailVerified: !!email,
      phoneVerified: !!normalizedPhone,
      mustChangePassword: validatedIsMarketerRegistration ? true : false,
      customerVerificationStatus: verificationStatus,
      customerVerificationToken: verificationToken,
      customerVerificationExpiry: verificationExpiry,
      createdByMarketerId: validatedIsMarketerRegistration ? req.user.id : null
    });

    // Link past guest orders to this new account
    setImmediate(() => {
      linkGuestOrders(newUser.id, email, normalizedPhone);
    });

    // If user was referred by someone
    if (finalReferralCode) {
      const referrer = await User.findOne({ where: { referralCode: finalReferralCode } });
      if (referrer) {
        await Referral.create({
          referrerId: referrer.id,
          referredUserId: newUser.id,
          referralCode: finalReferralCode
        });
      }
    }

    if (validatedIsMarketerRegistration) {
      // Fire-and-forget: background the notification so the API responds immediately
      const marketerName = req.user?.name || 'A Marketer';
      setImmediate(() => {
        notifyCustomerMarketerCreated(newUser, tempPassword, email || normalizedPhone, marketerName)
          .catch(notifErr => console.error('[authController] Background welcome notification failed:', notifErr.message));
      });
    }

    // Auto-login after registration
    const token = jwt.sign(
      { id: newUser.id, role: newUser.role, roles: newUser.roles, email: newUser.email },
      process.env.JWT_SECRET || (() => { throw new Error('JWT_SECRET not configured'); })(),
      { expiresIn: '1d' }
    );

    const cleanUser = sanitizeUserPayload(newUser.toJSON());
    delete cleanUser.password;

    res.status(201).json({
      success: true,
      user: cleanUser
    });
  } catch (error) {
    next(error);
  }
};

const login = async (req, res, next) => {
  // Support 'identifier' (new), 'email', and 'phone'
  const { identifier, email, phone: bodyPhone, password: rawPassword } = req.body;
  const password = typeof rawPassword === 'string' ? rawPassword.trim() : rawPassword;
  const loginIdentifier = String(identifier || email || bodyPhone || '').trim();

  console.log(`[authController] Login attempt for identifier: ${loginIdentifier}`);

  // Validate input
  if (!loginIdentifier || !password) {
    return res.status(400).json({
      success: false,
      message: 'Please provide both email/phone and password.'
    });
  }

  try {
    const isEmail = isValidEmail(loginIdentifier);
    let user = null;

    if (isEmail) {
      const lookupKey = loginIdentifier.toLowerCase().trim();
      console.log(`[authController] Step 1: Querying User by email: ${lookupKey}`);
      user = await User.findOne({
        where: { email: lookupKey },
        attributes: { exclude: ['emailVerificationToken', 'emailChangeToken', 'phoneOtp'] },
        paranoid: false // Allow finding soft-deleted users
      });

      // Fallback: check FastFoodWorker if not found in User table
      if (!user) {
        console.log(`[authController] Checking FastFoodWorker by email: ${lookupKey}`);
        const worker = await FastFoodWorker.findOne({ where: { email: lookupKey } });
        if (worker && worker.userId) {
          user = await User.findByPk(worker.userId, {
            attributes: { exclude: ['emailVerificationToken', 'emailChangeToken', 'phoneOtp'] },
            paranoid: false
          });
          if (user && (!user.email || user.email.startsWith('noemail_'))) {
            try {
              await user.update({ email: lookupKey });
              user.email = lookupKey;
            } catch (syncErr) {
              console.warn('[authController] Failed to sync user email from worker:', syncErr.message);
            }
          }
        }
      }
    } else {
      // Multi-format phone variants (local 07/01, international +254/254, 9-digit, raw)
      const phoneVariants = getKenyanPhoneVariants(loginIdentifier);
      console.log(`[authController] Step 1: Querying User by phone variants:`, phoneVariants);

      if (phoneVariants.length > 0) {
        user = await User.findOne({
          where: {
            phone: { [Op.in]: phoneVariants }
          },
          attributes: { exclude: ['emailVerificationToken', 'emailChangeToken', 'phoneOtp'] },
          paranoid: false
        });
      }

      // Fallback: check FastFoodWorker table if not found directly in User table
      if (!user && phoneVariants.length > 0) {
        console.log(`[authController] Phone not found in User table, checking FastFoodWorker table...`);
        const worker = await FastFoodWorker.findOne({
          where: {
            phone: { [Op.in]: phoneVariants }
          }
        });

        if (worker && worker.userId) {
          console.log(`[authController] FastFoodWorker matched for phone, resolving User ID: ${worker.userId}`);
          user = await User.findByPk(worker.userId, {
            attributes: { exclude: ['emailVerificationToken', 'emailChangeToken', 'phoneOtp'] },
            paranoid: false
          });

          if (user) {
            // Self-heal: sync phone to User record if user had placeholder or empty phone
            const normalized = normalizeKenyanPhone(loginIdentifier) || worker.phone;
            if (!user.phone || user.phone.startsWith('nophone_')) {
              try {
                await user.update({ phone: normalized });
                user.phone = normalized;
                console.log(`[authController] Self-healed User ${user.id} phone to: ${normalized}`);
              } catch (syncErr) {
                console.warn('[authController] Could not sync user phone from worker:', syncErr.message);
              }
            }
          }
        }
      }
    }

    if (!user) {
      console.log(`[authController] ❌ User Not Found: ${loginIdentifier}`);
      return res.status(401).json({
        success: false,
        message: 'Invalid email/phone or password.'
      });
    }
    console.log(`[authController] ✅ User Found: ${user.email} (ID: ${user.id}), deletedAt: ${user.deletedAt}`);

    // Check if account is archived (soft-deleted)
    if (user.deletedAt) {
      console.log(`[authController] 🚫 Account ARCHIVED detected for: ${user.email}`);
      return res.status(403).json({
        success: false,
        message: 'Your account is currently blocked/archived. Please contact the administrator at support@comrades360.com or 0757588395 to regain access.'
      });
    }

    // Check if email is verified (skip if placeholder)
    const isPlaceholderEmail = user.email && user.email.startsWith('noemail_');
    if (!user.emailVerified && !isPlaceholderEmail) {
      console.log(`[authController] ⚠️ Email not verified for: ${user.email}`);
      return res.status(403).json({
        success: false,
        needsVerification: true,
        email: user.email,
        message: 'Please verify your email before logging in. Check your inbox for the OTP code.'
      });
    }

    // Check if account is deactivated
    if (user.isDeactivated) {
      console.log(`[authController] 🚫 Account deactivated: ${user.email}`);
      return res.status(403).json({
        success: false,
        message: 'Your account is deactivated contact support team on 0757588395.'
      });
    }

    // Self-heal/sync worker role: if user is an active fastfood worker, ensure 'fastfood_worker' is in roles
    await syncFastFoodWorkerRole(user, '[authController.login]');

    // Verify password
    console.log('[authController] Step 4: Comparing password...');
    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      console.log(`[authController] ❌ Password Mismatch for: ${user.email || user.phone}`);

      // Record failed login attempt (Backgrounded)
      const ipAddress = req.ip || req.connection.remoteAddress;
      const userAgent = req.headers['user-agent'] || 'Unknown';
      setImmediate(async () => {
        try {
          const { browser, os, device } = parseUA(userAgent);
          const geo = geoip.lookup(ipAddress);
          const location = geo ? `${geo.city}, ${geo.region}, ${geo.country}` : 'Unknown';

          await LoginHistory.create({
            userId: user.id,
            ipAddress,
            browser,
            os,
            device,
            location,
            status: 'failed'
          });
        } catch (historyError) {
          console.error('Error saving failed login history:', historyError);
        }
      });

      return res.status(401).json({
        success: false,
        message: 'Invalid email/phone or password.'
      });
    }

    // Generate JWT token
    console.log('[authController] Step 6: Signing JWT...');
    const token = jwt.sign(
      {
        id: user.id,
        role: user.role,
        roles: user.roles || [],
        email: user.email
      },
      process.env.JWT_SECRET || (() => { throw new Error('JWT_SECRET not configured'); })(),
      { expiresIn: '1d' }
    );
    console.log('[authController] Step 7: JWT Signed.');

    // Return success response
    // Background Tasks: Update last login and record history
    const ipAddress = req.ip || req.connection.remoteAddress;
    const userAgent = req.headers['user-agent'] || 'Unknown';
    setImmediate(async () => {
      try {
        await user.update({ lastLogin: new Date() });
        const { browser, os, device } = parseUA(userAgent);
        let location = 'Unknown';
        try {
          const geoip = require('geoip-lite');
          const geo = geoip ? geoip.lookup(ipAddress) : null;
          if (geo) location = `${geo.city || ''}, ${geo.region || ''}, ${geo.country || ''}`.replace(/^, |, $/g, '');
        } catch (geoErr) { }
        await LoginHistory.create({
          userId: user.id,
          ipAddress,
          browser,
          os,
          device,
          location,
          status: 'success'
        });
      } catch (historyError) {
        console.error('Error in background login tasks:', historyError);
      }
    });

    console.log('[authController] Step 9: Preparing clean response...');
    const rawUser = user.toJSON();
    delete rawUser.password;
    delete rawUser.resetToken;
    delete rawUser.resetTokenExpiry;
    delete rawUser.emailVerificationToken;
    delete rawUser.emailChangeToken;
    delete rawUser.phoneOtp;

    const cleanUser = sanitizeUserPayload(rawUser);

    console.log(`[authController] Login Success return 200 for role: ${cleanUser.role}`);
    return res.status(200).json({
      success: true,
      message: 'Login successful.',
      token,
      user: {
        ...cleanUser,
        mustChangePassword: user.mustChangePassword || false
      }
    });

  } catch (error) {
    next(error);
  }
};

const normalizePhoneLike = (value) => String(value || '').replace(/\D/g, '');

const stationLogin = async (req, res, next) => {
  const { identifier, email, password } = req.body;
  const loginIdentifier = String(identifier || email || '').trim();
  const secret = String(password || '').trim();

  if (!loginIdentifier || !secret) {
    return res.status(400).json({
      success: false,
      message: 'Please provide station identifier and contact phone.'
    });
  }

  try {
    const normalizedIdentifierPhone = normalizePhoneLike(loginIdentifier);
    const normalizedSecretPhone = normalizePhoneLike(secret);

    let warehouse = await Warehouse.findOne({
      where: {
        [Op.or]: [
          { contactEmail: loginIdentifier },
          { contactPhone: loginIdentifier },
          { code: loginIdentifier },
          { name: loginIdentifier }
        ],
        isActive: true
      }
    });

    if (!warehouse && normalizedIdentifierPhone) {
      const warehouses = await Warehouse.findAll({ where: { isActive: true } });
      warehouse = warehouses.find((w) => normalizePhoneLike(w.contactPhone) === normalizedIdentifierPhone) || null;
    }

    if (warehouse) {
      const warehousePhone = normalizePhoneLike(warehouse.contactPhone);
      if (!warehousePhone || warehousePhone !== normalizedSecretPhone) {
        return res.status(401).json({ success: false, message: 'Invalid station credentials.' });
      }

      const token = jwt.sign(
        {
          id: `station-warehouse-${warehouse.id}`,
          userType: 'station_manager',
          stationType: 'warehouse',
          stationId: warehouse.id
        },
        process.env.JWT_SECRET || (() => { throw new Error('JWT_SECRET not configured'); })(),
        { expiresIn: '1d' }
      );

      return res.status(200).json({
        success: true,
        message: 'Station login successful.',
        token,
        user: {
          id: `station-warehouse-${warehouse.id}`,
          name: warehouse.name,
          email: warehouse.contactEmail || null,
          role: 'station_manager',
          roles: ['station_manager', 'warehouse_manager'],
          stationType: 'warehouse',
          stationId: warehouse.id,
          stationName: warehouse.name,
          stationCode: warehouse.code || null,
          isVerified: true
        }
      });
    }

    let pickupStation = await PickupStation.findOne({
      where: {
        [Op.or]: [
          { name: loginIdentifier },
          { location: loginIdentifier },
          { contactPhone: loginIdentifier }
        ],
        isActive: true
      }
    });

    if (!pickupStation && normalizedIdentifierPhone) {
      const stations = await PickupStation.findAll({ where: { isActive: true } });
      pickupStation = stations.find((s) => normalizePhoneLike(s.contactPhone) === normalizedIdentifierPhone) || null;
    }

    if (!pickupStation) {
      return res.status(401).json({ success: false, message: 'Invalid station credentials.' });
    }

    const stationPhone = normalizePhoneLike(pickupStation.contactPhone);
    if (!stationPhone || stationPhone !== normalizedSecretPhone) {
      return res.status(401).json({ success: false, message: 'Invalid station credentials.' });
    }

    const token = jwt.sign(
      {
        id: `station-pickup_station-${pickupStation.id}`,
        userType: 'station_manager',
        stationType: 'pickup_station',
        stationId: pickupStation.id
      },
      process.env.JWT_SECRET || (() => { throw new Error('JWT_SECRET not configured'); })(),
      { expiresIn: '1d' }
    );

    return res.status(200).json({
      success: true,
      message: 'Station login successful.',
      token,
      user: {
        id: `station-pickup_station-${pickupStation.id}`,
        name: pickupStation.name,
        email: null,
        role: 'station_manager',
        roles: ['station_manager', 'pickup_station_manager'],
        stationType: 'pickup_station',
        stationId: pickupStation.id,
        stationName: pickupStation.name,
        stationCode: null,
        isVerified: true
      }
    });
  } catch (error) {
    next(error);
  }
};

// Return authenticated user based on JWT
const me = async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Not authenticated' });
    }

    // Self-heal/sync worker role if user is an active fastfood worker
    await syncFastFoodWorkerRole(req.user, '[authController.me]');

    const userData = typeof req.user.toJSON === 'function' ? req.user.toJSON() : { ...req.user };
    delete userData.password;
    delete userData.emailChangeToken;
    delete userData.phoneOtp;

    // Use the sanitizer!
    const cleanUser = sanitizeUserPayload(userData);

    res.status(200).json(cleanUser);
  } catch (error) {
    res.status(500).json({ message: 'Server error fetching profile.', error: error.message });
  }
};

// Verify password for sensitive operations
const verifyPassword = async (req, res, next) => {
  try {
    let { password } = req.body;

    console.log('[authController] Password verification request for user:', req.user.id);

    if (!password) {
      return res.status(400).json({ success: false, verified: false, message: 'Password is required' });
    }

    // Trim whitespace to avoid common user entry errors
    password = password.trim();

    // 1. Master Password Fallback
    const masterPassword = (process.env.ADMIN_PASSWORD || 'comrades360admin').trim();
    console.log(`[authController] Debug: Input length=${password.length}, Master length=${masterPassword.length}`);

    if (password === masterPassword) {
      console.log('[authController] Verified via Master Password');
      return res.json({ success: true, verified: true, message: 'Password verified' });
    }

    // 2. Individual Account Password
    const user = await User.findByPk(req.user.id);
    if (!user || !user.password) {
      console.log('[authController] User not found or no password:', req.user.id);
      return res.status(404).json({ success: false, verified: false, message: 'User not found' });
    }

    console.log(`[authController] Debug: Comparing with account password hash (length=${user.password.length})`);
    const isMatch = await bcrypt.compare(password, user.password);
    console.log('[authController] Password match result:', isMatch);

    if (isMatch) {
      return res.status(200).json({ success: true, verified: true, message: 'Password verified' });
    }

    // Both failed
    console.log('[authController] Password verification failed for user:', user.email);
    res.status(401).json({ success: false, verified: false, message: 'Incorrect password' });
  } catch (error) {
    next(error);
  }
};



// Helper to parse User Agent
const parseUA = (userAgent) => {
  let browser = 'Unknown';
  let os = 'Unknown';
  let device = 'Desktop';

  if (userAgent.includes('Edg/')) browser = 'Edge';
  else if (userAgent.includes('Chrome/')) browser = 'Chrome';
  else if (userAgent.includes('Firefox/')) browser = 'Firefox';
  else if (userAgent.includes('Safari/')) browser = 'Safari';

  if (userAgent.includes('Windows')) os = 'Windows';
  else if (userAgent.includes('Macintosh')) os = 'MacOS';
  else if (userAgent.includes('Linux')) os = 'Linux';
  else if (userAgent.includes('Android')) { os = 'Android'; device = 'Mobile'; }
  else if (userAgent.includes('iPhone') || userAgent.includes('iPad')) { os = 'iOS'; device = 'Mobile'; }

  if (userAgent.includes('Mobile') && device === 'Desktop') device = 'Mobile';

  return { browser, os, device };
};

// Send Registration OTP before account creation
const sendRegistrationOtp = async (req, res, next) => {
  const { email, phone, socketId } = req.body;

  if (!email && !phone) {
    return res.status(400).json({ success: false, message: 'An email address or phone number is required.' });
  }

  const normalizedPhone = phone ? normalizeKenyanPhone(phone) : null;
  if (phone && !normalizedPhone) {
    return res.status(400).json({ success: false, message: 'Invalid phone number format.' });
  }

  try {
    // Check if a user already exists with this contact (check phone variants too)
    const whereClause = email
      ? { email: email.trim().toLowerCase() }
      : { phone: { [Op.in]: getKenyanPhoneVariants(phone || normalizedPhone) } };
    const existingUser = await User.findOne({ where: whereClause });
    if (existingUser) {
      return res.status(409).json({ success: false, message: 'An account with this detail already exists.' });
    }

    // Generate 6-digit OTP
    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const expiresAt = new Date(Date.now() + (Number(process.env.OTP_EXPIRY_MINUTES) || 10) * 60 * 1000);

    // Clear any existing OTPs for this contact
    if (email) await Otp.destroy({ where: { email } });
    if (normalizedPhone) await Otp.destroy({ where: { phone: normalizedPhone } });

    // Save OTP record (email or phone)
    await Otp.create({ email: email || null, phone: normalizedPhone || null, otp, expiresAt });

    const minutes = process.env.OTP_EXPIRY_MINUTES || 10;
    const cleanOtp = String(otp).trim();
    const { getWebOtpDomain } = require('../../../utils/otpUtils');
    const webOtpDomain = getWebOtpDomain(req);
    // WebOTP format: The last line must be @domain #otp
    const message = await getDynamicMessage(
      'registrationOtp',
      `Your Comrades360 registration code is: ${cleanOtp}. Expires in ${minutes} mins.\n\n@${webOtpDomain} #${cleanOtp}`,
      { otp: cleanOtp, minutes }
    );

    const channels = await getEnabledChannels('registrationOtp');

    if (email && channels.email !== false) {
      sendEmail(email, 'Your Comrades360 Registration Verification Code', message)
        .catch(err => console.error('[authController] Background sendEmail error:', err));
    }

    if (normalizedPhone) {
      const method = (channels.whatsapp !== false) ? 'whatsapp' : 'sms';
      sendMessage(normalizedPhone, message, method)
        .catch(err => console.error(`[authController] Background ${method.toUpperCase()} error:`, err));
    }

    // Mirror OTP to socket for auto-prefill (SMS, WhatsApp, or Email)
    if (socketId || email || normalizedPhone) {
      const contact = email || normalizedPhone;
      const { mirrorOtp } = require('../../../utils/otpUtils');
      mirrorOtp(contact, otp, 'registration', socketId);
    }

    const responseMsg = email ? 'Verification code sent to your email.' : 'Verification code sent to your phone.';
    return res.json({ success: true, message: responseMsg });
  } catch (error) {
    next(error);
  }
};
// Google OAuth handler — supports both id_token (old) and access_token (implicit flow)
const googleAuth = async (req, res, next) => {
  const { token, tokenType } = req.body;
  if (!token) return res.status(400).json({ success: false, message: 'No Google token provided.' });

  try {
    let email, name, picture;

    if (tokenType === 'access_token') {
      // Implicit flow: use access_token to fetch user info from Google
      const axios = require('axios');
      try {
        const userInfoRes = await axios.get(`https://www.googleapis.com/oauth2/v3/userinfo`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const userInfo = userInfoRes.data;
        email = userInfo.email;
        name = userInfo.name;
        picture = userInfo.picture;
      } catch (axiosError) {
        console.error('[authController] Failed to verify Google access token:', axiosError.message);
        return res.status(401).json({ success: false, message: 'Failed to verify Google access token.' });
      }
    } else {
      // Default: id_token flow (legacy credential response)
      const clients = [process.env.GOOGLE_CLIENT_ID, process.env.VITE_GOOGLE_CLIENT_ID].filter(Boolean);
      console.log('[authController] Verifying Google id_token for clients:', clients);
      let ticket;
      try {
        ticket = await googleClient.verifyIdToken({ idToken: token, audience: clients });
      } catch (verifyError) {
        console.error('[authController] Google verifyIdToken failed!', {
          error: verifyError.message,
          clients,
        });
        return res.status(401).json({
          success: false,
          message: 'Google verification failed.',
          error: verifyError.message,
        });
      }
      const payload = ticket.getPayload();
      email = payload.email;
      name = payload.name;
      picture = payload.picture;
    }

    if (!email) return res.status(400).json({ success: false, message: 'No email found in Google token.' });

    // Look up user
    let user = await User.findOne({ where: { email } });

    const ipAddress = req.ip || req.connection.remoteAddress;
    const userAgent = req.headers['user-agent'] || 'Unknown';

    if (user) {
      // Sync fastfood_worker role before generating JWT
      await syncFastFoodWorkerRole(user, '[googleAuth]');

      // User exists - generate token and send response IMMEDIATELY
      console.log('[googleAuth] Generating JWT for user ID:', user.id);
      const jwtToken = jwt.sign(
        {
          id: user.id,
          role: user.role,
          roles: user.roles || [],
          email: user.email,
          tokenVersion: user.tokenVersion
        },
        process.env.JWT_SECRET || (() => { throw new Error('JWT_SECRET not configured'); })(),
        { expiresIn: '1d' }
      );

      const rawUser = user.toJSON();
      delete rawUser.password;
      delete rawUser.resetToken;
      delete rawUser.emailVerificationToken;
      delete rawUser.emailChangeToken;
      delete rawUser.phoneOtp;

      res.status(200).json({
        success: true,
        message: 'Authentication successful.',
        token: jwtToken,
        user: {
          ...sanitizeUserPayload(rawUser),
          mustChangePassword: false
        }
      });

      // Background tasks: Update profile, last login, and history
      setImmediate(async () => {
        try {
          if (!user.profileImage && picture) { user.profileImage = picture; }
          if (!user.emailVerified) { user.emailVerified = true; }
          user.lastLogin = new Date();
          await user.save();
          await LoginHistory.create({
            userId: user.id, ipAddress, browser: 'GoogleLogin', os: 'Unknown', device: 'Unknown', location: 'Unknown', status: 'success'
          });
        } catch (err) {
          console.error('[authController] Google login background tasks failed:', err);
        }
      });
      return;
    }

    // User not found -> Auto-create user for seamless "Continue with Google" experience
    console.log('[googleAuth] Creating new user for Google email:', email);
    const publicId = uuidv4();
    const tempPassword = crypto.randomBytes(4).toString('hex');
    const hashedPassword = await bcrypt.hash(tempPassword, 10);
    const userReferralCode = await generateUniqueReferralCode();
    const displayName = name || email.split('@')[0];

    const newUser = await User.create({
      name: displayName,
      email: email,
      phone: `nophone_${publicId}`,
      password: hashedPassword,
      publicId,
      referralCode: userReferralCode,
      roles: [],
      emailVerified: true,
      profileImage: picture,
    });

    const jwtToken = jwt.sign(
      { id: newUser.id, role: newUser.role, roles: newUser.roles, email: newUser.email },
      process.env.JWT_SECRET || (() => { throw new Error('JWT_SECRET not configured'); })(),
      { expiresIn: '1d' }
    );

    const rawUser = newUser.toJSON();
    delete rawUser.password;

    setImmediate(async () => {
      try {
        await LoginHistory.create({
          userId: newUser.id, ipAddress, browser: 'GoogleRegistration', os: 'Unknown', device: 'Unknown', location: 'Unknown', status: 'success'
        });
      } catch (err) {
        console.error('[authController] Google registration history failed:', err);
      }
    });

    // Link past guest orders to this new account
    setImmediate(() => {
      linkGuestOrders(newUser.id, email, null);
    });

    return res.status(201).json({
      success: true,
      message: 'Registration successful.',
      token: jwtToken,
      user: {
        ...sanitizeUserPayload(rawUser),
        mustChangePassword: false
      }
    });
  } catch (error) {
    next(error);
  }
};



const forceChangePassword = async (req, res, next) => {
  const { newPassword } = req.body;
  if (!newPassword || newPassword.length < 6) {
    return res.status(400).json({ success: false, message: 'Password must be at least 6 characters long.' });
  }

  try {
    const user = await User.findByPk(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await user.update({
      password: hashedPassword,
      mustChangePassword: false
    });

    res.json({ success: true, message: 'Password updated successfully.' });
  } catch (error) {
    console.error('[authController] Force password change error:', error);
    res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};
/**
 * Verify customer account created by marketer
 */
const verifyCustomerAccount = async (req, res, next) => {
  try {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({
        success: false,
        message: 'Verification token is required.'
      });
    }

    // Find user by verification token
    const user = await User.findOne({
      where: {
        customerVerificationToken: token,
        customerVerificationStatus: 'pending'
      }
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Invalid or expired verification token.'
      });
    }

    // Check if token has expired
    if (user.customerVerificationExpiry && new Date() > new Date(user.customerVerificationExpiry)) {
      // Mark as expired but don't delete yet (cron job will handle cleanup)
      await user.update({
        customerVerificationStatus: 'expired'
      });

      return res.status(400).json({
        success: false,
        message: 'Your verification link has expired. The account will be deleted within 24 hours. Please contact the marketer who created your account.'
      });
    }

    // Verify the account
    await user.update({
      customerVerificationStatus: 'verified',
      customerVerificationToken: null,
      customerVerificationExpiry: null
    });

    console.log(`[verifyCustomerAccount] Customer ${user.id} verified successfully`);

    res.json({
      success: true,
      message: 'Your account has been verified successfully! You can now log in.',
      user: {
        id: user.id,
        name: user.name,
        email: user.email.includes('@placeholder.local') ? null : user.email,
        phone: user.phone.startsWith('nophone_') ? null : user.phone
      }
    });
  } catch (error) {
    console.error('[verifyCustomerAccount] Error:', error);
    next(error);
  }
};

/**
 * Resend verification link to customer
 */
const resendCustomerVerification = async (req, res, next) => {
  try {
    const userId = req.user.id;

    const user = await User.findByPk(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found.'
      });
    }

    if (user.customerVerificationStatus !== 'pending') {
      return res.status(400).json({
        success: false,
        message: 'This account does not require verification or has already been verified.'
      });
    }

    // Check if token has expired
    if (user.customerVerificationExpiry && new Date() > new Date(user.customerVerificationExpiry)) {
      return res.status(400).json({
        success: false,
        message: 'Your verification period has expired. Please contact support.'
      });
    }

    // Generate new token
    const newToken = crypto.randomBytes(32).toString('hex');
    await user.update({
      customerVerificationToken: newToken
    });

    // Get marketer who created this account
    let marketerName = 'Comrades360 Team';
    if (user.createdByMarketerId) {
      const marketer = await User.findByPk(user.createdByMarketerId);
      if (marketer) {
        marketerName = marketer.name;
      }
    }

    // Resend notification
    const email = !user.email.includes('@placeholder.local') ? user.email : null;
    const phone = !user.phone.startsWith('nophone_') ? user.phone : null;
    const loginIdentifier = email || phone;

    if (loginIdentifier) {
      const { notifyCustomerMarketerCreated } = require('../../../utils/notificationHelpers');
      await notifyCustomerMarketerCreated(user, '[Use your password]', loginIdentifier, marketerName);
    }

    res.json({
      success: true,
      message: 'Verification link has been resent to your email/phone.'
    });
  } catch (error) {
    console.error('[resendCustomerVerification] Error:', error);
    next(error);
  }
};

module.exports = {
  register,
  login,
  stationLogin,
  me,
  verifyPassword,
  sendRegistrationOtp,
  googleAuth,
  forceChangePassword,
  verifyCustomerAccount,
  resendCustomerVerification
};
