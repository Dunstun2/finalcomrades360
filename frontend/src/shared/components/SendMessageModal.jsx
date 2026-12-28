import React, { useState } from 'react';
import { FaTimes, FaEnvelope, FaSms, FaComments, FaPaperPlane } from 'react-icons/fa';
import { toast } from 'react-toastify';
import { adminApi, supportApi } from '@/shared/services/api';

/**
 * SendMessageModal - Universal message sending component
 * Supports: In-app messaging, Email notification, SMS, Broadcast
 */
export default function SendMessageModal({ isOpen, onClose, recipient, recipientType = 'user' }) {
    const [messageType, setMessageType] = useState('inapp'); // inapp, email, sms, broadcast
    const [message, setMessage] = useState('');
    const [subject, setSubject] = useState('');
    const [sending, setSending] = useState(false);

    if (!isOpen || !recipient) return null;

    const handleSend = async () => {
        if (!message.trim()) {
            toast.error('Please enter a message');
            return;
        }

        if (messageType === 'email' && !subject.trim()) {
            toast.error('Please enter a subject for the email');
            return;
        }

        try {
            setSending(true);

            switch (messageType) {
                case 'inapp':
                    // Send in-app message via support system
                    await supportApi.sendMessage({
                        receiverId: recipient.id,
                        subject: subject || 'Admin Message',
                        message: message,
                        type: 'admin_to_user',
                    });
                    toast.success('In-app message sent successfully');
                    break;

                case 'email':
                    // Send email notification
                    // Note: adminResendNotification expects orderId and type
                    // We'll use a workaround or create a new admin message endpoint
                    toast.error('Email feature requires backend setup. Please use In-App messaging for now.');
                    return;

                case 'sms':
                    // Send SMS
                    // Note: adminResendNotification expects orderId and type
                    // We'll use a workaround or create a new admin message endpoint
                    toast.error('SMS feature requires backend setup. Please use In-App messaging for now.');
                    return;

                default:
                    toast.error('Invalid message type');
                    return;
            }

            // Reset form and close
            setMessage('');
            setSubject('');
            onClose();
        } catch (error) {
            console.error('Send message error:', error);
            toast.error(error.response?.data?.message || 'Failed to send message');
        } finally {
            setSending(false);
        }
    };

    const getRecipientName = () => {
        if (recipientType === 'seller') {
            return [
                recipient.businessNames?.kitchen,
                recipient.businessNames?.store,
                recipient.businessNames?.service,
                recipient.businessName,
            ].find(n => n) || recipient.name;
        }
        return recipient.name;
    };

    const messageTypes = [
        { id: 'inapp', label: 'In-App Message', icon: <FaComments />, color: 'blue', description: 'Send message in platform', available: true },
        { id: 'email', label: 'Email', icon: <FaEnvelope />, color: 'gray', description: 'Coming soon', available: false },
        { id: 'sms', label: 'SMS', icon: <FaSms />, color: 'gray', description: 'Coming soon', available: false },
    ];

    return (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-fadeIn">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto transform transition-all">
                {/* Header */}
                <div className="sticky top-0 bg-gradient-to-r from-orange-500 to-pink-500 text-white p-6 rounded-t-2xl z-10">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                            <div className="w-12 h-12 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center">
                                <FaPaperPlane className="w-6 h-6 text-white" />
                            </div>
                            <div>
                                <h2 className="text-2xl font-bold">Send Message</h2>
                                <p className="text-orange-100 text-sm">To: {getRecipientName()}</p>
                            </div>
                        </div>
                        <button
                            onClick={onClose}
                            disabled={sending}
                            className="p-2 hover:bg-white/20 rounded-lg transition-all"
                        >
                            <FaTimes className="w-6 h-6" />
                        </button>
                    </div>
                </div>

                {/* Body */}
                <div className="p-6 space-y-6">
                    {/* Recipient Info */}
                    <div className="bg-gray-50 rounded-xl p-4 border border-gray-200">
                        <div className="grid grid-cols-2 gap-4 text-sm">
                            <div>
                                <span className="text-gray-500">Name:</span>
                                <p className="font-semibold text-gray-900">{recipient.name}</p>
                            </div>
                            <div>
                                <span className="text-gray-500">Role:</span>
                                <p className="font-semibold text-gray-900 capitalize">{recipientType}</p>
                            </div>
                            <div>
                                <span className="text-gray-500">Email:</span>
                                <p className="font-medium text-gray-900 truncate">{recipient.email}</p>
                            </div>
                            <div>
                                <span className="text-gray-500">Phone:</span>
                                <p className="font-medium text-gray-900">{recipient.phone}</p>
                            </div>
                        </div>
                    </div>

                    {/* Message Type Selection */}
                    <div>
                        <label className="block text-sm font-bold text-gray-700 mb-3">Select Message Type</label>
                        <div className="grid grid-cols-3 gap-3">
                            {messageTypes.map((type) => (
                                <button
                                    key={type.id}
                                    onClick={() => type.available && setMessageType(type.id)}
                                    disabled={!type.available}
                                    className={`p-4 rounded-xl border-2 transition-all ${messageType === type.id
                                        ? `border-${type.color}-500 bg-${type.color}-50`
                                        : 'border-gray-200 hover:border-gray-300 bg-white'
                                        } ${!type.available ? 'opacity-50 cursor-not-allowed' : 'hover:border-gray-300'}`}
                                >
                                    <div className={`text-2xl mb-2 ${messageType === type.id ? `text-${type.color}-600` : 'text-gray-400'}`}>
                                        {type.icon}
                                    </div>
                                    <div className={`text-sm font-bold ${messageType === type.id ? `text-${type.color}-700` : 'text-gray-700'}`}>
                                        {type.label}
                                    </div>
                                    <div className="text-xs text-gray-500 mt-1">{type.description}</div>
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Subject (for email and inapp) */}
                    {(messageType === 'email' || messageType === 'inapp') && (
                        <div>
                            <label className="block text-sm font-bold text-gray-700 mb-2">
                                Subject {messageType === 'email' && <span className="text-red-500">*</span>}
                            </label>
                            <input
                                type="text"
                                value={subject}
                                onChange={(e) => setSubject(e.target.value)}
                                placeholder="Enter message subject"
                                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                            />
                        </div>
                    )}

                    {/* Message Body */}
                    <div>
                        <label className="block text-sm font-bold text-gray-700 mb-2">
                            Message <span className="text-red-500">*</span>
                        </label>
                        <textarea
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            placeholder={`Enter your ${messageType === 'sms' ? 'SMS message (160 chars max)' : 'message'}`}
                            rows={messageType === 'sms' ? 3 : 6}
                            maxLength={messageType === 'sms' ? 160 : undefined}
                            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent resize-none"
                        />
                        {messageType === 'sms' && (
                            <div className="text-xs text-gray-500 mt-1">
                                {message.length}/160 characters
                            </div>
                        )}
                    </div>

                    {/* Info Box */}
                    <div className="bg-blue-50 border-2 border-blue-200 rounded-lg p-4">
                        <div className="flex gap-3">
                            <div className="text-blue-500 text-xl">ℹ️</div>
                            <div className="flex-1 text-sm text-blue-800">
                                {messageType === 'inapp' && (
                                    <p>Message will appear in the recipient's dashboard notifications.</p>
                                )}
                                {messageType === 'email' && (
                                    <p>Email will be sent to <strong>{recipient.email}</strong></p>
                                )}
                                {messageType === 'sms' && (
                                    <p>SMS will be sent to <strong>{recipient.phone}</strong>. Standard SMS rates may apply.</p>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="sticky bottom-0 bg-gray-50 px-6 py-4 border-t border-gray-200 rounded-b-2xl flex justify-end gap-3">
                    <button
                        onClick={onClose}
                        disabled={sending}
                        className="px-6 py-2.5 bg-gray-200 hover:bg-gray-300 text-gray-700 font-semibold rounded-lg transition-colors disabled:opacity-50"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleSend}
                        disabled={sending || !message.trim()}
                        className="px-6 py-2.5 bg-gradient-to-r from-orange-500 to-pink-500 hover:from-orange-600 hover:to-pink-600 text-white font-semibold rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                    >
                        {sending ? (
                            <>
                                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                                Sending...
                            </>
                        ) : (
                            <>
                                <FaPaperPlane className="w-4 h-4" />
                                Send Message
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}
