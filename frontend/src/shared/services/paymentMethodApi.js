import api from './api';

export const paymentMethodApi = {
  /**
   * Public: Get enabled payment methods for current context
   * @param {Object} params - { scope: 'marketplace'|'fastfood'|'vouchers'|'subscriptions', amount: number, categoryIds: string }
   */
  getAvailable: (params = {}) => api.get('/payment-methods/available', { params }),

  /**
   * Admin: List all payment methods
   */
  getAllAdmin: () => api.get('/payment-methods/admin'),

  /**
   * Admin: Create a new custom payment method
   */
  createMethod: (data) => api.post('/payment-methods/admin', data),

  /**
   * Admin: Update payment method details
   */
  updateMethod: (id, data) => api.put(`/payment-methods/admin/${id}`, data),

  /**
   * Admin: Quick toggle enable/disable
   */
  toggleMethod: (id) => api.patch(`/payment-methods/admin/${id}/toggle`),

  /**
   * Admin: Reorder methods
   */
  reorderMethods: (orders) => api.put('/payment-methods/admin/reorder', { orders }),

  /**
   * Admin: Delete custom method
   */
  deleteMethod: (id) => api.delete(`/payment-methods/admin/${id}`),
};

export default paymentMethodApi;
