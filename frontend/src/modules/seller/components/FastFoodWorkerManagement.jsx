import React, { useState, useEffect } from 'react';
import {
  Plus,
  Edit2,
  Trash2,
  User,
  Phone,
  Mail,
  Utensils,
  CheckCircle2,
  XCircle,
  Loader2,
  AlertCircle,
  X
} from 'lucide-react';
import api from '@/shared/services/api';
import { toast } from 'react-toastify';

const FastFoodWorkerManagement = () => {
  const [workers, setWorkers] = useState([]);
  const [fastFoods, setFastFoods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingWorker, setEditingWorker] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // NEW: User search states
  const [useExistingUser, setUseExistingUser] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);

  const [formData, setFormData] = useState({
    fastFoodId: '',
    userId: null, // NEW: For existing user assignment
    name: '',
    phone: '',
    email: '',
    notificationChannels: {
      whatsapp: true,
      sms: true,
      email: false,
      inApp: true
    },
    permissions: {
      viewOrders: true,
      acceptOrders: true,
      markReady: true,
      markPacked: true,
      toggleAvailability: true
    }
  });

  useEffect(() => {
    fetchData();
  }, []);

  // NEW: Debounced user search
  useEffect(() => {
    if (searchQuery.trim().length < 2) {
      setSearchResults([]);
      return;
    }

    const timer = setTimeout(() => {
      searchUsers(searchQuery);
    }, 500);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const searchUsers = async (query) => {
    try {
      setSearchLoading(true);
      const response = await api.get(`/users/search?q=${encodeURIComponent(query)}`);
      const users = response.data?.users || response.data?.data || [];
      setSearchResults(users);
    } catch (error) {
      console.error('Error searching users:', error);
      setSearchResults([]);
    } finally {
      setSearchLoading(false);
    }
  };

  const handleSelectUser = (user) => {
    setSelectedUser(user);
    const rawPhone = user.phoneNumber || user.phone || '';
    const cleanPhone = (rawPhone && !rawPhone.startsWith('nophone_')) ? rawPhone : '';
    const hasPhone = cleanPhone.length > 0;

    setFormData(prev => ({
      ...prev,
      userId: user.id,
      name: user.name || user.username || '',
      phone: cleanPhone,
      email: user.email || '',
      // Auto-configure notification channels based on available contact info
      notificationChannels: {
        ...prev.notificationChannels,
        whatsapp: hasPhone,
        sms: hasPhone,
        email: !hasPhone, // Enable email channel when no phone
        inApp: true
      }
    }));
    setSearchQuery('');
    setSearchResults([]);
  };

  const fetchData = async () => {
    try {
      setLoading(true);
      const [workersResult, fastFoodsResult] = await Promise.allSettled([
        api.get('/fast-food/workers'),
        api.get('/fast-food/vendor/me')
      ]);

      if (workersResult.status === 'fulfilled') {
        const raw = workersResult.value?.data;
        const loadedWorkers = Array.isArray(raw)
          ? raw
          : (Array.isArray(raw?.data) ? raw.data : (raw?.workers || []));
        setWorkers(loadedWorkers);
      } else {
        console.error('Error fetching workers:', workersResult.reason);
      }

      if (fastFoodsResult.status === 'fulfilled') {
        const raw = fastFoodsResult.value?.data;
        const loadedFoods = Array.isArray(raw)
          ? raw
          : (Array.isArray(raw?.data) ? raw.data : (raw?.fastFoods || raw?.rows || []));
        setFastFoods(loadedFoods);
      } else {
        console.error('Error fetching fast foods:', fastFoodsResult.reason);
      }
    } catch (error) {
      console.error('Error fetching data:', error);
      toast.error('Failed to load kitchen workers');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenDialog = (worker = null) => {
    if (worker) {
      setEditingWorker(worker);
      setUseExistingUser(!!worker.userId);
      setSelectedUser(worker.userId ? { id: worker.userId, name: worker.name, email: worker.email, phone: worker.phone } : null);
      setFormData({
        fastFoodId: worker.fastFoodId || '',
        userId: worker.userId || null,
        name: worker.name || '',
        phone: worker.phone || '',
        email: worker.email || '',
        notificationChannels: worker.notificationChannels || {
          whatsapp: true,
          sms: true,
          email: false,
          inApp: true
        },
        permissions: worker.permissions || {
          viewOrders: true,
          acceptOrders: true,
          markReady: true,
          markPacked: true,
          toggleAvailability: true
        }
      });
    } else {
      setEditingWorker(null);
      setUseExistingUser(false);
      setSelectedUser(null);
      setSearchQuery('');
      setSearchResults([]);
      setFormData({
        fastFoodId: fastFoods.length > 0 ? fastFoods[0].id : '',
        userId: null,
        name: '',
        phone: '',
        email: '',
        notificationChannels: {
          whatsapp: true,
          sms: true,
          email: false,
          inApp: true
        },
        permissions: {
          viewOrders: true,
          acceptOrders: true,
          markReady: true,
          markPacked: true,
          toggleAvailability: true
        }
      });
    }
    setDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setDialogOpen(false);
    setEditingWorker(null);
    setUseExistingUser(false);
    setSelectedUser(null);
    setSearchQuery('');
    setSearchResults([]);
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    try {
      if (!formData.fastFoodId) {
        toast.error('Please select an assigned FastFood item');
        return;
      }

      if (useExistingUser && !formData.userId) {
        toast.error('Please select a user from the search results');
        return;
      }

      if (!useExistingUser && (!formData.name || !formData.phone)) {
        toast.error('Please fill in Worker Name and Phone');
        return;
      }

      // For existing user with no phone: require at least email or phone
      if (useExistingUser && formData.userId && !formData.phone && !formData.email) {
        toast.error('Please add a phone number or confirm the email for alert notifications');
        return;
      }

      setSubmitting(true);
      if (editingWorker) {
        const response = await api.put(`/fast-food/workers/${editingWorker.id}`, formData);
        if (response.data?.success) {
          toast.success('Worker updated successfully');
          fetchData();
          handleCloseDialog();
        }
      } else {
        const response = await api.post('/fast-food/workers', formData);
        if (response.data?.success) {
          toast.success('Worker assigned successfully');
          fetchData();
          handleCloseDialog();
        }
      }
    } catch (error) {
      console.error('Error saving worker:', error);
      toast.error(error.response?.data?.message || 'Failed to save worker');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (workerId) => {
    if (!window.confirm('Are you sure you want to remove this assigned worker?')) {
      return;
    }

    try {
      const response = await api.delete(`/fast-food/workers/${workerId}`);
      if (response.data?.success) {
        toast.success('Worker removed successfully');
        fetchData();
      }
    } catch (error) {
      console.error('Error deleting worker:', error);
      toast.error('Failed to remove worker');
    }
  };

  const handleInputChange = (field, value) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleNotificationChannelChange = (channel, checked) => {
    setFormData(prev => ({
      ...prev,
      notificationChannels: {
        ...prev.notificationChannels,
        [channel]: checked
      }
    }));
  };

  const handlePermissionChange = (permission, checked) => {
    setFormData(prev => ({
      ...prev,
      permissions: {
        ...prev.permissions,
        [permission]: checked
      }
    }));
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center py-20 bg-white rounded-2xl border border-gray-100">
        <Loader2 className="w-8 h-8 text-emerald-600 animate-spin" />
        <span className="ml-3 text-sm text-gray-500 font-medium">Loading workers...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl shadow-xs border border-gray-100 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Kitchen Staff & Item Assignments</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Workers receive instant WhatsApp/SMS notifications when orders are made for their assigned meal.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleOpenDialog()}
            disabled={fastFoods.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 text-white rounded-xl text-sm font-bold hover:bg-emerald-700 transition disabled:opacity-50 disabled:cursor-not-allowed shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Add Worker</span>
          </button>
        </div>

        {fastFoods.length === 0 ? (
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900">
              <p className="font-bold">No FastFood items found in your kitchen.</p>
              <p className="mt-0.5">You need to add fastfood items first before assigning workers to manage them.</p>
            </div>
          </div>
        ) : workers.length === 0 ? (
          <div className="text-center py-12 px-4 bg-gray-50 rounded-xl border border-dashed border-gray-200">
            <Utensils className="w-12 h-12 text-gray-400 mx-auto mb-3" />
            <h3 className="text-sm font-bold text-gray-800">No Workers Assigned Yet</h3>
            <p className="text-xs text-gray-500 mt-1 max-w-sm mx-auto">
              Assign staff members or cooks to individual meals so they receive instant notifications and can accept and pack orders.
            </p>
            <button
              type="button"
              onClick={() => handleOpenDialog()}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700 transition"
            >
              <Plus className="w-4 h-4" />
              <span>Assign First Worker</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-gray-100">
            <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
              <thead className="bg-gray-50 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Worker Name</th>
                  <th className="px-4 py-3">Assigned Food</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Alert Channels</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {workers.map((worker) => (
                  <tr key={worker.id} className="hover:bg-gray-50/50 transition">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-xs shrink-0">
                          {worker.name?.charAt(0) || 'W'}
                        </div>
                        <div>
                          <span className="font-semibold text-gray-900 block">{worker.name}</span>
                          {worker.user?.id && (
                            <span className="text-[10px] text-gray-400">User ID: {worker.user.id}</span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <Utensils className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <div>
                          <span className="font-medium text-gray-800 block">{worker.fastFood?.name || 'Item #' + worker.fastFoodId}</span>
                          {worker.seller && (
                            <span className="text-[10px] text-blue-600">Seller: {worker.seller.name || `ID ${worker.sellerId}`}</span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1 text-xs text-gray-700">
                          <Phone className="w-3 h-3 text-gray-400" />
                          <span>{worker.phone}</span>
                        </div>
                        {worker.email && (
                          <div className="flex items-center gap-1 text-[11px] text-gray-500">
                            <Mail className="w-3 h-3 text-gray-400" />
                            <span>{worker.email}</span>
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {worker.notificationChannels?.whatsapp && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-green-100 text-green-800">
                            WhatsApp
                          </span>
                        )}
                        {worker.notificationChannels?.sms && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800">
                            SMS
                          </span>
                        )}
                        {worker.notificationChannels?.inApp && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-800">
                            App
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${worker.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-600'
                        }`}>
                        {worker.isActive ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                        {worker.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenDialog(worker)}
                          className="p-1.5 text-gray-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition"
                          title="Edit"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(worker.id)}
                          className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                          title="Remove"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Worker Modal */}
      {dialogOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-xl border border-gray-100 w-full max-w-lg overflow-hidden animate-in zoom-in-95">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <h3 className="font-extrabold text-gray-900 text-lg flex items-center gap-2">
                <span>👨‍🍳</span>
                <span>{editingWorker ? 'Edit Kitchen Worker' : 'Assign Kitchen Worker'}</span>
              </h3>
              <button
                type="button"
                onClick={handleCloseDialog}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                  Assigned FastFood Item *
                </label>
                <select
                  value={formData.fastFoodId}
                  onChange={(e) => handleInputChange('fastFoodId', e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none bg-white font-medium"
                  required
                >
                  <option value="">-- Select FastFood Item --</option>
                  {fastFoods.map((food) => (
                    <option key={food.id} value={food.id}>
                      {food.name} (KES {Number(food.discountPrice || food.displayPrice || food.basePrice || food.price || 0).toLocaleString()})
                    </option>
                  ))}
                </select>
              </div>

              {/* NEW: Toggle between existing user and new worker */}
              {!editingWorker && (
                <div className="flex items-center gap-3 p-3 bg-blue-50 border border-blue-200 rounded-xl">
                  <input
                    type="checkbox"
                    id="useExistingUser"
                    checked={useExistingUser}
                    onChange={(e) => {
                      setUseExistingUser(e.target.checked);
                      if (!e.target.checked) {
                        setSelectedUser(null);
                        setSearchQuery('');
                        setSearchResults([]);
                        setFormData(prev => ({ ...prev, userId: null, name: '', phone: '', email: '' }));
                      }
                    }}
                    className="w-4 h-4 text-emerald-600 focus:ring-emerald-500 rounded"
                  />
                  <label htmlFor="useExistingUser" className="text-xs font-semibold text-gray-700 cursor-pointer">
                    🔍 Assign an existing system user as worker
                  </label>
                </div>
              )}

              {/* NEW: User search interface */}
              {useExistingUser && !selectedUser ? (
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                    Search Existing User *
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search by name, email, or phone..."
                      className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                      autoComplete="off"
                    />
                    {searchLoading && (
                      <div className="absolute right-3 top-1/2 -translate-y-1/2">
                        <Loader2 className="w-4 h-4 text-gray-400 animate-spin" />
                      </div>
                    )}
                  </div>

                  {/* Search Results Dropdown */}
                  {searchResults.length > 0 && (
                    <div className="border border-gray-200 rounded-xl bg-white shadow-lg max-h-60 overflow-y-auto">
                      {searchResults.map((user) => (
                        <button
                          key={user.id}
                          type="button"
                          onClick={() => handleSelectUser(user)}
                          className="w-full px-4 py-3 hover:bg-emerald-50 transition flex items-center gap-3 border-b border-gray-100 last:border-0"
                        >
                          <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-sm shrink-0">
                            {(user.name || user.username || 'U').charAt(0).toUpperCase()}
                          </div>
                          <div className="text-left flex-1 min-w-0">
                            <div className="font-semibold text-sm text-gray-900 truncate">
                              {user.name || user.username || 'Unnamed User'}
                            </div>
                            <div className="text-xs text-gray-500 truncate">{user.email}</div>
                            {user.phoneNumber && (
                              <div className="text-xs text-gray-400">{user.phoneNumber}</div>
                            )}
                          </div>
                          <User className="w-4 h-4 text-gray-400 shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}

                  {searchQuery.trim().length >= 2 && searchResults.length === 0 && !searchLoading && (
                    <div className="text-xs text-gray-500 text-center py-3 bg-gray-50 rounded-lg border border-dashed border-gray-200">
                      No users found matching "{searchQuery}"
                    </div>
                  )}
                </div>
              ) : null}

              {/* NEW: Selected User Display */}
              {useExistingUser && selectedUser ? (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl">
                  <div className="flex items-center gap-3 mb-2">
                    <div className="w-12 h-12 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold text-lg shrink-0">
                      {(selectedUser.name || selectedUser.username || 'U').charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-bold text-gray-900">{selectedUser.name || selectedUser.username}</div>
                      <div className="text-xs text-gray-600">{selectedUser.email}</div>
                      {selectedUser.phone && !selectedUser.phone.startsWith('nophone_') ? (
                        <div className="text-xs text-gray-600">{selectedUser.phone}</div>
                      ) : (
                        <div className="text-xs text-amber-600 font-medium">⚠️ No phone number linked</div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedUser(null);
                        setFormData(prev => ({ ...prev, userId: null, name: '', phone: '', email: '' }));
                      }}
                      className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-100 rounded-lg transition"
                      title="Clear selection"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Show extra contact fields when the selected user has no phone on their account */}
                  {selectedUser && (!selectedUser.phone || selectedUser.phone === '' || selectedUser.phone.startsWith('nophone_')) && (
                    <div className="mt-3 pt-3 border-t border-emerald-200 space-y-3">
                      <div>
                        <label className="block text-xs font-bold text-emerald-900 mb-1">
                          Add Alert Phone Number (WhatsApp / SMS)
                        </label>
                        <input
                          type="tel"
                          value={formData.phone}
                          onChange={(e) => handleInputChange('phone', e.target.value)}
                          placeholder="e.g. 07XXXXXXXX or +254..."
                          className="w-full px-3 py-1.5 border border-emerald-300 rounded-lg text-sm bg-white font-mono focus:ring-2 focus:ring-emerald-500 outline-none"
                        />
                        <p className="text-xs text-gray-500 mt-1">Leave blank to use email alerts only</p>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-emerald-900 mb-1">
                          Alert Email ✉️
                        </label>
                        <input
                          type="email"
                          value={formData.email}
                          onChange={(e) => handleInputChange('email', e.target.value)}
                          placeholder="worker@example.com"
                          className="w-full px-3 py-1.5 border border-emerald-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500 outline-none"
                        />
                        <p className="text-xs text-gray-500 mt-1">Email will be used for order alerts when no phone is set</p>
                      </div>
                    </div>
                  )}

                  <div className="text-xs text-emerald-700 font-medium mt-2">
                    ✓ This user will be assigned as worker for the selected fastfood item
                  </div>
                </div>
              ) : null}

              {/* Show manual input fields only if NOT using existing user OR no user selected */}
              {(!useExistingUser || !selectedUser) && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                        Worker Name *
                      </label>
                      <input
                        type="text"
                        value={formData.name}
                        onChange={(e) => handleInputChange('name', e.target.value)}
                        placeholder="e.g. John Chef"
                        className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                        required={!useExistingUser}
                        disabled={useExistingUser}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                        Phone Number (Alerts) *
                      </label>
                      <input
                        type="tel"
                        value={formData.phone}
                        onChange={(e) => handleInputChange('phone', e.target.value)}
                        placeholder="07XXXXXXXX or +254..."
                        className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none font-mono"
                        required={!useExistingUser}
                        disabled={useExistingUser}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                      Email (Optional)
                    </label>
                    <input
                      type="email"
                      value={formData.email}
                      onChange={(e) => handleInputChange('email', e.target.value)}
                      placeholder="worker@example.com"
                      className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                      disabled={useExistingUser}
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">
                  Order Notification Channels
                </label>
                <div className="grid grid-cols-2 gap-2 p-3 bg-gray-50 rounded-xl border border-gray-200">
                  <label className="flex items-center gap-2 text-xs font-semibold text-gray-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.notificationChannels.whatsapp}
                      onChange={(e) => handleNotificationChannelChange('whatsapp', e.target.checked)}
                      className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                    />
                    <span>💬 WhatsApp</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs font-semibold text-gray-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.notificationChannels.sms}
                      onChange={(e) => handleNotificationChannelChange('sms', e.target.checked)}
                      className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                    />
                    <span>📱 SMS</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs font-semibold text-gray-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.notificationChannels.inApp}
                      onChange={(e) => handleNotificationChannelChange('inApp', e.target.checked)}
                      className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                    />
                    <span>🔔 In-App Alerts</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs font-semibold text-gray-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.notificationChannels.email}
                      onChange={(e) => handleNotificationChannelChange('email', e.target.checked)}
                      className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                    />
                    <span>✉️ Email</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">
                  Worker Dashboard Permissions
                </label>
                <div className="space-y-2 p-3 bg-gray-50 rounded-xl border border-gray-200">
                  <label className="flex items-center gap-2 text-xs text-gray-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.permissions.viewOrders}
                      onChange={(e) => handlePermissionChange('viewOrders', e.target.checked)}
                      className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                    />
                    <span>Can view orders assigned to this item</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-gray-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.permissions.acceptOrders}
                      onChange={(e) => handlePermissionChange('acceptOrders', e.target.checked)}
                      className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                    />
                    <span>Can accept incoming orders</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-gray-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.permissions.markPacked}
                      onChange={(e) => handlePermissionChange('markPacked', e.target.checked)}
                      className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                    />
                    <span>Can mark order as packed & ready for pickup</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-gray-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.permissions.toggleAvailability}
                      onChange={(e) => handlePermissionChange('toggleAvailability', e.target.checked)}
                      className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                    />
                    <span>Can toggle item availability (Meal Ready / Out of Stock)</span>
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={handleCloseDialog}
                  disabled={submitting}
                  className="px-4 py-2 text-sm font-semibold text-gray-600 hover:text-gray-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 bg-emerald-600 text-white rounded-xl text-sm font-bold hover:bg-emerald-700 transition disabled:opacity-50 flex items-center gap-2 shadow-xs"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{editingWorker ? 'Update Worker' : 'Save Worker'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default FastFoodWorkerManagement;
