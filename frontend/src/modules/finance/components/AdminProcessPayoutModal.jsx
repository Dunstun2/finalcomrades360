import React, { useState, useRef } from 'react';
import {
    FaTimes, FaMoneyBillWave, FaCheckCircle, FaSpinner,
    FaArrowRight, FaClipboardList, FaFileInvoiceDollar, FaUpload, FaTrash, FaExpand
} from 'react-icons/fa';
import api from '@/shared/services/api';
import { toast } from 'react-toastify';
import { formatPrice } from '@/utils/currency';

const AdminProcessPayoutModal = ({ isOpen, onClose, transactions = [], user = {}, onSuccess }) => {
    const [referenceNumber, setReferenceNumber] = useState('');
    const [proofFile, setProofFile] = useState(null);
    const [proofPreview, setProofPreview] = useState(null);
    const [proofUrl, setProofUrl] = useState('');
    const [uploading, setUploading] = useState(false);
    const [lightbox, setLightbox] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const fileInputRef = useRef(null);

    if (!isOpen) return null;

    const totalAmount = transactions.reduce((sum, tx) => sum + (parseFloat(tx.amount) || 0), 0);
    const count = transactions.length;

    const handleFileChange = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        setProofFile(file);
        setProofUrl('');
        const reader = new FileReader();
        reader.onload = (ev) => setProofPreview(ev.target.result);
        reader.readAsDataURL(file);
    };

    const handleRemoveFile = () => {
        setProofFile(null);
        setProofPreview(null);
        setProofUrl('');
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const uploadProof = async () => {
        if (!proofFile) return proofUrl || null;
        setUploading(true);
        try {
            const fd = new FormData();
            fd.append('file', proofFile);
            const res = await api.post('/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
            const url = res.data?.url || res.data?.path || null;
            if (url) setProofUrl(url);
            return url;
        } catch (err) {
            toast.error('Screenshot upload failed. Please try again.');
            return null;
        } finally {
            setUploading(false);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!referenceNumber.trim()) {
            toast.error('Payment reference number is required');
            return;
        }

        setSubmitting(true);
        try {
            // Upload proof file first if one was selected
            let finalProofUrl = proofUrl;
            if (proofFile && !proofUrl) {
                finalProofUrl = await uploadProof();
                if (!finalProofUrl) {
                    setSubmitting(false);
                    return;
                }
            }

            await api.post('/finance/process-payout', {
                transactionIds: transactions.map(t => t.id),
                referenceNumber: referenceNumber.trim(),
                proofUrl: finalProofUrl || undefined
            });

            toast.success(`Successfully processed payout for ${user.name}`);
            onSuccess && onSuccess();
            onClose();

            // Reset state
            setReferenceNumber('');
            setProofFile(null);
            setProofPreview(null);
            setProofUrl('');
            if (fileInputRef.current) fileInputRef.current.value = '';
        } catch (error) {
            console.error('Payout failed:', error);
            toast.error(error.response?.data?.error || 'Failed to process payout');
        } finally {
            setSubmitting(false);
        }
    };

    const isImage = proofPreview && proofFile?.type?.startsWith('image/');

    return (
        <>
            {/* Lightbox */}
            {lightbox && proofPreview && (
                <div
                    className="fixed inset-0 z-[200] bg-black/90 flex items-center justify-center p-4"
                    onClick={() => setLightbox(false)}
                >
                    <div className="relative max-w-3xl w-full" onClick={e => e.stopPropagation()}>
                        <button
                            onClick={() => setLightbox(false)}
                            className="absolute -top-9 right-0 text-white/80 hover:text-white text-sm flex items-center gap-1"
                        >
                            <FaTimes /> Close
                        </button>
                        <img
                            src={proofPreview}
                            alt="Proof full view"
                            className="w-full max-h-[85vh] object-contain rounded-xl shadow-2xl"
                        />
                    </div>
                </div>
            )}

            <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 text-left">
                <div className="bg-white rounded-[2rem] w-full max-w-lg shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in duration-300">

                    {/* Header */}
                    <div className="bg-gradient-to-br from-emerald-600 via-teal-600 to-emerald-700 p-8 text-white relative">
                        <button
                            onClick={onClose}
                            className="absolute top-6 right-6 p-2 bg-white/20 hover:bg-white/30 rounded-full transition-all"
                        >
                            <FaTimes className="text-sm" />
                        </button>
                        <div className="flex items-center gap-4 mb-2">
                            <div className="bg-white/20 p-3 rounded-2xl backdrop-blur-md">
                                <FaMoneyBillWave className="text-2xl" />
                            </div>
                            <div>
                                <h3 className="text-2xl font-black uppercase tracking-tight">Process Payout</h3>
                                <p className="text-emerald-100 text-sm font-bold opacity-80">Finalise Disbursement</p>
                            </div>
                        </div>
                    </div>

                    <form onSubmit={handleSubmit} className="p-8 space-y-6 max-h-[75vh] overflow-y-auto">

                        {/* Summary Card */}
                        <div className="bg-gray-50 border border-gray-100 rounded-3xl p-6">
                            <div className="flex justify-between items-start">
                                <div>
                                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Payable to</p>
                                    <p className="text-lg font-black text-gray-900">{user.name}</p>
                                    <p className="text-xs text-gray-500 font-bold">{user.phone || user.email}</p>
                                </div>
                                <div className="text-right">
                                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Total Amount</p>
                                    <p className="text-2xl font-black text-emerald-600">{formatPrice(totalAmount)}</p>
                                    <p className="text-[10px] font-black text-gray-400 uppercase mt-1">{count} Transaction(s)</p>
                                </div>
                            </div>
                        </div>

                        {/* Payment Reference */}
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                                <FaClipboardList className="text-emerald-500" />
                                Payment Reference <span className="text-red-400">(Required)</span>
                            </label>
                            <input
                                type="text"
                                required
                                value={referenceNumber}
                                onChange={e => setReferenceNumber(e.target.value)}
                                placeholder="e.g. M-Pesa Transaction ID (RKB123...)"
                                className="w-full px-5 py-4 bg-gray-50 border-2 border-gray-100 rounded-2xl text-sm font-bold focus:outline-none focus:border-emerald-500 transition-all"
                            />
                        </div>

                        {/* Proof Upload */}
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                                <FaFileInvoiceDollar className="text-emerald-500" />
                                Payment Receipt / Screenshot <span className="text-gray-400 normal-case font-normal">(Recommended)</span>
                            </label>

                            {/* Hidden file input */}
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
                                className="hidden"
                                onChange={handleFileChange}
                            />

                            {!proofPreview ? (
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    className="w-full border-2 border-dashed border-gray-200 hover:border-emerald-400 rounded-2xl py-7 flex flex-col items-center gap-2 text-gray-400 hover:text-emerald-600 transition-all bg-gray-50 hover:bg-emerald-50 cursor-pointer"
                                >
                                    <FaUpload className="text-2xl" />
                                    <span className="text-sm font-bold">Click to upload screenshot or PDF</span>
                                    <span className="text-xs text-gray-400">JPG, PNG, WEBP or PDF · Max 10 MB</span>
                                </button>
                            ) : (
                                <div className="rounded-2xl overflow-hidden border-2 border-emerald-200 bg-emerald-50">
                                    {/* Preview */}
                                    {isImage ? (
                                        <div className="relative group cursor-pointer" onClick={() => setLightbox(true)}>
                                            <img
                                                src={proofPreview}
                                                alt="Proof preview"
                                                className="w-full max-h-56 object-contain"
                                            />
                                            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-all flex items-center justify-center">
                                                <FaExpand className="text-white opacity-0 group-hover:opacity-100 text-2xl transition-all" />
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="p-4 flex items-center gap-3">
                                            <FaFileInvoiceDollar className="text-2xl text-emerald-600 shrink-0" />
                                            <span className="text-sm font-bold text-gray-700 truncate">{proofFile?.name}</span>
                                        </div>
                                    )}

                                    {/* Upload status bar */}
                                    {uploading && (
                                        <div className="absolute inset-0 bg-white/70 flex items-center justify-center rounded-2xl">
                                            <div className="flex items-center gap-2 text-sm text-emerald-700 font-bold">
                                                <FaSpinner className="animate-spin" /> Uploading...
                                            </div>
                                        </div>
                                    )}

                                    {/* File name + actions */}
                                    <div className="px-4 py-2.5 bg-emerald-100 border-t border-emerald-200 flex items-center justify-between">
                                        <span className="text-xs text-emerald-800 font-bold truncate max-w-[70%]">
                                            {proofFile?.name}
                                        </span>
                                        <div className="flex items-center gap-3 shrink-0">
                                            {isImage && (
                                                <button
                                                    type="button"
                                                    onClick={() => setLightbox(true)}
                                                    className="text-xs text-emerald-700 font-bold flex items-center gap-1 hover:text-emerald-900"
                                                >
                                                    <FaExpand size={11} /> Full screen
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={handleRemoveFile}
                                                className="text-xs text-red-500 font-bold flex items-center gap-1 hover:text-red-700"
                                            >
                                                <FaTrash size={11} /> Remove
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Warning */}
                        <div className="p-4 bg-amber-50 border border-amber-100 rounded-2xl text-[10px] text-amber-700 font-bold uppercase leading-relaxed">
                            ⚠️ Security Protocol: Ensure the payment has been successfully completed in your payment gateway (e.g., M-Pesa B2C portal) before confirming this payout.
                        </div>

                        <button
                            type="submit"
                            disabled={submitting || uploading}
                            className="w-full py-5 bg-emerald-600 hover:bg-emerald-700 text-white font-black uppercase text-xs tracking-widest rounded-[1.5rem] shadow-xl shadow-emerald-100 transition-all disabled:opacity-50 flex items-center justify-center gap-3 active:scale-95"
                        >
                            {submitting || uploading ? (
                                <>
                                    <FaSpinner className="animate-spin text-lg" />
                                    {uploading ? 'Uploading receipt...' : 'Processing...'}
                                </>
                            ) : (
                                <>
                                    <FaCheckCircle className="text-lg" />
                                    Confirm & Close Request
                                    <FaArrowRight className="text-[10px] opacity-60 ml-2" />
                                </>
                            )}
                        </button>
                    </form>
                </div>
            </div>
        </>
    );
};

export default AdminProcessPayoutModal;
