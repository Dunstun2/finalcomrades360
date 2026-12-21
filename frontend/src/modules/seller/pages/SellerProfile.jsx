import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
    FaStore,
    FaMapMarkerAlt,
    FaPhone,
    FaSave,
    FaUser,
    FaEnvelope,
    FaShoppingBag,
    FaUtensils,
    FaTools,
    FaCheckCircle,
    FaTimesCircle
} from 'react-icons/fa';
import api from '@/shared/services/api';
import { isSellerProfileComplete } from '@/utils/sellerUtils';
import { useAuth } from '@/contexts/AuthContext';
import { formatKenyanPhoneInput, validateKenyanPhone, PHONE_VALIDATION_ERROR } from '@/utils/validation';
import { usePhoneVerification, GlobalPhoneVerifierModal } from '@/shared/components/GlobalPhoneVerifier';
import AlertDialog from '@/shared/components/AlertDialog';
import useAlert from '@/hooks/useAlert';
import { getBusinessNameLabel } from '@/utils/businessNameUtils';

export default function SellerProfile() {
    const location = useLocation();
    const navigate = useNavigate();
    const { user: authUser, updateUser } = useAuth();
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [activeTab, setActiveTab] = useState('personal'); // personal, business, preferences
    const [profileComplete, setProfileComplete] = useState(true);
    const [adminFastFoodDeliveryFee, setAdminFastFoodDeliveryFee] = useState(null);
    const { alertState, showAlert, closeAlert } = useAlert();
    const [formData, setFormData] = useState({
        // Personal data
        name: '',
        email: '',
        phone: '',
        gender: '',
        bio: '',

        // Business names (JSON object)
        businessNames: {
            kitchen: '',
            store: '',
            service: ''
        },

        // Business location
        businessAddress: '',
        businessCounty: '',
        businessTown: '',
        businessLandmark: '',
        businessPhone: '',
        businessLat: null,
        businessLng: null,

        // Selling preferences
        sellsProducts: false,
        sellsFastFood: false,
        offersServices: false
    });

    const { verifyPhones, isOpen, phonesToVerify, handleVerificationComplete } = usePhoneVerification();

    useEffect(() => {
        fetchUserProfile();
    }, []);

    const fetchUserProfile = async () => {
        try {
            setLoading(true);
            const response = await api.get('/users/profile');
            const user = response.data.user || response.data;

            const data = {
                // Personal data
                name: user.name || '',
                email: user.email || '',
                phone: user.phone || '',
                gender: user.gender || '',
                bio: user.bio || '',

                // Business names (JSON object)
                businessNames: {
                    kitchen: user.businessNames?.kitchen || '',
                    store: user.businessNames?.store || '',
                    service: user.businessNames?.service || ''
                },

                // Business location
                businessAddress: user.businessAddress || '',
                businessCounty: user.businessCounty || '',
                businessTown: user.businessTown || '',
                businessLandmark: user.businessLandmark || '',
                businessPhone: user.businessPhone || '',
                businessLat: user.businessLat || null,
                businessLng: user.businessLng || null,

                // Selling preferences
                sellsProducts: user.sellsProducts || false,
                sellsFastFood: user.sellsFastFood || false,
                offersServices: user.offersServices || false
            };
            setAdminFastFoodDeliveryFee(
                user.fastFoodDeliveryFee !== null && user.fastFoodDeliveryFee !== undefined
                    ? Number(user.fastFoodDeliveryFee)
                    : null
            );
            setFormData(data);
            setProfileComplete(isSellerProfileComplete(data));
        } catch (error) {
            console.error('Error fetching profile:', error);
            const data = error.response?.data;
            showAlert(data?.message || 'Error fetching profile data', 'error', 'Error');
        } finally {
            setLoading(false);
        }
    };

    const handleGetCurrentLocation = () => {
        if (!navigator.geolocation) {
            showAlert('Geolocation is not supported by your browser', 'error', 'Error');
            return;
        }

        setLoading(true);
        navigator.geolocation.getCurrentPosition(
            (position) => {
                setFormData(prev => ({
                    ...prev,
                    businessLat: position.coords.latitude,
                    businessLng: position.coords.longitude
                }));
                setLoading(false);
                showAlert('📍 Coordinates captured successfully!', 'success', 'Success');
            },
            (error) => {
                setLoading(false);
                console.error('Error getting location:', error);
                let msg = 'Could not get your location.';
                if (error.code === 1) {
                    msg = 'Location access denied by your browser. Even if your device GPS is on, you must allow this website to access it.\n\nTo fix:\n1. Click the Lock/Settings icon next to the URL.\n2. Set Location to "Allow".\n3. Refresh the page.';
                } else if (error.code === 2) {
                    msg = 'Location information is unavailable.';
                } else if (error.code === 3) {
                    msg = 'The request to get user location timed out.';
                }
                showAlert(msg, 'error', 'Location Error');
            },
            { enableHighAccuracy: true, timeout: 10000 }
        );
    };

    const handleClearCoordinates = () => {
        setFormData(prev => ({
            ...prev,
            businessLat: null,
            businessLng: null
        }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        // Validate at least one selling preference is selected
        if (!formData.sellsProducts && !formData.sellsFastFood && !formData.offersServices) {
            showAlert('Please select at least one selling option (Products, Fast Food, or Services)', 'warning', 'Missing Preferences');
            setActiveTab('preferences');
            return;
        }

        // Validate that each enabled category has its business name
        if (formData.sellsFastFood && !formData.businessNames.kitchen?.trim()) {
            showAlert('Please provide your Kitchen Name for fast food sales', 'warning', 'Missing Information');
            setActiveTab('preferences');
            return;
        }

        if (formData.sellsProducts && !formData.businessNames.store?.trim()) {
            showAlert('Please provide your Store/Business Name for product sales', 'warning', 'Missing Information');
            setActiveTab('preferences');
            return;
        }

        if (formData.offersServices && !formData.businessNames.service?.trim()) {
            showAlert('Please provide your Service Provider Name', 'warning', 'Missing Information');
            setActiveTab('preferences');
            return;
        }

        // Validate required business location fields
        const requiredBusinessFields = [
            { key: 'businessAddress', label: 'Physical Address' },
            { key: 'businessCounty', label: 'County' },
            { key: 'businessTown', label: 'Town' },
            { key: 'businessLandmark', label: 'Landmark' },
            { key: 'businessPhone', label: 'Business Phone' },
            { key: 'businessLat', label: 'Latitude' },
            { key: 'businessLng', label: 'Longitude' }
        ];

        for (const field of requiredBusinessFields) {
            const val = formData[field.key];
            if (val === undefined || val === null || (typeof val === 'string' && !val.trim())) {
                showAlert(`Please provide: ${field.label}. All business fields are mandatory for sellers.`, 'warning', 'Missing Information');
                setActiveTab('business');
                return;
            }
        }

        if (!validateKenyanPhone(formData.businessPhone)) {
            showAlert(`Business Phone: ${PHONE_VALIDATION_ERROR}`, 'error', 'Invalid Phone');
            setActiveTab('business');
            return;
        }

        // Validate selling preferences - at least one must be selected
        if (!formData.sellsProducts && !formData.sellsFastFood && !formData.offersServices) {
            showAlert('Please select at least one selling option (Products, Fast Food, or Services)', 'warning', 'Missing Preferences');
            setActiveTab('preferences');
            return;
        }

        const isVerified = await verifyPhones([formData.businessPhone]);
        if (!isVerified) return;

        try {
            setSaving(true);
            await api.put('/users/profile', formData);
            if (updateUser) await updateUser();
            setProfileComplete(true);
            showAlert('✅ Seller profile saved successfully!', 'success', 'Success');
            setTimeout(() => {
                navigate('/seller');
            }, 1500);
        } catch (error) {
            console.error('Error saving profile:', error);
            const data = error.response?.data;
            let msg = data?.message || error.message;

            if (data?.details?.fields) {
                msg = `The following fields are missing or invalid: ${data.details.fields.join(', ')}`;
            } else if (data?.errors && Array.isArray(data.errors)) {
                msg = data.errors.map(e => e.message || e).join('. ');
            }

            showAlert('Failed to save profile: ' + msg, 'error', 'Save Failed');
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="p-6 flex items-center justify-center min-h-[400px]">
                <div className="text-center">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
                    <p className="text-gray-600">Loading your profile...</p>
                </div>
            </div>
        );
    }

    // Get contextual business name label for display
    let context = 'default';
    if (formData.sellsFastFood) context = 'fastfood';
    else if (formData.sellsProducts) context = 'product';
    else if (formData.offersServices) context = 'service';

    const businessNameLabel = getBusinessNameLabel(context);

    return (
        <div className="p-0 sm:p-6">
            <div className="max-w-5xl mx-auto">
                {/* Header */}
                <div className="mb-6">
                    <h1 className="text-2xl lg:text-3xl font-bold text-gray-900 flex items-center gap-3">
                        <FaUser className="text-blue-600" />
                        Seller Profile
                    </h1>
                    <p className="text-sm text-gray-600 mt-2">
                        Manage your personal information, business location, and selling preferences
                    </p>
                </div>

                {/* Tabs */}
                <div className="mb-6 border-b border-gray-200">
                    <div className="flex gap-2 overflow-x-auto no-scrollbar">
                        <button
                            onClick={() => setActiveTab('personal')}
                            className={`px-4 py-3 font-semibold text-sm transition-all whitespace-nowrap ${activeTab === 'personal'
                                ? 'border-b-2 border-blue-600 text-blue-600'
                                : 'text-gray-500 hover:text-gray-700'
                                }`}
                        >
                            <FaUser className="inline mr-2" />
                            Personal Info
                        </button>
                        <button
                            onClick={() => setActiveTab('business')}
                            className={`px-4 py-3 font-semibold text-sm transition-all whitespace-nowrap ${activeTab === 'business'
                                ? 'border-b-2 border-blue-600 text-blue-600'
                                : 'text-gray-500 hover:text-gray-700'
                                }`}
                        >
                            <FaStore className="inline mr-2" />
                            Business Location
                        </button>
                        <button
                            onClick={() => setActiveTab('preferences')}
                            className={`px-4 py-3 font-semibold text-sm transition-all whitespace-nowrap ${activeTab === 'preferences'
                                ? 'border-b-2 border-blue-600 text-blue-600'
                                : 'text-gray-500 hover:text-gray-700'
                                }`}
                        >
                            <FaShoppingBag className="inline mr-2" />
                            What I Sell
                        </button>
                    </div>
                </div>

                <form onSubmit={handleSubmit}>
                    {/* Personal Info Tab */}
                    {activeTab === 'personal' && (
                        <div className="bg-white rounded-lg shadow-md border border-gray-200 p-6 space-y-6">
                            <div>
                                <h2 className="text-lg font-bold text-gray-900 mb-4">Personal Information</h2>
                                <p className="text-sm text-gray-600 mb-6">
                                    Your basic account information. Contact details are used for communication and verification.
                                </p>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="md:col-span-2">
                                    <label className="block text-sm font-medium text-gray-700 mb-2">
                                        Full Name *
                                    </label>
                                    <input
                                        type="text"
                                        value={formData.name}
                                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500"
                                        placeholder="Your full name"
                                        disabled
                                    />
                                    <p className="text-xs text-gray-500 mt-1">
                                        To change your name, contact support
                                    </p>
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-2 flex items-center gap-2">
                                        <FaEnvelope className="text-gray-400" />
                                        Email Address
                                    </label>
                                    <input
                                        type="email"
                                        value={formData.email}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-50"
                                        disabled
                                    />
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-2 flex items-center gap-2">
                                        <FaPhone className="text-gray-400" />
                                        Phone Number
                                    </label>
                                    <input
                                        type="tel"
                                        value={formData.phone}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-50"
                                        disabled
                                    />
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-2">
                                        Gender
                                    </label>
                                    <select
                                        value={formData.gender}
                                        onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500"
                                    >
                                        <option value="">Select gender</option>
                                        <option value="male">Male</option>
                                        <option value="female">Female</option>
                                        <option value="other">Other</option>
                                    </select>
                                </div>

                                <div className="md:col-span-2">
                                    <label className="block text-sm font-medium text-gray-700 mb-2">
                                        Bio / About You
                                    </label>
                                    <textarea
                                        value={formData.bio}
                                        onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500"
                                        rows="4"
                                        placeholder="Tell customers about yourself and your business..."
                                    />
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Business Location Tab */}
                    {activeTab === 'business' && (
                        <div className="bg-white rounded-lg shadow-md border border-gray-200 p-6 space-y-6">
                            <div>
                                <h2 className="text-lg font-bold text-gray-900 mb-4">Business Location</h2>
                                <p className="text-sm text-gray-600 mb-6">
                                    Set your store/business location for delivery agent pickups and customer reference
                                </p>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 font-bold mb-2">
                                    Physical Address *
                                </label>
                                <textarea
                                    required
                                    value={formData.businessAddress}
                                    onChange={(e) => setFormData({ ...formData, businessAddress: e.target.value })}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500"
                                    rows="3"
                                    placeholder="Enter your complete business address including building name/number, street, area..."
                                />
                                <p className="text-xs text-gray-500 mt-1">
                                    Provide as much detail as possible to help delivery agents find your location easily
                                </p>
                            </div>

                            <div className="pt-4 border-t border-gray-100">
                                <div className="flex justify-between items-center mb-4">
                                    <label className="block text-sm font-medium text-gray-700 font-bold">
                                        Map Coordinates (Lat/Lng) *
                                    </label>
                                    <button
                                        type="button"
                                        onClick={handleGetCurrentLocation}
                                        className="text-xs flex items-center gap-1.5 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-all font-bold shadow-sm"
                                    >
                                        <FaMapMarkerAlt />
                                        Get GPS Location
                                    </button>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs text-gray-400 font-bold uppercase mb-1 ml-1">Latitude</label>
                                        <input
                                            type="number"
                                            step="any"
                                            value={formData.businessLat || ''}
                                            onChange={(e) => setFormData({ ...formData, businessLat: e.target.value ? parseFloat(e.target.value) : null })}
                                            className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:bg-white text-sm font-mono"
                                            placeholder="e.g. -1.286389"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs text-gray-400 font-bold uppercase mb-1 ml-1">Longitude</label>
                                        <input
                                            type="number"
                                            step="any"
                                            value={formData.businessLng || ''}
                                            onChange={(e) => setFormData({ ...formData, businessLng: e.target.value ? parseFloat(e.target.value) : null })}
                                            className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:bg-white text-sm font-mono"
                                            placeholder="e.g. 36.817223"
                                        />
                                    </div>
                                </div>

                                {formData.businessLat && (
                                    <div className="mt-3 flex justify-between items-center">
                                        <div className="bg-green-50 px-3 py-1.5 rounded-full border border-green-200 flex items-center gap-2">
                                            <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse" />
                                            <span className="text-xs text-green-700 font-bold uppercase">Coordinates Set</span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={handleClearCoordinates}
                                            className="text-xs text-red-500 hover:text-red-700 font-bold uppercase"
                                        >
                                            Clear Coordinates
                                        </button>
                                    </div>
                                )}

                                <p className="text-xs text-gray-500 mt-3">
                                    Tip: If browser location is blocked, you can find your coordinates on Google Maps by right-clicking your location
                                </p>
                            </div>

                            <div className="pt-4 border-t border-gray-100">
                                <label className="block text-sm font-medium text-gray-700 font-bold mb-4">
                                    Regional Details *
                                </label>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-2">
                                            County/Region *
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            value={formData.businessCounty}
                                            onChange={(e) => setFormData({ ...formData, businessCounty: e.target.value })}
                                            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500"
                                            placeholder="e.g., Nairobi"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-2">
                                            Town/Area *
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            value={formData.businessTown}
                                            onChange={(e) => setFormData({ ...formData, businessTown: e.target.value })}
                                            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500"
                                            placeholder="e.g., Westlands, CBD, Kilimani"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-2">
                                        Landmark/Notable Location Nearby *
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={formData.businessLandmark}
                                        onChange={(e) => setFormData({ ...formData, businessLandmark: e.target.value })}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500"
                                        placeholder="e.g., Opposite Sarit Centre Mall, Next to KCB Bank"
                                    />
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-2">
                                        Business Phone Number *
                                    </label>
                                    <div className="relative">
                                        <FaPhone className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
                                        <input
                                            type="tel"
                                            required
                                            value={formData.businessPhone}
                                            onChange={(e) => setFormData({ ...formData, businessPhone: e.target.value })}
                                            onInput={(e) => e.target.value = formatKenyanPhoneInput(e.target.value)}
                                            maxLength={13}
                                            className="w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500"
                                            placeholder="e.g. 0712345678 or +254712345678"
                                        />
                                    </div>
                                    <p className="text-xs text-gray-500 mt-1">Format: 07/01XXXXXXXX or +254XXXXXXXXX</p>
                                </div>

                                <div className="bg-orange-50/70 border border-orange-200 rounded-lg p-4">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div>
                                            <label className="block text-sm font-bold text-gray-800">
                                                Fast Food Home Delivery Fee
                                            </label>
                                            <p className="text-xs text-gray-600 mt-0.5">
                                                Assigned and managed exclusively by platform administrators for your kitchen.
                                            </p>
                                        </div>
                                        <span className="inline-flex items-center px-3 py-1.5 rounded-lg bg-white border border-orange-300 text-sm font-bold text-orange-700">
                                            {adminFastFoodDeliveryFee === null
                                                ? 'Not set by Admin yet'
                                                : adminFastFoodDeliveryFee === 0
                                                    ? 'Free Delivery (KES 0)'
                                                    : `KES ${adminFastFoodDeliveryFee.toLocaleString()}`}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {/* Preview */}
                            {formData.businessAddress && (
                                <div className="mt-6 bg-gray-50 rounded-lg p-4 border border-gray-200">
                                    <h3 className="text-sm font-bold text-gray-700 mb-2">Preview - How delivery agents will see your location:</h3>
                                    <div className="bg-white p-3 rounded border border-gray-300">
                                        <div className="flex items-start gap-2">
                                            <FaMapMarkerAlt className="text-gray-400 mt-1 flex-shrink-0" />
                                            <div className="text-sm">
                                                <p className="font-medium text-gray-900">{formData.businessName}</p>
                                                <p className="text-gray-700 mt-1">{formData.businessAddress}</p>
                                                {(formData.businessCounty || formData.businessTown) && (
                                                    <p className="text-gray-600 text-xs mt-1">
                                                        {[formData.businessTown, formData.businessCounty].filter(Boolean).join(', ')}
                                                    </p>
                                                )}
                                                {formData.businessLandmark && (
                                                    <p className="text-gray-500 text-xs mt-1">📍 {formData.businessLandmark}</p>
                                                )}
                                                {formData.businessPhone && (
                                                    <p className="text-gray-500 text-xs mt-1">📞 {formData.businessPhone}</p>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Selling Preferences Tab */}
                    {activeTab === 'preferences' && (
                        <div className="bg-white rounded-lg shadow-md border border-gray-200 p-6 space-y-6">
                            <div>
                                <h2 className="text-lg font-bold text-gray-900 mb-4">What Do You Sell?</h2>
                                <p className="text-sm text-gray-600 mb-6">
                                    Select what you want to sell and provide the business name for each category
                                </p>
                            </div>

                            <div className="space-y-4">
                                {/* Products */}
                                <div className={`border-2 rounded-lg transition-all ${formData.sellsProducts
                                    ? 'border-blue-500 bg-blue-50'
                                    : 'border-gray-200'
                                    }`}>
                                    <div
                                        onClick={() => setFormData({ ...formData, sellsProducts: !formData.sellsProducts })}
                                        className="p-6 cursor-pointer"
                                    >
                                        <div className="flex items-start gap-4">
                                            <div className={`flex-shrink-0 w-12 h-12 rounded-full flex items-center justify-center ${formData.sellsProducts ? 'bg-blue-500 text-white' : 'bg-gray-100 text-gray-400'
                                                }`}>
                                                {formData.sellsProducts ? <FaCheckCircle size={24} /> : <FaShoppingBag size={24} />}
                                            </div>
                                            <div className="flex-1">
                                                <h3 className="text-lg font-bold text-gray-900 mb-1">Physical Products</h3>
                                                <p className="text-sm text-gray-600">
                                                    Sell physical goods like electronics, clothing, accessories, home items, etc.
                                                </p>
                                                <div className="mt-2">
                                                    <span className="inline-block text-xs font-semibold px-3 py-1 rounded-full bg-blue-100 text-blue-800">
                                                        Enables: Products, Inventory, Orders
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Show Business Name field when checked */}
                                    {formData.sellsProducts && (
                                        <div className="px-6 pb-6 border-t border-blue-200 pt-4 mt-4 bg-white/50">
                                            <label className="block text-sm font-medium text-gray-700 font-bold mb-2 flex items-center gap-2">
                                                <span className="text-xl">🏪</span>
                                                <span>Business / Store Name *</span>
                                            </label>
                                            <input
                                                type="text"
                                                required={formData.sellsProducts}
                                                value={formData.businessNames.store}
                                                onChange={(e) => setFormData({
                                                    ...formData,
                                                    businessNames: {
                                                        ...formData.businessNames,
                                                        store: e.target.value
                                                    }
                                                })}
                                                onClick={(e) => e.stopPropagation()}
                                                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500"
                                                placeholder="e.g., Tech Shop Kenya, Fashion Hub"
                                            />
                                            <p className="text-xs text-gray-500 mt-1">
                                                Your store name that customers will see when browsing products
                                            </p>
                                            <div className="mt-2 flex flex-wrap gap-2">
                                                {['Tech Shop Kenya', 'Fashion Hub', 'Green Mart'].map((example, idx) => (
                                                    <button
                                                        key={idx}
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setFormData({
                                                                ...formData,
                                                                businessNames: {
                                                                    ...formData.businessNames,
                                                                    store: example
                                                                }
                                                            });
                                                        }}
                                                        className="text-xs px-2 py-1 bg-blue-100 hover:bg-blue-200 text-blue-700 rounded-md transition-colors"
                                                    >
                                                        {example}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* Fast Food */}
                                <div className={`border-2 rounded-lg transition-all ${formData.sellsFastFood
                                    ? 'border-orange-500 bg-orange-50'
                                    : 'border-gray-200'
                                    }`}>
                                    <div
                                        onClick={() => setFormData({ ...formData, sellsFastFood: !formData.sellsFastFood })}
                                        className="p-6 cursor-pointer"
                                    >
                                        <div className="flex items-start gap-4">
                                            <div className={`flex-shrink-0 w-12 h-12 rounded-full flex items-center justify-center ${formData.sellsFastFood ? 'bg-orange-500 text-white' : 'bg-gray-100 text-gray-400'
                                                }`}>
                                                {formData.sellsFastFood ? <FaCheckCircle size={24} /> : <FaUtensils size={24} />}
                                            </div>
                                            <div className="flex-1">
                                                <h3 className="text-lg font-bold text-gray-900 mb-1">Fast Food & Meals</h3>
                                                <p className="text-sm text-gray-600">
                                                    Sell prepared food, meals, snacks, beverages and other food items
                                                </p>
                                                <div className="mt-2">
                                                    <span className="inline-block text-xs font-semibold px-3 py-1 rounded-full bg-orange-100 text-orange-800">
                                                        Enables: My Meals, Add Meals, FastFood Orders
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Show Kitchen Name field when checked */}
                                    {formData.sellsFastFood && (
                                        <div className="px-6 pb-6 border-t border-orange-200 pt-4 mt-4 bg-white/50">
                                            <label className="block text-sm font-medium text-gray-700 font-bold mb-2 flex items-center gap-2">
                                                <span className="text-xl">👨‍🍳</span>
                                                <span>Kitchen Name *</span>
                                            </label>
                                            <input
                                                type="text"
                                                required={formData.sellsFastFood}
                                                value={formData.businessNames.kitchen}
                                                onChange={(e) => setFormData({
                                                    ...formData,
                                                    businessNames: {
                                                        ...formData.businessNames,
                                                        kitchen: e.target.value
                                                    }
                                                })}
                                                onClick={(e) => e.stopPropagation()}
                                                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-orange-500"
                                                placeholder="e.g., Mama's Kitchen, Joe's BBQ"
                                            />
                                            <p className="text-xs text-gray-500 mt-1">
                                                Your kitchen name that customers will see when browsing fastfood items
                                            </p>
                                            <div className="mt-2 flex flex-wrap gap-2">
                                                {['Mama\'s Kitchen', 'Urban Grill', 'Spice Corner'].map((example, idx) => (
                                                    <button
                                                        key={idx}
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setFormData({
                                                                ...formData,
                                                                businessNames: {
                                                                    ...formData.businessNames,
                                                                    kitchen: example
                                                                }
                                                            });
                                                        }}
                                                        className="text-xs px-2 py-1 bg-orange-100 hover:bg-orange-200 text-orange-700 rounded-md transition-colors"
                                                    >
                                                        {example}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* Services */}
                                <div className={`border-2 rounded-lg transition-all ${formData.offersServices
                                    ? 'border-green-500 bg-green-50'
                                    : 'border-gray-200'
                                    }`}>
                                    <div
                                        onClick={() => setFormData({ ...formData, offersServices: !formData.offersServices })}
                                        className="p-6 cursor-pointer"
                                    >
                                        <div className="flex items-start gap-4">
                                            <div className={`flex-shrink-0 w-12 h-12 rounded-full flex items-center justify-center ${formData.offersServices ? 'bg-green-500 text-white' : 'bg-gray-100 text-gray-400'
                                                }`}>
                                                {formData.offersServices ? <FaCheckCircle size={24} /> : <FaTools size={24} />}
                                            </div>
                                            <div className="flex-1">
                                                <h3 className="text-lg font-bold text-gray-900 mb-1">Services</h3>
                                                <p className="text-sm text-gray-600">
                                                    Offer services like repairs, consultations, installations, maintenance, etc.
                                                </p>
                                                <div className="mt-2">
                                                    <span className="inline-block text-xs font-semibold px-3 py-1 rounded-full bg-green-100 text-green-800">
                                                        Enables: Services Management, Bookings
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Show Service Provider Name field when checked */}
                                    {formData.offersServices && (
                                        <div className="px-6 pb-6 border-t border-green-200 pt-4 mt-4 bg-white/50">
                                            <label className="block text-sm font-medium text-gray-700 font-bold mb-2 flex items-center gap-2">
                                                <span className="text-xl">🔧</span>
                                                <span>Service Provider Name *</span>
                                            </label>
                                            <input
                                                type="text"
                                                required={formData.offersServices}
                                                value={formData.businessNames.service}
                                                onChange={(e) => setFormData({
                                                    ...formData,
                                                    businessNames: {
                                                        ...formData.businessNames,
                                                        service: e.target.value
                                                    }
                                                })}
                                                onClick={(e) => e.stopPropagation()}
                                                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-green-500"
                                                placeholder="e.g., QuickFix Plumbing, Clean Pro"
                                            />
                                            <p className="text-xs text-gray-500 mt-1">
                                                Your service provider name that customers will see
                                            </p>
                                            <div className="mt-2 flex flex-wrap gap-2">
                                                {['QuickFix Plumbing', 'Clean Pro Services', 'TechRepair Hub'].map((example, idx) => (
                                                    <button
                                                        key={idx}
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setFormData({
                                                                ...formData,
                                                                businessNames: {
                                                                    ...formData.businessNames,
                                                                    service: example
                                                                }
                                                            });
                                                        }}
                                                        className="text-xs px-2 py-1 bg-green-100 hover:bg-green-200 text-green-700 rounded-md transition-colors"
                                                    >
                                                        {example}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Warning if nothing selected */}
                            {!formData.sellsProducts && !formData.sellsFastFood && !formData.offersServices && (
                                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 flex items-start gap-3">
                                    <FaTimesCircle className="text-yellow-600 flex-shrink-0 mt-0.5" />
                                    <div>
                                        <p className="text-sm font-semibold text-yellow-800">No selling option selected</p>
                                        <p className="text-xs text-yellow-700 mt-1">
                                            You must select at least one option to activate your seller account
                                        </p>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Save Button - Always visible at bottom */}
                    <div className="mt-6 flex items-center justify-between bg-white rounded-lg shadow-md border border-gray-200 p-6">
                        <div className="text-sm text-gray-600">
                            Make sure all tabs are complete before saving
                        </div>
                        <button
                            type="submit"
                            disabled={saving}
                            className="px-8 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-bold flex items-center gap-2 shadow-lg disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                        >
                            <FaSave />
                            {saving ? 'Saving...' : 'Save Profile'}
                        </button>
                    </div>
                </form>
            </div>

            <GlobalPhoneVerifierModal
                isOpen={isOpen}
                phonesToVerify={phonesToVerify}
                onComplete={handleVerificationComplete}
            />

            <AlertDialog
                isOpen={alertState.isOpen}
                onClose={closeAlert}
                title={alertState.title}
                message={alertState.message}
                type={alertState.type}
            />

            <style dangerouslySetInnerHTML={{
                __html: `
                .no-scrollbar::-webkit-scrollbar { display: none; }
                .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
            `}} />
        </div>
    );
}
