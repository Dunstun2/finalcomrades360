import React, { useState, useEffect } from 'react';
import { Gift, TrendingUp, History, Zap } from 'lucide-react';
import API from '../../../utils/API';

export default function MyLoyaltyPoints() {
  const [summary, setSummary] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [redeemPoints, setRedeemPoints] = useState('');
  const [redemptionPreview, setRedemptionPreview] = useState(null);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [convertPoints, setConvertPoints] = useState('');
  const [convertPreview, setConvertPreview] = useState(null);
  const [isConverting, setIsConverting] = useState(false);
  const [activeTab, setActiveTab] = useState('redeem'); // 'redeem' or 'convert'

  // Fetch loyalty summary
  const fetchSummary = async () => {
    try {
      const res = await API.get('/loyalty/my-summary');
      setSummary(res.data.data);
    } catch (err) {
      console.error('Error fetching summary:', err);
      setMessage({ type: 'error', text: 'Failed to fetch loyalty points' });
    }
  };

  // Fetch transactions
  const fetchTransactions = async () => {
    try {
      const res = await API.get('/loyalty/my-transactions?limit=50&offset=0');
      // Backend returns { data: { total, limit, offset, data: rows } }
      setTransactions(res.data.data?.data || []);
    } catch (err) {
      console.error('Error fetching transactions:', err);
      setTransactions([]);
    }
  };

  // Preview redemption
  const handlePreviewRedemption = async () => {
    if (!redeemPoints || redeemPoints <= 0) {
      setMessage({ type: 'error', text: 'Please enter a valid points amount' });
      return;
    }

    try {
      const res = await API.get(`/loyalty/redemption-preview?points=${redeemPoints}`);

      // Backend returns: { success: true, data: {...} }
      const data = res.data?.data;

      if (!data) {
        setMessage({ type: 'error', text: 'No redemption data received' });
        return;
      }

      // Check if the response indicates insufficient points
      if (data.error === 'Insufficient points') {
        setMessage({
          type: 'error',
          text: `Insufficient points. You have ${data.availablePoints} points, but requested ${data.requestedPoints}.`
        });
        return;
      }

      // If there's an error, show it
      if (data.error) {
        setMessage({ type: 'error', text: data.error });
        return;
      }

      // If there's a warning (exceeds max), show it but still set preview
      if (data.warning) {
        setMessage({
          type: 'warning',
          text: `${data.warning}. Max allowed: ${data.maxAllowedDiscount} KES. Adjust to ${data.adjustedPoints} points for maximum discount.`
        });
        // Still set the preview with adjusted values
        setRedemptionPreview({
          pointsToRedeem: data.adjustedPoints,
          discountAmount: data.maxAllowedDiscount,
          availablePoints: data.availablePoints,
          remainingPoints: data.availablePoints - data.adjustedPoints
        });
        return;
      }

      // Success case
      setRedemptionPreview(data);
      setMessage({ type: '', text: '' }); // Clear any previous messages
    } catch (err) {
      console.error('Error previewing redemption:', err);
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to preview redemption' });
    }
  };

  // Preview wallet conversion
  const handlePreviewConversion = async () => {
    if (!convertPoints || convertPoints <= 0) {
      setMessage({ type: 'error', text: 'Please enter a valid points amount' });
      return;
    }

    if (!summary || summary.currentBalance < parseInt(convertPoints)) {
      setMessage({ type: 'error', text: `You only have ${summary?.currentBalance || 0} points available` });
      return;
    }

    // Use the config from the API response
    const pointsAmount = summary.pointsAmount || 100;
    const kesAmount = summary.kesAmount || 10;
    const walletCredit = (parseInt(convertPoints) / pointsAmount) * kesAmount;

    setConvertPreview({
      pointsToConvert: parseInt(convertPoints),
      walletCredit: Number(walletCredit.toFixed(2)),
      remainingPoints: summary.currentBalance - parseInt(convertPoints)
    });
    setMessage({ type: '', text: '' });
  };

  // Handle wallet conversion
  const handleConvertToWallet = async () => {
    if (!convertPreview) {
      setMessage({ type: 'error', text: 'Please preview first' });
      return;
    }

    setIsConverting(true);
    try {
      const res = await API.post('/loyalty/convert-to-wallet', {
        points: convertPreview.pointsToConvert
      });

      const result = res.data?.data;
      setMessage({
        type: 'success',
        text: `✅ Successfully converted ${result.pointsConverted} points to KES ${result.walletCreditAdded} wallet credit!`
      });

      // Reset forms
      setConvertPoints('');
      setConvertPreview(null);

      // Refresh loyalty summary
      await fetchSummary();
    } catch (err) {
      console.error('Error converting points:', err);
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to convert points' });
    } finally {
      setIsConverting(false);
    }
  };

  useEffect(() => {
    const fetchAll = async () => {
      setLoading(true);
      await Promise.all([fetchSummary(), fetchTransactions()]);
      setLoading(false);
    };
    fetchAll();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-50">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          <p className="mt-4 text-gray-600">Loading your loyalty points...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 py-12 px-4">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">Your Loyalty Points</h1>
          <p className="text-gray-600">Earn points on every purchase and redeem them for discounts</p>
        </div>

        {/* Message Alert */}
        {message.text && (
          <div
            className={`mb-6 p-4 rounded-lg ${message.type === 'success'
              ? 'bg-green-50 text-green-800 border border-green-200'
              : message.type === 'warning'
                ? 'bg-yellow-50 text-yellow-800 border border-yellow-200'
                : 'bg-red-50 text-red-800 border border-red-200'
              }`}
          >
            {message.text}
          </div>
        )}

        {/* Main Points Card */}
        {summary && (
          <div className="bg-gradient-to-r from-blue-600 to-indigo-600 rounded-2xl shadow-lg p-8 text-white mb-8">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-blue-100 text-sm font-medium mb-2">YOUR LOYALTY POINTS BALANCE</p>
                <h2 className="text-5xl font-bold mb-2">{summary.currentBalance.toLocaleString()}</h2>
                <p className="text-blue-100">Worth approximately KES {summary.potentialDiscount.toLocaleString()} in discounts</p>
              </div>
              <Gift className="w-24 h-24 text-blue-200 opacity-80" />
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
          {/* How Points Work */}
          <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-200">
            <div className="flex items-center gap-3 mb-4">
              <Zap className="w-6 h-6 text-yellow-500" />
              <h3 className="text-lg font-semibold text-gray-900">How It Works</h3>
            </div>
            <ul className="space-y-2 text-sm text-gray-700">
              <li>✓ Earn <strong>1 point per 10 KES</strong> spent</li>
              <li>✓ Subscribers earn <strong>2x points</strong></li>
              <li>✓ <strong>100 points = 100 KES</strong> discount</li>
              <li>✓ Use at checkout for instant savings</li>
              <li>✓ Points never expire</li>
            </ul>
          </div>

          {/* Quick Stats */}
          <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-200">
            <div className="flex items-center gap-3 mb-4">
              <TrendingUp className="w-6 h-6 text-green-500" />
              <h3 className="text-lg font-semibold text-gray-900">Your Stats</h3>
            </div>
            {summary && (
              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-600">Total Transactions:</span>
                  <span className="font-semibold text-gray-900">{summary.totalTransactions}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Potential Discount:</span>
                  <span className="font-semibold text-green-600">KES {summary.potentialDiscount.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Member Since:</span>
                  <span className="font-semibold text-gray-900">
                    {new Date(summary.user.createdAt).toLocaleDateString()}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Unified Redeem & Convert Card */}
          <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-200">
            {/* Tab Navigation */}
            <div className="flex gap-2 mb-6 border-b border-gray-200">
              <button
                onClick={() => {
                  setActiveTab('redeem');
                  setConvertPoints('');
                  setConvertPreview(null);
                  setMessage({ type: '', text: '' });
                }}
                className={`flex-1 pb-3 text-sm font-semibold transition-colors ${activeTab === 'redeem'
                  ? 'text-purple-600 border-b-2 border-purple-600'
                  : 'text-gray-500 hover:text-gray-700'
                  }`}
              >
                Redeem Points
              </button>
              <button
                onClick={() => {
                  setActiveTab('convert');
                  setRedeemPoints('');
                  setRedemptionPreview(null);
                  setMessage({ type: '', text: '' });
                }}
                className={`flex-1 pb-3 text-sm font-semibold transition-colors ${activeTab === 'convert'
                  ? 'text-green-600 border-b-2 border-green-600'
                  : 'text-gray-500 hover:text-gray-700'
                  }`}
              >
                Convert to Wallet
              </button>
            </div>

            {/* Redeem Points Tab */}
            {activeTab === 'redeem' && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 mb-4">
                  <Gift className="w-5 h-5 text-purple-500" />
                  <p className="text-sm text-gray-600">Redeem your points for checkout discounts</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Points to Redeem</label>
                  <input
                    type="number"
                    value={redeemPoints}
                    onChange={(e) => setRedeemPoints(e.target.value)}
                    max={summary?.currentBalance}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="Enter amount"
                  />
                </div>
                <button
                  onClick={handlePreviewRedemption}
                  disabled={!redeemPoints || redeemPoints <= 0}
                  className="w-full px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed font-medium"
                >
                  Preview Discount
                </button>
                {redemptionPreview && (
                  <div className="mt-3 p-3 bg-purple-50 rounded-lg border border-purple-200">
                    <p className="text-sm text-gray-600">
                      <strong>Discount Amount:</strong> KES {redemptionPreview.discountAmount?.toFixed(2) || 'N/A'}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">Use at checkout to apply this discount</p>
                  </div>
                )}
              </div>
            )}

            {/* Convert to Wallet Tab */}
            {activeTab === 'convert' && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 mb-4">
                  <Gift className="w-5 h-5 text-green-500" />
                  <p className="text-sm text-gray-600">Convert points directly to wallet balance</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Points to Convert</label>
                  <input
                    type="number"
                    value={convertPoints}
                    onChange={(e) => setConvertPoints(e.target.value)}
                    max={summary?.currentBalance}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    placeholder="Enter amount"
                  />
                </div>
                <button
                  onClick={handlePreviewConversion}
                  disabled={!convertPoints || convertPoints <= 0 || isConverting}
                  className="w-full px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed font-medium"
                >
                  Preview Wallet Credit
                </button>
                {convertPreview && (
                  <div className="mt-3 p-3 bg-green-50 rounded-lg border border-green-200">
                    <p className="text-sm text-gray-600">
                      <strong>{convertPreview.pointsToConvert} points</strong> → <strong className="text-green-600">KES {convertPreview.walletCredit}</strong>
                    </p>
                    <p className="text-xs text-gray-500 mt-2">Points after conversion: {convertPreview.remainingPoints}</p>
                    <button
                      onClick={handleConvertToWallet}
                      disabled={isConverting}
                      className="mt-3 w-full px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed font-medium text-sm"
                    >
                      {isConverting ? 'Converting...' : 'Confirm & Convert to Wallet'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Recent Transactions */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="p-6 border-b border-gray-200">
            <div className="flex items-center gap-3">
              <History className="w-6 h-6 text-blue-600" />
              <h2 className="text-xl font-semibold text-gray-900">Transaction History</h2>
            </div>
          </div>

          <div className="overflow-x-auto">
            {transactions.length > 0 ? (
              <table className="w-full">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className="text-left py-3 px-6 text-sm font-semibold text-gray-700">Type</th>
                    <th className="text-left py-3 px-6 text-sm font-semibold text-gray-700">Description</th>
                    <th className="text-right py-3 px-6 text-sm font-semibold text-gray-700">Points</th>
                    <th className="text-left py-3 px-6 text-sm font-semibold text-gray-700">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.map((tx) => (
                    <tr key={tx.id} className="border-b border-gray-100 hover:bg-gray-50 transition">
                      <td className="py-4 px-6 text-sm">
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-semibold ${tx.amount > 0
                            ? 'bg-green-100 text-green-800'
                            : 'bg-red-100 text-red-800'
                            }`}
                        >
                          {tx.transactionType.replace('_', ' ').toUpperCase()}
                        </span>
                      </td>
                      <td className="py-4 px-6 text-sm text-gray-900">{tx.description || 'N/A'}</td>
                      <td
                        className={`py-4 px-6 text-sm font-semibold text-right ${tx.amount > 0 ? 'text-green-600' : 'text-red-600'
                          }`}
                      >
                        {tx.amount > 0 ? '+' : ''}{tx.amount}
                      </td>
                      <td className="py-4 px-6 text-sm text-gray-600">
                        {new Date(tx.createdAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="p-12 text-center">
                <Gift className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                <p className="text-gray-600">No transactions yet. Start shopping to earn points!</p>
              </div>
            )}
          </div>
        </div>

        {/* Subscription Benefits Info */}
        <div className="mt-8 bg-blue-50 rounded-xl border border-blue-200 p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-3">🎁 Subscription Bonus</h3>
          <p className="text-gray-700">
            Subscribe to a Comrades360 membership plan to earn <strong>2x loyalty points</strong> on all your orders!
            Plus enjoy exclusive benefits like free delivery, discounts, and priority support.
          </p>
        </div>
      </div>
    </div>
  );
}
