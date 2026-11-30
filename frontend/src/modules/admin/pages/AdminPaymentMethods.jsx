import React, { useState, useEffect } from 'react';
import {
  CreditCard,
  Smartphone,
  Banknote,
  Wallet,
  Gift,
  Plus,
  RefreshCw,
  Edit,
  Trash2,
  Lock,
  Unlock,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  ArrowUp,
  ArrowDown,
  X,
  Save,
  Check,
  ShoppingBag,
  Utensils,
  Ticket,
  Layers,
  Info,
  DollarSign
} from 'lucide-react';
import paymentMethodApi from '../../../shared/services/paymentMethodApi';

const SCOPES_CONFIG = [
  { id: 'marketplace', label: 'Marketplace Cart', icon: ShoppingBag, color: 'blue' },
  { id: 'fastfood', label: 'Fast Food Orders', icon: Utensils, color: 'orange' },
  { id: 'vouchers', label: 'Voucher Purchases', icon: Ticket, color: 'purple' },
  { id: 'subscriptions', label: 'Subscriptions', icon: Layers, color: 'emerald' },
];

const ROLES_OPTIONS = [
  { id: 'customer', label: 'Registered Customers' },
  { id: 'guest', label: 'Guests (Unregistered)' },
  { id: 'student', label: 'Students' },
  { id: 'seller', label: 'Sellers' },
  { id: 'marketer', label: 'Marketers' },
];

const getIconComponent = (iconName) => {
  switch (iconName?.toLowerCase()) {
    case 'smartphone':
      return Smartphone;
    case 'banknote':
      return Banknote;
    case 'wallet':
      return Wallet;
    case 'gift':
      return Gift;
    case 'creditcard':
    default:
      return CreditCard;
  }
};

