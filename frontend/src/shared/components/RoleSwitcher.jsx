import React, { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import {
  User,
  ShoppingBag,
  Megaphone,
  Truck,
  ShieldCheck,
  ChevronDown,
  ChevronRight,
  AlertCircle,
  CheckCircle
} from 'lucide-react';

const RoleSwitcher = ({ className = '', inDropdown = false, onClose = () => { } }) => {
  const { user, switchRole } = useAuth();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [selectedRole, setSelectedRole] = useState(null); // Track manually selected role

  // Normalize helper
  const normalizeRole = (r) => String(r || '').toLowerCase().replace(/[^a-z0-9_]/g, '');

  // Get all user roles (combine role and roles array)
  const rawUserRoles = Array.isArray(user?.roles)
    ? user.roles
    : (typeof user?.roles === 'string'
      ? (() => { try { const parsed = JSON.parse(user.roles); return Array.isArray(parsed) ? parsed : [user.roles]; } catch { return [user.roles]; } })()
      : []);
  const allUserRoles = user?.role ? [user.role, ...rawUserRoles] : rawUserRoles;
  const uniqueUserRoles = [...new Set(allUserRoles.map(normalizeRole).filter(Boolean))]; // Remove duplicates

  // Only superadmin / super_admin can see and access all dashboards
  const isSuperAdmin = uniqueUserRoles.includes('superadmin') || uniqueUserRoles.includes('super_admin');

  // Don't show if user has at most one role (unless superadmin)
  if (uniqueUserRoles.length <= 1 && !isSuperAdmin) return null;

  const allAvailableRoles = [
    { value: 'superadmin', label: 'Super Admin', icon: ShieldCheck, color: 'text-purple-600', path: '/dashboard' },
    { value: 'admin', label: 'Admin', icon: ShieldCheck, color: 'text-purple-600', path: '/dashboard' },
    { value: 'seller', label: 'Seller', icon: ShoppingBag, color: 'text-green-600', path: '/seller' },
    { value: 'marketer', label: 'Marketer', icon: Megaphone, color: 'text-orange-600', path: '/marketing' },
    { value: 'delivery_agent', label: 'Delivery Agent', icon: Truck, color: 'text-indigo-600', path: '/delivery' },
    { value: 'ops_manager', label: 'Operations Manager', icon: ShieldCheck, color: 'text-cyan-600', path: '/ops' },
    { value: 'logistics_manager', label: 'Logistics Manager', icon: Truck, color: 'text-teal-600', path: '/logistics' },
    { value: 'finance_manager', label: 'Finance Manager', icon: ShieldCheck, color: 'text-emerald-600', path: '/finance' },
    { value: 'service_provider', label: 'Service Provider', icon: ShieldCheck, color: 'text-amber-600', path: '/dashboard/service-provider' },
  ];

  // Map legacy 'super_admin' alias to 'superadmin' without promoting plain 'admin'
  const normalizedUserRoles = uniqueUserRoles.map(role =>
    role === 'super_admin' ? 'superadmin' : role
  );

  // Superadmin sees all dashboards; everyone else (including plain admin) sees only the roles they currently hold
  const availableRoles = isSuperAdmin
    ? allAvailableRoles.filter(r => ['superadmin', 'seller', 'marketer', 'delivery_agent', 'ops_manager', 'logistics_manager', 'finance_manager', 'service_provider'].includes(r.value))
    : allAvailableRoles.filter(role => normalizedUserRoles.includes(role.value) && role.value !== 'customer' && role.value !== 'superadmin');

  // If user doesn't have multiple roles to switch between, don't show
  if (availableRoles.length <= 1) return null;

  // No default role - user must choose explicitly
  const effectiveRole = selectedRole; // No automatic default

  // For display purposes when no role is selected
  const currentRoleConfig = effectiveRole
    ? availableRoles.find(r => r.value === effectiveRole)
    : null;

  const handleRoleSwitch = async (targetRole) => {
    setIsLoading(true);
    setFeedback(null);
    setSelectedRole(targetRole); // Set the selected role

    try {
      // Find the target role config for navigation
      const targetRoleConfig = availableRoles.find(r => r.value === targetRole);

      // Navigate IMMEDIATELY before API call to prevent flash of old dashboard
      if (targetRoleConfig?.path) {
        navigate(targetRoleConfig.path);
      }

      // Close dropdown immediately
      setIsCollapsed(true);
      onClose(); // Close parent dropdown if in dropdown mode

      // Then perform the role switch in the background
      const result = await switchRole(targetRole);

      if (result.success) {
        setFeedback({
          type: 'success',
          message: result.message || `Switched to ${targetRole}`
        });
      } else {
        setFeedback({
          type: 'error',
          message: result.message || 'Failed to switch role'
        });
        // If switch failed, we've already navigated, so no need to revert
      }
    } catch (error) {
      setFeedback({
        type: 'error',
        message: 'An error occurred while switching roles'
      });
    } finally {
      setIsLoading(false);
    }
  };

  // If in dropdown mode, render as a collapsible list
  if (inDropdown) {
    return (
      <div className={`${className}`}>
        {/* Collapsible Header */}
        <div className="border-t border-gray-100">
          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="w-full flex items-center justify-between px-4 py-2 hover:bg-gray-50 transition-colors"
          >
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-purple-600" />
              <span className="text-xs font-semibold text-gray-700 uppercase tracking-wider">
                Switch Role
              </span>
            </div>
            {isCollapsed ? (
              <ChevronRight className="w-4 h-4 text-gray-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-gray-400" />
            )}
          </button>
        </div>

        {/* Collapsible Content */}
        {!isCollapsed && (
          <>
            {/* Current Role Indicator - Show when a role is selected */}
            {effectiveRole && (
              <div className="px-4 py-2 bg-purple-50">
                <p className="text-xs text-purple-700">
                  <span className="font-semibold">Currently viewing:</span> {currentRoleConfig?.label}
                </p>
              </div>
            )}

            {/* No role selected message */}
            {!effectiveRole && (
              <div className="px-4 py-2 bg-gray-50 border-b border-gray-100">
                <p className="text-xs text-gray-600">
                  <span className="font-semibold">Select a role</span> to switch dashboards
                </p>
              </div>
            )}

            {/* Feedback Message */}
            {feedback && (
              <div className={`px-4 py-2 flex items-center gap-2 ${feedback.type === 'success' ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'
                }`}>
                {feedback.type === 'success' ? (
                  <CheckCircle className="w-4 h-4 flex-shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                )}
                <p className="text-xs">{feedback.message}</p>
              </div>
            )}

            {/* Role List */}
            <div className="py-1 bg-gray-50">
              {availableRoles.map((role) => {
                const RoleIcon = role.icon;
                const isActive = role.value === effectiveRole;

                return (
                  <button
                    key={role.value}
                    onClick={() => handleRoleSwitch(role.value)}
                    disabled={isLoading}
                    className={`w-full flex items-center gap-3 px-6 py-2 transition-colors ${isActive
                      ? 'bg-purple-100 text-purple-900 cursor-default'
                      : 'hover:bg-white text-gray-700'
                      } ${isLoading ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                  >
                    <RoleIcon className={`w-4 h-4 ${isActive ? 'text-purple-600' : role.color}`} />
                    <div className="flex-1 text-left">
                      <p className="text-sm font-medium">{role.label}</p>
                    </div>
                    {isActive && (
                      <CheckCircle className="w-4 h-4 text-purple-600" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Footer Info */}
            <div className="border-t border-gray-200 px-4 py-2 bg-gray-50">
              <p className="text-xs text-gray-600">
                <span className="font-semibold">Note:</span> {isSuperAdmin ? 'You can access all dashboards' : 'Your available roles'}.
              </p>
            </div>
          </>
        )}
      </div>
    );
  }

  // Standalone mode (original navbar button with its own dropdown)
  return (
    <div className={`relative ${className}`}>
      {/* Trigger Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-lg shadow-md hover:shadow-lg transition-all duration-200 hover:from-purple-700 hover:to-indigo-700"
        disabled={isLoading}
      >
        <ShieldCheck className="w-4 h-4" />
        <span className="font-medium text-sm">
          {effectiveRole ? (
            <>
              <span className="opacity-75 text-xs">Viewing as:</span>{' '}
              {currentRoleConfig?.label}
            </>
          ) : (
            'Choose Role'
          )}
        </span>
        <ChevronDown className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 z-40"
            onClick={() => setIsOpen(false)}
          />

          {/* Dropdown Content */}
          <div className="absolute right-0 mt-2 w-64 bg-white rounded-lg shadow-xl border border-gray-200 z-50 overflow-hidden">
            {/* Header */}
            <div className="bg-gradient-to-r from-purple-600 to-indigo-600 text-white px-4 py-3">
              <p className="text-xs font-medium opacity-90">Role Switcher</p>
              <p className="text-sm font-semibold">{effectiveRole ? 'Currently viewing' : 'Select a dashboard'}</p>
            </div>

            {/* Current selection info */}
            {effectiveRole && (
              <div className="px-4 py-2 bg-purple-50 border-b border-purple-100">
                <p className="text-xs text-purple-700">
                  <span className="font-semibold">Viewing as:</span> {currentRoleConfig?.label}
                </p>
              </div>
            )}

            {/* No role selected message */}
            {!effectiveRole && (
              <div className="px-4 py-2 bg-gray-50 border-b border-gray-100">
                <p className="text-xs text-gray-600">
                  <span className="font-semibold">Select a dashboard</span> to get started
                </p>
              </div>
            )}

            {/* Feedback Message */}
            {feedback && (
              <div className={`px-4 py-2 flex items-center gap-2 ${feedback.type === 'success' ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'
                }`}>
                {feedback.type === 'success' ? (
                  <CheckCircle className="w-4 h-4 flex-shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                )}
                <p className="text-xs">{feedback.message}</p>
              </div>
            )}

            {/* Role List */}
            <div className="py-2">
              {availableRoles.map((role) => {
                const RoleIcon = role.icon;
                const isActive = role.value === effectiveRole;

                return (
                  <button
                    key={role.value}
                    onClick={() => handleRoleSwitch(role.value)}
                    disabled={isLoading}
                    className={`w-full flex items-center gap-3 px-4 py-3 transition-colors ${isActive
                      ? 'bg-purple-50 text-purple-900'
                      : 'hover:bg-gray-50 text-gray-700'
                      } ${isLoading ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                  >
                    <RoleIcon className={`w-5 h-5 ${isActive ? 'text-purple-600' : role.color}`} />
                    <div className="flex-1 text-left">
                      <p className="text-sm font-medium">{role.label}</p>
                      {(role.value === 'superadmin' || role.value === 'admin') && (
                        <p className="text-xs opacity-70">Admin dashboard</p>
                      )}
                    </div>
                    {isActive && (
                      <CheckCircle className="w-5 h-5 text-purple-600" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Footer Info */}
            <div className="border-t border-gray-200 px-4 py-3 bg-gray-50">
              <p className="text-xs text-gray-600">
                <span className="font-semibold">Tip:</span> {isSuperAdmin ? 'You can access all dashboards anytime' : 'Switch between your available roles anytime'}.
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default RoleSwitcher;
