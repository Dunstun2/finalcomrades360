import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import api from '@/shared/services/api';
import { joinUserRoom } from '@/shared/services/socket';

const AuthContext = createContext(null);

// Prevent Strict Mode from calling checkAuth twice
let _authChecked = false;

// Read stored user synchronously — app renders immediately with this
function getStoredUser() {
  try {
    const raw = localStorage.getItem('user');
    if (raw) return JSON.parse(raw);
  } catch { }
  return null;
}

export const AuthProvider = ({ children }) => {
  // Initialize from localStorage instantly — no waiting for /auth/me
  const [user, setUser] = useState(() => getStoredUser());
  const [loading, setLoading] = useState(false); // No longer blocks render
  const [error, setError] = useState(null);
  const [verificationRequired, setVerificationRequired] = useState(false);
  const [verificationMessage, setVerificationMessage] = useState('');

  // Helper to normalize user data with activeRole and effectiveRole
  const normalizeUserData = (userData) => {
    return {
      ...userData,
      role: userData.role || 'customer',
      roles: Array.isArray(userData.roles) ? userData.roles : (userData.role ? [userData.role] : ['customer']),
      activeRole: userData.activeRole || null,
      effectiveRole: userData.activeRole || userData.role || 'customer'
    };
  };
  useEffect(() => {
    // Validate session in background — doesn't block UI
    const checkAuth = async () => {
      const token = localStorage.getItem('token');
      if (!token) {
        setUser(null);
        return;
      }

      try {
        console.log('[AuthContext] Background session check...');
        const t0 = performance.now();
        const response = await api.get('/auth/me');
        console.log(`[AuthContext] /auth/me done in ${(performance.now() - t0).toFixed(0)}ms`);
        const userData = response.data;
        const sessionUser = normalizeUserData(userData);
        setUser(sessionUser);
        localStorage.setItem('user', JSON.stringify(sessionUser));
        joinUserRoom(sessionUser.id);

        const userRoles = Array.isArray(userData.roles) ? userData.roles : [userData.role || 'customer'];
        const isAdmin = userRoles.some(r => ['admin', 'superadmin', 'super_admin'].includes(r));
        const hasSpecialistRole = userRoles.some(r => !['customer', 'fastfood_worker', 'admin', 'superadmin', 'super_admin'].includes(r));

        if (hasSpecialistRole && !isAdmin && !userData.isVerified) {
          setVerificationRequired(true);
          setVerificationMessage('Account verification required. Please complete your role application approval.');
        } else {
          setVerificationRequired(false);
          setVerificationMessage('');
        }
      } catch (error) {
        console.error('[AuthContext] Session check failed:', error.message);

        if (error.response?.status === 401 || error.response?.status === 403) {
          // Token expired or invalid — clear session
          const is403Verification = error.response?.status === 403 && error.response?.data?.message?.includes('verification');
          if (is403Verification) {
            setVerificationRequired(true);
            setVerificationMessage(error.response.data.message);
          } else {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            sessionStorage.clear();
            setUser(null);
          }
        }
        // For network errors (5xx, timeout) — keep existing user state; they're already logged in
      }
    };

    if (_authChecked) return;
    _authChecked = true;
    checkAuth();
  }, []);

  const login = async (credentials) => {
    try {
      const authPath = credentials?.mode === 'station' ? '/auth/station-login' : '/auth/login';
      const payload = {
        identifier: credentials?.identifier,
        password: credentials?.password
      };
      const response = await api.post(authPath, payload);

      // Safety: Handle non-object or missing data
      if (!response.data || typeof response.data !== 'object') {
        console.warn('[AuthContext] Unexpected non-object response from login:', response.data);
        throw new Error('Server returned an invalid response. Please try again.');
      }

      // Support both nested and flattened response structures
      const token = response.data.token || localStorage.getItem('token');
      let userData = response.data.user || response.data;

      // Log the full response for production debugging
      if (!response.data.user) {
        console.warn('[AuthContext] "user" key missing in login response. Using root data as fallback.', response.data);
      }

      if (token) {
        localStorage.setItem('token', token);
        // Ensure axios includes token for subsequent requests
        api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
        api.defaults.headers.common['X-Access-Token'] = token;
        console.log('Login success - Token saved.');
      } else {
        console.warn('[AuthContext] No token found in login response.');
      }

      const sessionUser = normalizeUserData(userData);

      setUser(sessionUser);
      localStorage.setItem('user', JSON.stringify(sessionUser));

      if (sessionUser.id) joinUserRoom(sessionUser.id);

      console.log('User state set in AuthContext:', { email: sessionUser.email, role: sessionUser.role });

      const userRoles = sessionUser.roles;
      const isAdmin = userRoles.some(r => ['admin', 'superadmin', 'super_admin'].includes(r));
      const hasSpecialistRole = userRoles.some(r => !['customer', 'fastfood_worker', 'admin', 'superadmin', 'super_admin'].includes(r));

      if (hasSpecialistRole && !isAdmin && !sessionUser.isVerified) {
        console.log('Verification required for specialist roles:', userRoles);
        setVerificationRequired(true);
        setVerificationMessage('Account verification required. Please complete your role application approval.');
      } else {
        setVerificationRequired(false);
        setVerificationMessage('');
      }

      return sessionUser;
    } catch (error) {
      console.error('[AuthContext] Login failed:', error.message);
      if (error.response) {
        console.error('[AuthContext] Login error response status:', error.response.status);
        console.error('[AuthContext] Login error response data:', JSON.stringify(error.response.data, null, 2));
      }
      setError(error.message);
      throw error;
    }
  };

  const loginWithGoogle = (isRegistration = false) => {
    return new Promise((resolve, reject) => {
      const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || window.__GOOGLE_CLIENT_ID__;
      if (!clientId) {
        reject(new Error('Google Client ID is missing. Please contact support.'));
        return;
      }

      // Wait for the Google GIS script to be ready (handles slow mobile connections)
      const initClient = () => {
        if (typeof window.google === 'undefined' || !window.google?.accounts?.oauth2) {
          reject(new Error('Google Sign-In is not available. Please refresh and try again.'));
          return;
        }

        let settled = false;
        const settle = (fn, val) => {
          if (!settled) { settled = true; fn(val); }
        };

        const client = window.google.accounts.oauth2.initTokenClient({
          client_id: clientId,
          scope: 'email profile openid',
          // error_callback handles popup_closed, access_denied, popup_blocked etc.
          error_callback: (err) => {
            const errorMap = {
              popup_closed: 'Sign-in was cancelled. Please try again.',
              popup_closed_by_user: 'Sign-in was cancelled. Please try again.',
              access_denied: 'Access was denied. Please allow access to continue.',
              popup_failed_to_open: 'A pop-up was blocked by your browser. Please allow pop-ups for this site and try again.',
            };
            const msg = errorMap[err?.type] || `Google Sign-In failed: ${err?.type || 'unknown error'}`;
            settle(reject, new Error(msg));
          },
          callback: async (response) => {
            if (response.error) {
              const errorMap = {
                popup_closed_by_user: 'Sign-in was cancelled. Please try again.',
                access_denied: 'Access was denied. Please allow access to continue.',
              };
              settle(reject, new Error(errorMap[response.error] || `Google error: ${response.error}`));
              return;
            }
            try {
              const user = await googleLogin(response.access_token, 'access_token', isRegistration);
              settle(resolve, user);
            } catch (err) {
              settle(reject, err);
            }
          },
        });

        client.requestAccessToken();
      };

      // If the GIS script is already loaded, init immediately
      if (typeof window.google !== 'undefined' && window.google?.accounts?.oauth2) {
        initClient();
      } else {
        // Wait up to 5 seconds for the script to load (mobile slow connections)
        let waited = 0;
        const interval = setInterval(() => {
          waited += 100;
          if (typeof window.google !== 'undefined' && window.google?.accounts?.oauth2) {
            clearInterval(interval);
            initClient();
          } else if (waited >= 5000) {
            clearInterval(interval);
            reject(new Error('Google Sign-In could not load. Please check your internet connection and try again.'));
          }
        }, 100);
      }
    });
  };

  const googleLogin = async (googleToken, tokenType = 'id_token', isRegistration = false) => {
    try {
      const response = await api.post('/auth/google', { token: googleToken, tokenType, isRegistration });

      if (!response.data || typeof response.data !== 'object') {
        throw new Error('Google Login failed: Invalid response from server.');
      }

      if (response.data.success === false) {
        throw new Error(response.data.message || 'Google Login failed.');
      }

      const token = response.data.token;
      let userData = response.data.user || response.data;

      if (token) {
        localStorage.setItem('token', token);
      }

      const sessionUser = normalizeUserData(userData);

      setUser(sessionUser);
      localStorage.setItem('user', JSON.stringify(sessionUser));
      if (sessionUser.id) joinUserRoom(sessionUser.id);

      setVerificationRequired(false);
      setVerificationMessage('');

      return sessionUser;
    } catch (error) {
      const msg = error.response?.data?.message || error.message || 'Google Login failed.';
      console.error('[AuthContext] Google Login failed:', msg);
      setError(msg);
      throw new Error(msg);
    }
  };

  // setSession — used by OTP verification flow to log in without calling /auth/login again
  const setSession = useCallback((token, userData) => {
    localStorage.setItem('token', token);
    const sessionUser = normalizeUserData(userData);
    setUser(sessionUser);
    localStorage.setItem('user', JSON.stringify(sessionUser));
    joinUserRoom(sessionUser.id);
  }, []);

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('cartState'); // Ensure no guest cart remains
    localStorage.removeItem('cartState_personal');
    localStorage.removeItem('cartState_marketing');
    // Clean up any lingering impersonation backup state
    localStorage.removeItem('admin_token_backup');
    localStorage.removeItem('admin_user_backup');
    sessionStorage.clear();
    setUser(null);
    setVerificationRequired(false);
    setVerificationMessage('');
    // Force a complete page refresh to clear any lingering state
    window.location.href = '/';
  };

  const updateUser = useCallback(async (updatedUser) => {
    // Update local state immediately
    setUser(prev => {
      if (!prev) return null;
      return { ...prev, ...updatedUser };
    });

    // Trigger a backend sync in the background if needed, but don't force a loop
    try {
      const token = localStorage.getItem('token');
      if (token) {
        const response = await api.get('/auth/me');
        const sessionUser = normalizeUserData(response.data);
        setUser(sessionUser);

        window.dispatchEvent(new CustomEvent('userDataUpdated', {
          detail: response.data
        }));
      }
    } catch (error) {
      console.error('Error syncing user data:', error);
    }
  }, []);

  // Retry authentication (useful after completing verification)
  const retryAuth = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      if (token) {
        const response = await api.get('/auth/me');
        const sessionUser = normalizeUserData(response.data);
        setUser(sessionUser);
        setVerificationRequired(false);
        setVerificationMessage('');
      }
    } catch (error) {
      console.error('Retry auth failed:', error);
      setError(error.message);
      localStorage.removeItem('token');
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  // Switch role (for superadmins and multi-role users)
  const switchRole = useCallback(async (targetRole) => {
    try {
      setError(null);

      console.log(`[AuthContext] Switching to role: ${targetRole}`);

      const response = await api.post('/users/switch-role', { targetRole });

      if (response.data && response.data.user) {
        const updatedUser = {
          ...response.data.user,
          role: response.data.user.role || 'customer',
          roles: response.data.user.roles || [response.data.user.role || 'customer'],
          activeRole: response.data.activeRole || null,
          effectiveRole: response.data.effectiveRole || response.data.user.role
        };

        // Update user state
        setUser(updatedUser);
        localStorage.setItem('user', JSON.stringify(updatedUser));

        console.log(`[AuthContext] Role switched successfully to: ${targetRole}`, {
          activeRole: updatedUser.activeRole,
          effectiveRole: updatedUser.effectiveRole
        });

        return {
          success: true,
          message: response.data.message,
          activeRole: updatedUser.activeRole,
          effectiveRole: updatedUser.effectiveRole
        };
      }

      throw new Error('Invalid response from server');
    } catch (error) {
      const errorMessage = error.response?.data?.message || error.message || 'Failed to switch role';
      console.error('[AuthContext] Role switch failed:', errorMessage);
      setError(errorMessage);

      return {
        success: false,
        message: errorMessage
      };
    }
  }, []);

  const value = useMemo(() => ({
    user,
    loading,
    error,
    verificationRequired,
    verificationMessage,
    isAuthenticated: !!user && !verificationRequired,
    login,
    logout,
    updateUser,
    retryAuth,
    setSession,
    googleLogin,
    loginWithGoogle,
    switchRole,
  }), [user, loading, error, verificationRequired, verificationMessage, login, logout, updateUser, retryAuth, setSession, googleLogin, loginWithGoogle, switchRole]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export default AuthContext;
