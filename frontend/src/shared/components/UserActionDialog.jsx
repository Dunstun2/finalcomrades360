import React, { useState } from 'react';
import './UserActionDialog.css';
import {
  FaEye,
  FaEdit,
  FaComments,
  FaBan,
  FaTrash,
  FaTrashRestore,
  FaUserSecret,
  FaTimes,
  FaCheck,
  FaPhone,
  FaSms,
  FaEnvelope,
  FaShieldAlt,
  FaExclamationTriangle,
  FaHistory,
} from 'react-icons/fa';

/**
 * Universal User Action Dialog Component
 * Provides a comprehensive action menu for user/seller/delivery agent management
 * 
 * @param {Object} props
 * @param {boolean} props.isOpen - Dialog visibility state
 * @param {Function} props.onClose - Close dialog handler
 * @param {Object} props.user - User/Seller/Agent object
 * @param {Object} props.actions - Available actions configuration
 * @param {string} props.roleType - Type of user: 'user', 'seller', 'delivery_agent', etc.
 */
export default function UserActionDialog({ isOpen, onClose, user, actions = {}, roleType = 'user' }) {
  const [loading, setLoading] = useState(false);

  if (!isOpen || !user) return null;

  // Helper to handle action with loading state
  const handleAction = async (actionFn) => {
    if (!actionFn) return;

    try {
      setLoading(true);
      await actionFn();
      onClose();
    } catch (error) {
      console.error('Action failed:', error);
    } finally {
      setLoading(false);
    }
  };

  // Determine user status and display info
  const getStatusInfo = () => {
    if (roleType === 'seller') {
      return {
        isSuspended: user.isSellerSuspended,
        isDeleted: user.isDeactivated,
        statusText: user.isSellerSuspended ? 'Suspended' : user.isDeactivated ? 'Deactivated' : 'Active',
        statusColor: user.isSellerSuspended || user.isDeactivated ? 'red' : 'green',
      };
    } else {
      return {
        isSuspended: user.isFrozen,
        isDeleted: user.isDeleted,
        statusText: user.isFrozen ? 'Frozen' : user.isDeleted ? 'Deleted' : 'Active',
        statusColor: user.isFrozen || user.isDeleted ? 'red' : 'green',
      };
    }
  };

  const statusInfo = getStatusInfo();

  // Get display name based on role type
  const getDisplayName = () => {
    if (roleType === 'seller') {
      return [
        user.businessNames?.kitchen,
        user.businessNames?.store,
        user.businessNames?.service,
        user.businessName,
      ].find(n => n) || user.name;
    }
    return user.name;
  };

  const displayName = getDisplayName();

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto transform transition-all">
        {/* Header */}
        <div className="sticky top-0 bg-gradient-to-r from-blue-600 to-blue-700 text-white p-6 rounded-t-2xl z-10">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center text-white font-black text-2xl uppercase border-2 border-white/30">
                {user.name?.charAt(0) || '?'}
              </div>
              <div>
                <h2 className="text-2xl font-bold">{user.name}</h2>
                <p className="text-blue-100 text-sm">{displayName !== user.name ? displayName : user.email}</p>
              </div>
            </div>
            <button
              onClick={onClose}
              disabled={loading}
              className="p-2 hover:bg-white/20 rounded-lg transition-all text-white"
            >
              <FaTimes className="w-6 h-6" />
            </button>
          </div>

          {/* Quick Status Bar */}
          <div className="mt-4 flex items-center gap-3 text-sm">
            <div className={`px-3 py-1 rounded-full font-semibold ${statusInfo.statusColor === 'green'
                ? 'bg-green-500/20 text-green-100 border border-green-400/30'
                : 'bg-red-500/20 text-red-100 border border-red-400/30'
              }`}>
              {statusInfo.statusText}
            </div>
            {user.emailVerified && (
              <div className="px-3 py-1 rounded-full bg-white/20 text-white text-xs font-medium flex items-center gap-1">
                <FaCheck className="w-3 h-3" /> Email Verified
              </div>
            )}
            {user.phoneVerified && (
              <div className="px-3 py-1 rounded-full bg-white/20 text-white text-xs font-medium flex items-center gap-1">
                <FaCheck className="w-3 h-3" /> Phone Verified
              </div>
            )}
          </div>
        </div>

        {/* Body - Action Grid */}
        <div className="p-6 space-y-6">
          {/* Primary Actions Section */}
          <div>
            <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-3">Primary Actions</h3>
            <div className="grid grid-cols-2 gap-3">
              {/* View Details */}
              {actions.onView && (
                <ActionButton
                  icon={<FaEye className="w-5 h-5" />}
                  label="View Details"
                  description="See full profile"
                  color="blue"
                  onClick={() => handleAction(actions.onView)}
                  disabled={loading}
                />
              )}

              {/* Edit User */}
              {actions.onEdit && (
                <ActionButton
                  icon={<FaEdit className="w-5 h-5" />}
                  label="Edit Profile"
                  description="Modify user data"
                  color="green"
                  onClick={() => handleAction(actions.onEdit)}
                  disabled={loading}
                />
              )}

              {/* Impersonate */}
              {actions.onImpersonate && (
                <ActionButton
                  icon={<FaUserSecret className="w-5 h-5" />}
                  label="Impersonate"
                  description="Log in as user"
                  color="purple"
                  onClick={() => handleAction(actions.onImpersonate)}
                  disabled={loading}
                />
              )}

              {/* Message User */}
              {actions.onMessage && (
                <ActionButton
                  icon={<FaComments className="w-5 h-5" />}
                  label="Message"
                  description="Send a message"
                  color="indigo"
                  onClick={() => handleAction(actions.onMessage)}
                  disabled={loading}
                />
              )}
            </div>
          </div>

          {/* Communication Section */}
          {(actions.onSendEmail || actions.onSendSMS || actions.onCall) && (
            <div>
              <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-3">Communication</h3>
              <div className="grid grid-cols-3 gap-3">
                {actions.onSendEmail && (
                  <ActionButton
                    icon={<FaEnvelope className="w-4 h-4" />}
                    label="Email"
                    color="gray"
                    size="small"
                    onClick={() => handleAction(actions.onSendEmail)}
                    disabled={loading}
                  />
                )}
                {actions.onSendSMS && (
                  <ActionButton
                    icon={<FaSms className="w-4 h-4" />}
                    label="SMS"
                    color="gray"
                    size="small"
                    onClick={() => handleAction(actions.onSendSMS)}
                    disabled={loading}
                  />
                )}
                {actions.onCall && (
                  <ActionButton
                    icon={<FaPhone className="w-4 h-4" />}
                    label="Call"
                    color="gray"
                    size="small"
                    onClick={() => handleAction(actions.onCall)}
                    disabled={loading}
                  />
                )}
              </div>
            </div>
          )}

          {/* Account Management Section */}
          {(actions.onFreeze || actions.onUnfreeze || actions.onSuspend || actions.onReactivate) && (
            <div>
              <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-3">Account Management</h3>
              <div className="grid grid-cols-2 gap-3">
                {/* Freeze/Unfreeze */}
                {!statusInfo.isSuspended && actions.onFreeze && (
                  <ActionButton
                    icon={<FaBan className="w-5 h-5" />}
                    label="Freeze Account"
                    description="Suspend access"
                    color="yellow"
                    onClick={() => handleAction(actions.onFreeze)}
                    disabled={loading}
                  />
                )}
                {statusInfo.isSuspended && actions.onUnfreeze && (
                  <ActionButton
                    icon={<FaCheck className="w-5 h-5" />}
                    label="Unfreeze Account"
                    description="Restore access"
                    color="green"
                    onClick={() => handleAction(actions.onUnfreeze)}
                    disabled={loading}
                  />
                )}

                {/* Suspend/Reactivate (for sellers) */}
                {roleType === 'seller' && !statusInfo.isSuspended && actions.onSuspend && (
                  <ActionButton
                    icon={<FaBan className="w-5 h-5" />}
                    label="Suspend Seller"
                    description="Suspend dashboard access"
                    color="yellow"
                    onClick={() => handleAction(actions.onSuspend)}
                    disabled={loading}
                  />
                )}
                {roleType === 'seller' && statusInfo.isSuspended && actions.onReactivate && (
                  <ActionButton
                    icon={<FaCheck className="w-5 h-5" />}
                    label="Reactivate Seller"
                    description="Restore dashboard access"
                    color="green"
                    onClick={() => handleAction(actions.onReactivate)}
                    disabled={loading}
                  />
                )}

                {/* View History */}
                {actions.onViewHistory && (
                  <ActionButton
                    icon={<FaHistory className="w-5 h-5" />}
                    label="View History"
                    description="Activity logs"
                    color="gray"
                    onClick={() => handleAction(actions.onViewHistory)}
                    disabled={loading}
                  />
                )}
              </div>
            </div>
          )}

          {/* Verification Section */}
          {(actions.onVerifyEmail || actions.onVerifyPhone) && (
            <div>
              <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-3">Verification</h3>
              <div className="grid grid-cols-2 gap-3">
                {actions.onVerifyEmail && !user.emailVerified && (
                  <ActionButton
                    icon={<FaShieldAlt className="w-5 h-5" />}
                    label="Verify Email"
                    description="Force verification"
                    color="blue"
                    onClick={() => handleAction(actions.onVerifyEmail)}
                    disabled={loading}
                  />
                )}
                {actions.onVerifyPhone && !user.phoneVerified && (
                  <ActionButton
                    icon={<FaShieldAlt className="w-5 h-5" />}
                    label="Verify Phone"
                    description="Force verification"
                    color="blue"
                    onClick={() => handleAction(actions.onVerifyPhone)}
                    disabled={loading}
                  />
                )}
              </div>
            </div>
          )}

          {/* Danger Zone */}
          {(actions.onDelete || actions.onRestore) && (
            <div>
              <h3 className="text-sm font-bold text-red-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                <FaExclamationTriangle /> Danger Zone
              </h3>
              <div className="border-2 border-red-200 rounded-xl p-4 bg-red-50 space-y-3">
                {!statusInfo.isDeleted && actions.onDelete && (
                  <ActionButton
                    icon={<FaTrash className="w-5 h-5" />}
                    label="Archive User"
                    description="Remove from active users"
                    color="red"
                    fullWidth
                    onClick={() => handleAction(actions.onDelete)}
                    disabled={loading}
                  />
                )}
                {statusInfo.isDeleted && actions.onRestore && (
                  <ActionButton
                    icon={<FaTrashRestore className="w-5 h-5" />}
                    label="Restore User"
                    description="Recover deleted user"
                    color="green"
                    fullWidth
                    onClick={() => handleAction(actions.onRestore)}
                    disabled={loading}
                  />
                )}
              </div>
            </div>
          )}

          {/* User Info Summary */}
          <div className="bg-gray-50 rounded-xl p-4 border border-gray-200">
            <h3 className="text-sm font-bold text-gray-700 mb-3">Quick Info</h3>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <span className="text-gray-500">Email:</span>
                <p className="font-medium text-gray-900 truncate">{user.email}</p>
              </div>
              <div>
                <span className="text-gray-500">Phone:</span>
                <p className="font-medium text-gray-900">{user.phone}</p>
              </div>
              {user.role && (
                <div>
                  <span className="text-gray-500">Role:</span>
                  <p className="font-medium text-gray-900 capitalize">{user.role}</p>
                </div>
              )}
              {user.referralCode && (
                <div>
                  <span className="text-gray-500">Referral Code:</span>
                  <p className="font-medium text-gray-900">{user.referralCode}</p>
                </div>
              )}
              {roleType === 'seller' && user.wallet && (
                <div className="col-span-2">
                  <span className="text-gray-500">Sales Balance:</span>
                  <p className="font-bold text-green-600 text-lg">
                    KES {(user.wallet?.successBalance || 0).toLocaleString()}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="sticky bottom-0 bg-gray-50 px-6 py-4 border-t border-gray-200 rounded-b-2xl flex justify-end">
          <button
            onClick={onClose}
            disabled={loading}
            className="px-6 py-2.5 bg-gray-200 hover:bg-gray-300 text-gray-700 font-semibold rounded-lg transition-colors disabled:opacity-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

// Action Button Component
function ActionButton({
  icon,
  label,
  description,
  color = 'blue',
  size = 'normal',
  fullWidth = false,
  onClick,
  disabled
}) {
  const colorClasses = {
    blue: 'bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200 hover:border-blue-300',
    green: 'bg-green-50 hover:bg-green-100 text-green-700 border-green-200 hover:border-green-300',
    red: 'bg-red-50 hover:bg-red-100 text-red-700 border-red-200 hover:border-red-300',
    yellow: 'bg-yellow-50 hover:bg-yellow-100 text-yellow-700 border-yellow-200 hover:border-yellow-300',
    purple: 'bg-purple-50 hover:bg-purple-100 text-purple-700 border-purple-200 hover:border-purple-300',
    indigo: 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200 hover:border-indigo-300',
    gray: 'bg-gray-50 hover:bg-gray-100 text-gray-700 border-gray-200 hover:border-gray-300',
  };

  const sizeClasses = size === 'small' ? 'p-3' : 'p-4';

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`
        ${fullWidth ? 'w-full' : ''}
        ${sizeClasses}
        ${colorClasses[color]}
        border-2 rounded-xl transition-all
        disabled:opacity-50 disabled:cursor-not-allowed
        hover:shadow-md hover:scale-105 active:scale-95
        flex items-start gap-3 text-left
      `}
    >
      <div className="mt-0.5">{icon}</div>
      <div className="flex-1 min-w-0">
        <div className="font-bold text-sm">{label}</div>
        {description && size === 'normal' && (
          <div className="text-xs opacity-75 mt-0.5">{description}</div>
        )}
      </div>
    </button>
  );
}