export default function AdminPaymentMethods() {
  const [methods, setMethods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterScope, setFilterScope] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMethod, setEditingMethod] = useState(null);
  const [saving, setSaving] = useState(false);

  // Form State
  const initialForm = {
    code: '',
    name: '',
    description: '',
    icon: 'Smartphone',
    type: 'manual_verification',
    isEnabled: true,
    displayOrder: 0,
    allowedScopes: ['marketplace', 'fastfood', 'vouchers', 'subscriptions'],
    minOrderAmount: 0,
    maxOrderAmount: '',
    restrictedCategoryIds: [],
    allowedRoles: ['customer', 'guest', 'student', 'seller', 'marketer'],
    paybillOrTill: '',
    accountNumber: '',
    accountName: '',
    instructions: '',
    requireProofUpload: false,
    badgeText: ''
  };
  const [formData, setFormData] = useState(initialForm);

  useEffect(() => {
    fetchMethods();
  }, []);

  const showFeedback = (type, text) => {
    setFeedback({ type, text });
    setTimeout(() => {
      setFeedback({ type: '', text: '' });
    }, 4000);
  };

  const fetchMethods = async () => {
    try {
      setLoading(true);
      const res = await paymentMethodApi.getAllAdmin();
      if (res.data && res.data.success) {
        setMethods(res.data.data);
      } else {
        showFeedback('error', res.data?.message || 'Failed to load payment methods');
      }
    } catch (err) {
      console.error('Error fetching payment methods:', err);
      showFeedback('error', err.response?.data?.message || 'Network error fetching payment methods.');
    } finally {
      setLoading(false);
    }
  };

  const handleToggle = async (method) => {
    if (method.isLocked) {
      showFeedback('error', `This payment option is locked: ${method.lockedReason || 'Cannot be enabled.'}`);
      return;
    }

    try {
      const res = await paymentMethodApi.toggleMethod(method.id);
      if (res.data && res.data.success) {
        setMethods(prev =>
          prev.map(m => (m.id === method.id ? { ...m, isEnabled: res.data.data.isEnabled } : m))
        );
        showFeedback('success', res.data.message);
      }
    } catch (err) {
      console.error('Toggle error:', err);
      showFeedback('error', err.response?.data?.message || 'Failed to toggle status.');
    }
  };

  const handleOpenAdd = () => {
    setEditingMethod(null);
    setFormData({
      ...initialForm,
      displayOrder: methods.length + 1
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (method) => {
    setEditingMethod(method);
    let parsedScopes = [];
    try {
      let _s = method.allowedScopes;
      if (typeof _s === 'string') _s = JSON.parse(_s);
      if (typeof _s === 'string') _s = JSON.parse(_s); // double-encode guard
      parsedScopes = Array.isArray(_s) ? _s : ['marketplace'];
    } catch (e) {
      parsedScopes = ['marketplace'];
    }

    let parsedRoles = [];
    try {
      let _r = method.allowedRoles;
      if (typeof _r === 'string') _r = JSON.parse(_r);
      if (typeof _r === 'string') _r = JSON.parse(_r); // double-encode guard
      parsedRoles = Array.isArray(_r) ? _r : ['customer', 'guest'];
    } catch (e) {
      parsedRoles = ['customer', 'guest'];
    }

    setFormData({
      code: method.code || '',
      name: method.name || '',
      description: method.description || '',
      icon: method.icon || 'CreditCard',
      type: method.type || 'manual_verification',
      isEnabled: method.isEnabled,
      displayOrder: method.displayOrder || 0,
      allowedScopes: parsedScopes,
      minOrderAmount: method.minOrderAmount || 0,
      maxOrderAmount: method.maxOrderAmount !== null && method.maxOrderAmount !== undefined ? method.maxOrderAmount : '',
      restrictedCategoryIds: method.restrictedCategoryIds || [],
      allowedRoles: parsedRoles,
      paybillOrTill: method.paybillOrTill || '',
      accountNumber: method.accountNumber || '',
      accountName: method.accountName || '',
      instructions: method.instructions || '',
      requireProofUpload: !!method.requireProofUpload,
      badgeText: method.badgeText || ''
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      showFeedback('error', 'Please enter a payment option name.');
      return;
    }

    try {
      setSaving(true);
      if (editingMethod) {
        const res = await paymentMethodApi.updateMethod(editingMethod.id, formData);
        if (res.data && res.data.success) {
          showFeedback('success', res.data.message);
          setIsModalOpen(false);
          fetchMethods();
        }
      } else {
        const res = await paymentMethodApi.createMethod(formData);
        if (res.data && res.data.success) {
          showFeedback('success', res.data.message);
          setIsModalOpen(false);
          fetchMethods();
        }
      }
    } catch (err) {
      console.error('Save error:', err);
      showFeedback('error', err.response?.data?.message || 'Failed to save payment option.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (method) => {
    const isProtected = ['mpesa_till', 'cash_on_delivery', 'wallet', 'voucher', 'stk_push'].includes(method.code);
    if (isProtected) {
      showFeedback('error', `"${method.name}" is a core system payment method. You can disable it, but not delete it.`);
      return;
    }

    if (!window.confirm(`Are you sure you want to delete payment option "${method.name}"?`)) {
      return;
    }

    try {
      const res = await paymentMethodApi.deleteMethod(method.id);
      if (res.data && res.data.success) {
        showFeedback('success', res.data.message);
        setMethods(prev => prev.filter(m => m.id !== method.id));
      }
    } catch (err) {
      console.error('Delete error:', err);
      showFeedback('error', err.response?.data?.message || 'Failed to delete payment option.');
    }
  };

  const handleMove = async (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= methods.length) return;

    const newMethods = [...methods];
    const temp = newMethods[index];
    newMethods[index] = newMethods[targetIndex];
    newMethods[targetIndex] = temp;

    // Update display orders
    const orders = newMethods.map((m, idx) => ({ id: m.id, displayOrder: idx + 1 }));
    setMethods(newMethods.map((m, idx) => ({ ...m, displayOrder: idx + 1 })));

    try {
      await paymentMethodApi.reorderMethods(orders);
      showFeedback('success', 'Order updated successfully.');
    } catch (err) {
      console.error('Reorder error:', err);
      fetchMethods(); // revert on fail
    }
  };

  const toggleScopeInForm = (scopeId) => {
    const current = formData.allowedScopes || [];
    if (current.includes(scopeId)) {
      setFormData({ ...formData, allowedScopes: current.filter(s => s !== scopeId) });
    } else {
      setFormData({ ...formData, allowedScopes: [...current, scopeId] });
    }
  };

  const toggleRoleInForm = (roleId) => {
    const current = formData.allowedRoles || [];
    if (current.includes(roleId)) {
      setFormData({ ...formData, allowedRoles: current.filter(r => r !== roleId) });
    } else {
      setFormData({ ...formData, allowedRoles: [...current, roleId] });
    }
  };

  // Filter methods
  const filteredMethods = methods.filter(method => {
    // Search
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const matchName = method.name?.toLowerCase().includes(q);
      const matchCode = method.code?.toLowerCase().includes(q);
      const matchTill = method.paybillOrTill?.toLowerCase().includes(q);
      const matchAccountName = method.accountName?.toLowerCase().includes(q);
      if (!matchName && !matchCode && !matchTill && !matchAccountName) return false;
    }

    // Status
    if (filterStatus === 'enabled' && !method.isEnabled) return false;
    if (filterStatus === 'disabled' && method.isEnabled) return false;
    if (filterStatus === 'locked' && !method.isLocked) return false;

    // Scope
    if (filterScope !== 'all') {
      let scopes = [];
      try {
        let _s = method.allowedScopes;
        if (typeof _s === 'string') _s = JSON.parse(_s);
        if (typeof _s === 'string') _s = JSON.parse(_s); // double-encode guard
        scopes = Array.isArray(_s) ? _s : [];
      } catch (e) {
        scopes = [];
      }
      if (!scopes.includes(filterScope)) return false;
    }

    return true;
  });

  // Analytics counts
  const totalCount = methods.length;
  const activeCount = methods.filter(m => m.isEnabled && !m.isLocked).length;
  const lockedCount = methods.filter(m => m.isLocked).length;

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {/* Top Banner / Feedback Alert */}
      {feedback.text && (
        <div
          className={`p-4 rounded-xl flex items-center justify-between shadow-sm border transition-all ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-red-50 text-red-800 border-red-200'
          }`}
        >
          <div className="flex items-center space-x-3">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            )}
            <p className="text-sm font-medium">{feedback.text}</p>
          </div>
          <button
            onClick={() => setFeedback({ type: '', text: '' })}
            className="text-gray-400 hover:text-gray-600 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-white p-6 rounded-2xl border border-gray-100 shadow-xs">
        <div>
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-emerald-100 text-emerald-700 rounded-xl">
              <CreditCard className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Payment Options Management</h1>
              <p className="text-sm text-gray-500 mt-0.5">
                Central control for checkout payment methods across Marketplace, Fast Food, Vouchers, and Subscriptions.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          <button
            onClick={fetchMethods}
            disabled={loading}
            className="px-3.5 py-2.5 border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 flex items-center space-x-2 text-sm font-medium transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-emerald-600' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            onClick={handleOpenAdd}
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl flex items-center space-x-2 text-sm font-medium shadow-xs transition"
          >
            <Plus className="w-4 h-4" />
            <span>Add Payment Option</span>
          </button>
        </div>
      </div>

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">Total Configured</span>
            <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
              <CreditCard className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-gray-900">{totalCount}</div>
          <p className="text-xs text-gray-500 mt-1">Options stored in database</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">Active on Storefront</span>
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-600">{activeCount}</div>
          <p className="text-xs text-gray-500 mt-1">Visible to buyers</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">Disabled</span>
            <div className="p-2 bg-gray-100 text-gray-600 rounded-lg">
              <AlertCircle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-gray-700">{totalCount - activeCount - lockedCount}</div>
          <p className="text-xs text-gray-500 mt-1">Hidden from public view</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">Locked Platform-Wide</span>
            <div className="p-2 bg-red-50 text-red-600 rounded-lg">
              <Lock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-red-600">{lockedCount}</div>
          <p className="text-xs text-red-500 mt-1 font-medium">{lockedCount > 0 ? `${lockedCount} method(s) locked` : 'All methods unlocked'}</p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        {/* Scope Tabs */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setFilterScope('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              filterScope === 'all'
                ? 'bg-gray-900 text-white shadow-xs'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            All Scopes ({totalCount})
          </button>
          {SCOPES_CONFIG.map(scope => {
            const Icon = scope.icon;
            const count = methods.filter(m => {
              try {
                const sc = typeof m.allowedScopes === 'string' ? JSON.parse(m.allowedScopes) : m.allowedScopes;
                return sc?.includes(scope.id);
              } catch (e) {
                return false;
              }
            }).length;
            return (
              <button
                key={scope.id}
                onClick={() => setFilterScope(scope.id)}
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  filterScope === scope.id
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{scope.label}</span>
                <span className="opacity-75">({count})</span>
              </button>
            );
          })}
        </div>

        {/* Search & Status Filters */}
        <div className="flex items-center space-x-3">
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs font-medium text-gray-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="all">All Statuses</option>
            <option value="enabled">Active / Enabled</option>
            <option value="disabled">Inactive / Disabled</option>
            <option value="locked">Locked Only</option>
          </select>

          <input
            type="text"
            placeholder="Search name, code, till..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 w-48 sm:w-60"
          />
        </div>
      </div>

      {/* Methods Cards Grid */}
      {loading ? (
        <div className="p-12 text-center bg-white rounded-2xl border border-gray-100">
          <RefreshCw className="w-8 h-8 text-emerald-600 animate-spin mx-auto mb-3" />
          <p className="text-sm text-gray-600 font-medium">Loading payment methods...</p>
        </div>
      ) : filteredMethods.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-2xl border border-gray-100">
          <AlertCircle className="w-10 h-10 text-gray-300 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-gray-800">No payment methods found</h3>
          <p className="text-xs text-gray-500 mt-1">Try adjusting your scope or status filter.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredMethods.map((method, index) => {
            const Icon = getIconComponent(method.icon);
            let parsedScopes = [];
            try {
              let _s = method.allowedScopes;
              if (typeof _s === 'string') _s = JSON.parse(_s);
              if (typeof _s === 'string') _s = JSON.parse(_s); // double-encode guard
              parsedScopes = Array.isArray(_s) ? _s : [];
            } catch (e) {
              parsedScopes = [];
            }

            return (
              <div
                key={method.id}
                className={`bg-white rounded-2xl border p-5 transition-all shadow-xs ${
                  method.isLocked
                    ? 'border-red-200 bg-red-50/20'
                    : method.isEnabled
                    ? 'border-emerald-100 hover:border-emerald-300'
                    : 'border-gray-200 opacity-75'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                  {/* Left: Icon, Name, Code, Badges */}
                  <div className="flex items-start space-x-4">
                    <div
                      className={`p-3 rounded-xl shrink-0 ${
                        method.isLocked
                          ? 'bg-red-100 text-red-600'
                          : method.isEnabled
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-gray-100 text-gray-400'
                      }`}
                    >
                      <Icon className="w-6 h-6" />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-gray-900">{method.name}</h3>
                        <span className="font-mono text-xs px-2 py-0.5 bg-gray-100 text-gray-700 rounded-md">
                          {method.code}
                        </span>

                        {method.badgeText && (
                          <span className="px-2 py-0.5 bg-amber-100 text-amber-800 text-xs font-semibold rounded-md">
                            {method.badgeText}
                          </span>
                        )}

                        {method.isLocked && (
                          <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 bg-red-100 text-red-700 text-xs font-bold rounded-full">
                            <Lock className="w-3 h-3 mr-1" /> Locked System-Wide
                          </span>
                        )}

                        {method.requireProofUpload && (
                          <span className="px-2 py-0.5 bg-blue-50 text-blue-700 text-xs font-medium rounded-md border border-blue-200">
                            Proof Screenshot Required
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-gray-600 max-w-2xl leading-relaxed">
                        {method.description || 'No description provided.'}
                      </p>

                      {/* Till / Paybill credentials & Account Name */}
                      {(method.paybillOrTill || method.accountNumber || method.accountName) && (
                        <div className="flex flex-wrap items-center gap-2.5 pt-1 text-xs text-gray-700">
                          {method.paybillOrTill && (
                            <span className="bg-gray-100 px-2.5 py-1 rounded-md font-medium border border-gray-200">
                              Till / Paybill: <strong className="font-mono text-gray-900">{method.paybillOrTill}</strong>
                            </span>
                          )}
                          {method.accountNumber && (
                            <span className="bg-gray-100 px-2.5 py-1 rounded-md font-medium border border-gray-200">
                              Account No: <strong className="font-mono text-gray-900">{method.accountNumber}</strong>
                            </span>
                          )}
                          {method.accountName && (
                            <span className="bg-emerald-50 text-emerald-800 px-2.5 py-1 rounded-md font-medium border border-emerald-200 flex items-center gap-1.5">
                              <span>Recipient Name to Verify:</span>
                              <strong className="font-bold text-emerald-950">{method.accountName}</strong>
                            </span>
                          )}
                        </div>
                      )}

                      {/* Scopes Badges */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-xs text-gray-400 font-medium mr-1">Active on:</span>
                        {parsedScopes.length === 0 ? (
                          <span className="text-xs text-amber-600 bg-amber-50 px-2 py-0.5 rounded-md font-medium">
                            No scopes assigned (hidden everywhere)
                          </span>
                        ) : (
                          parsedScopes.map(scopeId => {
                            const conf = SCOPES_CONFIG.find(s => s.id === scopeId);
                            return (
                              <span
                                key={scopeId}
                                className="inline-flex items-center space-x-1 text-xs px-2 py-0.5 bg-emerald-50 text-emerald-800 rounded-md font-medium border border-emerald-100"
                              >
                                <span>{conf ? conf.label : scopeId}</span>
                              </span>
                            );
                          })
                        )}
                      </div>

                      {/* Order Limits */}
                      {(method.minOrderAmount > 0 || method.maxOrderAmount) && (
                        <div className="text-xs text-gray-500 pt-0.5">
                          Amount Limits:{' '}
                          <span className="font-medium text-gray-800">
                            {method.minOrderAmount > 0 ? `Min KSh ${method.minOrderAmount}` : 'No Min'}
                            {' — '}
                            {method.maxOrderAmount ? `Max KSh ${method.maxOrderAmount}` : 'Unlimited'}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right: Master Toggle & Action Controls */}
                  <div className="flex flex-wrap items-center gap-3 border-t lg:border-t-0 pt-3 lg:pt-0 justify-between lg:justify-end">
                    {/* Reorder Up/Down */}
                    <div className="flex items-center space-x-1 bg-gray-100 p-1 rounded-xl">
                      <button
                        onClick={() => handleMove(index, -1)}
                        disabled={index === 0}
                        title="Move Up"
                        className="p-1.5 text-gray-500 hover:text-gray-900 disabled:opacity-30 disabled:hover:text-gray-500 rounded-lg hover:bg-white transition"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleMove(index, 1)}
                        disabled={index === filteredMethods.length - 1}
                        title="Move Down"
                        className="p-1.5 text-gray-500 hover:text-gray-900 disabled:opacity-30 disabled:hover:text-gray-500 rounded-lg hover:bg-white transition"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Master Status Toggle */}
                    <div className="flex items-center space-x-2">
                      <span className={`text-xs font-semibold ${method.isEnabled && !method.isLocked ? 'text-emerald-700' : 'text-gray-400'}`}>
                        {method.isLocked ? 'LOCKED' : method.isEnabled ? 'ENABLED' : 'DISABLED'}
                      </span>
                      <button
                        onClick={() => handleToggle(method)}
                        disabled={method.isLocked}
                        title={
                          method.isLocked
                            ? `Locked platform-wide: ${method.lockedReason}`
                            : method.isEnabled
                            ? 'Click to Disable'
                            : 'Click to Enable'
                        }
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                          method.isLocked
                            ? 'bg-red-300 cursor-not-allowed opacity-60'
                            : method.isEnabled
                            ? 'bg-emerald-600'
                            : 'bg-gray-300'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                            method.isEnabled && !method.isLocked ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    {/* Edit Button */}
                    <button
                      onClick={() => handleOpenEdit(method)}
                      className="p-2 text-gray-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-xl border border-gray-200 transition"
                      title="Edit Payment Details"
                    >
                      <Edit className="w-4 h-4" />
                    </button>

                    {/* Delete Custom (non-core) Button */}
                    {!['mpesa_till', 'cash_on_delivery', 'wallet', 'voucher', 'stk_push'].includes(method.code) && (
                      <button
                        onClick={() => handleDelete(method)}
                        className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-xl border border-gray-200 transition"
                        title="Delete Custom Method"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Locked Banner details if locked */}
                {method.isLocked && (
                  <div className="mt-4 p-3 bg-red-100/60 border border-red-200 rounded-xl flex items-center space-x-2 text-xs text-red-800">
                    <Lock className="w-4 h-4 text-red-600 shrink-0" />
                    <span>
                      <strong>Platform Lock Active:</strong> {method.lockedReason || 'This mode is locked across all interfaces.'}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-gray-100">
            {/* Modal Header */}
            <div className="p-6 border-b border-gray-100 flex items-center justify-between sticky top-0 bg-white z-10">
              <div className="flex items-center space-x-3">
                <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl">
                  <CreditCard className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-gray-900">
                    {editingMethod ? `Edit: ${editingMethod.name}` : 'Add New Payment Option'}
                  </h2>
                  <p className="text-xs text-gray-500">Configure availability, scopes, instructions, and limits</p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-2 text-gray-400 hover:text-gray-600 rounded-xl hover:bg-gray-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body Form */}
            <form onSubmit={handleSave} className="p-6 space-y-5">
              {/* Name & Code */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                    Display Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g. Lipa na M-Pesa Buy Goods"
                    className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                    System Code
                  </label>
                  <input
                    type="text"
                    disabled={!!editingMethod}
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                    placeholder="Auto-generated if empty"
                    className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-60 disabled:bg-gray-100 font-mono"
                  />
                </div>
              </div>

              {/* Description & Badge */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                    Short Description
                  </label>
                  <input
                    type="text"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="Customer-facing subtitle during checkout"
                    className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                    Badge Text
                  </label>
                  <input
                    type="text"
                    value={formData.badgeText}
                    onChange={(e) => setFormData({ ...formData, badgeText: e.target.value })}
                    placeholder="e.g. Recommended, Zero Fee"
                    className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {/* Icon & Payment Type */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                    Icon
                  </label>
                  <select
                    value={formData.icon}
                    onChange={(e) => setFormData({ ...formData, icon: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="Smartphone">Smartphone (M-Pesa / Mobile Money)</option>
                    <option value="Banknote">Banknote (Cash on Delivery)</option>
                    <option value="Wallet">Wallet (Platform Balance)</option>
                    <option value="Gift">Gift (Voucher / Coupon)</option>
                    <option value="CreditCard">CreditCard (General Card / Bank)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                    Verification Type
                  </label>
                  <select
                    value={formData.type}
                    onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="manual_verification">Manual Verification (Screenshot / Till)</option>
                    <option value="cash_on_delivery">Cash on Delivery</option>
                    <option value="internal_balance">Internal Balance (Wallet/Voucher)</option>
                    <option value="gateway">External Automated Gateway</option>
                  </select>
                </div>
              </div>

              {/* Till / Paybill Credentials */}
              <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 space-y-4">
                <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                  Payment Account & Till Details
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      Till Number / Paybill Business No.
                    </label>
                    <input
                      type="text"
                      value={formData.paybillOrTill}
                      onChange={(e) => setFormData({ ...formData, paybillOrTill: e.target.value })}
                      placeholder="e.g. 174379 or 714888"
                      className="w-full px-3.5 py-2 bg-white border border-gray-200 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      Account Reference / Number (for Paybill / Bank)
                    </label>
                    <input
                      type="text"
                      value={formData.accountNumber}
                      onChange={(e) => setFormData({ ...formData, accountNumber: e.target.value })}
                      placeholder="e.g. 223052 or OrderNumber"
                      className="w-full px-3.5 py-2 bg-white border border-gray-200 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Registered Recipient / Business Name <span className="text-emerald-600 font-normal">(Customer Verification Name)</span>
                    </label>
                    <input
                      type="text"
                      value={formData.accountName}
                      onChange={(e) => setFormData({ ...formData, accountName: e.target.value })}
                      placeholder="e.g. COMRADES360, COMRADES FAST FOOD, EQUITY BANK - COMRADES360"
                      className="w-full px-3.5 py-2 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium text-gray-900"
                    />
                    <p className="text-[11px] text-gray-500 mt-1">
                      The official registered name displayed on the customer's phone or bank prompt. Customers check this to confirm they are paying to the correct account before entering their PIN.
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">
                    Payment Instructions for Buyer
                  </label>
                  <textarea
                    rows={3}
                    value={formData.instructions}
                    onChange={(e) => setFormData({ ...formData, instructions: e.target.value })}
                    placeholder="1. Go to Lipa na M-Pesa... 2. Enter Till... 3. Enter amount..."
                    className="w-full px-3.5 py-2 bg-white border border-gray-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="flex items-center space-x-2 pt-1">
                  <input
                    type="checkbox"
                    id="requireProofUpload"
                    checked={formData.requireProofUpload}
                    onChange={(e) => setFormData({ ...formData, requireProofUpload: e.target.checked })}
                    className="h-4 w-4 text-emerald-600 focus:ring-emerald-500 border-gray-300 rounded"
                  />
                  <label htmlFor="requireProofUpload" className="text-xs font-medium text-gray-700 cursor-pointer">
                    Require buyer to upload payment confirmation screenshot before placing order
                  </label>
                </div>
              </div>

              {/* Scopes Section (Where does this appear?) */}
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">
                  Allowed Scopes / Available On Pages:
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {SCOPES_CONFIG.map(scope => {
                    const Icon = scope.icon;
                    const isChecked = formData.allowedScopes.includes(scope.id);
                    return (
                      <div
                        key={scope.id}
                        onClick={() => toggleScopeInForm(scope.id)}
                        className={`flex items-center space-x-3 p-3 rounded-xl border cursor-pointer transition ${
                          isChecked
                            ? 'bg-emerald-50/60 border-emerald-300 text-emerald-900'
                            : 'bg-white border-gray-200 text-gray-500 hover:bg-gray-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}} // handled by parent onClick
                          className="h-4 w-4 text-emerald-600 focus:ring-emerald-500 border-gray-300 rounded"
                        />
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="text-xs font-semibold">{scope.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Transaction Limits */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                    Minimum Order Amount (KSh)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={formData.minOrderAmount}
                    onChange={(e) => setFormData({ ...formData, minOrderAmount: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <span className="text-[11px] text-gray-400">0 means no minimum</span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                    Maximum Order Amount (KSh)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={formData.maxOrderAmount}
                    onChange={(e) => setFormData({ ...formData, maxOrderAmount: e.target.value })}
                    placeholder="Leave blank for unlimited"
                    className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <span className="text-[11px] text-gray-400">e.g. 5,000 for Cash on Delivery</span>
                </div>
              </div>

              {/* Allowed Roles */}
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">
                  Eligible User Roles:
                </label>
                <div className="flex flex-wrap gap-2">
                  {ROLES_OPTIONS.map(role => {
                    const isChecked = formData.allowedRoles.includes(role.id);
                    return (
                      <button
                        type="button"
                        key={role.id}
                        onClick={() => toggleRoleInForm(role.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                          isChecked
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                        }`}
                      >
                        {role.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Modal Footer */}
              <div className="pt-4 border-t border-gray-100 flex items-center justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-gray-200 text-gray-700 rounded-xl text-sm font-medium hover:bg-gray-50 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-medium shadow-xs transition flex items-center space-x-2"
                >
                  {saving && <RefreshCw className="w-4 h-4 animate-spin" />}
                  <span>{editingMethod ? 'Save Changes' : 'Create Option'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
