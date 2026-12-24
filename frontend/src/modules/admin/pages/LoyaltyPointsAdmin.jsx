import React, { useState, useEffect, useCallback } from 'react';
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { ChevronRight, TrendingUp, Users, Gift, Settings, Search, Filter, X, ChevronDown, ChevronUp, Download } from 'lucide-react';
import API from '../../../utils/API';

export default function LoyaltyPointsAdmin() {
  const [activeTab, setActiveTab] = useState('overview');
  const [analytics, setAnalytics] = useState(null);
  const [topUsers, setTopUsers] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [config, setConfig] = useState([]);
  const [rules, setRules] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [userSearch, setUserSearch] = useState('');
  const [selectedUser, setSelectedUser] = useState(null);
  const [userSummary, setUserSummary] = useState(null);
  const [awardPoints, setAwardPoints] = useState({ userId: '', points: '', reason: '' });
  const [adjustPoints, setAdjustPoints] = useState({ userId: '', adjustment: '', reason: '' });
  const [updateConfig, setUpdateConfig] = useState({ key: '', value: '' });
  const [showCreateRule, setShowCreateRule] = useState(false);
  const [editingRule, setEditingRule] = useState(null);
  const [createRule, setCreateRule] = useState({ name: '', ruleType: '', value: '', description: '', priority: 100, startDate: '', endDate: '' });
  const [message, setMessage] = useState({ type: '', text: '' });
  const [customers, setCustomers] = useState([]);
  const [customerSort, setCustomerSort] = useState('cumulative');
  const [customerSearch, setCustomerSearch] = useState('');

  // Customers tab — advanced filter, bulk ops, pagination, manage modal
  const [customerPage, setCustomerPage] = useState(1);
  const [customerTotal, setCustomerTotal] = useState(0);
  const CUSTOMER_PAGE_SIZE = 25;
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState({ minPoints: '', maxPoints: '', minEarned: '', maxEarned: '', minRedeemed: '', maxRedeemed: '', memberSince: '', memberUntil: '', nameSearch: '', emailSearch: '', phoneSearch: '' });
  const [selectedCustomers, setSelectedCustomers] = useState([]);
  const [bulkAction, setBulkAction] = useState({ type: '', points: '', reason: '' });
  const [bulkLoading, setBulkLoading] = useState(false);
  const [manageCustomer, setManageCustomer] = useState(null);
  const [manageData, setManageData] = useState(null);
  const [manageLoading, setManageLoading] = useState(false);
  const [manageForm, setManageForm] = useState({ awardPoints: '', awardReason: '', adjustPoints: '', adjustReason: '' });
  const [manageMsg, setManageMsg] = useState({ type: '', text: '' });

  // Convert ISO date string to datetime-local format (YYYY-MM-DDTHH:mm)
  const formatDateForInput = (dateString) => {
    if (!dateString) return '';
    try {
      const date = new Date(dateString);
      if (isNaN(date.getTime())) return '';

      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      const hours = String(date.getHours()).padStart(2, '0');
      const minutes = String(date.getMinutes()).padStart(2, '0');

      return `${year}-${month}-${day}T${hours}:${minutes}`;
    } catch (e) {
      return '';
    }
  };

  // Fetch analytics
  const fetchAnalytics = async () => {
    try {
      const res = await API.get('/admin/loyalty/analytics');
      setAnalytics(res.data.data);
    } catch (err) {
      console.error('Error fetching analytics:', err);
      setMessage({ type: 'error', text: 'Failed to fetch analytics' });
    }
  };

  // Fetch top users
  const fetchTopUsers = async () => {
    try {
      const res = await API.get('/admin/loyalty/top-users?limit=10');
      setTopUsers(res.data.data);
    } catch (err) {
      console.error('Error fetching top users:', err);
      setMessage({ type: 'error', text: 'Failed to fetch top users' });
    }
  };

  // Fetch ledger
  const fetchLedger = async () => {
    try {
      const res = await API.get('/admin/loyalty/ledger?limit=50&offset=0');
      setLedger(res.data.data.data);
    } catch (err) {
      console.error('Error fetching ledger:', err);
      setMessage({ type: 'error', text: 'Failed to fetch ledger' });
    }
  };

  // Fetch configuration
  const fetchConfig = async () => {
    try {
      const res = await API.get('/admin/loyalty/config');
      setConfig(res.data.data);
    } catch (err) {
      console.error('Error fetching config:', err);
      setMessage({ type: 'error', text: 'Failed to fetch configuration' });
    }
  };

  // Fetch earning rules
  const fetchRules = async () => {
    try {
      const res = await API.get('/admin/loyalty/rules');
      setRules(res.data.data);
    } catch (err) {
      console.error('Error fetching rules:', err);
      setMessage({ type: 'error', text: 'Failed to fetch rules' });
    }
  };

  // Fetch rule templates
  const fetchTemplates = async () => {
    try {
      const res = await API.get('/admin/loyalty/rules/templates');
      setTemplates(res.data.data);
    } catch (err) {
      console.error('Error fetching templates:', err);
    }
  };

  // Fetch all customers with loyalty data
  const fetchCustomers = async (sort = customerSort, search = customerSearch, page = customerPage, activeFilters = filters) => {
    try {
      const offset = (page - 1) * CUSTOMER_PAGE_SIZE;
      const params = { limit: CUSTOMER_PAGE_SIZE, offset, sort, search };
      if (activeFilters.minPoints !== '' && activeFilters.minPoints !== undefined) params.minPoints = activeFilters.minPoints;
      if (activeFilters.maxPoints !== '' && activeFilters.maxPoints !== undefined) params.maxPoints = activeFilters.maxPoints;
      if (activeFilters.minEarned !== '' && activeFilters.minEarned !== undefined) params.minEarned = activeFilters.minEarned;
      if (activeFilters.maxEarned !== '' && activeFilters.maxEarned !== undefined) params.maxEarned = activeFilters.maxEarned;
      if (activeFilters.minRedeemed !== '' && activeFilters.minRedeemed !== undefined) params.minRedeemed = activeFilters.minRedeemed;
      if (activeFilters.maxRedeemed !== '' && activeFilters.maxRedeemed !== undefined) params.maxRedeemed = activeFilters.maxRedeemed;
      if (activeFilters.memberSince) params.memberSince = activeFilters.memberSince;
      if (activeFilters.memberUntil) params.memberUntil = activeFilters.memberUntil;
      if (activeFilters.nameSearch) params.nameSearch = activeFilters.nameSearch;
      if (activeFilters.emailSearch) params.emailSearch = activeFilters.emailSearch;
      if (activeFilters.phoneSearch) params.phoneSearch = activeFilters.phoneSearch;
      console.log('[fetchCustomers] sending params:', JSON.stringify(params));
      const res = await API.get('/admin/loyalty/customers', { params });
      setCustomers(res.data.data?.data || []);
      setCustomerTotal(res.data.data?.total || 0);
      setSelectedCustomers([]);
    } catch (err) {
      console.error('Error fetching customers:', err);
      setMessage({ type: 'error', text: 'Failed to fetch customers' });
    }
  };

  // Create earning rule
  const handleCreateRule = async (e) => {
    e.preventDefault();
    if (!createRule.name || !createRule.ruleType || !createRule.value) {
      setMessage({ type: 'error', text: 'Please fill required fields' });
      return;
    }

    try {
      const payload = {
        name: createRule.name,
        ruleType: createRule.ruleType,
        value: parseFloat(createRule.value),
        description: createRule.description,
        priority: parseInt(createRule.priority),
        startDate: createRule.startDate || null,
        endDate: createRule.endDate || null
      };

      const res = await API.post('/admin/loyalty/rules', payload);
      setMessage({ type: 'success', text: 'Rule created successfully' });
      setCreateRule({ name: '', ruleType: '', value: '', description: '', priority: 100, startDate: '', endDate: '' });
      setShowCreateRule(false);
      fetchRules();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to create rule' });
    }
  };

  // Update earning rule
  const handleUpdateRule = async (e, ruleId) => {
    e.preventDefault();
    try {
      const updateData = {};
      if (editingRule.name) updateData.name = editingRule.name;
      if (editingRule.value) updateData.value = parseFloat(editingRule.value);
      if (editingRule.description !== undefined) updateData.description = editingRule.description;
      if (editingRule.priority) updateData.priority = parseInt(editingRule.priority);

      // Convert datetime-local format back to ISO string for backend
      if (editingRule.startDate !== undefined) {
        if (editingRule.startDate) {
          updateData.startDate = new Date(editingRule.startDate).toISOString();
        } else {
          updateData.startDate = null;
        }
      }
      if (editingRule.endDate !== undefined) {
        if (editingRule.endDate) {
          updateData.endDate = new Date(editingRule.endDate).toISOString();
        } else {
          updateData.endDate = null;
        }
      }

      const res = await API.patch(`/admin/loyalty/rules/${ruleId}`, updateData);
      setMessage({ type: 'success', text: 'Rule updated successfully' });
      setEditingRule(null);
      fetchRules();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to update rule' });
    }
  };

  // Delete earning rule
  const handleDeleteRule = async (ruleId) => {
    if (!window.confirm('Are you sure you want to delete this rule?')) return;

    try {
      await API.delete(`/admin/loyalty/rules/${ruleId}`);
      setMessage({ type: 'success', text: 'Rule deleted successfully' });
      fetchRules();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to delete rule' });
    }
  };

  // Toggle rule status
  const handleToggleRule = async (ruleId) => {
    try {
      const res = await API.patch(`/admin/loyalty/rules/${ruleId}/toggle`);
      setMessage({ type: 'success', text: res.data.message });
      fetchRules();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to toggle rule' });
    }
  };

  // Award bonus points
  const handleAwardBonus = async (e) => {
    e.preventDefault();
    if (!awardPoints.userId || !awardPoints.points) {
      setMessage({ type: 'error', text: 'Please fill all fields' });
      return;
    }

    try {
      const res = await API.post('/admin/loyalty/award-bonus', {
        userId: parseInt(awardPoints.userId),
        points: parseInt(awardPoints.points),
        reason: awardPoints.reason
      });

      setMessage({ type: 'success', text: 'Points awarded successfully' });
      setAwardPoints({ userId: '', points: '', reason: '' });
      fetchTopUsers();
      fetchAnalytics();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to award points' });
    }
  };

  // Adjust points
  const handleAdjustPoints = async (e) => {
    e.preventDefault();
    if (!adjustPoints.userId || !adjustPoints.adjustment) {
      setMessage({ type: 'error', text: 'Please fill all fields' });
      return;
    }

    try {
      const res = await API.post('/admin/loyalty/adjust-points', {
        userId: parseInt(adjustPoints.userId),
        adjustment: parseInt(adjustPoints.adjustment),
        reason: adjustPoints.reason
      });

      setMessage({ type: 'success', text: 'Points adjusted successfully' });
      setAdjustPoints({ userId: '', adjustment: '', reason: '' });
      fetchTopUsers();
      fetchAnalytics();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to adjust points' });
    }
  };

  // Update configuration
  const handleUpdateConfig = async (e, key) => {
    e.preventDefault();
    if (!updateConfig.value || isNaN(updateConfig.value)) {
      setMessage({ type: 'error', text: 'Please enter a valid value' });
      return;
    }

    try {
      const res = await API.patch(`/admin/loyalty/config/${key}`, {
        value: parseFloat(updateConfig.value)
      });

      setMessage({ type: 'success', text: 'Configuration updated successfully' });
      setUpdateConfig({ key: '', value: '' });
      fetchConfig();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to update config' });
    }
  };

  // Open manage modal for a customer
  const openManage = async (customer) => {
    setManageCustomer(customer);
    setManageData(null);
    setManageLoading(true);
    setManageMsg({ type: '', text: '' });
    setManageForm({ awardPoints: '', awardReason: '', adjustPoints: '', adjustReason: '' });
    try {
      const res = await API.get(`/admin/loyalty/users/${customer.id}`);
      setManageData(res.data.data);
    } catch {
      setManageMsg({ type: 'error', text: 'Failed to load customer details' });
    } finally {
      setManageLoading(false);
    }
  };

  // Award points from manage modal
  const handleManageAward = async (e) => {
    e.preventDefault();
    if (!manageForm.awardPoints) return;
    setManageLoading(true);
    try {
      await API.post('/admin/loyalty/award-bonus', {
        userId: manageCustomer.id,
        points: parseInt(manageForm.awardPoints),
        reason: manageForm.awardReason
      });
      setManageMsg({ type: 'success', text: `Awarded ${manageForm.awardPoints} pts to ${manageCustomer.name}` });
      setManageForm(f => ({ ...f, awardPoints: '', awardReason: '' }));
      const res = await API.get(`/admin/loyalty/users/${manageCustomer.id}`);
      setManageData(res.data.data);
      fetchCustomers();
    } catch (err) {
      setManageMsg({ type: 'error', text: err.response?.data?.error || 'Failed to award points' });
    } finally {
      setManageLoading(false);
    }
  };

  // Adjust points from manage modal
  const handleManageAdjust = async (e) => {
    e.preventDefault();
    if (!manageForm.adjustPoints) return;
    setManageLoading(true);
    try {
      await API.post('/admin/loyalty/adjust-points', {
        userId: manageCustomer.id,
        adjustment: parseInt(manageForm.adjustPoints),
        reason: manageForm.adjustReason
      });
      setManageMsg({ type: 'success', text: `Adjusted ${manageForm.adjustPoints} pts for ${manageCustomer.name}` });
      setManageForm(f => ({ ...f, adjustPoints: '', adjustReason: '' }));
      const res = await API.get(`/admin/loyalty/users/${manageCustomer.id}`);
      setManageData(res.data.data);
      fetchCustomers();
    } catch (err) {
      setManageMsg({ type: 'error', text: err.response?.data?.error || 'Failed to adjust points' });
    } finally {
      setManageLoading(false);
    }
  };

  // Bulk award points
  const handleBulkAward = async () => {
    if (!bulkAction.points || selectedCustomers.length === 0) return;
    setBulkLoading(true);
    try {
      await Promise.all(selectedCustomers.map(id =>
        API.post('/admin/loyalty/award-bonus', {
          userId: id,
          points: parseInt(bulkAction.points),
          reason: bulkAction.reason || 'Bulk award'
        })
      ));
      setMessage({ type: 'success', text: `Awarded ${bulkAction.points} pts to ${selectedCustomers.length} customer(s)` });
      setBulkAction({ type: '', points: '', reason: '' });
      setSelectedCustomers([]);
      fetchCustomers();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Bulk award failed' });
    } finally {
      setBulkLoading(false);
    }
  };

  // Bulk adjust points
  const handleBulkAdjust = async () => {
    if (!bulkAction.points || selectedCustomers.length === 0) return;
    setBulkLoading(true);
    try {
      await Promise.all(selectedCustomers.map(id =>
        API.post('/admin/loyalty/adjust-points', {
          userId: id,
          adjustment: parseInt(bulkAction.points),
          reason: bulkAction.reason || 'Bulk adjustment'
        })
      ));
      setMessage({ type: 'success', text: `Adjusted ${bulkAction.points} pts for ${selectedCustomers.length} customer(s)` });
      setBulkAction({ type: '', points: '', reason: '' });
      setSelectedCustomers([]);
      fetchCustomers();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Bulk adjust failed' });
    } finally {
      setBulkLoading(false);
    }
  };

  // Export visible customers as CSV
  const exportCSV = () => {
    const headers = ['ID', 'Name', 'Email', 'Phone', 'Cumulative Earned', 'Total Redeemed', 'Available Balance', 'Member Since'];
    const rows = customers.map(c => [
      c.id, c.name, c.email, c.phone || '', c.cumulativePoints, c.totalRedeemed, c.availablePoints,
      new Date(c.createdAt).toLocaleDateString()
    ]);
    const csv = [headers, ...rows].map(r => r.map(v => `"${v}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `loyalty-customers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Fetch user summary
  const handleSearchUser = async () => {
    if (!userSearch) {
      setMessage({ type: 'error', text: 'Please enter a user ID' });
      return;
    }

    try {
      const res = await API.get(`/admin/loyalty/users/${userSearch}`);
      setUserSummary(res.data.data);
      setSelectedUser(res.data.data.user);
    } catch (err) {
      setMessage({ type: 'error', text: 'User not found' });
      setUserSummary(null);
    }
  };

  useEffect(() => {
    const fetchAll = async () => {
      setLoading(true);
      await Promise.all([fetchAnalytics(), fetchTopUsers(), fetchLedger(), fetchConfig(), fetchRules(), fetchTemplates(), fetchCustomers()]);
      setLoading(false);
    };
    fetchAll();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-50">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          <p className="mt-4 text-gray-600">Loading loyalty points dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Loyalty Points Management</h1>
            <p className="text-gray-600 mt-1">Monitor and manage customer loyalty points</p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setActiveTab('overview')}
              className={`px-4 py-2 rounded-lg font-medium transition ${activeTab === 'overview'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-gray-700 border border-gray-300 hover:border-blue-300'
                }`}
            >
              Overview
            </button>
            <button
              onClick={() => setActiveTab('rules')}
              className={`px-4 py-2 rounded-lg font-medium transition ${activeTab === 'rules'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-gray-700 border border-gray-300 hover:border-blue-300'
                }`}
            >
              Rules
            </button>
            <button
              onClick={() => setActiveTab('users')}
              className={`px-4 py-2 rounded-lg font-medium transition ${activeTab === 'users'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-gray-700 border border-gray-300 hover:border-blue-300'
                }`}
            >
              Users
            </button>
            <button
              onClick={() => setActiveTab('customers')}
              className={`px-4 py-2 rounded-lg font-medium transition ${activeTab === 'customers'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-gray-700 border border-gray-300 hover:border-blue-300'
                }`}
            >
              Customers
            </button>
            <button
              onClick={() => setActiveTab('config')}
              className={`px-4 py-2 rounded-lg font-medium transition ${activeTab === 'config'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-gray-700 border border-gray-300 hover:border-blue-300'
                }`}
            >
              Config
            </button>
          </div>
        </div>

        {/* Message Alert */}
        {message.text && (
          <div
            className={`mb-6 p-4 rounded-lg ${message.type === 'success'
              ? 'bg-green-50 text-green-800 border border-green-200'
              : 'bg-red-50 text-red-800 border border-red-200'
              }`}
          >
            {message.text}
          </div>
        )}

        {/* Overview Tab */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* Key Metrics */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-gray-600 text-sm font-medium">Total Users</p>
                    <p className="text-2xl font-bold text-gray-900 mt-2">{analytics?.totalUsers || 0}</p>
                  </div>
                  <Users className="w-8 h-8 text-blue-500" />
                </div>
              </div>

              <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-gray-600 text-sm font-medium">Engagement Rate</p>
                    <p className="text-2xl font-bold text-gray-900 mt-2">{analytics?.engagementRate}%</p>
                  </div>
                  <TrendingUp className="w-8 h-8 text-green-500" />
                </div>
              </div>

              <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-gray-600 text-sm font-medium">Points Distributed</p>
                    <p className="text-2xl font-bold text-gray-900 mt-2">
                      {(analytics?.totalPointsDistributed || 0).toLocaleString()}
                    </p>
                  </div>
                  <Gift className="w-8 h-8 text-purple-500" />
                </div>
              </div>

              <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-gray-600 text-sm font-medium">Points Redeemed</p>
                    <p className="text-2xl font-bold text-gray-900 mt-2">
                      {(analytics?.pointsRedeemed || 0).toLocaleString()}
                    </p>
                  </div>
                  <TrendingUp className="w-8 h-8 text-orange-500" />
                </div>
              </div>
            </div>

            {/* Top Users Table */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Top 10 Users by Points</h2>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-gray-200">
                      <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">Rank</th>
                      <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">Name</th>
                      <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">Email</th>
                      <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">Phone</th>
                      <th className="text-right py-3 px-4 text-sm font-semibold text-gray-700">Points</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topUsers.map((user, idx) => (
                      <tr key={user.id} className="border-b border-gray-100 hover:bg-gray-50">
                        <td className="py-3 px-4 text-sm text-gray-700">#{idx + 1}</td>
                        <td className="py-3 px-4 text-sm text-gray-900 font-medium">{user.name}</td>
                        <td className="py-3 px-4 text-sm text-gray-600">{user.email}</td>
                        <td className="py-3 px-4 text-sm text-gray-600">{user.phone}</td>
                        <td className="py-3 px-4 text-sm text-right">
                          <span className="bg-blue-100 text-blue-800 px-3 py-1 rounded-full font-semibold">
                            {user.loyaltyPoints.toLocaleString()}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Recent Ledger */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Recent Transactions</h2>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-gray-200">
                      <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">Type</th>
                      <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">User</th>
                      <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">Description</th>
                      <th className="text-right py-3 px-4 text-sm font-semibold text-gray-700">Amount</th>
                      <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ledger.slice(0, 10).map((tx) => (
                      <tr key={tx.id} className="border-b border-gray-100 hover:bg-gray-50">
                        <td className="py-3 px-4 text-sm">
                          <span className="bg-purple-100 text-purple-800 px-2 py-1 rounded text-xs font-medium">
                            {tx.transactionType}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-sm text-gray-900">{tx.user?.name || 'N/A'}</td>
                        <td className="py-3 px-4 text-sm text-gray-600">{tx.description}</td>
                        <td className={`py-3 px-4 text-sm text-right font-semibold ${tx.amount > 0 ? 'text-green-600' : 'text-red-600'
                          }`}>
                          {tx.amount > 0 ? '+' : ''}{tx.amount}
                        </td>
                        <td className="py-3 px-4 text-sm text-gray-600">
                          {new Date(tx.createdAt).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Rules Tab */}
        {activeTab === 'rules' && (
          <div className="space-y-6">
            {/* Create Rule Button */}
            <div className="flex justify-end">
              <button
                onClick={() => setShowCreateRule(!showCreateRule)}
                className="px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium flex items-center gap-2"
              >
                <Gift className="w-4 h-4" />
                {showCreateRule ? 'Cancel' : 'Create New Rule'}
              </button>
            </div>

            {/* Create Rule Form */}
            {showCreateRule && (
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Create New Earning Rule</h2>

                {/* Templates Guide */}
                {templates.length > 0 && (
                  <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                    <p className="text-sm font-semibold text-blue-900 mb-3">📋 Rule Type Templates:</p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {templates.map((tmpl) => (
                        <div key={tmpl.ruleType} className="p-3 bg-white border border-blue-100 rounded">
                          <p className="font-medium text-sm text-gray-900">{tmpl.name}</p>
                          <p className="text-xs text-gray-600">{tmpl.exampleDescription}</p>
                          <p className="text-xs text-gray-500 mt-1">Example value: {tmpl.exampleValue}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <form onSubmit={handleCreateRule} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Rule Name*</label>
                      <input
                        type="text"
                        value={createRule.name}
                        onChange={(e) => setCreateRule({ ...createRule, name: e.target.value })}
                        placeholder="e.g., Ramadan Bonus"
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Rule Type*</label>
                      <select
                        value={createRule.ruleType}
                        onChange={(e) => setCreateRule({ ...createRule, ruleType: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        required
                      >
                        <option value="">Select a rule type...</option>
                        <option value="base_earning">Base Earning</option>
                        <option value="subscription_bonus">Subscription Bonus</option>
                        <option value="category_multiplier">Category Multiplier</option>
                        <option value="order_type_multiplier">Order Type Multiplier</option>
                        <option value="tier_multiplier">Tier Multiplier</option>
                        <option value="seasonal_bonus">Seasonal Bonus</option>
                        <option value="custom_event">Custom Event</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Value*</label>
                      <input
                        type="number"
                        step="0.01"
                        value={createRule.value}
                        onChange={(e) => setCreateRule({ ...createRule, value: e.target.value })}
                        placeholder="e.g., 0.1 or 2.0"
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Priority (lower = higher)</label>
                      <input
                        type="number"
                        value={createRule.priority}
                        onChange={(e) => setCreateRule({ ...createRule, priority: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Description</label>
                    <textarea
                      value={createRule.description}
                      onChange={(e) => setCreateRule({ ...createRule, description: e.target.value })}
                      placeholder="Describe when and how this rule applies"
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      rows="2"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Start Date (optional)</label>
                      <input
                        type="datetime-local"
                        value={createRule.startDate}
                        onChange={(e) => setCreateRule({ ...createRule, startDate: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">End Date (optional)</label>
                      <input
                        type="datetime-local"
                        value={createRule.endDate}
                        onChange={(e) => setCreateRule({ ...createRule, endDate: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>
                  </div>

                  <button type="submit" className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium">
                    Create Rule
                  </button>
                </form>
              </div>
            )}

            {/* Active Rules Table */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Earning Rules ({rules.length})</h2>
              {rules.length === 0 ? (
                <p className="text-gray-600 text-center py-8">No earning rules created yet. Create one to get started.</p>
              ) : (
                <div className="space-y-4">
                  {rules.map((rule) => (
                    <div key={rule.id} className={`p-4 border rounded-lg ${rule.isActive ? 'border-green-200 bg-green-50' : 'border-gray-200 bg-gray-50'}`}>
                      <div className="flex justify-between items-start mb-3">
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-1">
                            <h3 className="font-semibold text-gray-900">{rule.name}</h3>
                            <span className="text-xs font-medium px-2 py-1 rounded-full bg-purple-100 text-purple-800">
                              {rule.ruleType}
                            </span>
                            <span className={`text-xs font-medium px-2 py-1 rounded-full ${rule.isActive ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}`}>
                              {rule.isActive ? 'Active' : 'Inactive'}
                            </span>
                          </div>
                          <p className="text-sm text-gray-600">{rule.description || 'No description'}</p>
                          <div className="flex gap-4 mt-2 text-xs text-gray-600">
                            <span>Value: <strong className="text-gray-900">{rule.value}</strong></span>
                            <span>Priority: <strong className="text-gray-900">{rule.priority}</strong></span>
                            <span>Applied: <strong className="text-gray-900">{rule.appliedCount || 0} times</strong></span>
                            {rule.startDate && <span>Start: <strong className="text-gray-900">{new Date(rule.startDate).toLocaleDateString()}</strong></span>}
                            {rule.endDate && <span>End: <strong className="text-gray-900">{new Date(rule.endDate).toLocaleDateString()}</strong></span>}
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={() => setEditingRule(rule)}
                            className="px-3 py-1 bg-blue-100 text-blue-700 hover:bg-blue-200 rounded text-xs font-medium"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleToggleRule(rule.id)}
                            className={`px-3 py-1 rounded text-xs font-medium ${rule.isActive ? 'bg-red-100 text-red-700 hover:bg-red-200' : 'bg-green-100 text-green-700 hover:bg-green-200'}`}
                          >
                            {rule.isActive ? 'Disable' : 'Enable'}
                          </button>
                          <button
                            onClick={() => handleDeleteRule(rule.id)}
                            className="px-3 py-1 bg-gray-100 text-gray-700 hover:bg-gray-200 rounded text-xs font-medium"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Edit Rule Modal */}
            {editingRule && (
              <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
                <div className="bg-white rounded-lg shadow-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                  <div className="sticky top-0 bg-gray-50 border-b border-gray-200 p-6 flex justify-between items-center">
                    <h2 className="text-lg font-semibold text-gray-900">Edit Earning Rule</h2>
                    <button
                      onClick={() => setEditingRule(null)}
                      className="text-gray-500 hover:text-gray-700 text-xl font-bold"
                    >
                      ✕
                    </button>
                  </div>

                  <form onSubmit={(e) => handleUpdateRule(e, editingRule.id)} className="p-6 space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">Rule Name*</label>
                        <input
                          type="text"
                          value={editingRule.name || ''}
                          onChange={(e) => setEditingRule({ ...editingRule, name: e.target.value })}
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">Rule Type</label>
                        <input
                          type="text"
                          value={editingRule.ruleType || ''}
                          disabled
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg bg-gray-100 text-gray-600"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">Points Value*</label>
                        <input
                          type="number"
                          step="0.01"
                          value={editingRule.value || ''}
                          onChange={(e) => setEditingRule({ ...editingRule, value: e.target.value })}
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">Priority (lower = higher)</label>
                        <input
                          type="number"
                          value={editingRule.priority || 100}
                          onChange={(e) => setEditingRule({ ...editingRule, priority: e.target.value })}
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Description</label>
                      <textarea
                        value={editingRule.description || ''}
                        onChange={(e) => setEditingRule({ ...editingRule, description: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        rows="2"
                      />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">Start Date (optional)</label>
                        <input
                          type="datetime-local"
                          value={formatDateForInput(editingRule.startDate)}
                          onChange={(e) => setEditingRule({ ...editingRule, startDate: e.target.value })}
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">End Date (optional)</label>
                        <input
                          type="datetime-local"
                          value={formatDateForInput(editingRule.endDate)}
                          onChange={(e) => setEditingRule({ ...editingRule, endDate: e.target.value })}
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                      </div>
                    </div>

                    <div className="flex gap-3 pt-4">
                      <button
                        type="submit"
                        className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium"
                      >
                        Save Changes
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingRule(null)}
                        className="flex-1 px-4 py-2 bg-gray-300 text-gray-700 rounded-lg hover:bg-gray-400 font-medium"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Users Tab */}
        {activeTab === 'users' && (
          <div className="space-y-6">
            {/* Search User */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Search User</h2>
              <div className="flex gap-2 mb-6">
                <input
                  type="number"
                  placeholder="Enter User ID"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
                <button
                  onClick={handleSearchUser}
                  className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium"
                >
                  Search
                </button>
              </div>

              {userSummary && (
                <div className="bg-gray-50 p-6 rounded-lg border border-gray-200">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                    <div>
                      <p className="text-gray-600 text-sm">Name</p>
                      <p className="text-lg font-semibold text-gray-900">{userSummary.user.name}</p>
                    </div>
                    <div>
                      <p className="text-gray-600 text-sm">Email</p>
                      <p className="text-lg font-semibold text-gray-900">{userSummary.user.email}</p>
                    </div>
                    <div>
                      <p className="text-gray-600 text-sm">Current Balance</p>
                      <p className="text-2xl font-bold text-blue-600">{userSummary.currentBalance.toLocaleString()} pts</p>
                    </div>
                    <div>
                      <p className="text-gray-600 text-sm">Potential Discount</p>
                      <p className="text-2xl font-bold text-green-600">KES {userSummary.potentialDiscount.toLocaleString()}</p>
                    </div>
                  </div>

                  {/* Recent Transactions for User */}
                  {userSummary.recentTransactions.length > 0 && (
                    <div className="mt-6">
                      <h3 className="font-semibold text-gray-900 mb-3">Recent Transactions</h3>
                      <div className="space-y-2">
                        {userSummary.recentTransactions.map((tx) => (
                          <div key={tx.id} className="flex justify-between items-center p-3 bg-white rounded border border-gray-100">
                            <div>
                              <p className="font-medium text-gray-900">{tx.description}</p>
                              <p className="text-xs text-gray-600">{new Date(tx.createdAt).toLocaleDateString()}</p>
                            </div>
                            <p className={`font-semibold ${tx.amount > 0 ? 'text-green-600' : 'text-red-600'}`}>
                              {tx.amount > 0 ? '+' : ''}{tx.amount}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Award Bonus Points */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Award Bonus Points</h2>
              <form onSubmit={handleAwardBonus} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">User ID</label>
                  <input
                    type="number"
                    value={awardPoints.userId}
                    onChange={(e) => setAwardPoints({ ...awardPoints, userId: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Points</label>
                  <input
                    type="number"
                    value={awardPoints.points}
                    onChange={(e) => setAwardPoints({ ...awardPoints, points: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Reason</label>
                  <input
                    type="text"
                    value={awardPoints.reason}
                    onChange={(e) => setAwardPoints({ ...awardPoints, reason: e.target.value })}
                    placeholder="e.g., Anniversary bonus"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <button type="submit" className="w-full px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium">
                  Award Points
                </button>
              </form>
            </div>

            {/* Adjust Points */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Adjust Points</h2>
              <form onSubmit={handleAdjustPoints} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">User ID</label>
                  <input
                    type="number"
                    value={adjustPoints.userId}
                    onChange={(e) => setAdjustPoints({ ...adjustPoints, userId: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Adjustment (+ or -)</label>
                  <input
                    type="number"
                    value={adjustPoints.adjustment}
                    onChange={(e) => setAdjustPoints({ ...adjustPoints, adjustment: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Reason</label>
                  <input
                    type="text"
                    value={adjustPoints.reason}
                    onChange={(e) => setAdjustPoints({ ...adjustPoints, reason: e.target.value })}
                    placeholder="e.g., Manual correction"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <button type="submit" className="w-full px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 font-medium">
                  Adjust Points
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Customers Tab */}
        {activeTab === 'customers' && (
          <div className="space-y-4">

            {/* Toolbar */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">

              {/* Row 1: search box full-width + Filters + Export */}
              <div className="flex gap-3 items-center">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Search by name, email or phone…"
                    value={customerSearch}
                    onChange={(e) => {
                      setCustomerSearch(e.target.value);
                      setCustomerPage(1);
                      fetchCustomers(customerSort, e.target.value, 1, filters);
                    }}
                    className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <select
                  value={customerSort}
                  onChange={(e) => {
                    setCustomerSort(e.target.value);
                    setCustomerPage(1);
                    fetchCustomers(e.target.value, customerSearch, 1, filters);
                  }}
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent whitespace-nowrap"
                >
                  <option value="cumulative">Points: High → Low</option>
                  <option value="name">Name A → Z</option>
                  <option value="recent">Recent Activity</option>
                </select>
                <button
                  onClick={() => setShowFilters(v => !v)}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-lg border text-sm font-medium transition whitespace-nowrap ${showFilters ? 'bg-blue-50 border-blue-300 text-blue-700' : 'bg-white border-gray-300 text-gray-700 hover:border-blue-300'}`}
                >
                  <Filter className="w-4 h-4" />
                  Filters
                  {showFilters ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                </button>
                <button
                  onClick={exportCSV}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-gray-300 bg-white text-gray-700 text-sm font-medium hover:border-green-400 hover:text-green-700 transition whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  Export CSV
                </button>
              </div>

              {/* Advanced Filters Panel */}
              {showFilters && (
                <div className="mt-4 pt-4 border-t border-gray-100">

                  {/* Row 1: Customer / Email / Phone / Member Since / Member Until */}
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Filter by column</p>
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 mb-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Customer Name</label>
                      <input
                        type="text"
                        placeholder="e.g. John"
                        value={filters.nameSearch || ''}
                        onChange={e => setFilters(f => ({ ...f, nameSearch: e.target.value }))}
                        className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Email</label>
                      <input
                        type="text"
                        placeholder="e.g. @gmail"
                        value={filters.emailSearch || ''}
                        onChange={e => setFilters(f => ({ ...f, emailSearch: e.target.value }))}
                        className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Phone</label>
                      <input
                        type="text"
                        placeholder="e.g. 0712"
                        value={filters.phoneSearch || ''}
                        onChange={e => setFilters(f => ({ ...f, phoneSearch: e.target.value }))}
                        className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Member From</label>
                      <input
                        type="date"
                        value={filters.memberSince}
                        onChange={e => setFilters(f => ({ ...f, memberSince: e.target.value }))}
                        className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Member Until</label>
                      <input
                        type="date"
                        value={filters.memberUntil}
                        onChange={e => setFilters(f => ({ ...f, memberUntil: e.target.value }))}
                        className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  {/* Row 2: Cumulative Earned / Total Redeemed / Balance */}
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 mb-4">
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Min Earned</label>
                      <input
                        type="number"
                        placeholder="0"
                        value={filters.minEarned}
                        onChange={e => setFilters(f => ({ ...f, minEarned: e.target.value }))}
                        className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Max Earned</label>
                      <input
                        type="number"
                        placeholder="∞"
                        value={filters.maxEarned}
                        onChange={e => setFilters(f => ({ ...f, maxEarned: e.target.value }))}
                        className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Min Redeemed</label>
                      <input
                        type="number"
                        placeholder="0"
                        value={filters.minRedeemed || ''}
                        onChange={e => setFilters(f => ({ ...f, minRedeemed: e.target.value }))}
                        className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Max Redeemed</label>
                      <input
                        type="number"
                        placeholder="∞"
                        value={filters.maxRedeemed || ''}
                        onChange={e => setFilters(f => ({ ...f, maxRedeemed: e.target.value }))}
                        className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Min Balance</label>
                      <input
                        type="number"
                        placeholder="0"
                        value={filters.minPoints}
                        onChange={e => setFilters(f => ({ ...f, minPoints: e.target.value }))}
                        className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Max Balance</label>
                      <input
                        type="number"
                        placeholder="∞"
                        value={filters.maxPoints}
                        onChange={e => setFilters(f => ({ ...f, maxPoints: e.target.value }))}
                        className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button
                      onClick={() => { setCustomerPage(1); fetchCustomers(customerSort, customerSearch, 1, filters); }}
                      className="px-5 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700"
                    >
                      Apply Filters
                    </button>
                    <button
                      onClick={() => {
                        const cleared = { minPoints: '', maxPoints: '', minEarned: '', maxEarned: '', minRedeemed: '', maxRedeemed: '', memberSince: '', memberUntil: '', nameSearch: '', emailSearch: '', phoneSearch: '' };
                        setFilters(cleared);
                        setCustomerPage(1);
                        fetchCustomers(customerSort, customerSearch, 1, cleared);
                      }}
                      className="px-5 py-2 bg-gray-100 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-200"
                    >
                      Clear
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Bulk Operations Bar — shown when rows are selected */}
            {selectedCustomers.length > 0 && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-sm font-semibold text-blue-800">{selectedCustomers.length} customer{selectedCustomers.length > 1 ? 's' : ''} selected</span>
                  <div className="flex items-center gap-2 flex-wrap">
                    <select
                      value={bulkAction.type}
                      onChange={e => setBulkAction(a => ({ ...a, type: e.target.value, points: '', reason: '' }))}
                      className="px-3 py-1.5 border border-blue-300 rounded text-sm bg-white focus:ring-1 focus:ring-blue-500"
                    >
                      <option value="">Choose action…</option>
                      <option value="award">Award Points</option>
                      <option value="adjust">Adjust Points (+ or -)</option>
                    </select>
                    {bulkAction.type && (
                      <>
                        <input
                          type="number"
                          placeholder={bulkAction.type === 'award' ? 'Points to award' : 'Amount (e.g. -50 or 100)'}
                          value={bulkAction.points}
                          onChange={e => setBulkAction(a => ({ ...a, points: e.target.value }))}
                          className="px-3 py-1.5 border border-blue-300 rounded text-sm w-44 focus:ring-1 focus:ring-blue-500"
                        />
                        <input
                          type="text"
                          placeholder="Reason (optional)"
                          value={bulkAction.reason}
                          onChange={e => setBulkAction(a => ({ ...a, reason: e.target.value }))}
                          className="px-3 py-1.5 border border-blue-300 rounded text-sm w-44 focus:ring-1 focus:ring-blue-500"
                        />
                        <button
                          onClick={bulkAction.type === 'award' ? handleBulkAward : handleBulkAdjust}
                          disabled={bulkLoading || !bulkAction.points}
                          className="px-4 py-1.5 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50"
                        >
                          {bulkLoading ? 'Processing…' : 'Apply'}
                        </button>
                      </>
                    )}
                    <button
                      onClick={() => setSelectedCustomers([])}
                      className="ml-auto px-3 py-1.5 text-sm text-gray-500 hover:text-gray-700"
                    >
                      Clear selection
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Table */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
              <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
                <h2 className="text-base font-semibold text-gray-900">
                  Customer Loyalty Overview
                  <span className="ml-2 text-sm font-normal text-gray-500">({customerTotal} total)</span>
                </h2>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200">
                      <th className="py-3 px-4 w-10">
                        <input
                          type="checkbox"
                          checked={customers.length > 0 && selectedCustomers.length === customers.length}
                          onChange={e => setSelectedCustomers(e.target.checked ? customers.map(c => c.id) : [])}
                          className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                        />
                      </th>
                      <th className="text-left py-3 px-4 text-xs font-semibold text-gray-600 uppercase tracking-wide">Customer</th>
                      <th className="text-left py-3 px-4 text-xs font-semibold text-gray-600 uppercase tracking-wide">Email</th>
                      <th className="text-left py-3 px-4 text-xs font-semibold text-gray-600 uppercase tracking-wide">Phone</th>
                      <th className="text-right py-3 px-4 text-xs font-semibold text-gray-600 uppercase tracking-wide">Cumulative Earned</th>
                      <th className="text-right py-3 px-4 text-xs font-semibold text-gray-600 uppercase tracking-wide">Total Redeemed</th>
                      <th className="text-right py-3 px-4 text-xs font-semibold text-gray-600 uppercase tracking-wide">Balance</th>
                      <th className="text-center py-3 px-4 text-xs font-semibold text-gray-600 uppercase tracking-wide">Member Since</th>
                      <th className="text-center py-3 px-4 text-xs font-semibold text-gray-600 uppercase tracking-wide">Manage</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customers.map((customer) => (
                      <tr
                        key={customer.id}
                        className={`border-b border-gray-100 hover:bg-gray-50 transition ${selectedCustomers.includes(customer.id) ? 'bg-blue-50' : ''}`}
                      >
                        <td className="py-3 px-4">
                          <input
                            type="checkbox"
                            checked={selectedCustomers.includes(customer.id)}
                            onChange={e => setSelectedCustomers(prev =>
                              e.target.checked ? [...prev, customer.id] : prev.filter(id => id !== customer.id)
                            )}
                            className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                          />
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-sm font-medium text-gray-900">{customer.name}</div>
                          <div className="text-xs text-gray-400">ID #{customer.id}</div>
                        </td>
                        <td className="py-3 px-4 text-sm text-gray-600">{customer.email}</td>
                        <td className="py-3 px-4 text-sm text-gray-600">{customer.phone || '—'}</td>
                        <td className="py-3 px-4 text-sm text-right">
                          <span className="bg-green-100 text-green-800 px-2.5 py-0.5 rounded-full text-xs font-semibold">
                            {customer.cumulativePoints?.toLocaleString()}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-sm text-right">
                          <span className="bg-red-100 text-red-800 px-2.5 py-0.5 rounded-full text-xs font-semibold">
                            {customer.totalRedeemed?.toLocaleString()}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-sm text-right">
                          <span className="bg-blue-100 text-blue-800 px-2.5 py-0.5 rounded-full text-xs font-semibold">
                            {customer.availablePoints?.toLocaleString()}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-sm text-center text-gray-500">
                          {new Date(customer.createdAt).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <button
                            onClick={() => openManage(customer)}
                            className="px-3 py-1 bg-blue-600 text-white text-xs font-medium rounded-lg hover:bg-blue-700 transition"
                          >
                            Manage
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {customers.length === 0 && (
                  <div className="text-center py-12 text-gray-500">
                    <Users className="w-10 h-10 mx-auto mb-2 text-gray-300" />
                    No customers found
                  </div>
                )}
              </div>

              {/* Pagination */}
              {customerTotal > CUSTOMER_PAGE_SIZE && (
                <div className="flex items-center justify-between px-6 py-4 border-t border-gray-200 bg-gray-50">
                  <span className="text-sm text-gray-600">
                    Showing {((customerPage - 1) * CUSTOMER_PAGE_SIZE) + 1}–{Math.min(customerPage * CUSTOMER_PAGE_SIZE, customerTotal)} of {customerTotal}
                  </span>
                  <div className="flex gap-1">
                    <button
                      onClick={() => { const p = customerPage - 1; setCustomerPage(p); fetchCustomers(customerSort, customerSearch, p, filters); }}
                      disabled={customerPage === 1}
                      className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-white hover:bg-gray-50 disabled:opacity-40"
                    >
                      ← Prev
                    </button>
                    {Array.from({ length: Math.ceil(customerTotal / CUSTOMER_PAGE_SIZE) }, (_, i) => i + 1)
                      .filter(p => p === 1 || p === Math.ceil(customerTotal / CUSTOMER_PAGE_SIZE) || Math.abs(p - customerPage) <= 1)
                      .reduce((acc, p, i, arr) => {
                        if (i > 0 && p - arr[i - 1] > 1) acc.push('...');
                        acc.push(p);
                        return acc;
                      }, [])
                      .map((p, i) => p === '...' ? (
                        <span key={`ellipsis-${i}`} className="px-2 py-1.5 text-sm text-gray-400">…</span>
                      ) : (
                        <button
                          key={p}
                          onClick={() => { setCustomerPage(p); fetchCustomers(customerSort, customerSearch, p, filters); }}
                          className={`px-3 py-1.5 text-sm border rounded-lg ${p === customerPage ? 'bg-blue-600 text-white border-blue-600' : 'bg-white border-gray-300 hover:bg-gray-50'}`}
                        >
                          {p}
                        </button>
                      ))
                    }
                    <button
                      onClick={() => { const p = customerPage + 1; setCustomerPage(p); fetchCustomers(customerSort, customerSearch, p, filters); }}
                      disabled={customerPage >= Math.ceil(customerTotal / CUSTOMER_PAGE_SIZE)}
                      className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-white hover:bg-gray-50 disabled:opacity-40"
                    >
                      Next →
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Manage Customer Modal */}
        {manageCustomer && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
              {/* Modal header */}
              <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex justify-between items-center rounded-t-xl z-10">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">{manageCustomer.name}</h2>
                  <p className="text-sm text-gray-500">{manageCustomer.email} · ID #{manageCustomer.id}</p>
                </div>
                <button onClick={() => setManageCustomer(null)} className="text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-gray-100">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-6">
                {/* Feedback */}
                {manageMsg.text && (
                  <div className={`p-3 rounded-lg text-sm ${manageMsg.type === 'success' ? 'bg-green-50 text-green-800 border border-green-200' : 'bg-red-50 text-red-800 border border-red-200'}`}>
                    {manageMsg.text}
                  </div>
                )}

                {/* Summary cards */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-blue-50 rounded-lg p-3 text-center">
                    <p className="text-xs text-blue-600 font-medium mb-1">Available Balance</p>
                    <p className="text-2xl font-bold text-blue-700">{manageCustomer.availablePoints?.toLocaleString()}</p>
                    <p className="text-xs text-blue-500">pts</p>
                  </div>
                  <div className="bg-green-50 rounded-lg p-3 text-center">
                    <p className="text-xs text-green-600 font-medium mb-1">Total Earned</p>
                    <p className="text-2xl font-bold text-green-700">{manageCustomer.cumulativePoints?.toLocaleString()}</p>
                    <p className="text-xs text-green-500">pts</p>
                  </div>
                  <div className="bg-red-50 rounded-lg p-3 text-center">
                    <p className="text-xs text-red-600 font-medium mb-1">Total Redeemed</p>
                    <p className="text-2xl font-bold text-red-700">{manageCustomer.totalRedeemed?.toLocaleString()}</p>
                    <p className="text-xs text-red-500">pts</p>
                  </div>
                </div>

                {manageLoading && !manageData && (
                  <div className="text-center py-6 text-gray-400 text-sm">Loading details…</div>
                )}

                {/* Recent transactions */}
                {manageData?.recentTransactions?.length > 0 && (
                  <div>
                    <h3 className="text-sm font-semibold text-gray-700 mb-2">Recent Transactions</h3>
                    <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                      {manageData.recentTransactions.map(tx => (
                        <div key={tx.id} className="flex justify-between items-center px-3 py-2 bg-gray-50 rounded-lg text-sm">
                          <div>
                            <p className="font-medium text-gray-800">{tx.description}</p>
                            <p className="text-xs text-gray-400">{new Date(tx.createdAt).toLocaleDateString()}</p>
                          </div>
                          <span className={`font-semibold ${tx.amount > 0 ? 'text-green-600' : 'text-red-600'}`}>
                            {tx.amount > 0 ? '+' : ''}{tx.amount}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Award Points */}
                <div className="border border-green-200 rounded-lg p-4 bg-green-50">
                  <h3 className="text-sm font-semibold text-green-800 mb-3">Award Bonus Points</h3>
                  <form onSubmit={handleManageAward} className="flex gap-2 flex-wrap">
                    <input
                      type="number"
                      placeholder="Points to award"
                      value={manageForm.awardPoints}
                      onChange={e => setManageForm(f => ({ ...f, awardPoints: e.target.value }))}
                      className="flex-1 min-w-28 px-3 py-2 border border-green-300 rounded-lg text-sm focus:ring-1 focus:ring-green-500 bg-white"
                      required
                    />
                    <input
                      type="text"
                      placeholder="Reason (optional)"
                      value={manageForm.awardReason}
                      onChange={e => setManageForm(f => ({ ...f, awardReason: e.target.value }))}
                      className="flex-1 min-w-36 px-3 py-2 border border-green-300 rounded-lg text-sm focus:ring-1 focus:ring-green-500 bg-white"
                    />
                    <button
                      type="submit"
                      disabled={manageLoading}
                      className="px-4 py-2 bg-green-600 text-white text-sm font-medium rounded-lg hover:bg-green-700 disabled:opacity-50"
                    >
                      Award
                    </button>
                  </form>
                </div>

                {/* Adjust Points */}
                <div className="border border-orange-200 rounded-lg p-4 bg-orange-50">
                  <h3 className="text-sm font-semibold text-orange-800 mb-3">Adjust Points <span className="font-normal text-orange-600">(use negative to deduct)</span></h3>
                  <form onSubmit={handleManageAdjust} className="flex gap-2 flex-wrap">
                    <input
                      type="number"
                      placeholder="e.g. 100 or -50"
                      value={manageForm.adjustPoints}
                      onChange={e => setManageForm(f => ({ ...f, adjustPoints: e.target.value }))}
                      className="flex-1 min-w-28 px-3 py-2 border border-orange-300 rounded-lg text-sm focus:ring-1 focus:ring-orange-500 bg-white"
                      required
                    />
                    <input
                      type="text"
                      placeholder="Reason (optional)"
                      value={manageForm.adjustReason}
                      onChange={e => setManageForm(f => ({ ...f, adjustReason: e.target.value }))}
                      className="flex-1 min-w-36 px-3 py-2 border border-orange-300 rounded-lg text-sm focus:ring-1 focus:ring-orange-500 bg-white"
                    />
                    <button
                      type="submit"
                      disabled={manageLoading}
                      className="px-4 py-2 bg-orange-600 text-white text-sm font-medium rounded-lg hover:bg-orange-700 disabled:opacity-50"
                    >
                      Adjust
                    </button>
                  </form>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    onClick={() => setManageCustomer(null)}
                    className="px-5 py-2 bg-gray-100 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-200"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Config Tab */}
        {activeTab === 'config' && (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-6">Loyalty Points Configuration</h2>
            <div className="space-y-6">
              {config.map((cfg) => (
                <div key={cfg.id} className="border border-gray-200 rounded-lg p-4">
                  <div className="flex justify-between items-start mb-3">
                    <div>
                      <h3 className="font-semibold text-gray-900">{cfg.key}</h3>
                      <p className="text-sm text-gray-600">{cfg.description}</p>
                      <p className="text-xs text-gray-500 mt-1">Category: {cfg.category}</p>
                    </div>
                    <span className="text-2xl font-bold text-blue-600">{cfg.value}</span>
                  </div>
                  <form onSubmit={(e) => handleUpdateConfig(e, cfg.key)} className="flex gap-2">
                    <input
                      type="number"
                      step="0.01"
                      defaultValue={cfg.value}
                      onChange={(e) => setUpdateConfig({ key: cfg.key, value: e.target.value })}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                    />
                    <button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium text-sm">
                      Update
                    </button>
                  </form>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
