const { DataTypes, Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class User extends Model { }

  User.init({
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    name: {
      type: DataTypes.STRING,
      allowNull: false  // auto-generated from email/phone if not provided
    },
    username: {
      type: DataTypes.STRING,
      allowNull: true,
      unique: true
    },
    email: {
      type: DataTypes.STRING,
      allowNull: false,  // placeholder used if user registers with phone only
      unique: true
    },
    phone: {
      type: DataTypes.STRING,
      allowNull: false,  // placeholder used if user registers with email only
      unique: true
    },
    password: {
      type: DataTypes.STRING,
      allowNull: false
    },
    dashboardPassword: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'Secondary password for role-based dashboard access'
    },
    publicId: {
      type: DataTypes.STRING,
      unique: true
    },
    role: {
      type: DataTypes.STRING,
      defaultValue: 'customer',
      // No FK reference — 'customer' is the implied default state for all users,
      // not a formal role that needs to exist in the Roles table.
    },
    roles: {
      type: DataTypes.JSON,
      defaultValue: [],
      comment: 'Array of all approved elevated roles for this user (customer is implied and not listed)'
    },
    activeRole: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'Current role context for superadmin role-switching - when set, used instead of primary role for dashboard access'
    },
    referralCode: {
      type: DataTypes.STRING,
      unique: true
    },
    referredByReferralCode: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'Referral code used during registration for marketing tracking'
    },
    isVerified: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      comment: 'General account verification status - used for role applicants (set true when application approved)'
    },
    // Customer verification fields (for marketer-created accounts)
    customerVerificationStatus: {
      type: DataTypes.ENUM('pending', 'verified', 'expired', 'none'),
      defaultValue: 'none',
      comment: 'Verification status for marketer-created customer accounts'
    },
    customerVerificationToken: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'Token sent to customer for account verification'
    },
    customerVerificationExpiry: {
      type: DataTypes.DATE,
      allowNull: true,
      comment: 'Expiry date for customer verification (30 days from creation)'
    },
    createdByMarketerId: {
      type: DataTypes.INTEGER,
      allowNull: true,
      comment: 'ID of the marketer who created this customer account'
    },

    applicationStatus: {
      type: DataTypes.ENUM('none', 'pending', 'approved', 'rejected'),
      defaultValue: 'none'
    },
    deletionRequested: {
      type: DataTypes.BOOLEAN,
      allowNull: true,
      defaultValue: false
    },
    isDeactivated: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
    },
    suspendedRoles: {
      type: DataTypes.JSON,
      defaultValue: [],
      comment: 'Array of roles that are suspended for this user (e.g., ["marketer", "seller"])'
    },
    isMarketerSuspended: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      comment: 'DEPRECATED: Use suspendedRoles instead.'
    },
    isSellerSuspended: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      comment: 'DEPRECATED: Use suspendedRoles instead.'
    },
    isDeliverySuspended: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      comment: 'DEPRECATED: Use suspendedRoles instead.'
    },
    isFrozen: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
    },
    // 2FA fields
    twoFactorEnabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    twoFactorSecret: {
      type: DataTypes.STRING,
      allowNull: true
    },
    twoFactorRecoveryCodes: {
      type: DataTypes.JSON,
      defaultValue: []
    },
    twoFactorBackupCodes: {
      type: DataTypes.JSON,
      defaultValue: []
    },
    // Pending verification fields
    pendingEmail: {
      type: DataTypes.STRING,
      allowNull: true
    },
    emailChangeToken: {
      type: DataTypes.STRING,
      allowNull: true
    },
    emailChangeExpiresAt: {
      type: DataTypes.DATE,
      allowNull: true
    },
    pendingPhone: {
      type: DataTypes.STRING,
      allowNull: true
    },
    phoneOtp: {
      type: DataTypes.STRING,
      allowNull: true
    },
    phoneOtpExpiresAt: {
      type: DataTypes.DATE,
      allowNull: true
    },
    // Address fields for delivery
    county: {
      type: DataTypes.STRING,
      allowNull: true
    },
    town: {
      type: DataTypes.STRING,
      allowNull: true
    },
    estate: {
      type: DataTypes.STRING,
      allowNull: true
    },
    houseNumber: {
      type: DataTypes.STRING,
      allowNull: true
    },
    // Seller business location fields (for pickup/delivery)
    businessName: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'Legacy single business name — kept for backward compatibility. Prefer businessNames JSON.'
    },
    businessNames: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: {},
      comment: 'Per-category business names: { kitchen: "...", store: "...", service: "..." }'
    },
    businessAddress: {
      type: DataTypes.TEXT,
      allowNull: true,
      comment: 'Seller business/store physical address'
    },
    businessCounty: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'Business location county'
    },
    businessTown: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'Business location town/city'
    },
    businessLandmark: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'Nearby landmark for business location'
    },
    businessPhone: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'Business contact phone (may differ from personal phone)'
    },
    businessLat: {
      type: DataTypes.DECIMAL(10, 8),
      allowNull: true,
      comment: 'Latitude for seller business location calculation'
    },
    businessLng: {
      type: DataTypes.DECIMAL(11, 8),
      allowNull: true,
      comment: 'Longitude for seller business location calculation'
    },
    fastFoodDeliveryFee: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: true,
      defaultValue: null,
      comment: 'Admin-only fast food home delivery base fee (KES) for this vendor'
    },

    // Auto-confirm settings for sellers/vendors
    autoConfirmFastFood: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    autoConfirmProducts: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    defaultProductShippingType: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'Default shipping type for auto-confirmed product orders (collected_from_seller or seller_to_warehouse)'
    },
    // Seller preferences - what they sell
    sellsProducts: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
      comment: 'Whether seller sells physical products'
    },
    sellsFastFood: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
      comment: 'Whether seller sells fast food/meals'
    },
    offersServices: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
      comment: 'Whether seller offers services'
    },
    // Personal information fields
    gender: {
      type: DataTypes.ENUM('male', 'female', 'other'),
      allowNull: true
    },
    bio: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    dateOfBirth: {
      type: DataTypes.DATEONLY,
      allowNull: true
    },
    campus: {
      type: DataTypes.STRING,
      allowNull: true
    },
    // Verification fields
    emailVerified: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    phoneVerified: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    nationalIdUrl: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    nationalIdStatus: {
      type: DataTypes.ENUM('none', 'pending', 'approved', 'rejected'),
      defaultValue: 'none'
    },
    nationalIdRejectionReason: {
      type: DataTypes.STRING,
      allowNull: true
    },
    nationalIdNumber: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: 'National ID number provided by user/admin during verification'
    },
    // Access control
    accessRestrictions: {
      type: DataTypes.JSON,
      defaultValue: {
        marketplace: true,
        sellerPortal: false,
        marketingTools: false,
        commissionAccess: false,
        adminPanel: false
      }
    },
    // Ban/deactivation reason
    banReason: {
      type: DataTypes.STRING,
      allowNull: true
    },
    // Additional verification fields
    emailVerificationToken: {
      type: DataTypes.STRING,
      allowNull: true
    },
    phoneVerificationCode: {
      type: DataTypes.STRING,
      allowNull: true
    },
    // Last login tracking
    lastLogin: {
      type: DataTypes.DATE,
      allowNull: true
    },
    profileImage: {
      type: DataTypes.STRING,
      allowNull: true
    },
    profileVisibility: {
      type: DataTypes.ENUM('public', 'private'),
      defaultValue: 'public'
    },
    walletBalance: {
      type: DataTypes.DECIMAL(10, 2),
      defaultValue: 0.00
    },
    loyaltyPoints: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    },
    mustChangePassword: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    tokenVersion: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      comment: 'Increment to invalidate all existing JWTs for this user (force-logout)'
    },
    tokenInvalidatedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      comment: 'Timestamp when tokens were last invalidated'
    }
  }, {
    sequelize,
    timestamps: true,
    paranoid: true, // Enable Soft Deletes
    modelName: 'User',
    tableName: 'User',  // Explicitly set to match the actual table name in the database
  });

  // Returns true if the user meets all verification criteria
  User.isVerifiedCriteriaMet = function (user) {
    const isAdmin = ['admin', 'superadmin', 'super_admin'].includes(user.role) ||
      (user.roles && user.roles.some(r => ['admin', 'superadmin', 'super_admin'].includes(r)));

    if (isAdmin) return true;

    const hasRealEmail = Boolean(
      user.email &&
      !String(user.email).startsWith('noemail_') &&
      !String(user.email).includes('@placeholder.local') &&
      !String(user.email).includes('@comrades360.placeholder')
    );

    const hasRealPhone = Boolean(
      user.phone &&
      !String(user.phone).startsWith('nophone_') &&
      !String(user.phone).startsWith('placeholder-')
    );

    return Boolean(
      hasRealEmail &&
      user.emailVerified &&
      hasRealPhone &&
      user.phoneVerified &&
      user.nationalIdStatus === 'approved'
    );
  };

  /**
   * Returns the effective role for the user - activeRole if set (for superadmin switching), otherwise primary role
   */
  User.getEffectiveRole = function (user) {
    if (!user) return 'customer';
    return user.activeRole || user.role || 'customer';
  };

  /**
   * Get business name for a specific context from the businessNames JSON field
   * @param {Object} user - User instance
   * @param {string} context - Context: 'fastfood', 'product', 'service', or 'kitchen'/'store'/'service' (direct keys)
   * @returns {string} Business name or fallback
   */
  User.getBusinessName = function (user, context = null) {
    if (!user) return 'Unknown Business';

    // Auto-detect context if not provided
    if (!context) {
      if (user.sellsFastFood) context = 'fastfood';
      else if (user.sellsProducts) context = 'product';
      else if (user.offersServices) context = 'service';
      else context = 'default';
    }

    // Map context to JSON key
    const contextMap = {
      fastfood: 'kitchen',
      product: 'store',
      service: 'service',
      default: null
    };

    const key = contextMap[context] || context;
    const names = user.businessNames || {};

    // Try to get the specific name for this context
    if (key && names[key] && names[key].trim()) {
      return names[key].trim();
    }

    // Fallback to any available name in businessNames
    const availableNames = Object.values(names).filter(n => n && n.trim());
    if (availableNames.length > 0) {
      return availableNames[0].trim();
    }

    // Fallback to old businessName field for backward compatibility
    if (user.businessName && user.businessName.trim()) {
      return user.businessName.trim();
    }

    // Final fallback to user name
    return user.name || 'Unnamed Business';
  };

  /**
   * Check if business name exists for a specific context
   * @param {Object} user - User instance
   * @param {string} context - Context: 'fastfood', 'product', 'service'
   * @returns {boolean}
   */
  User.hasBusinessName = function (user, context) {
    if (!user || !user.businessNames) return false;

    const contextMap = {
      fastfood: 'kitchen',
      product: 'store',
      service: 'service'
    };

    const key = contextMap[context] || context;
    const name = user.businessNames[key];

    return !!(name && name.trim());
  };

  /**
   * Get all business names as an object
   * @param {Object} user - User instance
   * @returns {Object} { kitchen, store, service }
   */
  User.getAllBusinessNames = function (user) {
    if (!user || !user.businessNames) return { kitchen: null, store: null, service: null };

    return {
      kitchen: user.businessNames.kitchen || null,
      store: user.businessNames.store || null,
      service: user.businessNames.service || null
    };
  };

  /**
   * Returns true if user is superadmin (checks both role and roles array)
   */
  User.isSuperAdmin = function (user) {
    if (!user) return false;
    const normalize = (r) => String(r || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const userRole = normalize(user.role);
    const userRoles = Array.isArray(user.roles) ? user.roles.map(normalize) : [userRole];
    return userRole === 'superadmin' || userRoles.includes('superadmin') || userRoles.includes('super_admin');
  };

  /**
   * Returns true if a seller has provided all required business location fields.
   * Required fields: businessAddress, businessCounty, businessTown, businessLandmark, businessPhone, businessLat, businessLng
   * Also checks that businessNames has appropriate entries based on seller preferences
   */
  User.isSellerProfileComplete = function (user) {
    if (!user) return false;

    // Superadmins always bypass profile completeness checks
    if (User.isSuperAdmin(user)) return true;

    const requiredFields = [
      'businessAddress',
      'businessCounty',
      'businessTown',
      'businessLandmark',
      'businessPhone',
      'businessLat',
      'businessLng'
    ];

    // Check required location fields
    const locationComplete = requiredFields.every(field => {
      const val = user[field];
      if (val === undefined || val === null) return false;
      if (typeof val === 'string') return val.trim().length > 0;
      return true; // Numbers like Lat/Lng are already checked for null/undefined
    });

    if (!locationComplete) return false;

    // Check that businessNames has entries for enabled categories
    const names = user.businessNames || {};

    if (user.sellsFastFood && (!names.kitchen || !names.kitchen.trim())) {
      return false;
    }

    if (user.sellsProducts && (!names.store || !names.store.trim())) {
      return false;
    }

    if (user.offersServices && (!names.service || !names.service.trim())) {
      return false;
    }

    return true;
  };

  // Instance method to recalculate and save isVerified status
  User.prototype.recalculateIsVerified = async function () {
    const shouldBeVerified = User.isVerifiedCriteriaMet(this);
    if (this.isVerified !== shouldBeVerified) {
      this.isVerified = shouldBeVerified;
      await this.save({ fields: ['isVerified'] });
      return true;
    }
    return false;
  };

  // Define associations
  User.associate = function (models) {
    // A user can have many role applications
    User.hasMany(models.RoleApplication, {
      foreignKey: 'userId',
      as: 'roleApplications'
    });

    // A user can be a reviewer of role applications
    User.hasMany(models.RoleApplication, {
      foreignKey: 'reviewedBy',
      as: 'reviewedApplications'
    });

    // A user has many notifications
    User.hasMany(models.Notification, {
      foreignKey: 'userId',
      as: 'notifications'
    });

    // A user can have many social media accounts (via referralCode)
    User.hasMany(models.SocialMediaAccount, {
      foreignKey: 'userReferralCode',
      sourceKey: 'referralCode',
      as: 'socialMediaAccounts'
    });

    // A user can have many roles
    User.hasMany(models.UserRole, {
      foreignKey: 'userId',
      as: 'userRoles'
    });

    // A user has many login history records
    User.hasMany(models.LoginHistory, {
      foreignKey: 'userId',
      as: 'loginHistory'
    });

    // A delivery agent user has a delivery profile
    User.hasOne(models.DeliveryAgentProfile, {
      foreignKey: 'userId',
      as: 'deliveryProfile'
    });

    // A user has one wallet
    User.hasOne(models.Wallet, {
      foreignKey: 'userId',
      as: 'wallet'
    });

    // Bidirectional associations for Products
    User.hasMany(models.Product, {
      foreignKey: 'sellerId',
      as: 'products'
    });

    User.hasMany(models.Product, {
      foreignKey: 'addedBy',
      as: 'addedProducts'
    });

    // Bidirectional associations for FastFood and Services
    User.hasMany(models.FastFood, {
      foreignKey: 'vendor',
      as: 'vendorProducts'
    });

    User.hasMany(models.Service, {
      foreignKey: 'userId',
      as: 'providedServices'
    });
  };

  return User;
};
