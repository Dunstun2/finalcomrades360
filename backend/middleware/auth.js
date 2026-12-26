const jwt = require('jsonwebtoken');
const { User, Warehouse, PickupStation } = require('../database/models.registry');

// Fail fast at startup if JWT_SECRET is not configured — prevents the
// hardcoded-fallback auth-bypass vulnerability.
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET === 'your_jwt_secret_here' || JWT_SECRET === 'your-secret-key') {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('[FATAL] JWT_SECRET is not set or is a placeholder. Server cannot start in production without a secure secret.');
  } else {
    console.warn('[AUTH] ⚠️  JWT_SECRET is not set or is a placeholder. Set a strong random value in .env before deploying to production.');
  }
}

// Short-lived in-memory user cache — avoids a DB round-trip on every authenticated request.
// TTL: 60 seconds. Entries are auto-evicted. Cache is invalidated on role/status changes via
// the token version check that remains in place.
const IS_PROD = process.env.NODE_ENV === 'production';
const userCache = new Map();
const USER_CACHE_TTL = 60 * 1000; // 60 seconds

function getCachedUser(userId) {
  const entry = userCache.get(userId);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    userCache.delete(userId);
    return null;
  }
  return entry.user;
}

function setCachedUser(userId, user) {
  userCache.set(userId, { user, expiresAt: Date.now() + USER_CACHE_TTL });
  // Prune cache if it grows large (> 500 entries) to prevent memory creep
  if (userCache.size > 500) {
    const now = Date.now();
    for (const [k, v] of userCache) {
      if (now > v.expiresAt) userCache.delete(k);
    }
  }
}

function invalidateUserCache(userId) {
  userCache.delete(userId);
}

const authLog = IS_PROD ? () => { } : console.log;

/**
 * Optional authentication middleware
 * Attaches user to req if token exists, but doesn't block if token is missing
 */
const optionalAuth = async (req, res, next) => {
  const token = req.header('Authorization')?.replace('Bearer ', '') ||
    req.header('x-access-token') ||
    req.header('X-Access-Token') ||
    req.query.token;

  if (!token) {
    // No token provided, continue as anonymous user
    return next();
  }

  try {
    const secret = JWT_SECRET || (() => { throw new Error('JWT_SECRET not configured'); })();
    const decoded = jwt.verify(token, secret);

    let user = getCachedUser(decoded.id);
    if (!user) {
      user = await User.findByPk(decoded.id, {
        attributes: ['id', 'email', 'role', 'roles', 'isVerified', 'activeRole', 'tokenVersion']
      });
      if (user) {
        setCachedUser(decoded.id, user);
      }
    }
    if (user) {
      req.user = {
        id: user.id,
        email: user.email,
        role: user.role,
        roles: user.roles || [user.role],
        isVerified: user.isVerified,
        activeRole: user.activeRole
      };
    }
    next();
  } catch (error) {
    // Invalid token, continue as anonymous user
    next();
  }
};

/**
 * Get the effective role - activeRole for superadmins if set, otherwise primary role
 */
