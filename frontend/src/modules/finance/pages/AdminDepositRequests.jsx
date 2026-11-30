import React, { useState, useEffect, useCallback } from 'react';
import api from '../../../utils/api';
import { CheckCircle, XCircle, RefreshCw, AlertTriangle, User, ExternalLink } from 'lucide-react';

export default function AdminDepositRequests() {
  const [deposits, setDeposits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [processing, setProcessing] = useState({}); // txId → 'confirming'|'rejecting'
  const [rejectNote, setRejectNote] = useState({});   // txId → string
  const [showRejectBox, setShowRejectBox] = useState({}); // txId → bool

  const fetchDeposits = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get('/finance/wallet/deposit/pending');
      setDeposits(Array.isArray(data) ? data : []);
    } catch (err) {
      setError('Failed to load deposit requests.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchDeposits(); }, [fetchDeposits]);

  const handleConfirm = async (txId, amount, userName) => {
    if (!window.confirm(`Confirm deposit of KES ${amount} for ${userName}?`)) return;
    setProcessing(p => ({ ...p, [txId]: 'confirming' }));
    try {
      await api.post(`/finance/wallet/deposit/${txId}/confirm`, { note: 'Admin verified' });
      setDeposits(d => d.filter(dep => dep.id !== txId));
    } catch (err) {
      alert('Failed to confirm: ' + (err?.response?.data?.error || err.message));
    } finally {
      setProcessing(p => ({ ...p, [txId]: null }));
    }
  };

  const handleReject = async (txId) => {
    setProcessing(p => ({ ...p, [txId]: 'rejecting' }));
    try {
      await api.post(`/finance/wallet/deposit/${txId}/reject`, { reason: rejectNote[txId] || 'Invalid proof' });
      setDeposits(d => d.filter(dep => dep.id !== txId));
    } catch (err) {
      alert('Failed to reject: ' + (err?.response?.data?.error || err.message));
    } finally {
      setProcessing(p => ({ ...p, [txId]: null }));
      setShowRejectBox(r => ({ ...r, [txId]: false }));
    }
  };

  if (loading) return (
    <div className="flex items-center justify-center py-20 text-gray-500">
      <RefreshCw className="animate-spin mr-2" size={18} /> Loading...
    </div>
  );

  return (
    <div className="space-y-5 max-w-4xl mx-auto p-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-800">Customer Deposit Requests</h2>
          <p className="text-sm text-gray-500 mt-0.5">Verify M-Pesa / bank deposits before crediting wallets</p>
        </div>
        <button onClick={fetchDeposits} className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg bg-gray-100 text-gray-700 hover:bg-gray-200 transition">
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
          <AlertTriangle size={16} /> {error}
        </div>
      )}

      {deposits.length === 0 && !error ? (
        <div className="bg-white rounded-xl border border-gray-200 py-16 text-center text-gray-500">
          <CheckCircle size={36} className="mx-auto mb-3 text-green-400" />
          <p className="font-medium">No pending deposit requests</p>
          <p className="text-sm text-gray-400 mt-1">All caught up!</p>
        </div>
      ) : (
        <div className="space-y-3">
          {deposits.map(dep => (
            <div key={dep.id} className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
              <div className="flex items-start justify-between gap-4 flex-wrap">
                {/* Left: user + amount info */}
                <div className="space-y-1 flex-1">
                  <div className="flex items-center gap-2">
                    <User size={16} className="text-gray-400" />
                    <span className="font-semibold text-gray-800">{dep.userName}</span>
                    {dep.userPhone && <span className="text-xs text-gray-500">· {dep.userPhone}</span>}
                    {dep.userEmail && <span className="text-xs text-gray-500">· {dep.userEmail}</span>}
                  </div>
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="text-2xl font-bold text-emerald-700">KES {Number(dep.amount).toLocaleString()}</span>
                    <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full font-medium capitalize">
                      {dep.paymentMethod || 'mpesa'}
                    </span>
                  </div>
                  <p className="text-sm text-gray-600">{dep.description}</p>
                  {dep.paymentReference && (
                    <p className="text-xs font-mono bg-gray-100 px-2 py-1 rounded inline-block text-gray-700">
                      Ref: {dep.paymentReference}
                    </p>
                  )}
                  {dep.paymentProofUrl && (
                    <a
                      href={dep.paymentProofUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline mt-1"
                    >
                      <ExternalLink size={12} /> View Proof Screenshot
                    </a>
                  )}
                  <p className="text-xs text-gray-400 mt-1">
                    Requested: {new Date(dep.requestedAt || dep.createdAt).toLocaleString('en-KE')}
                  </p>
                </div>

                {/* Right: action buttons */}
                <div className="flex flex-col gap-2 items-end min-w-[160px]">
                  <button
                    onClick={() => handleConfirm(dep.id, dep.amount, dep.userName)}
                    disabled={!!processing[dep.id]}
                    className="w-full flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 disabled:opacity-50 transition"
                  >
                    <CheckCircle size={15} />
                    {processing[dep.id] === 'confirming' ? 'Confirming...' : 'Confirm & Credit'}
                  </button>
                  <button
                    onClick={() => setShowRejectBox(r => ({ ...r, [dep.id]: !r[dep.id] }))}
                    disabled={!!processing[dep.id]}
                    className="w-full flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-red-50 text-red-600 border border-red-200 text-sm font-medium hover:bg-red-100 disabled:opacity-50 transition"
                  >
                    <XCircle size={15} />
                    Reject
                  </button>
                </div>
              </div>

              {/* Reject reason box */}
              {showRejectBox[dep.id] && (
                <div className="mt-3 pt-3 border-t border-gray-100 flex gap-2">
                  <input
                    type="text"
                    placeholder="Rejection reason (e.g. screenshot unclear, wrong amount)"
                    value={rejectNote[dep.id] || ''}
                    onChange={e => setRejectNote(r => ({ ...r, [dep.id]: e.target.value }))}
                    className="flex-1 border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-300"
                  />
                  <button
                    onClick={() => handleReject(dep.id)}
                    disabled={processing[dep.id] === 'rejecting'}
                    className="px-3 py-1.5 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 disabled:opacity-50 transition"
                  >
                    {processing[dep.id] === 'rejecting' ? '...' : 'Confirm Reject'}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
