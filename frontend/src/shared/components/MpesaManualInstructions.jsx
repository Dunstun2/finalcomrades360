import React, { useState, useEffect } from 'react';
import api from '@/shared/services/api';
import { FaCopy, FaCheck } from 'react-icons/fa';
import { compressImage } from '@/utils/compression';

const MpesaManualInstructions = ({
  amount,
  orderId = '',
  onScreenshotUpload,
  required = false,
  tillNumber = null,
  paybillNumber = null,
  accountNumber = null,
  accountName = null,
  instructions = null
}) => {
  const [config, setConfig] = useState({
    paybill: paybillNumber || '714888',
    accountNumber: accountNumber || '223052',
    till: tillNumber || '174379',
    accountName: accountName || 'COMRADES360'
  });
  const [loading, setLoading] = useState(false);
  const [copiedField, setCopiedField] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadedUrl, setUploadedUrl] = useState(null);

  const displayTill = tillNumber || config.till || '174379';
  const displayPaybill = paybillNumber || config.paybill || '714888';
  const displayAccount = accountNumber || config.accountNumber || (orderId ? `ORD-${orderId}` : 'COMRADES');
  const displayAccountName = accountName || config.accountName || 'COMRADES360';

  useEffect(() => {
    if (tillNumber || paybillNumber || accountNumber || instructions) return; // Prop overrides API fetch
    const fetchConfig = async () => {
      try {
        setLoading(true);
        const response = await api.get('/platform/config/mpesa_manual_instructions');
        if (response.data?.success && response.data?.data) {
          const data = typeof response.data.data === 'string' 
            ? JSON.parse(response.data.data) 
            : response.data.data;
          setConfig(prev => ({ ...prev, ...data }));
        }
      } catch (error) {
        console.error('Failed to load M-Pesa manual instructions config:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchConfig();
  }, [tillNumber, paybillNumber, accountNumber, instructions]);

  const handleCopy = (text, field) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploading(true);
    try {
      let fileToUpload = file;
      let skipServerCompress = false;

      if (file.type?.startsWith('image/') && !file.type.includes('gif')) {
        try {
          fileToUpload = await compressImage(file, {
            maxSizeMB: 0.25,
            maxWidthOrHeight: 1400,
            quality: 0.8,
            preferWebP: false
          });
          skipServerCompress = fileToUpload.size <= 400 * 1024;
        } catch {
          fileToUpload = file;
        }
      }

      const formData = new FormData();
      formData.append('file', fileToUpload);
      const query = skipServerCompress ? '?skipCompress=1' : '';
      const res = await api.post(`/upload${query}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 25000
      });
      if (res.data?.url) {
        setUploadedUrl(res.data.url);
        if (onScreenshotUpload) {
          onScreenshotUpload(res.data.url);
        }
      }
    } catch (err) {
      console.error('Failed to upload screenshot', err);
      alert('Failed to upload screenshot. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="bg-green-50 border border-green-200 rounded-lg p-4 mt-3">
      <div className="flex items-center mb-3">
        <div className="w-8 h-8 rounded-full bg-green-500 mr-3 flex items-center justify-center text-white font-bold text-xs">
          M
        </div>
        <h4 className="font-semibold text-green-900">M-Pesa Payment Instructions</h4>
      </div>
      
      {loading ? (
        <div className="text-sm text-green-700 animate-pulse">Loading payment details...</div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-green-800">
            Please complete your payment using the details below:
          </p>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {tillNumber ? (
              <div className="bg-white p-3 rounded border border-green-100 flex justify-between items-center sm:col-span-2">
                <div>
                  <p className="text-xs text-gray-500 uppercase tracking-widest font-semibold mb-1">Buy Goods Till Number</p>
                  <p className="text-xl font-mono font-bold text-gray-900 tracking-wider flex items-center gap-2">
                    {displayTill}
                  </p>
                  <p className="text-[11px] text-gray-500 mt-0.5">Lipa na M-Pesa → Buy Goods and Services</p>
                </div>
                <button 
                  type="button"
                  onClick={() => handleCopy(displayTill, 'till')}
                  className={`p-2 rounded transition-colors ${copiedField === 'till' ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                  title="Copy Till Number"
                >
                  {copiedField === 'till' ? <FaCheck size={14} /> : <FaCopy size={14} />}
                </button>
              </div>
            ) : (
              <>
                <div className="bg-white p-3 rounded border border-green-100 flex justify-between items-center">
                  <div>
                    <p className="text-xs text-gray-500 uppercase tracking-widest font-semibold mb-1">Paybill Number</p>
                    <p className="text-lg font-bold text-gray-900 tracking-wider flex items-center gap-2">
                      {displayPaybill}
                    </p>
                  </div>
                  <button 
                    type="button"
                    onClick={() => handleCopy(displayPaybill, 'paybill')}
                    className={`p-2 rounded transition-colors ${copiedField === 'paybill' ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                    title="Copy Paybill"
                  >
                    {copiedField === 'paybill' ? <FaCheck size={14} /> : <FaCopy size={14} />}
                  </button>
                </div>

                <div className="bg-white p-3 rounded border border-green-100 flex justify-between items-center">
                  <div>
                    <p className="text-xs text-gray-500 uppercase tracking-widest font-semibold mb-1">Account Number</p>
                    <p className="text-lg font-bold text-gray-900 tracking-wider flex items-center gap-2">
                      {displayAccount}
                    </p>
                  </div>
                  <button 
                    type="button"
                    onClick={() => handleCopy(displayAccount, 'account')}
                    className={`p-2 rounded transition-colors ${copiedField === 'account' ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                    title="Copy Account Number"
                  >
                    {copiedField === 'account' ? <FaCheck size={14} /> : <FaCopy size={14} />}
                  </button>
                </div>
              </>
            )}

            {/* Registered Recipient / Business Name */}
            {displayAccountName && (
              <div className="bg-white p-3 rounded border border-green-200 sm:col-span-2 flex justify-between items-center">
                <div>
                  <p className="text-xs text-emerald-800 uppercase tracking-widest font-bold mb-1 flex items-center gap-1.5">
                    <span>Recipient / Account Name to Confirm</span>
                    <span className="bg-emerald-100 text-emerald-800 text-[10px] px-1.5 py-0.5 rounded font-bold uppercase">Must Match</span>
                  </p>
                  <p className="text-lg font-mono font-bold text-emerald-950 tracking-wide flex items-center gap-2">
                    {displayAccountName}
                  </p>
                  <p className="text-[11px] text-gray-600 mt-0.5">
                    Your phone/bank confirmation prompt MUST display <strong>{displayAccountName}</strong> before you enter your PIN.
                  </p>
                </div>
                <button 
                  type="button"
                  onClick={() => handleCopy(displayAccountName, 'accountName')}
                  className={`p-2 rounded transition-colors ${copiedField === 'accountName' ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                  title="Copy Recipient Name"
                >
                  {copiedField === 'accountName' ? <FaCheck size={14} /> : <FaCopy size={14} />}
                </button>
              </div>
            )}
          </div>

          {amount && (
            <div className="bg-white p-3 rounded border border-green-100 flex justify-between items-center">
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-widest font-semibold mb-1">Exact Amount</p>
                <p className="text-lg font-bold text-gray-900 flex items-center gap-2">
                  KES {amount.toLocaleString()}
                </p>
              </div>
              <button 
                type="button"
                onClick={() => handleCopy(amount.toString(), 'amount')}
                className={`p-2 rounded transition-colors ${copiedField === 'amount' ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                title="Copy Amount"
              >
                {copiedField === 'amount' ? <FaCheck size={14} /> : <FaCopy size={14} />}
              </button>
            </div>
          )}

          <div className="text-xs text-green-800 bg-green-100/60 p-3 rounded-lg border border-green-200 mt-2 space-y-1.5">
            <span className="font-bold text-green-900 block mb-1">Step-by-Step Instructions:</span>
            <ol className="list-decimal pl-4 space-y-1 text-gray-800">
              <li>Open M-Pesa on your phone.</li>
              {tillNumber ? (
                <>
                  <li>Select <strong>Lipa na M-Pesa</strong> → <strong>Buy Goods and Services</strong>.</li>
                  <li className="flex items-center gap-2 flex-wrap">
                    <span>Enter Till Number <strong>{displayTill}</strong>.</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(displayTill, 'till_step')}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border transition-colors ${copiedField === 'till_step' ? 'bg-green-100 text-green-700 border-green-200' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-100'}`}
                    >
                      {copiedField === 'till_step' ? 'Copied' : 'Copy Till'}
                    </button>
                  </li>
                </>
              ) : (
                <>
                  <li>Select <strong>Lipa na M-Pesa</strong> → <strong>Paybill</strong>.</li>
                  <li className="flex items-center gap-2 flex-wrap">
                    <span>Enter Business Number <strong>{displayPaybill}</strong>.</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(displayPaybill, 'paybill_step')}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border transition-colors ${copiedField === 'paybill_step' ? 'bg-green-100 text-green-700 border-green-200' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-100'}`}
                    >
                      {copiedField === 'paybill_step' ? 'Copied' : 'Copy Business No.'}
                    </button>
                  </li>
                  <li className="flex items-center gap-2 flex-wrap">
                    <span>Enter Account Number <strong>{displayAccount}</strong>.</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(displayAccount, 'account_step')}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border transition-colors ${copiedField === 'account_step' ? 'bg-green-100 text-green-700 border-green-200' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-100'}`}
                    >
                      {copiedField === 'account_step' ? 'Copied' : 'Copy Account'}
                    </button>
                  </li>
                </>
              )}
              {displayAccountName && (
                <li className="font-semibold text-emerald-900 bg-emerald-100/60 p-1.5 rounded border border-emerald-300">
                  ⚠️ Verify recipient prompt shows: <span className="font-mono font-bold underline">{displayAccountName}</span>
                </li>
              )}
              <li>Enter Amount {amount ? <strong>KES {amount.toLocaleString()}</strong> : ''}.</li>
              <li>Enter your M-Pesa PIN and press Send.</li>
              <li>You will receive an SMS confirmation stating you sent KES {amount ? amount.toLocaleString() : ''} to <strong>{displayAccountName}</strong>.</li>
            </ol>
          </div>

          <div className="mt-4 border-t border-green-200 pt-3">
            <label className="block text-sm font-medium text-green-900 mb-2">
              Upload Payment Screenshot {required ? '(Required for verification)' : '(Optional but recommended)'}
            </label>
            <div className="flex items-center gap-3">
              <input
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                disabled={uploading}
                className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:font-semibold file:bg-green-100 file:text-green-700 hover:file:bg-green-200 transition-all cursor-pointer"
              />
            </div>
            {uploading && <p className="text-xs text-green-600 mt-2 animate-pulse">Uploading screenshot...</p>}
            {uploadedUrl && (
              <div className="mt-3 flex items-center gap-2 text-sm text-green-700 bg-green-100 p-2 rounded">
                <FaCheck /> Screenshot attached successfully!
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default MpesaManualInstructions;
