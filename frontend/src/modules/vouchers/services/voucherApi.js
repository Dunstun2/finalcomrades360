import api from '../../../services/api';

export const voucherApi = {
  // Public Storefront
  getActivePackages: (scope) => api.get('/vouchers/packages/active', { params: scope ? { scope } : {} }),
  initiatePurchase: (data) => api.post('/vouchers/purchase', data),
  checkPaymentStatus: (voucherId) => api.get(`/vouchers/status/${voucherId}`),
  validateForCheckout: (data) => api.post('/vouchers/validate', data),
  requestRedemptionOtp: (data) => api.post('/vouchers/request-otp', data),
  verifyRedemptionOtp: (data) => api.post('/vouchers/verify-otp', data),
  lookupVoucher: (data) => api.post('/vouchers/lookup', data),

  // Customer Account
  getMyVouchers: () => api.get('/vouchers/my'),
  claimGuestVoucher: (code) => api.post('/vouchers/claim', { code }),

  // Admin Management
  getAllPackages: () => api.get('/vouchers/packages'),
  createPackage: (data) => api.post('/vouchers/packages', data),
  updatePackage: (id, data) => api.put(`/vouchers/packages/${id}`, data),
  deletePackage: (id) => api.delete(`/vouchers/packages/${id}`),

  getAllVouchers: (params) => api.get('/vouchers/admin/all', { params }),
  directIssue: (data) => api.post('/vouchers/admin/issue', data),
  adjustBalance: (id, data) => api.post(`/vouchers/admin/${id}/adjust`, data),
  extendExpiry: (id, data) => api.post(`/vouchers/admin/${id}/extend`, data),
  revokeVoucher: (id, data) => api.post(`/vouchers/admin/${id}/revoke`, data),
  restoreVoucher: (id, data) => api.post(`/vouchers/admin/${id}/restore`, data),
  resendNotification: (id) => api.post(`/vouchers/admin/${id}/resend`),
  getRedemptionLedger: (params) => api.get('/vouchers/admin/redemptions', { params }),
  getAnalytics: () => api.get('/vouchers/admin/analytics'),
  approveManualPayment: (id) => api.post(`/vouchers/admin/${id}/approve-payment`),
  rejectManualPayment: (id, data) => api.post(`/vouchers/admin/${id}/reject-payment`, data),
  uploadPaymentProof: (formData) => api.post('/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
};

export default voucherApi;

