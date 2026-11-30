import React, { useState } from 'react';
import { FaGift, FaPhone, FaEnvelope, FaUser, FaDollarSign, FaCalendar } from 'react-icons/fa';
import api from '@/shared/services/api';

/**
 * Admin component for awarding vouchers to customers
 * Features:
 * - Mandatory phone number
 * - Optional email
 * - Custom amount
 * - Scheduled activation (validFrom)
 * - Scope and validity controls
 */
export default function VoucherAwardForm() {
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(null);
  const [error, setError] = useState(null);
  
  const [formData, setFormData] = useState({
    recipientName: '',
    recipientPhone: '',
    recipientEmail: '',
    initialValue: '',
    applicableScope: 'all',
    validityDays: 90,
    validFrom: '', // Optional: Schedule voucher activation
    minOrderValue: 0,
    notes: ''
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);

    try {
      // Build request payload
      const payload = {
        recipientName: formData.recipientName.trim(),
        recipientPhone: formData.recipientPhone.trim(),
        initialValue: Number(formData.initialValue),
        applicableScope: formData.applicableScope,
        validityDays: Number(formData.validityDays),
        minOrderValue: Number(formData.minOrderValue) || 0,
        notes: formData.notes || `Awarded by admin`
      };

      // Add optional fields
      if (formData.recipientEmail?.trim()) {
        payload.recipientEmail = formData.recipientEmail.trim();
      }

      if (formData.validFrom) {
        payload.validFrom = new Date(formData.validFrom).toISOString();
      }

      const response = await api.post('/vouchers/admin/issue', payload);

      setSuccess({
        code: response.data.data.code,
        phone: response.data.data.recipientPhone,
        status: response.data.data.status,
        usageNote: response.data.data.usageNote
      });

      // Reset form
      setFormData({
        recipientName: '',
        recipientPhone: '',
        recipientEmail: '',
        initialValue: '',
        applicableScope: 'all',
        validityDays: 90,
        validFrom: '',
        minOrderValue: 0,
        notes: ''
      });

    } catch (err) {
      console.error('Error awarding voucher:', err);
      setError(err.response?.data?.message || 'Failed to award voucher. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  return (
    <div className="max-w-3xl mx-auto p-6">
      <div className="bg-white rounded-lg shadow-md border border-gray-200 p-6">
        {/* Header */}
        <div className="mb-6">
          <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
            <FaGift className="text-blue-600" />
            Award Voucher
          </h2>
          <p className="text-sm text-gray-600 mt-2">
            Issue a voucher to a customer. Phone number is required for all awards.
          </p>
        </div>

        {/* Success Message */}
        {success && (
          <div className="mb-6 bg-green-50 border border-green-200 rounded-lg p-4">
            <h3 className="font-bold text-green-800 mb-2">✅ Voucher Awarded Successfully!</h3>
            <div className="space-y-1 text-sm text-green-700">
              <p><strong>Code:</strong> {success.code}</p>
              <p><strong>Sent to:</strong> {success.phone}</p>
              <p><strong>Status:</strong> {success.status}</p>
              <p className="text-xs mt-2 italic">{success.usageNote}</p>
            </div>
          </div>
        )}

        {/* Error Message */}
        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4">
            <p className="text-red-800 text-sm">{error}</p>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Recipient Information */}
          <div className="border-b border-gray-200 pb-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Recipient Information</h3>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Name */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <FaUser className="inline mr-2 text-gray-400" />
                  Full Name *
                </label>
                <input
                  type="text"
                  name="recipientName"
                  value={formData.recipientName}
                  onChange={handleChange}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500"
                  placeholder="e.g., John Kamau"
                />
              </div>

              {/* Phone */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <FaPhone className="inline mr-2 text-gray-400" />
                  Phone Number * <span className="text-xs text-red-600">(Required)</span>
                </label>
                <input
                  type="tel"
                  name="recipientPhone"
                  value={formData.recipientPhone}
                  onChange={handleChange}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500"
                  placeholder="07XX or +254XX"
                />
                <p className="text-xs text-gray-500 mt-1">Format: 07XX, 01XX, or +254XX</p>
              </div>

              {/* Email */}
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <FaEnvelope className="inline mr-2 text-gray-400" />
                  Email Address (Optional)
                </label>
                <input
                  type="email"
                  name="recipientEmail"
                  value={formData.recipientEmail}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500"
                  placeholder="john@example.com"
                />
              </div>
            </div>
          </div>

          {/* Voucher Details */}
          <div className="border-b border-gray-200 pb-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Voucher Details</h3>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Amount */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <FaDollarSign className="inline mr-2 text-gray-400" />
                  Amount (KES) *
                </label>
                <input
                  type="number"
                  name="initialValue"
                  value={formData.initialValue}
                  onChange={handleChange}
                  required
                  min="1"
                  step="1"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500"
                  placeholder="e.g., 500"
                />
              </div>

              {/* Scope */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Applicable Scope
                </label>
                <select
                  name="applicableScope"
                  value={formData.applicableScope}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500"
                >
                  <option value="all">All Products & Services</option>
                  <option value="fastfood">Fast Food Only</option>
                  <option value="products">Physical Products Only</option>
                  <option value="services">Services Only</option>
                </select>
              </div>

              {/* Min Order Value */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Min Order Value (KES)
                </label>
                <input
                  type="number"
                  name="minOrderValue"
                  value={formData.minOrderValue}
                  onChange={handleChange}
                  min="0"
                  step="1"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500"
                  placeholder="0 = No minimum"
                />
              </div>

              {/* Validity Days */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <FaCalendar className="inline mr-2 text-gray-400" />
                  Valid for (Days)
                </label>
                <input
                  type="number"
                  name="validityDays"
                  value={formData.validityDays}
                  onChange={handleChange}
                  min="1"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          {/* Scheduling (NEW!) */}
          <div className="border-b border-gray-200 pb-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              Schedule Activation (Optional)
            </h3>
            <p className="text-sm text-gray-600 mb-4">
              Set a future date when this voucher becomes usable. Leave empty for immediate activation.
            </p>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Valid From Date
              </label>
              <input
                type="datetime-local"
                name="validFrom"
                value={formData.validFrom}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-xs text-gray-500 mt-1">
                Example: Award today, usable on Black Friday (Nov 29)
              </p>
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Notes / Gift Message
            </label>
            <textarea
              name="notes"
              value={formData.notes}
              onChange={handleChange}
              rows="3"
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500"
              placeholder="e.g., Welcome bonus, Birthday gift, Black Friday special..."
            />
          </div>

          {/* Submit Button */}
          <div className="flex items-center justify-between pt-4">
            <div className="text-sm text-gray-600">
              * Required fields
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-semibold flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-md"
            >
              <FaGift />
              {loading ? 'Awarding...' : 'Award Voucher'}
            </button>
          </div>
        </form>
      </div>

      {/* Quick Examples */}
      <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-4">
        <h4 className="font-semibold text-blue-900 mb-2">💡 Quick Examples</h4>
        <div className="space-y-2 text-sm text-blue-800">
          <p><strong>Immediate:</strong> Leave "Valid From" empty</p>
          <p><strong>Birthday:</strong> Set "Valid From" to customer's birthday</p>
          <p><strong>Campaign:</strong> Set "Valid From" to Black Friday start date</p>
          <p><strong>Time-limited:</strong> Use "Valid From" + "Valid for" days</p>
        </div>
      </div>
    </div>
  );
}
