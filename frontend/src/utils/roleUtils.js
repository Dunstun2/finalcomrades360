/**
 * Role utility functions for handling user roles and permissions
 * Supports superadmin role-switching via activeRole field
 */

/**
 * Get the effective role for a user
 * For superadmins with activeRole set, returns the activeRole
 * Otherwise returns the primary role
 * 
 * @param {Object} user - User object from AuthContext
 * @returns {string} - The effective role (activeRole or role)
 */
export const getEffectiveRole = (user) => {
  if (!user) return 'customer';
  
  // If superadmin has switched roles, use activeRole
  if (user.activeRole) {
    return user.activeRole;
  }
  
  // Otherwise use primary role
  return user.role || 'customer';
};

/**
 * Check if user is a superadmin (regardless of activeRole)
 * 
 * @param {Object} user - User object from AuthContext
 * @returns {boolean}
 */
export const isSuperAdmin = (user) => {
  if (!user) return false;
  
  const userRole = user.role?.toLowerCase();
  const userRoles = Array.isArray(user.roles) 
    ? user.roles.map(r => r?.toLowerCase()) 
    : [];
  
  return userRole === 'superadmin' || 
         userRole === 'super_admin' ||
         userRoles.includes('superadmin') || 
         userRoles.includes('super_admin');
};

/**
 * Check if user has a specific role (respects activeRole for superadmins)
 * 
 * @param {Object} user - User object from AuthContext
 * @param {string|string[]} roleOrRoles - Role(s) to check
 * @returns {boolean}
 */
export const hasRole = (user, roleOrRoles) => {
  if (!user) return false;
  
  // Superadmins always have access
  if (isSuperAdmin(user)) return true;
  
  const rolesToCheck = Array.isArray(roleOrRoles) ? roleOrRoles : [roleOrRoles];
  const normalizedRolesToCheck = rolesToCheck.map(r => r?.toLowerCase());
  
  const effectiveRole = getEffectiveRole(user).toLowerCase();
  const userRoles = Array.isArray(user.roles) 
    ? user.roles.map(r => r?.toLowerCase()) 
    : [];
  
  // Check if effective role or any user role matches
  return normalizedRolesToCheck.some(role => 
    effectiveRole === role || userRoles.includes(role)
  );
};

/**
 * Check if user is viewing as a specific role (considers activeRole)
 * Unlike hasRole, this checks the current viewing context
 * 
 * @param {Object} user - User object from AuthContext
 * @param {string} role - Role to check
 * @returns {boolean}
 */
export const isViewingAs = (user, role) => {
  if (!user) return false;
  
  const effectiveRole = getEffectiveRole(user).toLowerCase();
  return effectiveRole === role?.toLowerCase();
};

/**
 * Check if user is an admin (admin or superadmin)
 * 
 * @param {Object} user - User object from AuthContext
 * @returns {boolean}
 */
export const isAdmin = (user) => {
  return hasRole(user, ['admin', 'superadmin', 'super_admin']);
};

/**
 * Check if user is a seller (respects activeRole)
 * 
 * @param {Object} user - User object from AuthContext
 * @returns {boolean}
 */
export const isSeller = (user) => {
  return hasRole(user, 'seller');
};

/**
 * Check if user is a marketer (respects activeRole)
 * 
 * @param {Object} user - User object from AuthContext
 * @returns {boolean}
 */
export const isMarketer = (user) => {
  return hasRole(user, 'marketer');
};

/**
 * Check if user is a delivery agent (respects activeRole)
 * 
 * @param {Object} user - User object from AuthContext
 * @returns {boolean}
 */
export const isDeliveryAgent = (user) => {
  return hasRole(user, ['delivery_agent', 'delivery', 'driver']);
};

/**
 * Get user display information based on their current role context
 * 
 * @param {Object} user - User object from AuthContext
 * @returns {Object} - { displayRole, isSwitched, actualRole }
 */
export const getUserRoleDisplay = (user) => {
  if (!user) {
    return {
      displayRole: 'Guest',
      isSwitched: false,
      actualRole: null
    };
  }
  
  const actualRole = user.role || 'customer';
  const effectiveRole = getEffectiveRole(user);
  const isSwitched = !!user.activeRole && isSuperAdmin(user);
  
  // Format role names for display
  const formatRole = (role) => {
    return role
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  };
  
  return {
    displayRole: formatRole(effectiveRole),
    isSwitched,
    actualRole: formatRole(actualRole)
  };
};

/**
 * Check if user can access a specific dashboard
 * 
 * @param {Object} user - User object from AuthContext
 * @param {string} dashboard - Dashboard name (e.g., 'seller', 'admin', 'marketer')
 * @returns {boolean}
 */
export const canAccessDashboard = (user, dashboard) => {
  if (!user) return false;
  
  const dashboardRoleMap = {
    'admin': ['admin', 'superadmin', 'super_admin'],
    'seller': ['seller'],
    'marketer': ['marketer'],
    'delivery': ['delivery_agent', 'delivery', 'driver'],
    'customer': ['customer'],
    'ops': ['ops_manager'],
    'logistics': ['logistics_manager'],
    'finance': ['finance_manager']
  };
  
  const requiredRoles = dashboardRoleMap[dashboard?.toLowerCase()] || [];
  return hasRole(user, requiredRoles);
};

export default {
  getEffectiveRole,
  isSuperAdmin,
  hasRole,
  isViewingAs,
  isAdmin,
  isSeller,
  isMarketer,
  isDeliveryAgent,
  getUserRoleDisplay,
  canAccessDashboard
};
