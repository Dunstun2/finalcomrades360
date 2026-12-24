import React, { useState, useEffect } from 'react';
import { Wallet, TrendingUp, Download, Send, History, ArrowUp, ArrowDown } from 'lucide-react';
import API from '../../../utils/API';
import { useAuth } from '@/contexts/AuthContext';

export default function MyWallet() {
  const { user } = useAuth();
  const [walletData, setWalletData] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState('all'); // all, credit, debit
  const [filterStatus, setFilterStatus] = useState('all'); // all, completed, pending, cancelled

  // Fetch wallet data and transactions
  useEffect(() => {
    const fetchWalletData = async () => {
      setLoading(true);
      try {
        const walletRes = await API.get('/wallet');
        setWalletData(walletRes.data);

        const txRes = await API.get('/wallet/transactions');
        setTransactions(txRes.data?.data || []);
      } catch (err) {
        console.error('Error fetching wallet data:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchWalletData();
  }, []);

  // Filter transactions
  const filteredTransactions = transactions.filter(tx => {
    if (filterType !== 'all' && tx.type !== filterType) return false;
    if (filterStatus !== 'all' && tx.status !== filterStatus) return false;
    return true;
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-50">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          <p className="mt-4 text-gray-600">Loading your wallet...</p>
        </div>
      </div>
    );
  }

  const getTransactionIcon = (type) => {
    if (type === 'credit') return <ArrowDown className="w-5 h-5 text-green-600" />;
    if (type === 'debit') return <ArrowUp className="w-5 h-5 text-red-600" />;
    return <Send className="w-5 h-5 text-blue-600" />;
  };

  const getTransactionColor = (type, status) => {
    if (status === 'pending') return 'bg-yellow-50 border-yellow-200';
    if (status === 'cancelled') return 'bg-red-50 border-red-200';
    if (type === 'credit') return 'bg-green-50 border-green-200';
    if (type === 'debit') return 'bg-red-50 border-red-200';
    return 'bg-blue-50 border-blue-200';
  };

  const getStatusBadge = (status) => {
    const statusConfig = {
      completed: { bg: 'bg-green-100', text: 'text-green-800', label: '✅ Completed' },
      pending: { bg: 'bg-yellow-100', text: 'text-yellow-800', label: '⏳ Pending' },
      pending_deposit: { bg: 'bg-yellow-100', text: 'text-yellow-800', label: '⏳ Pending Deposit' },
      cancelled: { bg: 'bg-red-100', text: 'text-red-800', label: '❌ Cancelled' }
    };
    const config = statusConfig[status] || { bg: 'bg-gray-100', text: 'text-gray-800', label: status };
    return (
      <span className={`px-3 py-1 rounded-full text-xs font-semibold ${config.bg} ${config.text}`}>
        {config.label}
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 py-12 px-4">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">My Wallet</h1>
          <p className="text-gray-600">Manage your wallet balance and transaction history</p>
        </div>

        {/* Main Balance Card */}
        {walletData && (
          <div className="bg-gradient-to-r from-blue-600 to-indigo-600 rounded-2xl shadow-lg p-8 text-white mb-8">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-blue-100 text-sm font-medium mb-2">YOUR WALLET BALANCE</p>
                <h2 className="text-5xl font-bold mb-4">KES {Number(walletData.balance || 0).toLocaleString()}</h2>
                <div className="space-y-1 text-blue-100 text-sm">
                  <p>Pending Balance: KES {Number(walletData.pendingBalance || 0).toLocaleString()}</p>
                  <p>Success Balance: KES {Number(walletData.successBalance || 0).toLocaleString()}</p>
                </div>
              </div>
              <Wallet className="w-24 h-24 text-blue-200 opacity-80" />
            </div>
          </div>
        )}

        {/* Quick Stats */}
        {walletData && walletData.totalGeneratedEarnings > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-8">
            <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-gray-600 text-sm font-medium mb-1">Total Generated Earnings</p>
                  <p className="text-3xl font-bold text-green-600">
                    KES {Number(walletData.totalGeneratedEarnings || 0).toLocaleString()}
                  </p>
                </div>
                <TrendingUp className="w-12 h-12 text-green-500 opacity-20" />
              </div>
            </div>
            
            <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-gray-600 text-sm font-medium mb-1">Transactions</p>
                  <p className="text-3xl font-bold text-blue-600">
                    {transactions.length}
                  </p>
                </div>
                <History className="w-12 h-12 text-blue-500 opacity-20" />
              </div>
            </div>
          </div>
        )}

        {/* Filters */}
        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-200 mb-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Transaction Type</label>
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="all">All Types</option>
                <option value="credit">Credits (In)</option>
                <option value="debit">Debits (Out)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Status</label>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="all">All Statuses</option>
                <option value="completed">Completed</option>
                <option value="pending">Pending</option>
                <option value="pending_deposit">Pending Deposit</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
          </div>
        </div>

        {/* Transaction History Table */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="p-6 border-b border-gray-200">
            <div className="flex items-center gap-3">
              <History className="w-6 h-6 text-blue-600" />
              <h2 className="text-xl font-semibold text-gray-900">Transaction History</h2>
              <span className="ml-auto text-sm text-gray-600">
                {filteredTransactions.length} transaction{filteredTransactions.length !== 1 ? 's' : ''}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            {filteredTransactions.length > 0 ? (
              <div className="divide-y divide-gray-200">
                {filteredTransactions.map((tx) => (
                  <div
                    key={tx.id}
                    className={`p-4 border-l-4 ${
                      tx.type === 'credit'
                        ? 'border-l-green-500'
                        : tx.type === 'debit'
                        ? 'border-l-red-500'
                        : 'border-l-blue-500'
                    } hover:bg-gray-50 transition`}
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-start">
                      <div className="flex items-start gap-3 sm:col-span-2 lg:col-span-2">
                        <div className="mt-1">
                          {getTransactionIcon(tx.type)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-gray-900 text-sm truncate">
                            {tx.description || 'Transaction'}
                          </p>
                          <p className="text-xs text-gray-600 mt-0.5">
                            {tx.note && tx.note.substring(0, 100)}
                          </p>
                        </div>
                      </div>

                      <div className="text-right lg:text-left">
                        <p className={`font-bold text-lg ${
                          tx.type === 'credit' ? 'text-green-600' : 'text-red-600'
                        }`}>
                          {tx.type === 'credit' ? '+' : '-'}KES {Number(tx.amount || 0).toFixed(2)}
                        </p>
                        {tx.fee > 0 && (
                          <p className="text-xs text-gray-600 mt-0.5">
                            Fee: KES {Number(tx.fee).toFixed(2)}
                          </p>
                        )}
                      </div>

                      <div className="hidden lg:block">
                        {getStatusBadge(tx.status)}
                      </div>

                      <div className="text-right lg:text-left">
                        <p className="text-xs text-gray-600">
                          {new Date(tx.createdAt).toLocaleDateString()}
                        </p>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {new Date(tx.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-12 text-center">
                <Wallet className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                <p className="text-gray-600">
                  {transactions.length === 0
                    ? 'No transactions yet. Start using your wallet!'
                    : 'No transactions match your filters.'}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Help Section */}
        <div className="mt-8 bg-blue-50 rounded-xl border border-blue-200 p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-3">💡 Wallet Tips</h3>
          <ul className="space-y-2 text-sm text-gray-700">
            <li>✓ Your wallet balance can be used to make payments for orders</li>
            <li>✓ You earn wallet balance through loyalty points, referrals, and seller earnings</li>
            <li>✓ Pending transactions may take 24-48 hours to complete</li>
            <li>✓ You can withdraw your wallet balance anytime (minimum KES 10)</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
