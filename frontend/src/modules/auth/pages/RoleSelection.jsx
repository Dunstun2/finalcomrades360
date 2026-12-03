import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import {
  ShoppingBag,
  Megaphone,
  Truck,
  ShieldCheck,
  Home,
  ArrowRight,
  Zap,
} from 'lucide-react';

export default function RoleSelection() {
  const { user, switchRole } = useAuth();
  const navigate = useNavigate();
  const [selectedRole, setSelectedRole] = useState(null);
  const [isLoading, setIsLoading] = useState(false);

  // Redirect if no user or only one role
  useEffect(() => {
    if (!user) {
      navigate('/login', { replace: true });
      return;
    }

    // Get available roles (non-customer roles)
    const availableRoles = Array.isArray(user?.roles)
      ? user.roles.filter(r => r !== 'customer')
      : [];

    // If user only has customer role, redirect to home
    if (availableRoles.length === 0) {
      navigate('/', { replace: true });
      return;
    }

    // If only one non-customer role, go directly to that dashboard
    if (availableRoles.length === 1) {
      handleRoleSelect(availableRoles[0]);
      return;
    }
  }, [user, navigate]);

  const roleConfig = {
    seller: {
      label: 'Seller',
      icon: ShoppingBag,
      color: 'from-green-400 to-green-600',
      description: 'Manage your products and orders',
      path: '/seller',
    },
    marketer: {
      label: 'Marketer',
      icon: Megaphone,
      color: 'from-orange-400 to-orange-600',
      description: 'Run marketing campaigns',
      path: '/marketing',
    },
    delivery_agent: {
      label: 'Delivery Agent',
      icon: Truck,
      color: 'from-indigo-400 to-indigo-600',
      description: 'Manage deliveries',
      path: '/delivery',
    },
    admin: {
      label: 'Admin',
      icon: ShieldCheck,
      color: 'from-red-400 to-red-600',
      description: 'Admin dashboard',
      path: '/dashboard',
    },
    superadmin: {
      label: 'Super Admin',
      icon: ShieldCheck,
      color: 'from-purple-400 to-purple-600',
      description: 'Super admin dashboard',
      path: '/dashboard',
    },
    super_admin: {
      label: 'Super Admin',
      icon: ShieldCheck,
      color: 'from-purple-400 to-purple-600',
      description: 'Super admin dashboard',
      path: '/dashboard',
    },
    finance_manager: {
      label: 'Finance Manager',
      icon: ShieldCheck,
      color: 'from-emerald-400 to-emerald-600',
      description: 'Manage finances',
      path: '/finance',
    },
    logistics_manager: {
      label: 'Logistics Manager',
      icon: Truck,
      color: 'from-cyan-400 to-cyan-600',
      description: 'Manage logistics',
      path: '/dashboard/orders',
    },
    ops_manager: {
      label: 'Operations Manager',
      icon: ShieldCheck,
      color: 'from-teal-400 to-teal-600',
      description: 'Manage operations',
      path: '/ops',
    },
    service_provider: {
      label: 'Service Provider',
      icon: Zap,
      color: 'from-amber-400 to-amber-600',
      description: 'Manage services',
      path: '/dashboard/service-provider',
    },
  };

  const getAvailableRoles = () => {
    if (!user) return [];

    const roles = Array.isArray(user.roles) ? user.roles : [];
    // Filter out customer role and get unique roles
    return [...new Set(roles)].filter(r => r !== 'customer' && roleConfig[r]);
  };

  const handleRoleSelect = async (role) => {
    setIsLoading(true);
    setSelectedRole(role);
    try {
      // Switch to the selected role
      const result = await switchRole(role);

      if (result.success) {
        const config = roleConfig[role];
        navigate(config.path, { replace: true });
      } else {
        console.error('Failed to switch role:', result.message);
        setIsLoading(false);
        setSelectedRole(null);
      }
    } catch (error) {
      console.error('Error switching role:', error);
      setIsLoading(false);
      setSelectedRole(null);
    }
  };

  const handleSkip = () => {
    // Skip role selection and go to home
    navigate('/', { replace: true });
  };

  const availableRoles = getAvailableRoles();

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-purple-50 to-pink-50 flex items-center justify-center p-4">
      <div className="max-w-2xl w-full">
        {/* Header */}
        <div className="text-center mb-12">
          <h1 className="text-4xl font-black text-gray-900 mb-4">
            Welcome, {user?.name || 'User'}! 👋
          </h1>
          <p className="text-xl text-gray-600">
            You have access to multiple dashboards. Select one to get started.
          </p>
        </div>

        {/* Role Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          {availableRoles.map((role) => {
            const config = roleConfig[role];
            const Icon = config.icon;
            const isSelected = selectedRole === role;

            return (
              <button
                key={role}
                onClick={() => handleRoleSelect(role)}
                disabled={isLoading}
                className={`group relative overflow-hidden rounded-2xl p-6 text-left transition-all duration-300 transform hover:scale-105 ${isSelected
                    ? `bg-gradient-to-br ${config.color} text-white shadow-2xl`
                    : 'bg-white text-gray-900 shadow-lg hover:shadow-xl border-2 border-transparent'
                  } ${isLoading ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
              >
                {/* Background Gradient Effect */}
                <div
                  className={`absolute inset-0 opacity-0 group-hover:opacity-10 transition-opacity ${isSelected ? '' : `bg-gradient-to-br ${config.color}`
                    }`}
                />

                {/* Content */}
                <div className="relative z-10 flex items-start justify-between mb-4">
                  <div className={`p-3 rounded-lg ${isSelected
                      ? 'bg-white/20'
                      : `bg-gradient-to-br ${config.color}`
                    }`}>
                    <Icon className={`w-6 h-6 ${isSelected ? 'text-white' : 'text-transparent'} group-hover:text-transparent transition-colors`} />
                  </div>
                  {isSelected && (
                    <div className="animate-pulse">
                      <div className="w-3 h-3 bg-white rounded-full" />
                    </div>
                  )}
                </div>

                {/* Text */}
                <h3 className={`text-lg font-bold mb-2 ${isSelected ? 'text-white' : 'text-gray-900'}`}>
                  {config.label}
                </h3>
                <p className={`text-sm mb-4 ${isSelected ? 'text-white/90' : 'text-gray-600'}`}>
                  {config.description}
                </p>

                {/* Arrow */}
                <div className={`flex items-center gap-2 text-sm font-semibold transition-transform group-hover:translate-x-1 ${isSelected ? 'text-white' : 'text-blue-600'
                  }`}>
                  Enter <ArrowRight className="w-4 h-4" />
                </div>
              </button>
            );
          })}
        </div>

        {/* Skip Option */}
        <div className="text-center">
          <button
            onClick={handleSkip}
            disabled={isLoading}
            className="text-gray-600 hover:text-gray-900 font-medium transition-colors disabled:opacity-50"
          >
            <Home className="w-5 h-5 inline mr-2" />
            Skip for now and go to home
          </button>
        </div>

        {/* Footer Info */}
        <div className="mt-12 p-6 bg-blue-50 rounded-xl border border-blue-100">
          <p className="text-sm text-gray-700 text-center">
            💡 <span className="font-semibold">Tip:</span> You can switch between your roles anytime using the role switcher in the navigation menu.
          </p>
        </div>
      </div>
    </div>
  );
}
