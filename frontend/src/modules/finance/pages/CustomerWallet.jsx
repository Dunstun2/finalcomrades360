import React, { useState, useEffect, useCallback } from 'react';
import api from '../../../utils/api';
import {
  Wallet as WalletIcon, ArrowDownCircle, ArrowUpCircle, Upload,
  Clock, CheckCircle, XCircle, RefreshCw, Info, AlertTriangle,
  Repeat, Store, Award, Truck, Wrench
} from 'lucide-react';

const TX_STATUS_STYLES = {
  completed: 'bg-green-100 text-green-800',
  pending:   'bg-yellow-100 text-yellow-800',
  pending_deposit: 'bg-blue-100 text-blue-800',
  cancelled: 'bg-red-100 text-red-700',
  success:   'bg-emerald-100 text-emerald-800',
};

const TX_STATUS_LABELS = {
  completed: 'Completed',
  pending:   'Pending',
  pending_deposit: 'Awaiting Verification',
  cancelled: 'Cancelled',
  success:   'Verified',
};

const ROLE_ICONS = {
  seller: <Store size={16} className="text-emerald-600" />,
  marketer: <Award size={16} className="text-purple-600" />,
  delivery_agent: <Truck size={16} className="text-blue-600" />,
  service_provider: <Wrench size={16} className="text-orange-600" />
};

const ROLE_NAMES = {
  seller: 'Seller Store Sales',
  marketer: 'Referral & Marketing Commissions',
  delivery_agent: 'Delivery Tasks Share',
  service_provider: 'Service Invoices'
};

