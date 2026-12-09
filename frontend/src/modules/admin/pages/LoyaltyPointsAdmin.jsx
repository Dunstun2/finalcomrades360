import React, { useState, useEffect } from 'react';
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { ChevronRight, TrendingUp, Users, Gift, Settings, Search } from 'lucide-react';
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

  // Fetch analytics
  const fetchAnalytics = async () => {
    try {
      const res = await API.get('/api/admin/loyalty/analytics');
      setAnalytics(res.data.data);
    } catch (err) {
      console.error('Error fetching analytics:', err);
      setMessage({ type: 'error', text: 'Failed to fetch analytics' });
    }
  };

  // Fetch top users
  const fetchTopUsers = async () => {
    try {
      const res = await API.get('/api/admin/loyalty/top-users?limit=10');
      setTopUsers(res.data.data);
    } catch (err) {
      console.error('Error fetching top users:', err);
      setMessage({ type: 'error', text: 'Failed to fetch top users' });
    }
  };

  // Fetch ledger
  const fetchLedger = async () => {
    try {
      const res = await API.get('/api/admin/loyalty/ledger?limit=50&offset=0');
      setLedger(res.data.data.data);
    } catch (err) {
      console.error('Error fetching ledger:', err);
      setMessage({ type: 'error', text: 'Failed to fetch ledger' });
    }
  };

  // Fetch configuration
  const fetchConfig = async () => {
    try {
      const res = await API.get('/api/admin/loyalty/config');
      setConfig(res.data.data);
    } catch (err) {
      console.error('Error fetching config:', err);
      setMessage({ type: 'error', text: 'Failed to fetch configuration' });
    }
  };

  // Fetch earning rules
  const fetchRules = async () => {
    try {
      const res = await API.get('/api/admin/loyalty/rules');
      setRules(res.data.data);
    } catch (err) {
      console.error('Error fetching rules:', err);
      setMessage({ type: 'error', text: 'Failed to fetch rules' });
    }
  };

  // Fetch rule templates
  const fetchTemplates = async () => {
    try {
      const res = await API.get('/api/admin/loyalty/rules/templates');
      setTemplates(res.data.data);
    } catch (err) {
      console.error('Error fetching templates:', err);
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

      const res = await API.post('/api/admin/loyalty/rules', payload);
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
      if (editingRule.startDate !== undefined) updateData.startDate = editingRule.startDate || null;
      if (editingRule.endDate !== undefined) updateData.endDate = editingRule.endDate || null;

      const res = await API.patch(`/api/admin/loyalty/rules/${ruleId}`, updateData);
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
      await API.delete(`/api/admin/loyalty/rules/${ruleId}`);
      setMessage({ type: 'success', text: 'Rule deleted successfully' });
      fetchRules();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to delete rule' });
    }
  };

  // Toggle rule status
  const handleToggleRule = async (ruleId) => {
    try {
      const res = await API.patch(`/api/admin/loyalty/rules/${ruleId}/toggle`);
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
      const res = await API.post('/api/admin/loyalty/award-bonus', {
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
      const res = await API.post('/api/admin/loyalty/adjust-points', {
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
      const res = await API.patch(`/api/admin/loyalty/config/${key}`, {
        value: parseFloat(updateConfig.value)
      });

      setMessage({ type: 'success', text: 'Configuration updated successfully' });
      setUpdateConfig({ key: '', value: '' });
      fetchConfig();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to update config' });
    }
  };

  // Fetch user summary
  const handleSearchUser = async () => {
    if (!userSearch) {
      setMessage({ type: 'error', text: 'Please enter a user ID' });
      return;
    }

    try {
      const res = await API.get(`/api/admin/loyalty/users/${userSearch}`);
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
      await Promise.all([fetchAnalytics(), fetchTopUsers(), fetchLedger(), fetchConfig(), fetchRules(), fetchTemplates()]);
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
