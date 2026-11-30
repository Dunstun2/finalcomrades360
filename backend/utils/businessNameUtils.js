/**
 * Business Name Utilities - JSON Field Version
 * Handles contextual labeling for seller business identities
 * 
 * businessNames JSON field stores separate names for each category:
 * - kitchen: Kitchen Name (for fastfood sellers)
 * - store: Business/Store Name (for product sellers)
 * - service: Service Provider Name (for service sellers)
 */

/**
 * Get the appropriate label for businessName based on seller's primary business type
 * @param {string} context - 'fastfood', 'product', 'service', or auto-detect from user
 * @param {Object} user - User object (optional, for auto-detection)
 * @returns {Object} Label info
 */
function getBusinessNameLabel(context = null, user = null) {
  // Auto-detect context from user if not provided
  if (!context && user) {
    context = detectBusinessContext(user);
  }

  const labels = {
    fastfood: {
      label: 'Kitchen Name',
      shortLabel: 'Kitchen',
      placeholder: 'e.g., Mama\'s Kitchen, Joe\'s BBQ',
      description: 'Your kitchen or food business name that customers will see',
      helpText: 'This is the name customers will see when browsing your fastfood items',
      icon: '👨‍🍳',
      required: true,
      examples: ['Mama\'s Kitchen', 'Urban Grill', 'Spice Corner', 'Joe\'s BBQ']
    },
    product: {
      label: 'Business / Store Name',
      shortLabel: 'Store',
      placeholder: 'e.g., Tech Shop Kenya, Fashion Hub',
      description: 'Your store or business name that customers will see',
      helpText: 'This is the name customers will see when browsing your products',
      icon: '🏪',
      required: true,
      examples: ['Tech Shop Kenya', 'Fashion Hub', 'Green Mart', 'Quality Electronics']
    },
    service: {
      label: 'Service Provider Name',
      shortLabel: 'Provider',
      placeholder: 'e.g., QuickFix Plumbing, Clean Pro',
      description: 'Your service provider name that customers will see',
      helpText: 'This is the name customers will see when browsing your services',
      icon: '🔧',
      required: true,
      examples: ['QuickFix Plumbing', 'Clean Pro Services', 'TechRepair Hub', 'Home Care']
    },
    default: {
      label: 'Business Name',
      shortLabel: 'Business',
      placeholder: 'e.g., Your Business Name',
      description: 'Your business name that customers will see',
      helpText: 'This is the name customers will see on the platform',
      icon: '💼',
      required: true,
      examples: ['My Business', 'Professional Services', 'Quality Products']
    }
  };

  return labels[context] || labels.default;
}

/**
 * Detect primary business context from user's activities
 * @param {Object} user - User object
 * @returns {string} Context: 'fastfood', 'product', 'service', or 'default'
 */
function detectBusinessContext(user) {
  if (!user) return 'default';

  // Priority order: fastfood > products > services
  if (user.sellsFastFood) return 'fastfood';
  if (user.sellsProducts) return 'product';
  if (user.offersServices) return 'service';

  return 'default';
}

/**
 * Get context key mapping for businessNames JSON field
 */
function getContextKey(context) {
  const keyMap = {
    fastfood: 'kitchen',
    product: 'store',
    service: 'service',
    default: null
  };

  return keyMap[context] || context;
}

/**
 * Get business name from JSON field
 * @param {Object} user - User object
 * @param {string} context - Context: 'fastfood', 'product', 'service'
 * @returns {string}
 */
function getBusinessName(user, context = null) {
  if (!user) return 'Unknown Business';

  // Auto-detect context if not provided
  if (!context) {
    context = detectBusinessContext(user);
  }

  const key = getContextKey(context);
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
}

/**
 * Check if business name exists for context
 * @param {Object} user 
 * @param {string} context 
 * @returns {boolean}
 */
function hasBusinessName(user, context) {
  if (!user || !user.businessNames) return false;

  const key = getContextKey(context);
  const name = user.businessNames[key];

  return !!(name && name.trim());
}

/**
 * Get all business names as an object
 * @param {Object} user 
 * @returns {Object} { kitchen, store, service }
 */
function getAllBusinessNames(user) {
  if (!user || !user.businessNames) return { kitchen: null, store: null, service: null };

  return {
    kitchen: user.businessNames.kitchen || null,
    store: user.businessNames.store || null,
    service: user.businessNames.service || null
  };
}

/**
 * Validate business name based on context
 * @param {string} businessName 
 * @param {string} context 
 * @returns {Object} { valid: boolean, message: string }
 */
function validateBusinessName(businessName, context = null) {
  if (!businessName || typeof businessName !== 'string') {
    const label = getBusinessNameLabel(context).label;
    return {
      valid: false,
      message: `${label} is required`
    };
  }

  const trimmed = businessName.trim();

  if (trimmed.length < 2) {
    return {
      valid: false,
      message: 'Business name must be at least 2 characters'
    };
  }

  if (trimmed.length > 100) {
    return {
      valid: false,
      message: 'Business name must not exceed 100 characters'
    };
  }

  return {
    valid: true,
    message: 'Valid'
  };
}

/**
 * Validate business names based on enabled categories
 * @param {Object} user 
 * @returns {Object} { valid: boolean, errors: Array }
 */
function validateBusinessNames(user) {
  const errors = [];
  const names = user.businessNames || {};

  if (user.sellsFastFood && (!names.kitchen || !names.kitchen.trim())) {
    errors.push({ field: 'kitchen', message: 'Kitchen name is required for fast food' });
  }

  if (user.sellsProducts && (!names.store || !names.store.trim())) {
    errors.push({ field: 'store', message: 'Store name is required for products' });
  }

  if (user.offersServices && (!names.service || !names.service.trim())) {
    errors.push({ field: 'service', message: 'Service provider name is required' });
  }

  // Validate length for existing names
  Object.entries(names).forEach(([key, value]) => {
    if (value && value.trim()) {
      const validation = validateBusinessName(value, key);
      if (!validation.valid) {
        errors.push({ field: key, message: validation.message });
      }
    }
  });

  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Format business name for display (backward compatibility)
 * @param {string} businessName 
 * @param {Object} user 
 * @returns {string}
 */
function formatBusinessNameForDisplay(businessName, user = null) {
  if (businessName && businessName.trim()) {
    return businessName.trim();
  }

  // Fallback to user's name if businessName not set
  if (user && user.name) {
    return user.name;
  }

  return 'Unnamed Business';
}

module.exports = {
  getBusinessNameLabel,
  detectBusinessContext,
  getContextKey,
  getBusinessName,
  hasBusinessName,
  getAllBusinessNames,
  validateBusinessName,
  validateBusinessNames,
  formatBusinessNameForDisplay
};