export default function CustomerWallet() {
  const [wallet, setWallet] = useState({
    balance: 0,
    customerBalance: 0,
    pendingBalance: 0,
    successBalance: 0,
    totalGeneratedEarnings: 0,
    generatedBreakdown: {}
  });
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Deposit form state
  const [showDepositForm, setShowDepositForm] = useState(false);
  const [depositAmount, setDepositAmount] = useState('');
  const [depositRef, setDepositRef] = useState('');
  const [depositMethod, setDepositMethod] = useState('mpesa');
  const [depositProofUrl, setDepositProofUrl] = useState('');
  const [depositSubmitting, setDepositSubmitting] = useState(false);
  const [depositSuccess, setDepositSuccess] = useState(null);

  // Conversion / Transfer from earnings state
  const [showConvertModal, setShowConvertModal] = useState(false);
  const [convertRole, setConvertRole] = useState(null);
  const [convertAmount, setConvertAmount] = useState('');
  const [convertSubmitting, setConvertSubmitting] = useState(false);
  const [convertMessage, setConvertMessage] = useState(null);

  // Withdrawal form state
  const [showWithdrawForm, setShowWithdrawForm] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawPhone, setWithdrawPhone] = useState('');
  const [withdrawMethod, setWithdrawMethod] = useState('mpesa');
  const [withdrawSubmitting, setWithdrawSubmitting] = useState(false);
  const [withdrawSuccess, setWithdrawSuccess] = useState(null);

  const fetchWallet = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.get('/finance/wallet');
      const data = res.data || res;
      setWallet({
        balance: data.balance || 0,
        customerBalance: data.customerBalance || 0,
        pendingBalance: data.pendingBalance || 0,
        successBalance: data.successBalance || 0,
        totalGeneratedEarnings: data.totalGeneratedEarnings || 0,
        generatedBreakdown: data.generatedBreakdown || {}
      });
      setTransactions(data.transactions || []);
    } catch (err) {
      setError('Failed to load wallet. Please refresh.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchWallet(); }, [fetchWallet]);

  // ── Deposit ────────────────────────────────────────────────
  const handleDepositSubmit = async (e) => {
    e.preventDefault();
    if (!depositAmount || Number(depositAmount) < 10) return;
    setDepositSubmitting(true);
    setDepositSuccess(null);
    try {
      const res = await api.post('/finance/wallet/deposit/request', {
        amount: Number(depositAmount),
        paymentMethod: depositMethod,
        paymentReference: depositRef.trim() || undefined,
        paymentProofUrl: depositProofUrl.trim() || undefined,
      });
      const data = res.data || res;
      setDepositSuccess(data.message || 'Deposit request submitted! It will be credited after verification.');
      setDepositAmount('');
      setDepositRef('');
      setDepositProofUrl('');
      await fetchWallet();
    } catch (err) {
      setDepositSuccess('Error: ' + (err?.response?.data?.error || err.message));
    } finally {
      setDepositSubmitting(false);
    }
  };

  // ── Convert / Transfer Earnings to Customer Wallet ──────────
  const handleConvertSubmit = async (e) => {
    e.preventDefault();
    if (!convertRole || !convertAmount || Number(convertAmount) <= 0) return;
    setConvertSubmitting(true);
    setConvertMessage(null);
    try {
      const res = await api.post('/finance/wallet/convert-earnings', {
        sourceRole: convertRole,
        amount: Number(convertAmount)
      });
      const data = res.data || res;
      setConvertMessage({ type: 'success', text: data.message || 'Earnings successfully transferred to Customer Shopping Balance!' });
      setConvertAmount('');
      await fetchWallet();
      setTimeout(() => {
        setShowConvertModal(false);
        setConvertMessage(null);
      }, 2000);
    } catch (err) {
      setConvertMessage({ type: 'error', text: err?.response?.data?.error || err.message });
    } finally {
      setConvertSubmitting(false);
    }
  };

  // ── Withdrawal ─────────────────────────────────────────────
  const handleWithdrawSubmit = async (e) => {
    e.preventDefault();
    if (!withdrawAmount || Number(withdrawAmount) <= 0) return;
    setWithdrawSubmitting(true);
    setWithdrawSuccess(null);
    try {
      const res = await api.post('/finance/wallet/withdraw', {
        amount: Number(withdrawAmount),
        paymentMethod: withdrawMethod,
        paymentDetails: withdrawPhone.trim(),
      });
      const data = res.data || res;
      setWithdrawSuccess(
        `Withdrawal of KES ${withdrawAmount} requested. Net payout: KES ${data.netAmount}${data.fee > 0 ? ` (fee: KES ${data.fee})` : ''}.`
      );
      setWithdrawAmount('');
      setWithdrawPhone('');
      await fetchWallet();
    } catch (err) {
      setWithdrawSuccess('Error: ' + (err?.response?.data?.error || err.message));
    } finally {
      setWithdrawSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-gray-500">
        <RefreshCw className="animate-spin mr-2" size={18} />
        Loading wallet...
      </div>
    );
  }

  const earnerRolesWithFunds = Object.keys(wallet.generatedBreakdown || {}).filter(
    r => (wallet.generatedBreakdown[r]?.withdrawable || 0) > 0
  );

  return (
    <div className="space-y-6 max-w-4xl mx-auto p-4">
      {/* ── Balance Cards ─────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Available Spendable Balance */}
        <div className="bg-gradient-to-br from-emerald-600 to-emerald-800 rounded-xl p-5 text-white shadow-md relative overflow-hidden">
          <div className="flex items-center gap-2 mb-1 opacity-90">
            <WalletIcon size={16} />
            <span className="text-sm font-medium">Spendable Balance</span>
          </div>
          <div className="text-3xl font-extrabold tracking-tight">KES {Number(wallet.balance).toLocaleString()}</div>
          <div className="text-xs opacity-80 mt-1 flex items-center justify-between">
            <span>Usable for Checkout & Orders</span>
            <span className="bg-emerald-500/40 px-2 py-0.5 rounded text-[10px] uppercase font-bold">Active</span>
          </div>
        </div>

        {/* Generated Platform Earnings */}
        <div className="bg-white border border-purple-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-1.5 text-purple-700">
              <Award size={16} />
              <span className="text-sm font-medium">System Earnings</span>
            </div>
            {earnerRolesWithFunds.length > 0 && (
              <span className="text-[10px] bg-purple-100 text-purple-800 font-bold px-2 py-0.5 rounded-full">
                Transferable
              </span>
            )}
          </div>
          <div className="text-2xl font-bold text-gray-800">KES {Number(wallet.totalGeneratedEarnings).toLocaleString()}</div>
          <div className="text-xs text-gray-500 mt-1">From seller, referral & delivery work</div>
        </div>

        {/* Pending & Clearing */}
        <div className="bg-white border border-amber-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center gap-2 mb-1 text-amber-700">
            <Clock size={16} />
            <span className="text-sm font-medium">Pending Deposits</span>
          </div>
          <div className="text-2xl font-bold text-gray-800">KES {Number(wallet.pendingBalance).toLocaleString()}</div>
          <div className="text-xs text-gray-500 mt-1">Awaiting verification</div>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
          <AlertTriangle size={16} />
          {error}
        </div>
      )}

      {/* ── System Earnings Funding Tile ──────────────────── */}
      {earnerRolesWithFunds.length > 0 && (
        <div className="bg-gradient-to-r from-purple-50 via-white to-purple-50 border border-purple-200 rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-purple-600 text-white flex items-center justify-center font-bold text-sm">
                💰
              </div>
              <div>
                <h4 className="font-bold text-gray-900 text-sm">Fund Wallet from Money Generated in System</h4>
                <p className="text-xs text-gray-600">
                  You have cleared earnings from your roles on Comrades360. You can transfer them into your shopping wallet with 0 fees.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {earnerRolesWithFunds.map(roleKey => {
              const info = wallet.generatedBreakdown[roleKey];
              return (
                <div key={roleKey} className="bg-white border border-purple-100 rounded-lg p-3 flex items-center justify-between shadow-xs">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-800">
                      {ROLE_ICONS[roleKey]}
                      <span>{ROLE_NAMES[roleKey] || roleKey}</span>
                    </div>
                    <div className="text-sm font-bold text-purple-900">
                      KES {Number(info.withdrawable).toLocaleString()}
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setConvertRole(roleKey);
                      setConvertAmount(String(info.withdrawable));
                      setShowConvertModal(true);
                      setConvertMessage(null);
                    }}
                    className="flex items-center gap-1 px-2.5 py-1.5 bg-purple-600 text-white text-xs font-medium rounded-md hover:bg-purple-700 transition"
                  >
                    <Repeat size={12} />
                    <span>Transfer</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Action Buttons ────────────────────────────────── */}
      <div className="flex gap-3 flex-wrap">
        <button
          onClick={() => { setShowDepositForm(v => !v); setShowWithdrawForm(false); setDepositSuccess(null); }}
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition shadow-sm"
        >
          <ArrowDownCircle size={16} />
          Deposit Funds (M-Pesa / Bank)
        </button>
        <button
          onClick={() => { setShowWithdrawForm(v => !v); setShowDepositForm(false); setWithdrawSuccess(null); }}
          disabled={wallet.balance < 100}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold transition shadow-sm ${
            wallet.balance >= 100
              ? 'bg-blue-600 text-white hover:bg-blue-700'
              : 'bg-gray-100 text-gray-400 cursor-not-allowed'
          }`}
        >
          <ArrowUpCircle size={16} />
          Withdraw Balance
        </button>
        <button
          onClick={fetchWallet}
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-gray-100 text-gray-700 text-sm hover:bg-gray-200 transition"
        >
          <RefreshCw size={14} />
          Refresh
        </button>
      </div>

      {/* ── Earnings Transfer Modal ───────────────────────── */}
      {showConvertModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-gray-900 text-base flex items-center gap-2">
                <Repeat size={18} className="text-purple-600" />
                Transfer Earnings to Shopping Wallet
              </h3>
              <button
                onClick={() => setShowConvertModal(false)}
                className="text-gray-400 hover:text-gray-600 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-gray-600">
              Transfer cleared funds from your <strong>{ROLE_NAMES[convertRole]}</strong> into your Spendable Customer Wallet.
              You will be able to immediately spend this money at checkout.
            </p>

            <form onSubmit={handleConvertSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Amount to Transfer (Max: KES {Number(wallet.generatedBreakdown[convertRole]?.withdrawable || 0).toLocaleString()})
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs text-gray-500 font-bold">KES</span>
                  <input
                    type="number"
                    min="1"
                    max={wallet.generatedBreakdown[convertRole]?.withdrawable || 0}
                    step="1"
                    value={convertAmount}
                    onChange={e => setConvertAmount(e.target.value)}
                    required
                    className="w-full pl-12 pr-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none"
                  />
                </div>
              </div>

              {convertMessage && (
                <div className={`text-xs p-3 rounded-lg border ${
                  convertMessage.type === 'success'
                    ? 'bg-green-50 text-green-800 border-green-200'
                    : 'bg-red-50 text-red-700 border-red-200'
                }`}>
                  {convertMessage.text}
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowConvertModal(false)}
                  className="flex-1 py-2 text-sm font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={convertSubmitting || !convertAmount}
                  className="flex-1 py-2 text-sm font-semibold text-white bg-purple-600 hover:bg-purple-700 rounded-lg disabled:opacity-50"
                >
                  {convertSubmitting ? 'Transferring...' : 'Confirm Transfer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Deposit Form ──────────────────────────────────── */}
      {showDepositForm && (
        <div className="bg-white border border-emerald-200 rounded-xl p-5 shadow-sm space-y-4">
          <h3 className="font-semibold text-gray-800 flex items-center gap-2">
            <ArrowDownCircle size={18} className="text-emerald-600" />
            Fund Your Wallet via Deposit
          </h3>
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-sm text-blue-800 flex gap-2">
            <Info size={16} className="shrink-0 mt-0.5" />
            <span>
              Send money to <strong>COMRADES360</strong> (Till: <strong>174379</strong>), then submit the form below.
              Your wallet will be credited once verified.
            </span>
          </div>

          <form onSubmit={handleDepositSubmit} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Amount (KES)</label>
                <input
                  type="number" min="10" step="1"
                  value={depositAmount}
                  onChange={e => setDepositAmount(e.target.value)}
                  required
                  placeholder="e.g. 500"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Payment Method</label>
                <select
                  value={depositMethod}
                  onChange={e => setDepositMethod(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400"
                >
                  <option value="mpesa">M-Pesa Buy Goods Till</option>
                  <option value="bank">Bank Transfer</option>
                  <option value="cash">Campus Cash Handover</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">M-Pesa / Reference Code</label>
              <input
                type="text"
                value={depositRef}
                onChange={e => setDepositRef(e.target.value)}
                placeholder="e.g. QKL1ABCDEF"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400"
              />
              <p className="text-xs text-gray-500 mt-1">From your M-Pesa confirmation SMS</p>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1 flex items-center gap-1">
                <Upload size={12} /> Payment Proof / Screenshot URL (optional)
              </label>
              <input
                type="url"
                value={depositProofUrl}
                onChange={e => setDepositProofUrl(e.target.value)}
                placeholder="https://..."
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400"
              />
            </div>

            {depositSuccess && (
              <div className={`text-sm px-3 py-2 rounded-lg ${
                depositSuccess.startsWith('Error')
                  ? 'bg-red-50 text-red-700 border border-red-200'
                  : 'bg-green-50 text-green-800 border border-green-200'
              }`}>
                {depositSuccess}
              </div>
            )}

            <button
              type="submit"
              disabled={depositSubmitting || !depositAmount}
              className="w-full bg-emerald-600 text-white py-2.5 rounded-lg text-sm font-semibold hover:bg-emerald-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition"
            >
              {depositSubmitting ? 'Submitting...' : 'Submit Deposit Request'}
            </button>
          </form>
        </div>
      )}

      {/* ── Withdrawal Form ───────────────────────────────── */}
      {showWithdrawForm && (
        <div className="bg-white border border-blue-200 rounded-xl p-5 shadow-sm space-y-4">
          <h3 className="font-semibold text-gray-800 flex items-center gap-2">
            <ArrowUpCircle size={18} className="text-blue-600" />
            Withdraw Available Balance
          </h3>

          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 text-sm text-yellow-800 flex gap-2">
            <Info size={16} className="shrink-0 mt-0.5" />
            <span>
              Available balance: <strong>KES {Number(wallet.balance).toLocaleString()}</strong>.
              Minimum payout is KES 100.
            </span>
          </div>

          <form onSubmit={handleWithdrawSubmit} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Amount (KES)</label>
                <input
                  type="number" min="100" max={wallet.balance} step="1"
                  value={withdrawAmount}
                  onChange={e => setWithdrawAmount(e.target.value)}
                  required
                  placeholder="e.g. 200"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Payout Method</label>
                <select
                  value={withdrawMethod}
                  onChange={e => setWithdrawMethod(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                >
                  <option value="mpesa">M-Pesa</option>
                  <option value="bank">Bank Transfer</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                {withdrawMethod === 'mpesa' ? 'M-Pesa Phone Number' : 'Bank Account Number'}
              </label>
              <input
                type="text"
                value={withdrawPhone}
                onChange={e => setWithdrawPhone(e.target.value)}
                required
                placeholder={withdrawMethod === 'mpesa' ? '07XXXXXXXX' : 'Account number'}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
              />
            </div>

            {withdrawSuccess && (
              <div className={`text-sm px-3 py-2 rounded-lg ${
                withdrawSuccess.startsWith('Error')
                  ? 'bg-red-50 text-red-700 border border-red-200'
                  : 'bg-green-50 text-green-800 border border-green-200'
              }`}>
                {withdrawSuccess}
              </div>
            )}

            <button
              type="submit"
              disabled={withdrawSubmitting || !withdrawAmount || Number(withdrawAmount) > wallet.balance}
              className="w-full bg-blue-600 text-white py-2.5 rounded-lg text-sm font-semibold hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition"
            >
              {withdrawSubmitting ? 'Submitting...' : 'Request Withdrawal'}
            </button>
          </form>
        </div>
      )}

      {/* ── Transaction History ───────────────────────────── */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between">
          <h3 className="font-bold text-gray-900 text-sm">Customer Wallet Ledger</h3>
          <span className="text-xs text-gray-500 font-mono">{transactions.length} records</span>
        </div>

        {transactions.length === 0 ? (
          <div className="py-12 text-center text-gray-500">
            <WalletIcon size={32} className="mx-auto mb-2 opacity-30" />
            <p className="text-sm font-medium">No transactions yet</p>
            <p className="text-xs text-gray-400 mt-1">Fund your wallet or transfer system earnings to get started</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-50">
            {transactions.map(tx => (
              <div key={tx.id} className="flex items-center justify-between px-5 py-3 hover:bg-gray-50 transition">
                <div className="flex items-center gap-3">
                  <div className={`rounded-full p-2 ${tx.type === 'credit' ? 'bg-green-100' : 'bg-red-100'}`}>
                    {tx.type === 'credit'
                      ? <ArrowDownCircle size={16} className="text-green-600" />
                      : <ArrowUpCircle size={16} className="text-red-500" />
                    }
                  </div>
                  <div>
                    <p className="text-sm text-gray-900 font-semibold line-clamp-1">{tx.description || 'Transaction'}</p>
                    <p className="text-xs text-gray-500">
                      {new Date(tx.createdAt).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className={`text-sm font-bold ${tx.type === 'credit' ? 'text-green-700' : 'text-red-600'}`}>
                    {tx.type === 'credit' ? '+' : '-'}KES {Number(tx.amount).toLocaleString()}
                  </span>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${TX_STATUS_STYLES[tx.status] || 'bg-gray-100 text-gray-600'}`}>
                    {TX_STATUS_LABELS[tx.status] || tx.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
