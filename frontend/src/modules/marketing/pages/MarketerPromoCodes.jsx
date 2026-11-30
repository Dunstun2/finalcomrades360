import React, { useState, useEffect } from 'react';
import api from '@/shared/services/api';
import PromoPoster from '@/shared/components/PromoPoster';
import { FaPlus, FaTimes, FaTags } from 'react-icons/fa';

const MarketerPromoCodes = () => {
  const [promoCodes, setPromoCodes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [posterPromo, setPosterPromo] = useState(null);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [createError, setCreateError] = useState(null);
  const [formData, setFormData] = useState({
    code: '',
    discountPercentage: 5,
    orderType: 'all',
    minOrderValue: 0,
    maxUsageLimit: 100,
    validUntil: ''
  });

  const fetchPromoCodes = async () => {
    try {
      setLoading(true);
      const { data } = await api.get('/promo-codes');
      setPromoCodes(data.data || []);
    } catch (err) {
      console.error('Failed to fetch promo codes:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPromoCodes();
  }, []);

  const handleCreatePromo = async (e) => {
    e.preventDefault();
    setCreateError(null);
    if (!formData.code.trim()) {
      setCreateError('Promo code name is required.');
      return;
    }
    try {
      setSubmitting(true);
      const payload = {
        code: formData.code.trim().toUpperCase(),
        discountPercentage: parseFloat(formData.discountPercentage) || 5,
        orderType: formData.orderType,
        minOrderValue: parseFloat(formData.minOrderValue) || 0,
        maxUsageLimit: parseInt(formData.maxUsageLimit) || 100,
        validUntil: formData.validUntil ? new Date(formData.validUntil).toISOString() : null,
        isActive: true
      };
      await api.post('/promo-codes', payload);
      setShowCreateModal(false);
      setFormData({
        code: '',
        discountPercentage: 5,
        orderType: 'all',
        minOrderValue: 0,
        maxUsageLimit: 100,
        validUntil: ''
      });
      fetchPromoCodes();
    } catch (err) {
      setCreateError(err.response?.data?.message || err.message || 'Failed to create promo code');
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (!e.target.closest('.actions-menu-container')) {
        setOpenMenuId(null);
      }
    };
    document.addEventListener('click', handleOutsideClick);
    return () => document.removeEventListener('click', handleOutsideClick);
  }, []);

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Available Promo Codes</h1>
          <p className="text-sm text-gray-500 mt-1">View active promo codes, create custom codes, and generate promotional posters.</p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-bold flex items-center gap-2 shadow-sm transition"
        >
          <FaPlus size={12} /> Create Promo Code
        </button>
      </div>

      <div className={`bg-white rounded-lg shadow overflow-x-auto ${promoCodes.length > 0 ? 'pb-28' : ''}`}>
        {loading ? (
          <p className="p-4 text-center text-gray-500">Loading...</p>
        ) : (
          <table className="w-full text-left border-collapse" style={{ minWidth: '1000px' }}>
            <thead className="bg-gray-100">
              <tr>
                <th className="p-4 border-b">Code</th>
                <th className="p-4 border-b">Discount %</th>
                <th className="p-4 border-b">Order Type</th>
                <th className="p-4 border-b">Audience</th>
                <th className="p-4 border-b">Validity</th>
                <th className="p-4 border-b">Min/Max (KES)</th>
                <th className="p-4 border-b">Usage & Loyalty</th>
                <th className="p-4 border-b">Product IDs</th>
                <th className="p-4 border-b">Status</th>
                <th className="p-4 border-b">Actions</th>
              </tr>
            </thead>
            <tbody>
              {promoCodes.map((promo) => (
                <tr key={promo.id} className="hover:bg-gray-50 border-b last:border-0">
                  <td className="p-4 font-bold">{promo.code}</td>
                  <td className="p-4">{promo.discountPercentage}%</td>
                  <td className="p-4 capitalize">
                    {promo.orderType || 'all'}
                    {promo.autoApply && <span className="ml-2 px-1.5 py-0.5 rounded text-[10px] bg-blue-100 text-blue-800">Auto</span>}
                  </td>
                  <td className="p-4 capitalize">{promo.targetAudience === 'new_users' ? 'New Users' : 'All'}</td>
                  <td className="p-4 text-xs text-gray-600">
                    <div>From: {promo.validFrom ? new Date(promo.validFrom).toLocaleDateString() : 'N/A'}</div>
                    <div>Until: {promo.validUntil ? new Date(promo.validUntil).toLocaleDateString() : 'N/A'}</div>
                  </td>
                  <td className="p-4 text-xs text-gray-600">
                    <div>Min: {promo.minOrderValue || 0}</div>
                    <div>Max: {promo.maxDiscountAmount || 'None'}</div>
                  </td>
                  <td className="p-4 text-xs">
                    <div className="text-gray-500 mb-1">Uses: {promo.usageCount}{promo.maxUsageLimit ? ` / ${promo.maxUsageLimit}` : ''}</div>
                    {promo.minUserOrderCount > 0 && <div className="text-blue-600 font-medium">Min Orders: {promo.minUserOrderCount}</div>}
                    {promo.minUserLifetimeSpend > 0 && <div className="text-blue-600 font-medium">Min Spend: KES {promo.minUserLifetimeSpend}</div>}
                  </td>
                  <td className="p-4 text-xs text-gray-500 max-w-xs truncate">
                    {promo.applicableProductIds 
                      ? (Array.isArray(promo.applicableProductIds) ? promo.applicableProductIds.join(', ') : promo.applicableProductIds)
                      : 'All'}
                  </td>
                  <td className="p-4">
                    <span className={`px-2 py-1 rounded text-xs text-white ${promo.isActive ? 'bg-green-500' : 'bg-red-500'}`}>
                      {promo.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="p-4 text-sm relative text-right">
                    <div className="relative inline-block text-left actions-menu-container">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuId(openMenuId === promo.id ? null : promo.id);
                        }}
                        className="px-3 py-1.5 rounded bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-lg leading-none transition"
                        title="Actions"
                      >⋮</button>
                      {openMenuId === promo.id && (
                        <div
                          className="absolute right-0 top-full mt-1 z-50 bg-white border border-gray-200 rounded-lg shadow-xl w-44 overflow-hidden"
                          onMouseLeave={() => setOpenMenuId(null)}
                        >
                          <button
                            onClick={() => { setPosterPromo(promo); setOpenMenuId(null); }}
                            className="w-full text-left px-4 py-2.5 text-sm text-purple-600 hover:bg-purple-50 flex items-center gap-2 font-medium"
                          >
                            🖼️ Generate Poster
                          </button>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {promoCodes.length === 0 && (
                <tr>
                  <td colSpan="10" className="p-8 text-center text-gray-400">No promo codes available.</td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 relative">
            <button
              onClick={() => { setShowCreateModal(false); setCreateError(null); }}
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 p-1 rounded-full"
            >
              <FaTimes size={16} />
            </button>
            <div className="flex items-center gap-2 mb-4">
              <div className="p-2 bg-blue-100 text-blue-600 rounded-lg">
                <FaTags size={16} />
              </div>
              <h2 className="text-xl font-bold text-gray-800">New Promo Code</h2>
            </div>
            {createError && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg mb-4">
                {createError}
              </div>
            )}
            <form onSubmit={handleCreatePromo} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Code Name</label>
                <input
                  type="text"
                  placeholder="e.g. FLASH20"
                  value={formData.code}
                  onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono uppercase"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Discount %</label>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    value={formData.discountPercentage}
                    onChange={(e) => setFormData({ ...formData, discountPercentage: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Order Type</label>
                  <select
                    value={formData.orderType}
                    onChange={(e) => setFormData({ ...formData, orderType: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="all">All</option>
                    <option value="product">Products</option>
                    <option value="service">Services</option>
                    <option value="fastfood">Fast Food</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Min Order (KES)</label>
                  <input
                    type="number"
                    min="0"
                    value={formData.minOrderValue}
                    onChange={(e) => setFormData({ ...formData, minOrderValue: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Max Uses</label>
                  <input
                    type="number"
                    min="1"
                    value={formData.maxUsageLimit}
                    onChange={(e) => setFormData({ ...formData, maxUsageLimit: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Valid Until (Optional)</label>
                <input
                  type="date"
                  value={formData.validUntil}
                  onChange={(e) => setFormData({ ...formData, validUntil: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => { setShowCreateModal(false); setCreateError(null); }}
                  className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-sm font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition disabled:bg-gray-400"
                >
                  {submitting ? 'Creating...' : 'Create Promo Code'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {posterPromo && (
        <PromoPoster
          promo={posterPromo}
          onClose={() => setPosterPromo(null)}
        />
      )}
    </div>
  );
};

export default MarketerPromoCodes;