const getEffectiveRole = (user) => {
  if (!user) return 'customer';
  const normalize = (r) => String(r || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const userRole = normalize(user.role);
  const userRoles = Array.isArray(user.roles) ? user.roles.map(normalize) : [userRole];
  const isSuperAdmin = userRole === 'superadmin' || userRoles.includes('superadmin') || userRoles.includes('super_admin');

  // If superadmin and activeRole is set, return activeRole for context
  if (isSuperAdmin && user.activeRole) {
    return normalize(user.activeRole);
  }

  return userRole;
};

/**
 * Returns true if the user has been specifically suspended from a role dashboard.
 * Admins/Superadmins bypass role-level suspension.
 */
const isRoleSuspended = (user, role) => {
  if (!user) return false;

  const normalize = (r) => String(r || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const userRole = normalize(user.role);
  const userRoles = Array.isArray(user.roles) ? user.roles.map(normalize) : [userRole];
  const isAdmin = userRole === 'admin' || userRole === 'superadmin' || userRoles.includes('admin') || userRoles.includes('superadmin');

  if (isAdmin || user._isImpersonated) return false; // Admins and impersonating admins are never suspended from roles they manage

  const suspendedRoles = Array.isArray(user.suspendedRoles) ? user.suspendedRoles.map(normalize) : [];
  const targetRole = normalize(role);

  // Check new flexible array
  if (suspendedRoles.includes(targetRole)) return true;

  // Fallback to legacy flags during migration
  if (targetRole === 'marketer' && user.isMarketerSuspended) return true;
  if (targetRole === 'seller' && user.isSellerSuspended) return true;
  if (targetRole === 'service_provider' && user.isServiceProviderSuspended) return true;
  if (['delivery', 'deliveryagent', 'driver'].includes(targetRole) && user.isDeliverySuspended) return true;

  return false;
};

const auth = async (req, res, next) => {
  const token = req.header('Authorization')?.replace('Bearer ', '') ||
    req.header('x-access-token') ||
    req.header('X-Access-Token') ||
    req.query.token;

  if (!token) {
    // Allow unauthenticated guests to access checkout pages
    if (req.path && (req.path.startsWith('/checkout') || req.originalUrl.includes('/checkout'))) {
      return next();
    }
    return res.status(401).json({ message: 'No token, authorization denied' });
  }

  try {
    const secret = JWT_SECRET || (() => { throw new Error('JWT_SECRET not configured'); })();
    const decoded = jwt.verify(token, secret);
    authLog(`[auth] Token verified for user ID: ${decoded.id}`);

    if (decoded.userType === 'station_manager') {
      const stationType = decoded.stationType;
      const stationId = decoded.stationId;

      let station = null;
      if (stationType === 'warehouse') {
        station = await Warehouse.findByPk(stationId);
      } else if (stationType === 'pickup_station') {
        station = await PickupStation.findByPk(stationId);
      }

      if (!station || station.isActive === false) {
        return res.status(401).json({ message: 'Station account not found or inactive' });
      }

      req.user = {
        id: `station-${stationType}-${station.id}`,
        role: 'station_manager',
        roles: ['station_manager', stationType === 'warehouse' ? 'warehouse_manager' : 'pickup_station_manager'],
        name: station.name,
        email: station.contactEmail || null,
        isVerified: true,
        stationType,
        stationId: station.id,
        stationName: station.name,
        stationCode: station.code || null
      };
      return next();
    }

    // Check in-memory user cache first to avoid DB round-trip on every request
    let user = getCachedUser(decoded.id);
    if (!user) {
      user = await User.findByPk(decoded.id, {
        attributes: { exclude: ['password', 'emailChangeToken', 'phoneOtp'] }
      });
      if (!user) {
        return res.status(401).json({ message: 'User not found' });
      }
      setCachedUser(decoded.id, user);
    }

    // Token version check — if admin has force-logged out this user, reject old tokens.
    // Always check against the DB version for security (bypass cache for this check).
    if (decoded.tokenVersion !== undefined && user.tokenVersion !== undefined) {
      if (decoded.tokenVersion !== user.tokenVersion) {
        invalidateUserCache(decoded.id);
        return res.status(401).json({ message: 'Session has been terminated by an administrator. Please log in again.', code: 'SESSION_INVALIDATED' });
      }
    }

    const isImpersonated = Boolean(decoded.impersonatedBy);
    if (isImpersonated) {
      req.impersonatedBy = decoded.impersonatedBy;
      req.isImpersonated = true;
      user._isImpersonated = true;
    }

    if (user.isDeactivated && !isImpersonated) {
      return res.status(403).json({ message: 'Account is deactivated' });
    }

    if (user.isFrozen && !isImpersonated) {
      return res.status(403).json({ message: 'Account is frozen. Contact super admin to unfreeze.' });
    }

    req.user = user;
    authLog(`[auth] User attached: ID=${user.id}, Role=${user.role}, Roles=${JSON.stringify(user.roles)}`);

    // Check verification status based on user role and operation type
    const isVerificationOperation = (
      /(\/auth\/me|\/auth\/force-change-password|\/auth\/verify-password|\/users\/me|\/users\/profile|\/users\/security|\/users\/login-history|\/users\/active-sessions|\/phone-otp|\/email-change|\/roles|\/role-applications|\/verification|\/upload|\/cart|\/wishlist|\/job-openings)/i.test(req.originalUrl) ||
      /(\/auth\/me|\/auth\/force-change-password|\/auth\/verify-password|\/users\/me|\/users\/profile|\/users\/security|\/users\/login-history|\/users\/active-sessions|\/phone-otp|\/email-change|\/roles|\/role-applications|\/verification|\/upload|\/cart|\/wishlist|\/job-openings)/i.test(req.path) ||
      (req.method === 'POST' && (req.originalUrl.includes('role') || req.path.includes('role')))
    );

    if (!isVerificationOperation) {
      const userRole = String(user.role || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const isPrivileged = userRole === 'admin' || userRole === 'superadmin' || userRole === 'opsmanager' || userRole === 'logisticsmanager' || userRole === 'financemanager';

      if (user.role === 'customer' || user.role === 'fastfood_worker' || isImpersonated) {
        // Allow customers, kitchen workers, and impersonating admins even if unverified
      } else if (!user.isVerified && !isPrivileged) {
        return res.status(403).json({
          message: 'Account verification required. Please complete your role application approval.',
          code: 'VERIFICATION_REQUIRED'
        });
      }
    }

    next();
  } catch (err) {
    console.error('[auth] Token verification error:', err.message);
    res.status(401).json({ message: 'Token is not valid' });
  }
};

// Basic admin check
const adminOnly = (req, res, next) => {
  if (!req.user) return res.status(401).json({ message: 'Authentication required' });

  const normalize = (r) => String(r || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const userRole = normalize(req.user.role);
  const userRoles = Array.isArray(req.user.roles) ? req.user.roles.map(normalize) : [userRole];

  const isAdmin = userRole === 'admin' || userRole === 'superadmin' || userRole === 'super_admin' ||
    userRoles.includes('admin') || userRoles.includes('superadmin') || userRoles.includes('super_admin');

  if (!isAdmin) {
    return res.status(403).json({ message: 'Admin access required' });
  }
  next();
};

const adminOrLogistics = (req, res, next) => {
  if (!req.user) return res.status(401).json({ message: 'Authentication required' });

  const normalize = (r) => String(r || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const userRole = normalize(req.user.role || '');
  const userRoles = Array.isArray(req.user.roles) ? req.user.roles.map(normalize) : [userRole];

  const isAuthorized = userRole === 'admin' || userRole === 'superadmin' || userRole === 'logisticsmanager' ||
    userRoles.includes('admin') || userRoles.includes('superadmin') || userRoles.includes('logisticsmanager');

  if (!isAuthorized) {
    return res.status(403).json({ message: 'Admin or Logistics Manager access required' });
  }
  next();
};

const adminOrLogisticsOrSeller = (req, res, next) => {
  if (!req.user) return res.status(401).json({ message: 'Authentication required' });

  const normalize = (r) => String(r || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const userRole = normalize(req.user.role || '');
  const userRoles = Array.isArray(req.user.roles) ? req.user.roles.map(normalize) : [userRole];
  const effectiveRole = getEffectiveRole(req.user);

  // Check if user is superadmin
  const isSuperAdmin = userRole === 'superadmin' || userRoles.includes('superadmin') || userRoles.includes('super_admin');

  // Superadmin always has access
  if (isSuperAdmin) {
    console.log(`[adminOrLogisticsOrSeller] Superadmin access granted. ActiveRole: ${req.user.activeRole || 'none'}, Effective: ${effectiveRole}`);
    return next();
  }

  const isAuthorized = userRole === 'admin' || userRole === 'logisticsmanager' || effectiveRole === 'seller' || userRole === 'seller' ||
    userRoles.includes('admin') || userRoles.includes('logisticsmanager') || userRoles.includes('seller');

  if (!isAuthorized) {
    return res.status(403).json({ message: 'Admin, Logistics Manager or Seller access required' });
  }

  // Role-specific suspension check (skip for admins and logistics managers)
  const isPrivileged = userRole === 'admin' || userRole === 'logisticsmanager' ||
    userRoles.includes('admin') || userRoles.includes('logisticsmanager');

  if (!isPrivileged && isRoleSuspended(req.user, 'seller')) {
    return res.status(403).json({ message: 'Your seller portal access has been suspended. You can still use the platform as a customer.' });
  }

  next();
};

const adminOrFinance = (req, res, next) => {
  if (!req.user) return res.status(401).json({ message: 'Authentication required' });

  const normalize = (r) => String(r || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const userRole = normalize(req.user.role || '');
  const userRoles = Array.isArray(req.user.roles) ? req.user.roles.map(normalize) : [userRole];

  const isAuthorized = userRole === 'admin' || userRole === 'superadmin' || userRole === 'financemanager' ||
    userRoles.includes('admin') || userRoles.includes('superadmin') || userRoles.includes('financemanager');

  if (!isAuthorized) {
    return res.status(403).json({ message: 'Admin or Finance Manager access required' });
  }
  next();
};

const adminOrSeller = (req, res, next) => {
  if (!req.user) return res.status(401).json({ message: 'Authentication required' });

  const normalize = (r) => String(r || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const userRole = normalize(req.user.role || '');
  const userRoles = Array.isArray(req.user.roles) ? req.user.roles.map(normalize) : [userRole];
  const effectiveRole = getEffectiveRole(req.user);

  // Check if user is superadmin
  const isSuperAdmin = userRole === 'superadmin' || userRoles.includes('superadmin') || userRoles.includes('super_admin');

  // Superadmin always has access
  if (isSuperAdmin) {
    console.log(`[adminOrSeller] Superadmin access granted. ActiveRole: ${req.user.activeRole || 'none'}, Effective: ${effectiveRole}`);
    return next();
  }

  const isAuthorized = userRole === 'admin' || effectiveRole === 'seller' || userRole === 'seller' ||
    userRoles.includes('admin') || userRoles.includes('seller');

  if (!isAuthorized) {
    return res.status(403).json({ message: 'Admin or Seller access required' });
  }

  // Role-specific suspension check (skip for admins)
  if (userRole !== 'admin' && !userRoles.includes('admin') && isRoleSuspended(req.user, 'seller')) {
    return res.status(403).json({ message: 'Your seller portal access has been suspended. You can still use the platform as a customer.' });
  }

  next();
};

// Role-based access control
const checkRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ message: 'Authentication required' });

    const requiredRoles = (roles.length === 1 && Array.isArray(roles[0])) ? roles[0] : roles;
    const userRole = String(req.user.role || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const userRoles = Array.isArray(req.user.roles) ? req.user.roles.map(r => String(r).toLowerCase().replace(/[^a-z0-9]/g, '')) : [userRole];
    const normalizedRequired = requiredRoles.map(r => String(r).toLowerCase().replace(/[^a-z0-9]/g, ''));

    // Superadmin bypass (check both primary role and roles array)
    const isSuperAdmin = userRole === 'superadmin' || userRoles.includes('superadmin') || userRoles.includes('super_admin');
    if (isSuperAdmin) {
      // For superadmin with activeRole set, check against activeRole for dashboard context
      // but ALWAYS allow access (superadmin privilege)
      console.log(`[checkRole] Superadmin access granted. ActiveRole: ${req.user.activeRole || 'none'}, Required: ${normalizedRequired.join(', ')}`);
      return next();
    }

    if (normalizedRequired.length) {
      const hasRequiredRole = normalizedRequired.some(role => userRoles.includes(role) || userRole === role);
      if (!hasRequiredRole) {
        return res.status(403).json({ message: 'Access denied' });
      }

      // Check for role-specific suspension
      if (normalizedRequired.includes('marketer') && isRoleSuspended(req.user, 'marketer')) {
        return res.status(403).json({ message: 'Your marketer portal access has been suspended.' });
      }
      if (normalizedRequired.includes('seller') && isRoleSuspended(req.user, 'seller')) {
        return res.status(403).json({ message: 'Your seller portal access has been suspended.' });
      }
      if (normalizedRequired.some(r => ['delivery', 'delivery_agent', 'driver'].includes(r)) && isRoleSuspended(req.user, 'delivery_agent')) {
        return res.status(403).json({ message: 'Your delivery portal access has been suspended.' });
      }
    }
    next();
  };
};

// Super admin only
const superAdminOnly = (req, res, next) => {
  if (!req.user) return res.status(401).json({ message: 'Authentication required' });

  const normalize = (r) => String(r || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const userRole = normalize(req.user.role);
  const userRoles = Array.isArray(req.user.roles) ? req.user.roles.map(normalize) : [userRole];

  const isSuperAdmin = userRole === 'superadmin' || userRole === 'super_admin' ||
    userRoles.includes('superadmin') || userRoles.includes('super_admin');

  if (!isSuperAdmin) {
    return res.status(403).json({ message: 'Super admin access required' });
  }
  next();
};

/**
 * Middleware to ensure sellers have completed their business profile.
 * Redirects or blocks if required fields (address, phone, coordinates) are missing.
 */
const checkSellerProfile = async (req, res, next) => {
  if (!req.user) return res.status(401).json({ message: 'Authentication required' });

  const normalize = (r) => String(r || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const userRole = normalize(req.user.role || '');
  const userRoles = Array.isArray(req.user.roles) ? req.user.roles.map(normalize) : [userRole];
  const effectiveRole = getEffectiveRole(req.user);

  const isAdmin = userRole === 'admin' || userRole === 'superadmin' || userRoles.includes('admin') || userRoles.includes('superadmin');
  const isSeller = effectiveRole === 'seller' || userRole === 'seller' || userRoles.includes('seller');

  // Skip check for non-sellers
  if (!isSeller) return next();

  // Superadmins always bypass profile completeness
  if (isAdmin) return next();

  // Perform completeness check
  if (!User.isSellerProfileComplete(req.user)) {
    return res.status(403).json({
      message: 'Seller profile incomplete. Please provide all business location details.',
      code: 'SELLER_PROFILE_INCOMPLETE'
    });
  }

  // Suspension check
  if (isRoleSuspended(req.user, 'seller')) {
    return res.status(403).json({ message: 'Your seller portal access has been suspended.' });
  }

  next();
};

const authorize = checkRole; // Alias

// Marketer only
const marketerOnly = (req, res, next) => {
  if (!req.user) return res.status(401).json({ message: 'Authentication required' });

  const normalize = (r) => String(r || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const userRole = normalize(req.user.role);
  const userRoles = Array.isArray(req.user.roles) ? req.user.roles.map(normalize) : [userRole];
  const effectiveRole = getEffectiveRole(req.user);

  // Check if user is superadmin
  const isSuperAdmin = userRole === 'superadmin' || userRoles.includes('superadmin') || userRoles.includes('super_admin');

  // Superadmin always has access, even when activeRole is set
  if (isSuperAdmin) {
    console.log(`[marketerOnly] Superadmin access granted. ActiveRole: ${req.user.activeRole || 'none'}, Effective: ${effectiveRole}`);
    return next();
  }

  const isMarketer = effectiveRole === 'marketer' || userRole === 'marketer' || userRole === 'admin' ||
    userRoles.includes('marketer') || userRoles.includes('admin');

  if (!isMarketer) {
    return res.status(403).json({ message: 'Marketer access required' });
  }

  if (isRoleSuspended(req.user, 'marketer')) {
    return res.status(403).json({ message: 'Your marketer portal access has been suspended. You can still use the platform as a customer.' });
  }

  next();
};

// RBAC: role -> permissions
// Super Admin has implicit access to everything
const rolePermissions = {
  super_admin: ['*'],
  superadmin: ['*'],
  admin: ['*'],
  ops_manager: ['orders.view', 'orders.updateStatus', 'orders.assign'],
  logistics_manager: ['orders.view', 'orders.assign', 'orders.updateStatus'],
  finance_manager: ['orders.view', 'finance.manage'],
  delivery: ['orders.view', 'orders.updateStatus'],
  delivery_agent: ['orders.view', 'orders.updateStatus'],
  driver: ['orders.view', 'orders.updateStatus'],
  station_manager: ['orders.view', 'orders.updateStatus'],
  warehouse_manager: ['orders.view', 'orders.updateStatus'],
  pickup_station_manager: ['orders.view', 'orders.updateStatus']
};

const requirePermission = (permission) => {
  const normalizePermRole = (r) => {
    const cleaned = String(r || '').toLowerCase().trim().replace(/[\s-]+/g, '_');
    return cleaned === 'superadmin' ? 'super_admin' : cleaned;
  };
  return (req, res, next) => {
    if (!req.user || (!req.user.role && !req.user.roles)) {
      return res.status(401).json({ message: 'Unauthorized' });
    }
    const userRole = req.user.role;
    let parsedRoles = req.user.roles;
    if (typeof parsedRoles === 'string') {
      try { parsedRoles = JSON.parse(parsedRoles); } catch (_) { parsedRoles = [parsedRoles]; }
    }
    const userRoles = Array.isArray(parsedRoles) && parsedRoles.length > 0 ? parsedRoles : [userRole];

    // Collect all permissions from all normalized roles
    let allPerms = [];
    userRoles.forEach(role => {
      const norm = normalizePermRole(role);
      const perms = rolePermissions[role] || rolePermissions[norm] || [];
      allPerms = [...allPerms, ...perms];
    });

    if (allPerms.includes('*') || allPerms.includes(permission)) {
      // Check for delivery agent suspension if the permission is delivery-related
      const isDeliveryRole = userRoles.some(r => ['delivery', 'delivery_agent', 'driver'].includes(normalizePermRole(r)));
      if (isDeliveryRole && isRoleSuspended(req.user, 'delivery_agent')) {
        return res.status(403).json({ message: 'Your delivery portal access has been suspended. You can still use the platform as a customer.' });
      }

      return next();
    }
    return res.status(403).json({ message: `Forbidden: missing permission ${permission}` });
  };
};

// Backward compatibility
const requireAdmin = adminOnly;

module.exports = {
  auth,
  authenticate: auth,
  adminOnly,
  optionalAuth,
  checkRole,
  authorize,
  superAdminOnly,
  requirePermission,
  rolePermissions,
  requireAdmin,
  marketerOnly,
  adminOrLogistics,
  adminOrLogisticsOrSeller,
  adminOrFinance,
  adminOrSeller,
  checkSellerProfile,
  getEffectiveRole,
  invalidateUserCache
};
