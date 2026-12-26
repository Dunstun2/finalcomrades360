import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { FaCheckCircle, FaExclamationTriangle, FaSpinner } from 'react-icons/fa';
import api from '@/services/api';

const VerifyAccountPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token');

  const [status, setStatus] = useState('loading'); // loading, success, error, expired
  const [message, setMessage] = useState('');
  const [user, setUser] = useState(null);

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('Invalid verification link. No token provided.');
      return;
    }

    verifyAccount();
  }, [token]);

  const verifyAccount = async () => {
    try {
      const response = await api.post('/auth/verify-account', { token });

      if (response.data.success) {
        setStatus('success');
        setMessage(response.data.message);
        setUser(response.data.user);

        // Redirect to login after 3 seconds
        setTimeout(() => {
          navigate('/login', { state: { message: 'Account verified! You can now log in.' } });
        }, 3000);
      } else {
        setStatus('error');
        setMessage(response.data.message || 'Verification failed.');
      }
    } catch (error) {
      console.error('[verifyAccount] Error:', error);
      const errorMessage = error.response?.data?.message || 'Verification failed. Please try again.';
      
      if (errorMessage.includes('expired')) {
        setStatus('expired');
      } else {
        setStatus('error');
      }
      setMessage(errorMessage);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50 flex items-center justify-center px-4 py-12">
      <div className="max-w-md w-full">
        <div className="bg-white rounded-2xl shadow-xl border border-gray-100 p-8">
          {/* Logo */}
          <div className="text-center mb-8">
            <div className="inline-block bg-gradient-to-r from-blue-600 to-purple-600 text-white px-6 py-2 rounded-xl font-black text-xl mb-4">
              Comrades360
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mb-2">Account Verification</h1>
          </div>

          {/* Status Display */}
          <div className="text-center">
            {status === 'loading' && (
              <div className="space-y-4">
                <FaSpinner className="w-12 h-12 text-blue-600 mx-auto animate-spin" />
                <p className="text-gray-600">Verifying your account...</p>
              </div>
            )}

            {status === 'success' && (
              <div className="space-y-4">
                <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto">
                  <FaCheckCircle className="w-12 h-12 text-green-600" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-green-700 mb-2">Account Verified!</h2>
                  <p className="text-gray-600 mb-4">{message}</p>
                  {user && (
                    <div className="bg-green-50 rounded-lg p-4 mb-4">
                      <p className="text-sm text-gray-700">
                        <strong>Name:</strong> {user.name}
                      </p>
                      {user.email && (
                        <p className="text-sm text-gray-700">
                          <strong>Email:</strong> {user.email}
                        </p>
                      )}
                      {user.phone && (
                        <p className="text-sm text-gray-700">
                          <strong>Phone:</strong> {user.phone}
                        </p>
                      )}
                    </div>
                  )}
                  <p className="text-sm text-gray-500">Redirecting to login page...</p>
                </div>
              </div>
            )}

            {status === 'expired' && (
              <div className="space-y-4">
                <div className="w-20 h-20 bg-amber-100 rounded-full flex items-center justify-center mx-auto">
                  <FaExclamationTriangle className="w-12 h-12 text-amber-600" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-amber-700 mb-2">Verification Expired</h2>
                  <p className="text-gray-600 mb-4">{message}</p>
                  <p className="text-sm text-gray-500 mb-6">
                    Your verification link has expired. The account will be automatically deleted within 24 hours.
                    Please contact the marketer who created your account to register again.
                  </p>
                  <Link
                    to="/contact"
                    className="inline-block px-6 py-2.5 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors font-medium"
                  >
                    Contact Support
                  </Link>
                </div>
              </div>
            )}

            {status === 'error' && (
              <div className="space-y-4">
                <div className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mx-auto">
                  <FaExclamationTriangle className="w-12 h-12 text-red-600" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-red-700 mb-2">Verification Failed</h2>
                  <p className="text-gray-600 mb-6">{message}</p>
                  <div className="space-y-2">
                    <Link
                      to="/login"
                      className="block w-full px-6 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
                    >
                      Go to Login
                    </Link>
                    <Link
                      to="/contact"
                      className="block w-full px-6 py-2.5 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors font-medium"
                    >
                      Contact Support
                    </Link>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <p className="text-center text-gray-500 text-sm mt-6">
          © {new Date().getFullYear()} Comrades360. All rights reserved.
        </p>
      </div>
    </div>
  );
};

export default VerifyAccountPage;
