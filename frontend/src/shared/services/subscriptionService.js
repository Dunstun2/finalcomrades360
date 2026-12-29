import api from './api';

const subscriptionService = {
  // --- PUBLIC / GUEST ---
  getPlans: async (type = null) => {
    const params = type ? { type } : {};
    const response = await api.get('/subscriptions/plans', { params });
    return response.data;
  },

  // Enhanced subscription flow with validation and confirmation
  validateSubscriptionEligibility: async (planId, guestData = null) => {
    const response = await api.post('/subscriptions/validate-eligibility', {
      planId,
      guestData
    });
    return response.data;
  },

  createSubscriptionPayment: async (planId, paymentMethod, guestData = null) => {
    const response = await api.post('/subscriptions/create-payment', {
      planId,
      paymentMethod,
      guestData
    });
    return response.data;
  },

  confirmSubscriptionPayment: async (orderId, subscriptionData = null) => {
    const paymentId = subscriptionData?.paymentId || subscriptionData?.paymentProofUrl;
    const response = await api.post(`/subscriptions/confirm-payment/${orderId}`, {
      orderId,
      paymentId,
      ...(subscriptionData || {})
    });
    return response.data;
  },

  // --- CUSTOMER / SELLER ---
  getMySubscriptions: async (type = null) => {
    const params = type ? { type } : {};
    const response = await api.get('/subscriptions/my', { params });
    return response.data;
  },

  upgrade: async (newPlanId) => {
    const response = await api.post('/subscriptions/upgrade', { newPlanId });
    return response.data;
  },

  cancel: async (subscriptionId, data = {}) => {
    const response = await api.post(`/subscriptions/${subscriptionId}/cancel`, data);
    return response.data;
  },

  getMealSchedule: async (subscriptionId) => {
    const response = await api.get(`/subscriptions/${subscriptionId}/schedule`);
    return response.data;
  },

  saveMealSchedule: async (subscriptionId, schedule) => {
    const response = await api.post(`/subscriptions/${subscriptionId}/schedule`, { schedule });
    return response.data;
  },

  getMealOccurrences: async (subscriptionId) => {
    const response = await api.get(`/subscriptions/${subscriptionId}/occurrences`);
    return response.data;
  },

  skipMeal: async (occurrenceId) => {
    const response = await api.post(`/subscriptions/occurrences/${occurrenceId}/skip`);
    return response.data;
  },

  skipMealOccurrence: async (occurrenceId) => {
    const response = await api.post(`/subscriptions/occurrences/${occurrenceId}/skip`);
    return response.data;
  },

  rescheduleMealOccurrence: async (occurrenceId, data) => {
    const response = await api.put(`/subscriptions/occurrences/${occurrenceId}/reschedule`, data);
    return response.data;
  },

  updateOccurrenceAddress: async (occurrenceId, deliveryAddress, pickupStationId = null) => {
    const payload = { deliveryAddress };
    if (pickupStationId) payload.pickupStationId = pickupStationId;
    const response = await api.put(`/subscriptions/occurrences/${occurrenceId}/address`, payload);
    return response.data;
  },

  // --- ADMIN ---
  getAllSubscriptions: async (params = {}) => {
    const response = await api.get('/subscriptions/all', { params });
    return response.data;
  },

  updateAdminSubscriptionStatus: async (id, data) => {
    const response = await api.put(`/subscriptions/admin/${id}/status`, data);
    return response.data;
  },

  adminMigrateSubscription: async (id, data) => {
    const response = await api.post(`/subscriptions/admin/${id}/migrate`, data);
    return response.data;
  },

  adminManageOccurrence: async (occurrenceId, data) => {
    const response = await api.put(`/subscriptions/admin/occurrences/${occurrenceId}`, data);
    return response.data;
  },

  adminGenerateOccurrences: async (data = {}) => {
    const response = await api.post('/subscriptions/admin/occurrences/generate', data);
    return response.data;
  },

  adminBulkSubscriptionAction: async (data) => {
    const response = await api.post('/subscriptions/admin/bulk-status', data);
    return response.data;
  },

  getAllPlans: async (type = null) => {
    const params = { all: true };
    if (type) params.type = type;
    const response = await api.get('/subscriptions/plans', { params });
    return response.data;
  },

  createPlan: async (payload) => {
    const response = await api.post('/subscriptions/plans', payload);
    return response.data;
  },

  updatePlan: async (planId, payload) => {
    const response = await api.put(`/subscriptions/plans/${planId}`, payload);
    return response.data;
  },

  deletePlan: async (planId) => {
    const response = await api.delete(`/subscriptions/plans/${planId}`);
    return response.data;
  },

  checkPlanDeletion: async (planId) => {
    const response = await api.get(`/subscriptions/plans/${planId}/check-deletion`);
    return response.data;
  },

  // --- BENEFIT PACKAGES (ADMIN) ---
  getBenefitPackages: async () => {
    const response = await api.get('/subscriptions/benefit-packages');
    return response.data;
  },

  createBenefitPackage: async (payload) => {
    const response = await api.post('/subscriptions/benefit-packages', payload);
    return response.data;
  },

  updateBenefitPackage: async (packageId, payload) => {
    const response = await api.put(`/subscriptions/benefit-packages/${packageId}`, payload);
    return response.data;
  },

  deleteBenefitPackage: async (packageId) => {
    const response = await api.delete(`/subscriptions/benefit-packages/${packageId}`);
    return response.data;
  },

  checkPackageDeletion: async (packageId) => {
    const response = await api.get(`/subscriptions/benefit-packages/${packageId}/check-deletion`);
    return response.data;
  },

  duplicateBenefitPackage: async (packageId, newName) => {
    const response = await api.post(`/subscriptions/benefit-packages/${packageId}/duplicate`, { newName });
    return response.data;
  },

  exportBenefitPackage: async (packageId) => {
    const response = await api.get(`/subscriptions/benefit-packages/${packageId}/export`, {
      responseType: 'blob'
    });
    return response.data;
  },

  importBenefitPackage: async (packageData) => {
    const response = await api.post('/subscriptions/benefit-packages/import', { package: packageData?.package || packageData });
    return response.data;
  },

  // Benefit Templates
  getBenefitTemplates: async (type = null) => {
    const params = type ? { type } : {};
    const response = await api.get('/subscriptions/benefit-templates', { params });
    return response.data;
  },

  applyBenefitTemplate: async (templateKey, packageId, customizations = null) => {
    const response = await api.post('/subscriptions/benefit-templates/apply', {
      templateKey,
      packageId,
      customizations
    });
    return response.data;
  },

  validateBenefits: async (benefits, type = null) => {
    const response = await api.post('/subscriptions/benefits/validate', {
      benefits,
      type
    });
    return response.data;
  },

  // --- CUSTOMER-FACING ENDPOINTS ---
  getAvailablePackages: async () => {
    const response = await api.get('/subscriptions/benefit-packages/available');
    return response.data;
  },

  createUserPlan: async (payload) => {
    const response = await api.post('/subscriptions/my/plans', payload);
    return response.data;
  },

  getSubscriptionBenefits: async (subscriptionId) => {
    const response = await api.get(`/subscriptions/${subscriptionId}/benefits`);
    // API returns { subscriptionId, planName, status, benefits: [...] }
    const data = response.data;
    return Array.isArray(data) ? data : (data?.benefits || []);
  },

  getSubscriptionBenefitsDetails: async (subscriptionId) => {
    const response = await api.get(`/subscriptions/${subscriptionId}/benefits`);
    return response.data;
  },

  getSubscriptionInvoices: async (subscriptionId) => {
    const response = await api.get(`/subscriptions/admin/${subscriptionId}/invoices`);
    return response.data;
  }
};

export default subscriptionService;
