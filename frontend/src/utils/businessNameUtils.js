/**
 * Business Name Utilities (Frontend) - JSON Field Version
 * Handles contextual labeling for seller business identities
 * 
 * businessNames JSON field stores separate names for each category:
 * - kitchen: Kitchen Name (for fastfood sellers)
 * - store: Business/Store Name (for product sellers)
 * - service: Service Provider Name (for service sellers)
 */

/**
 * Get the appropriate label for businessName based on context
 * @param {string} context - 'fastfood', 'product', 'service'
 * @returns {Object} Label info
 */
export function getBusinessNameLabel(context = 'default') {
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
 * Get context key mapping for businessNames JSON field
 */
export function getContextKey(context) {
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
export function getBusinessName(user, context = null) {
  if (!user) return 'Unknown Business';

  // Auto-detect context if not provided
  if (!context) {
    if (user.sellsFastFood) context = 'fastfood';
    else if (user.sellsProducts) context = 'product';
    else if (user.offersServices) context = 'service';
    else context = 'default';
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
export function hasBusinessName(user, context) {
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
export function getAllBusinessNames(user) {
  if (!user || !user.businessNames) return { kitchen: null, store: null, service: null };

  return {
    kitchen: user.businessNames.kitchen || null,
    store: user.businessNames.store || null,
    service: user.businessNames.service || null
  };
}

/**
 * Validate business name
 * @param {string} businessName 
 * @param {string} context 
 * @returns {Object} { valid: boolean, message: string }
 */
export function validateBusinessName(businessName, context = 'default') {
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
 * Detect business context from current route/page
 * @param {string} pathname - Current location pathname
 * @returns {string} Context: 'fastfood', 'product', 'service', or 'default'
 */
export function detectContextFromRoute(pathname) {
  if (!pathname) return 'default';

  const path = pathname.toLowerCase();

  if (path.includes('fastfood') || path.includes('fast-food') || path.includes('kitchen')) {
    return 'fastfood';
  }

  if (path.includes('product') || path.includes('store') || path.includes('shop')) {
    return 'product';
  }

  if (path.includes('service') || path.includes('provider')) {
    return 'service';
  }

  return 'default';
}

/**
 * Get contextual business name component for display
 * @param {Object} user 
 * @param {string} context 
 * @returns {Object} { name: string, icon: string, label: string }
 */
export function getBusinessNameDisplay(user, context = 'default') {
  const labelInfo = getBusinessNameLabel(context);
  const name = getBusinessName(user, context);

  return {
    name,
    icon: labelInfo.icon,
    label: labelInfo.shortLabel,
    fullLabel: labelInfo.label
  };
}

/**
 * Format business name for display (backward compatibility)
 * @param {string} businessName 
 * @param {Object} user 
 * @returns {string}
 */
export function formatBusinessName(businessName, user = null) {
  if (businessName && businessName.trim()) {
    return businessName.trim();
  }

  if (user?.name) {
    return user.name;
  }

  return 'Unnamed Business';
}
