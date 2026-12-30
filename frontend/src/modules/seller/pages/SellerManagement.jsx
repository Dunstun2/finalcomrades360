import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { adminApi } from '@/shared/services/api';
import { toast } from 'react-toastify';
import RoleEarningVerification from '@/modules/auth/pages/RoleEarningVerification';
import { formatKenyanPhoneInput, validateKenyanPhone, PHONE_VALIDATION_ERROR } from '@/utils/validation';
import UserActionDialog from '@/shared/components/UserActionDialog';
import SendMessageModal from '@/shared/components/SendMessageModal';
import SellerInventoryModal from '@/shared/components/SellerInventoryModal';

export default function SellerManagement() {
    const { tab } = useParams();
    const [sellers, setSellers] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [activeTab, setActiveTab] = useState(tab || 'all-sellers');
    const [profileSeller, setProfileSeller] = useState(null);
    const [showActionDialog, setShowActionDialog] = useState(false);
    const [actionDialogSeller, setActionDialogSeller] = useState(null);
    const [showMessageModal, setShowMessageModal] = useState(false);
    const [messageRecipient, setMessageRecipient] = useState(null);
    const [showInventoryModal, setShowInventoryModal] = useState(false);
    const [inventorySeller, setInventorySeller] = useState(null);

    useEffect(() => {
        if (tab) setActiveTab(tab);
    }, [tab]);

    const resetAlerts = () => { setError(''); setSuccess(''); };

    const loadSellers = async () => {
        try {
            setLoading(true);
            const r = await adminApi.getAllUsers({ role: 'seller', limit: 1000 });
            setSellers(r.data.users || []);
        } catch (e) {
            setError('Failed to load sellers');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { loadSellers(); }, []);

    const suspendSeller = async (userId) => {
        const password = window.prompt('Enter admin password to suspend this seller:');
        if (!password) return;
        resetAlerts();
        try {
            await adminApi.suspendSeller(userId, { adminPassword: password });
            setSuccess('Seller suspended from dashboard access');
            loadSellers();
        } catch (e) {
            setError(e.response?.data?.message || 'Failed to suspend seller');
        }
    };

    const reactivateSeller = async (userId) => {
        resetAlerts();
        try {
            await adminApi.reactivateSeller(userId);
            setSuccess('Seller reactivated');
            loadSellers();
        } catch (e) {
            setError(e.response?.data?.message || 'Failed to reactivate seller');
        }
    };

    const handleImpersonate = async (userId) => {
        if (!window.confirm('Impersonate this seller? You will be logged out of your admin account.')) return;
        try {
            const res = await adminApi.adminImpersonateUser(userId);
            const currentToken = localStorage.getItem('token');
            const currentUser = localStorage.getItem('user');
            if (currentToken) localStorage.setItem('admin_token_backup', currentToken);
            if (currentUser) localStorage.setItem('admin_user_backup', currentUser);
            localStorage.setItem('token', res.data.token);
            toast.success('Impersonation started. Redirecting...');
            setTimeout(() => { window.location.href = '/'; }, 1500);
        } catch (e) {
            toast.error(e.response?.data?.message || 'Impersonation failed');
        }
    };

    const handleOpenMessage = (seller) => {
        setMessageRecipient(seller);
        setShowMessageModal(true);
    };

    const handleViewInventory = (seller) => {
        setInventorySeller(seller);
        setShowInventoryModal(true);
    };

    const tabs = [
        { id: 'all-sellers', name: 'All Sellers', icon: '🏪' },
        { id: 'earning-verification', name: 'Earning Verification', icon: '✅' },
    ];

    const renderTabContent = () => {
        if (loading) return <div className="p-10 text-center">Loading...</div>;

        switch (activeTab) {
            case 'all-sellers':
                return (
                    <div className="space-y-6">
                        <div className="flex items-center justify-between">
                            <h1 className="text-2xl font-bold text-gray-800">Seller Management</h1>
                            <button className="btn" onClick={loadSellers}>Refresh</button>
                        </div>

                        {error && <div className="p-3 rounded bg-red-100 text-red-700">{error}</div>}
                        {success && <div className="p-3 rounded bg-green-100 text-green-700">{success}</div>}

                        {sellers.length === 0 ? (
                            <div className="card p-6 text-center text-gray-600">No sellers found.</div>
                        ) : (
                            <div className="card">
                                <div className="overflow-x-auto">
                                    <table className="min-w-full text-sm">
                                        <thead>
                                            <tr className="bg-gray-50 text-gray-500 text-xs font-bold uppercase tracking-wider">
                                                <th className="p-3 text-left">Seller</th>
                                                <th className="p-3 text-left">Email</th>
                                                <th className="p-3 text-left">Phone</th>
                                                <th className="p-3 text-left">Sells</th>
                                                <th className="p-3 text-left">Status</th>
                                                <th className="p-3 text-left">Sales (KES)</th>
                                                <th className="p-3 text-left">Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {sellers.map(seller => (
                                                <tr key={seller.id} className="border-b hover:bg-gray-50 transition-colors">
                                                    <td className="p-3">
                                                        <div className="font-bold text-gray-800">{seller.name}</div>
                                                        <div className="text-xs text-gray-500 italic">
                                                            {[
                                                                seller.businessNames?.kitchen,
                                                                seller.businessNames?.store,
                                                                seller.businessNames?.service,
                                                                seller.businessName
                                                            ].find(n => n) || 'No business name'}
                                                        </div>
                                                    </td>
                                                    <td className="p-3 text-gray-600">{seller.email}</td>
                                                    <td className="p-3 text-gray-600 font-medium">{seller.phone}</td>
                                                    <td className="p-3">
                                                        <div className="flex flex-wrap gap-1">
                                                            {seller.sellsFastFood && <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-orange-100 text-orange-700">🍔 Food</span>}
                                                            {seller.sellsProducts && <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-700">📦 Products</span>}
                                                            {seller.offersServices && <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-green-100 text-green-700">🛠️ Services</span>}
                                                            {!seller.sellsFastFood && !seller.sellsProducts && !seller.offersServices && (
                                                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-gray-100 text-gray-500">Not set</span>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="p-3">
                                                        <span className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase ${!seller.isSellerSuspended && !seller.isDeactivated
                                                            ? 'bg-green-100 text-green-700 border border-green-200'
                                                            : 'bg-red-100 text-red-700 border border-red-200'
                                                            }`}>
                                                            {seller.isSellerSuspended ? 'Suspended' : seller.isDeactivated ? 'Deactivated' : 'Active'}
                                                        </span>
                                                    </td>
                                                    <td className="p-3 font-bold text-green-600">
                                                        KES {(seller.wallet?.successBalance || 0).toLocaleString()}
                                                    </td>
                                                    <td className="p-3">
                                                        <button
                                                            onClick={() => {
                                                                setActionDialogSeller(seller);
                                                                setShowActionDialog(true);
                                                            }}
                                                            className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white font-semibold rounded-lg transition-colors shadow-sm hover:shadow-md"
                                                        >
                                                            Actions
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}
                    </div>
                );
            case 'earning-verification':
                return (
                    <div className="animate-fadeIn">
                        <RoleEarningVerification role="seller" hideHeader />
                    </div>
                );
            default:
                return (
                    <div className="p-6 text-center text-gray-600">
                        <h2 className="text-xl font-semibold mb-4">{activeTab.charAt(0).toUpperCase() + activeTab.slice(1)} Dashboard</h2>
                        <p>This section is coming soon.</p>
                    </div>
                );
        }
    };

    return (
        <div className="space-y-6">
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
                <h1 className="text-2xl font-bold text-gray-800 mb-4">Seller Management</h1>
                <div className="flex flex-wrap gap-2">
                    {tabs.map((t) => (
                        <button
                            key={t.id}
                            onClick={() => setActiveTab(t.id)}
                            className={`px-4 py-2 rounded-lg font-medium transition-all ${activeTab === t.id ? 'bg-orange-500 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                        >
                            <span className="mr-2">{t.icon}</span>{t.name}
                        </button>
                    ))}
                </div>
            </div>

            {renderTabContent()}

            {profileSeller && (
                <SellerProfileModal
                    seller={profileSeller}
                    onClose={() => setProfileSeller(null)}
                    onUpdated={(updated) => {
                        setProfileSeller(prev => prev ? { ...prev, ...updated } : prev);
                        loadSellers();
                    }}
                />
            )}

            {/* Seller Action Dialog */}
            <UserActionDialog
                isOpen={showActionDialog}
                onClose={() => {
                    setShowActionDialog(false);
                    setActionDialogSeller(null);
                }}
                user={actionDialogSeller}
                roleType="seller"
                actions={{
                    // Primary Actions
                    onView: actionDialogSeller ? () => {
                        setShowActionDialog(false);
                        setProfileSeller(actionDialogSeller);
                    } : null,
                    onEdit: actionDialogSeller ? () => {
                        setShowActionDialog(false);
                        setProfileSeller(actionDialogSeller);
                    } : null,
                    onImpersonate: actionDialogSeller ? () => {
                        setShowActionDialog(false);
                        handleImpersonate(actionDialogSeller.id);
                    } : null,

                    // Communication - Unified messaging
                    onMessage: actionDialogSeller ? () => {
                        setShowActionDialog(false);
                        handleOpenMessage(actionDialogSeller);
                    } : null,

                    // View Inventory & Earnings
                    onViewHistory: actionDialogSeller ? () => {
                        setShowActionDialog(false);
                        handleViewInventory(actionDialogSeller);
                    } : null,

                    // Account Management
                    onSuspend: actionDialogSeller && !actionDialogSeller.isSellerSuspended ? () => {
                        setShowActionDialog(false);
                        suspendSeller(actionDialogSeller.id);
                    } : null,
                    onReactivate: actionDialogSeller && actionDialogSeller.isSellerSuspended ? () => {
                        setShowActionDialog(false);
                        reactivateSeller(actionDialogSeller.id);
                    } : null,
                }}
            />

            {/* Send Message Modal */}
            <SendMessageModal
                isOpen={showMessageModal}
                onClose={() => {
                    setShowMessageModal(false);
                    setMessageRecipient(null);
                }}
                recipient={messageRecipient}
                recipientType="seller"
            />

            {/* Seller Inventory & Earnings Modal */}
            <SellerInventoryModal
                isOpen={showInventoryModal}
                onClose={() => {
                    setShowInventoryModal(false);
                    setInventorySeller(null);
                }}
                onBack={() => {
                    const current = inventorySeller;
                    setShowInventoryModal(false);
                    setInventorySeller(null);
                    if (current) {
                        setActionDialogSeller(current);
                        setShowActionDialog(true);
                    }
                }}
                seller={inventorySeller}
            />
        </div>
    );
}

// ─── Seller Profile Modal ────────────────────────────────────────────────────

const DEFAULT_FASTFOOD_SCHEDULE = [
    { day: 'Monday', available: true, from: '08:00', to: '22:00' },
    { day: 'Tuesday', available: true, from: '08:00', to: '22:00' },
    { day: 'Wednesday', available: true, from: '08:00', to: '22:00' },
    { day: 'Thursday', available: true, from: '08:00', to: '22:00' },
    { day: 'Friday', available: true, from: '08:00', to: '22:00' },
    { day: 'Saturday', available: true, from: '08:00', to: '22:00' },
    { day: 'Sunday', available: true, from: '08:00', to: '22:00' },
    { day: 'All Days', available: true, from: '08:00', to: '22:00' },
];

const SCHEDULE_DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function SellerProfileModal({ seller, onClose, onUpdated }) {
    const [activeTab, setActiveTab] = useState('info');
    const [saving, setSaving] = useState(false);

    // Business location fields
    const [locationForm, setLocationForm] = useState({
        businessAddress: seller.businessAddress || '',
        businessCounty: seller.businessCounty || '',
        businessTown: seller.businessTown || '',
        businessLandmark: seller.businessLandmark || '',
        businessPhone: seller.businessPhone || '',
        businessLat: seller.businessLat != null ? String(seller.businessLat) : '',
        businessLng: seller.businessLng != null ? String(seller.businessLng) : '',
    });

    // Business names
    const [namesForm, setNamesForm] = useState({
        kitchen: seller.businessNames?.kitchen || '',
        store: seller.businessNames?.store || '',
        service: seller.businessNames?.service || '',
    });

    // Selling preferences
    const [prefsForm, setPrefsForm] = useState({
        sellsFastFood: seller.sellsFastFood || false,
        sellsProducts: seller.sellsProducts || false,
        offersServices: seller.offersServices || false,
    });

    // Delivery fees & FastFood store settings — managed per seller for Fast Food
    const [feeForm, setFeeForm] = useState({
        madeToOrder: seller.prepareOnOrderDeliveryFee != null ? String(seller.prepareOnOrderDeliveryFee) : '',
        readyToOrder: seller.readyToOrderDeliveryFee != null ? String(seller.readyToOrderDeliveryFee) : '',
        deliveryTimeEstimateMinutes: seller.deliveryTimeEstimateMinutes != null ? String(seller.deliveryTimeEstimateMinutes) : '30',
        pickupAvailable: Boolean(seller.pickupAvailable),
        pickupLocation: seller.pickupLocation || '',
        deliveryCoverageZonesText: Array.isArray(seller.deliveryCoverageZones)
            ? seller.deliveryCoverageZones.join('\n')
            : (typeof seller.deliveryCoverageZones === 'string' ? seller.deliveryCoverageZones : ''),
        availabilityMode: seller.availabilityMode || 'AUTO',
        availabilityDays: Array.isArray(seller.availabilityDays) && seller.availabilityDays.length > 0
            ? seller.availabilityDays
            : DEFAULT_FASTFOOD_SCHEDULE.map(d => ({ ...d })),
    });
    const [savingFee, setSavingFee] = useState(false);

    const handleSaveLocation = async () => {
        if (locationForm.businessPhone && !validateKenyanPhone(locationForm.businessPhone)) {
            toast.error(`Business Phone: ${PHONE_VALIDATION_ERROR}`);
            return;
        }
        try {
            setSaving(true);
            const payload = {
                businessAddress: locationForm.businessAddress || null,
                businessCounty: locationForm.businessCounty || null,
                businessTown: locationForm.businessTown || null,
                businessLandmark: locationForm.businessLandmark || null,
                businessPhone: locationForm.businessPhone || null,
                businessLat: locationForm.businessLat !== '' ? parseFloat(locationForm.businessLat) : null,
                businessLng: locationForm.businessLng !== '' ? parseFloat(locationForm.businessLng) : null,
            };
            await adminApi.updateUser(seller.id, payload);
            toast.success('Business location updated.');
            onUpdated(payload);
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to update location.');
        } finally {
            setSaving(false);
        }
    };

    const handleSaveNames = async () => {
        try {
            setSaving(true);
            const payload = {
                businessNames: {
                    kitchen: namesForm.kitchen || null,
                    store: namesForm.store || null,
                    service: namesForm.service || null,
                },
            };
            await adminApi.updateUser(seller.id, payload);
            toast.success('Business names updated.');
            onUpdated(payload);
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to update business names.');
        } finally {
            setSaving(false);
        }
    };

    const handleSavePrefs = async () => {
        try {
            setSaving(true);
            const wasFastFoodEnabled = Boolean(seller.sellsFastFood);
            const payload = {
                sellsFastFood: prefsForm.sellsFastFood,
                sellsProducts: prefsForm.sellsProducts,
                offersServices: prefsForm.offersServices,
            };
            await adminApi.updateUser(seller.id, payload);
            toast.success('Selling preferences updated.');
            onUpdated(payload);
            if (!wasFastFoodEnabled && payload.sellsFastFood) {
                setActiveTab('fee');
            }
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to update preferences.');
        } finally {
            setSaving(false);
        }
    };

    const handleToggleFastFood = async (enabled) => {
        setPrefsForm(p => ({ ...p, sellsFastFood: enabled }));
        if (!enabled) {
            if (activeTab === 'fee') setActiveTab('prefs');
            return;
        }
        try {
            setSaving(true);
            const payload = {
                sellsFastFood: true,
                sellsProducts: prefsForm.sellsProducts,
                offersServices: prefsForm.offersServices,
            };
            await adminApi.updateUser(seller.id, payload);
            onUpdated(payload);
            setActiveTab('fee');
            toast.success('Fast Food enabled — configure Fast Food settings below.');
        } catch (err) {
            setPrefsForm(p => ({ ...p, sellsFastFood: false }));
            toast.error(err.response?.data?.message || 'Failed to enable Fast Food.');
        } finally {
            setSaving(false);
        }
    };

    const handleSaveFee = async () => {
        const parseFee = (val) => {
            const t = String(val).trim();
            if (t === '') return null;
            const n = Number(t);
            if (Number.isNaN(n) || n < 0) return 'invalid';
            return n;
        };
        const mto = parseFee(feeForm.madeToOrder);
        const rto = parseFee(feeForm.readyToOrder);
        if (mto === 'invalid') { toast.error('Made to Order fee must be a valid non-negative number or blank.'); return; }
        if (rto === 'invalid') { toast.error('Ready to Order fee must be a valid non-negative number or blank.'); return; }

        const deliveryMinutes = parseInt(feeForm.deliveryTimeEstimateMinutes, 10);
        if (Number.isNaN(deliveryMinutes) || deliveryMinutes < 1) {
            toast.error('Delivery time estimate must be at least 1 minute.');
            return;
        }

        if (feeForm.availabilityMode === 'AUTO') {
            const hasOpenDay = (feeForm.availabilityDays || []).some(d => d.day !== 'All Days' && d.available);
            if (!hasOpenDay) {
                toast.error('Enable at least one operating day in the schedule (or switch to Force Open / Force Closed).');
                return;
            }
        }

        const coverageZones = String(feeForm.deliveryCoverageZonesText || '')
            .split(/[,\n]/)
            .map(z => z.trim())
            .filter(Boolean);

        const payload = {
            prepareOnOrderDeliveryFee: mto,
            readyToOrderDeliveryFee: rto,
            deliveryTimeEstimateMinutes: deliveryMinutes,
            pickupAvailable: Boolean(feeForm.pickupAvailable),
            pickupLocation: feeForm.pickupAvailable ? (feeForm.pickupLocation || '').trim() || null : null,
            deliveryCoverageZones: coverageZones,
            availabilityMode: feeForm.availabilityMode || 'AUTO',
            availabilityDays: feeForm.availabilityDays || DEFAULT_FASTFOOD_SCHEDULE,
        };

        try {
            setSavingFee(true);
            const res = await adminApi.updateVendorFastFoodFees(seller.id, payload);
            const affected = res.data?.affectedCount ?? 0;
            toast.success(`Fast Food settings saved & synced to ${affected} item(s).`);
            onUpdated(payload);
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to update Fast Food settings.');
        } finally {
            setSavingFee(false);
        }
    };

    const modalTabs = [
        { id: 'info', label: 'Overview' },
        { id: 'location', label: 'Business Location' },
        { id: 'names', label: 'Business Names' },
        { id: 'prefs', label: 'What They Sell' },
        ...(prefsForm.sellsFastFood ? [{ id: 'fee', label: 'Fast Food Settings' }] : []),
    ];

    useEffect(() => {
        if (activeTab === 'fee' && !prefsForm.sellsFastFood) {
            setActiveTab('prefs');
        }
    }, [activeTab, prefsForm.sellsFastFood]);

    // Derive a display name from businessNames
    const displayBizName = [
        seller.businessNames?.kitchen,
        seller.businessNames?.store,
        seller.businessNames?.service,
        seller.businessName,
    ].find(n => n) || 'Independent Seller';

    return (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">

                {/* Header */}
                <div className="sticky top-0 bg-white/95 backdrop-blur-md z-10 flex items-center justify-between p-6 border-b border-gray-100">
                    <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-full bg-orange-100 flex items-center justify-center text-orange-600 font-black text-xl uppercase">
                            {seller.name.charAt(0)}
                        </div>
                        <div>
                            <h2 className="text-xl font-bold text-gray-900">{seller.name}</h2>
                            <p className="text-sm text-gray-500">ID: {seller.id} · {displayBizName}</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg transition-colors text-gray-500 text-xl font-bold">✕</button>
                </div>

                {/* Tabs */}
                <div className="flex gap-1 px-6 pt-4 border-b border-gray-100 overflow-x-auto no-scrollbar">
                    {modalTabs.map(t => (
                        <button
                            key={t.id}
                            onClick={() => setActiveTab(t.id)}
                            className={`px-3 py-2 text-xs font-bold uppercase tracking-tight rounded-t-lg whitespace-nowrap transition-all ${activeTab === t.id
                                ? 'bg-orange-500 text-white'
                                : 'text-gray-500 hover:bg-gray-100'
                                }`}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>

                <div className="p-6 space-y-6">

                    {/* ── OVERVIEW ── */}
                    {activeTab === 'info' && (
                        <div className="space-y-5">
                            {/* Wallet balances */}
                            <div className="grid grid-cols-2 gap-4">
                                <div className="bg-orange-50 p-4 rounded-xl border border-orange-100">
                                    <div className="text-xs font-bold text-orange-400 uppercase mb-1">Sales Balance</div>
                                    <div className="text-2xl font-black text-orange-600">KES {(seller.wallet?.successBalance || 0).toLocaleString()}</div>
                                </div>
                                <div className="bg-blue-50 p-4 rounded-xl border border-blue-100">
                                    <div className="text-xs font-bold text-blue-400 uppercase mb-1">Pending Balance</div>
                                    <div className="text-2xl font-black text-blue-600">KES {(seller.wallet?.pendingBalance || 0).toLocaleString()}</div>
                                </div>
                            </div>

                            {/* Contact */}
                            <Section title="Contact">
                                <Grid>
                                    <InfoRow label="Email" value={seller.email} />
                                    <InfoRow label="Personal Phone" value={seller.phone} />
                                    <InfoRow label="Business Phone" value={seller.businessPhone} />
                                    <InfoRow label="ID Status" value={seller.nationalIdStatus} highlight />
                                </Grid>
                            </Section>

                            {/* Selling categories */}
                            <Section title="Selling Categories">
                                <div className="flex flex-wrap gap-2">
                                    <Badge active={seller.sellsFastFood} color="orange" label="🍔 Fast Food & Meals" subLabel={seller.businessNames?.kitchen} />
                                    <Badge active={seller.sellsProducts} color="blue" label="📦 Physical Products" subLabel={seller.businessNames?.store} />
                                    <Badge active={seller.offersServices} color="green" label="🛠️ Services" subLabel={seller.businessNames?.service} />
                                </div>
                                {!seller.sellsFastFood && !seller.sellsProducts && !seller.offersServices && (
                                    <p className="text-sm text-yellow-700 bg-yellow-50 border border-yellow-200 rounded-lg px-3 py-2 mt-2">
                                        ⚠️ No selling preferences set — seller profile is incomplete.
                                    </p>
                                )}
                            </Section>

                            {/* Business location summary */}
                            <Section title="Business Location">
                                <Grid>
                                    <InfoRow label="Address" value={seller.businessAddress} />
                                    <InfoRow label="County / Town" value={[seller.businessCounty, seller.businessTown].filter(Boolean).join(', ')} />
                                    <InfoRow label="Landmark" value={seller.businessLandmark} />
                                    <InfoRow
                                        label="GPS Coordinates"
                                        value={seller.businessLat && seller.businessLng
                                            ? `${Number(seller.businessLat).toFixed(6)}, ${Number(seller.businessLng).toFixed(6)}`
                                            : null}
                                    />
                                </Grid>
                            </Section>

                            {/* Fast food store settings summary — only shown for Fast Food sellers */}
                            {seller.sellsFastFood && (
                                <Section title="Fast Food Settings">
                                    <Grid>
                                        <InfoRow
                                            label="Made to Order Fee"
                                            value={
                                                seller.prepareOnOrderDeliveryFee != null
                                                    ? Number(seller.prepareOnOrderDeliveryFee) === 0 ? 'Free' : `KES ${Number(seller.prepareOnOrderDeliveryFee).toLocaleString()}`
                                                    : 'Not set (platform default)'
                                            }
                                        />
                                        <InfoRow
                                            label="Ready to Order Fee"
                                            value={
                                                seller.readyToOrderDeliveryFee != null
                                                    ? Number(seller.readyToOrderDeliveryFee) === 0 ? 'Free' : `KES ${Number(seller.readyToOrderDeliveryFee).toLocaleString()}`
                                                    : 'Not set (platform default)'
                                            }
                                        />
                                        <InfoRow
                                            label="Est. Delivery Time"
                                            value={`${seller.deliveryTimeEstimateMinutes ?? 30} mins`}
                                        />
                                        <InfoRow
                                            label="Self-Pickup"
                                            value={seller.pickupAvailable ? (seller.pickupLocation ? `Yes (${seller.pickupLocation})` : 'Available') : 'Delivery Only'}
                                        />
                                        <InfoRow
                                            label="Coverage Zones"
                                            value={Array.isArray(seller.deliveryCoverageZones) && seller.deliveryCoverageZones.length > 0 ? seller.deliveryCoverageZones.join(', ') : 'All Zones'}
                                        />
                                        <InfoRow
                                            label="Kitchen Schedule"
                                            value={seller.availabilityMode === 'OPEN' ? 'Force Open' : seller.availabilityMode === 'CLOSED' ? 'Force Closed' : 'Scheduled Hours'}
                                        />
                                    </Grid>
                                </Section>
                            )}
                        </div>
                    )}

                    {/* ── BUSINESS LOCATION ── */}
                    {activeTab === 'location' && (
                        <div className="space-y-4">
                            <p className="text-sm text-gray-600">Edit the seller's store/pickup location. All fields are used by delivery agents.</p>

                            <div>
                                <Label>Physical Address</Label>
                                <textarea
                                    rows={3}
                                    value={locationForm.businessAddress}
                                    onChange={e => setLocationForm(p => ({ ...p, businessAddress: e.target.value }))}
                                    className="input-field"
                                    placeholder="Building, street, area…"
                                />
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <Label>County / Region</Label>
                                    <input type="text" value={locationForm.businessCounty} onChange={e => setLocationForm(p => ({ ...p, businessCounty: e.target.value }))} className="input-field" placeholder="e.g. Nairobi" />
                                </div>
                                <div>
                                    <Label>Town / Area</Label>
                                    <input type="text" value={locationForm.businessTown} onChange={e => setLocationForm(p => ({ ...p, businessTown: e.target.value }))} className="input-field" placeholder="e.g. Westlands" />
                                </div>
                            </div>

                            <div>
                                <Label>Landmark</Label>
                                <input type="text" value={locationForm.businessLandmark} onChange={e => setLocationForm(p => ({ ...p, businessLandmark: e.target.value }))} className="input-field" placeholder="e.g. Opposite Sarit Centre" />
                            </div>

                            <div>
                                <Label>Business Phone</Label>
                                <input
                                    type="tel"
                                    value={locationForm.businessPhone}
                                    onChange={e => setLocationForm(p => ({ ...p, businessPhone: e.target.value }))}
                                    onInput={e => e.target.value = formatKenyanPhoneInput(e.target.value)}
                                    maxLength={13}
                                    className="input-field"
                                    placeholder="07XXXXXXXX or +254XXXXXXXXX"
                                />
                            </div>

                            <div>
                                <Label>GPS Coordinates</Label>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <span className="text-xs text-gray-400 font-bold uppercase ml-1">Latitude</span>
                                        <input type="number" step="any" value={locationForm.businessLat} onChange={e => setLocationForm(p => ({ ...p, businessLat: e.target.value }))} className="input-field font-mono" placeholder="-1.286389" />
                                    </div>
                                    <div>
                                        <span className="text-xs text-gray-400 font-bold uppercase ml-1">Longitude</span>
                                        <input type="number" step="any" value={locationForm.businessLng} onChange={e => setLocationForm(p => ({ ...p, businessLng: e.target.value }))} className="input-field font-mono" placeholder="36.817223" />
                                    </div>
                                </div>
                                <p className="text-xs text-gray-500 mt-1">Find coordinates by right-clicking a location on Google Maps.</p>
                            </div>

                            <SaveButton onClick={handleSaveLocation} saving={saving} />
                        </div>
                    )}

                    {/* ── BUSINESS NAMES ── */}
                    {activeTab === 'names' && (
                        <div className="space-y-4">
                            <p className="text-sm text-gray-600">Each selling category has its own display name shown to customers.</p>

                            <div className="border-2 border-orange-200 rounded-xl p-4 space-y-2">
                                <div className="flex items-center gap-2 mb-1">
                                    <span className="text-lg">👨‍🍳</span>
                                    <Label noMargin>Kitchen Name <span className="text-xs text-gray-400 font-normal">(Fast Food)</span></Label>
                                    {!prefsForm.sellsFastFood && <span className="text-[10px] bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded font-bold uppercase">Not enabled</span>}
                                </div>
                                <input
                                    type="text"
                                    value={namesForm.kitchen}
                                    onChange={e => setNamesForm(p => ({ ...p, kitchen: e.target.value }))}
                                    className="input-field"
                                    placeholder="e.g. Mama's Kitchen"
                                />
                            </div>

                            <div className="border-2 border-blue-200 rounded-xl p-4 space-y-2">
                                <div className="flex items-center gap-2 mb-1">
                                    <span className="text-lg">🏪</span>
                                    <Label noMargin>Store / Business Name <span className="text-xs text-gray-400 font-normal">(Products)</span></Label>
                                    {!prefsForm.sellsProducts && <span className="text-[10px] bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded font-bold uppercase">Not enabled</span>}
                                </div>
                                <input
                                    type="text"
                                    value={namesForm.store}
                                    onChange={e => setNamesForm(p => ({ ...p, store: e.target.value }))}
                                    className="input-field"
                                    placeholder="e.g. Tech Shop Kenya"
                                />
                            </div>

                            <div className="border-2 border-green-200 rounded-xl p-4 space-y-2">
                                <div className="flex items-center gap-2 mb-1">
                                    <span className="text-lg">🔧</span>
                                    <Label noMargin>Service Provider Name <span className="text-xs text-gray-400 font-normal">(Services)</span></Label>
                                    {!prefsForm.offersServices && <span className="text-[10px] bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded font-bold uppercase">Not enabled</span>}
                                </div>
                                <input
                                    type="text"
                                    value={namesForm.service}
                                    onChange={e => setNamesForm(p => ({ ...p, service: e.target.value }))}
                                    className="input-field"
                                    placeholder="e.g. QuickFix Plumbing"
                                />
                            </div>

                            <SaveButton onClick={handleSaveNames} saving={saving} />
                        </div>
                    )}

                    {/* ── WHAT THEY SELL ── */}
                    {activeTab === 'prefs' && (
                        <div className="space-y-4">
                            <p className="text-sm text-gray-600">Controls which sections appear in the seller's dashboard sidebar.</p>

                            <PreferenceToggle
                                checked={prefsForm.sellsFastFood}
                                onChange={handleToggleFastFood}
                                color="orange"
                                icon="🍔"
                                title="Fast Food & Meals"
                                description="Enables My Meals, Add Meals, FastFood Orders, and FastFood Settings."
                                businessName={namesForm.kitchen}
                                businessNameLabel="Kitchen Name"
                            />

                            <PreferenceToggle
                                checked={prefsForm.sellsProducts}
                                onChange={v => setPrefsForm(p => ({ ...p, sellsProducts: v }))}
                                color="blue"
                                icon="📦"
                                title="Physical Products"
                                description="Enables Products, Inventory, and Hero Promotions."
                                businessName={namesForm.store}
                                businessNameLabel="Store Name"
                            />

                            <PreferenceToggle
                                checked={prefsForm.offersServices}
                                onChange={v => setPrefsForm(p => ({ ...p, offersServices: v }))}
                                color="green"
                                icon="🛠️"
                                title="Services"
                                description="Enables My Services and Bookings."
                                businessName={namesForm.service}
                                businessNameLabel="Service Provider Name"
                            />

                            {!prefsForm.sellsFastFood && !prefsForm.sellsProducts && !prefsForm.offersServices && (
                                <p className="text-sm text-yellow-700 bg-yellow-50 border border-yellow-200 rounded-lg px-3 py-2">
                                    ⚠️ At least one option must be enabled for the seller profile to be complete.
                                </p>
                            )}

                            <SaveButton onClick={handleSavePrefs} saving={saving} />
                        </div>
                    )}

                    {/* ── DELIVERY FEE ── */}
                    {activeTab === 'fee' && (
                        <div className="space-y-5">

                            {/* Fast Food — only if enabled */}
                            {prefsForm.sellsFastFood ? (
                                <div className="space-y-5">
                                    {/* 1. Delivery Fees */}
                                    <div>
                                        <h3 className="text-sm font-black text-gray-700 uppercase tracking-wide mb-1">🍔 Fast Food Delivery Fees</h3>
                                        <p className="text-xs text-gray-500">
                                            Set per-mode delivery fees for this kitchen. Leave blank to use the platform default.
                                        </p>
                                    </div>

                                    <div className="bg-orange-50 border border-orange-200 rounded-xl p-4 space-y-4">
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <div>
                                                <label className="block text-sm font-bold text-gray-800 mb-1">
                                                    Made to Order <span className="text-xs font-normal text-gray-500">— cooked fresh</span>
                                                </label>
                                                <div className="flex items-center gap-2">
                                                    <span className="text-xs text-gray-500 font-semibold w-10">KES</span>
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        step="1"
                                                        value={feeForm.madeToOrder}
                                                        onChange={e => setFeeForm(p => ({ ...p, madeToOrder: e.target.value }))}
                                                        placeholder="blank = default, 0 = free"
                                                        className="flex-1 px-3 py-2 border border-orange-300 rounded-lg bg-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500"
                                                    />
                                                </div>
                                            </div>

                                            <div>
                                                <label className="block text-sm font-bold text-gray-800 mb-1">
                                                    Ready to Order <span className="text-xs font-normal text-gray-500">— instant dispatch</span>
                                                </label>
                                                <div className="flex items-center gap-2">
                                                    <span className="text-xs text-gray-500 font-semibold w-10">KES</span>
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        step="1"
                                                        value={feeForm.readyToOrder}
                                                        onChange={e => setFeeForm(p => ({ ...p, readyToOrder: e.target.value }))}
                                                        placeholder="blank = default, 0 = free"
                                                        className="flex-1 px-3 py-2 border border-orange-300 rounded-lg bg-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* 2. Delivery & Fulfillment Config */}
                                    <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-4 space-y-4">
                                        <div>
                                            <h3 className="text-sm font-black text-blue-900 uppercase tracking-wide">🚚 Delivery & Fulfillment Configuration</h3>
                                            <p className="text-xs text-blue-700 mt-0.5">Applies automatically to all Fast Food items under this seller.</p>
                                        </div>

                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <div>
                                                <label className="block text-xs font-bold text-gray-800 uppercase mb-1">
                                                    Delivery Time Estimate (mins) *
                                                </label>
                                                <input
                                                    type="number"
                                                    min="1"
                                                    value={feeForm.deliveryTimeEstimateMinutes}
                                                    onChange={e => setFeeForm(p => ({ ...p, deliveryTimeEstimateMinutes: e.target.value }))}
                                                    placeholder="30"
                                                    className="w-full px-3 py-2 border border-blue-300 rounded-lg bg-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                                                />
                                                <p className="text-[11px] text-gray-500 mt-1">Time to deliver after preparation</p>
                                            </div>

                                            <div className="space-y-2">
                                                <label className="flex items-center gap-2 text-sm font-bold text-gray-800 cursor-pointer pt-1">
                                                    <input
                                                        type="checkbox"
                                                        checked={feeForm.pickupAvailable}
                                                        onChange={e => setFeeForm(p => ({ ...p, pickupAvailable: e.target.checked }))}
                                                        className="h-4 w-4 text-orange-600 rounded border-gray-300"
                                                    />
                                                    Pickup Option Available
                                                </label>
                                                {feeForm.pickupAvailable && (
                                                    <input
                                                        type="text"
                                                        value={feeForm.pickupLocation}
                                                        onChange={e => setFeeForm(p => ({ ...p, pickupLocation: e.target.value }))}
                                                        placeholder="Pickup point (e.g. Main Kitchen Counter)"
                                                        className="w-full px-3 py-2 border border-blue-300 rounded-lg bg-white text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                                                    />
                                                )}
                                            </div>
                                        </div>

                                        <div>
                                            <label className="block text-xs font-bold text-gray-800 uppercase mb-1">
                                                Delivery Boundary / Coverage Zones
                                            </label>
                                            <textarea
                                                rows={3}
                                                value={feeForm.deliveryCoverageZonesText}
                                                onChange={e => setFeeForm(p => ({ ...p, deliveryCoverageZonesText: e.target.value }))}
                                                placeholder="Enter zones separated by commas or new lines (e.g. KU, KM, Campus Gate)"
                                                className="w-full px-3 py-2 border border-blue-300 rounded-lg bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                            />
                                            <p className="text-[11px] text-gray-500 mt-1">Separated by commas or new lines. Leave blank for no zone restriction.</p>
                                        </div>
                                    </div>

                                    {/* 3. Operational Schedule */}
                                    <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 space-y-4">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div>
                                                <h3 className="text-sm font-black text-amber-950 uppercase tracking-wide">🍴 Operational Schedule</h3>
                                                <p className="text-xs text-amber-800">Shop's daily operating hours & live availability override</p>
                                            </div>

                                            <div className="flex bg-white p-1 rounded-lg border border-amber-200">
                                                {[
                                                    { value: 'AUTO', label: 'Schedule', color: 'bg-blue-50 text-blue-700 border-blue-200' },
                                                    { value: 'OPEN', label: 'Force Open', color: 'bg-green-50 text-green-700 border-green-200' },
                                                    { value: 'CLOSED', label: 'Force Closed', color: 'bg-red-50 text-red-700 border-red-200' },
                                                ].map(opt => (
                                                    <button
                                                        key={opt.value}
                                                        type="button"
                                                        onClick={() => setFeeForm(p => ({ ...p, availabilityMode: opt.value }))}
                                                        className={`px-3 py-1 rounded-md text-[10px] font-black uppercase tracking-wider transition-all ${feeForm.availabilityMode === opt.value ? `${opt.color} shadow-sm border` : 'text-gray-400 hover:text-gray-600'}`}
                                                    >
                                                        {opt.label}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                            {[...SCHEDULE_DAY_NAMES, 'All Days'].map((day) => {
                                                const daysList = feeForm.availabilityDays || DEFAULT_FASTFOOD_SCHEDULE;
                                                const dayData = daysList.find(d => d.day === day) || { day, available: true, from: '08:00', to: '22:00' };
                                                const updateSchedule = (updates) => {
                                                    const next = DEFAULT_FASTFOOD_SCHEDULE.map(base => {
                                                        const found = daysList.find(d => d.day === base.day) || base;
                                                        if (day === 'All Days') {
                                                            return { ...found, ...updates };
                                                        }
                                                        return base.day === day ? { ...found, ...updates } : { ...found };
                                                    });
                                                    setFeeForm(p => ({ ...p, availabilityDays: next }));
                                                };
                                                return (
                                                    <div key={day} className={`flex items-center justify-between p-2.5 rounded-lg border ${day === 'All Days' ? 'bg-amber-100/60 border-amber-300' : dayData.available ? 'bg-white border-amber-200' : 'bg-gray-50 opacity-70 border-gray-200'}`}>
                                                        <div className="flex items-center gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={() => updateSchedule({ available: !dayData.available })}
                                                                className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${dayData.available ? 'bg-green-500' : 'bg-gray-300'}`}
                                                            >
                                                                <span className={`inline-block h-2.5 w-2.5 transform rounded-full bg-white transition-transform ${dayData.available ? 'translate-x-4' : 'translate-x-0.5'}`} />
                                                            </button>
                                                            <span className="text-xs font-bold text-gray-800">{day}</span>
                                                        </div>
                                                        {dayData.available ? (
                                                            <div className="flex items-center gap-1">
                                                                <input
                                                                    type="time"
                                                                    value={dayData.from || '08:00'}
                                                                    onChange={e => updateSchedule({ from: e.target.value })}
                                                                    className="text-xs px-1.5 py-1 border rounded bg-white"
                                                                />
                                                                <span className="text-[10px] text-gray-400">to</span>
                                                                <input
                                                                    type="time"
                                                                    value={dayData.to || '22:00'}
                                                                    onChange={e => updateSchedule({ to: e.target.value })}
                                                                    className="text-xs px-1.5 py-1 border rounded bg-white"
                                                                />
                                                            </div>
                                                        ) : (
                                                            <span className="text-[10px] text-gray-400 italic">Closed</span>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    <div className="pt-1 flex items-center justify-between gap-3">
                                        <p className="text-xs text-gray-500">
                                            Changes immediately update all Fast Food items owned by this seller.
                                        </p>
                                        <button
                                            type="button"
                                            onClick={handleSaveFee}
                                            disabled={savingFee}
                                            className="px-6 py-2.5 bg-orange-600 text-white font-bold rounded-xl hover:bg-orange-700 disabled:opacity-50 transition-colors text-sm shrink-0"
                                        >
                                            {savingFee ? 'Saving…' : 'Save Fast Food Settings'}
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 text-sm text-gray-500">
                                    Fast Food is not enabled for this seller. Enable it in the <strong>What They Sell</strong> tab first.
                                </div>
                            )}

                            {/* Products — info only */}
                            {prefsForm.sellsProducts && (
                                <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 space-y-1">
                                    <h3 className="text-sm font-black text-blue-800 uppercase tracking-wide">📦 Product Delivery Fees</h3>
                                    <p className="text-xs text-blue-700">
                                        Product delivery fees are set individually per product during the approval process. Go to <strong>Products → Pending Approval</strong> to set fees when approving each listing.
                                    </p>
                                </div>
                            )}

                            {/* Services — no fee */}
                            {prefsForm.offersServices && (
                                <div className="bg-green-50 border border-green-200 rounded-xl p-4 space-y-1">
                                    <h3 className="text-sm font-black text-green-800 uppercase tracking-wide">🛠️ Services</h3>
                                    <p className="text-xs text-green-700">
                                        No delivery fee applies to services. Pricing is managed within each service listing.
                                    </p>
                                </div>
                            )}

                        </div>
                    )}

                </div>

                {/* Footer */}
                <div className="sticky bottom-0 bg-white border-t border-gray-100 px-6 py-4 flex justify-end">
                    <button onClick={onClose} className="px-6 py-2 bg-gray-900 text-white font-bold rounded-xl hover:bg-gray-800 transition-all text-sm">
                        Close
                    </button>
                </div>
            </div>

            <style dangerouslySetInnerHTML={{ __html: `.no-scrollbar::-webkit-scrollbar{display:none}.no-scrollbar{-ms-overflow-style:none;scrollbar-width:none}.input-field{width:100%;padding:0.5rem 0.75rem;border:1px solid #d1d5db;border-radius:0.5rem;font-size:0.875rem;outline:none}.input-field:focus{box-shadow:0 0 0 2px #f97316;border-color:#f97316}` }} />
        </div>
    );
}

// ─── Small shared components ─────────────────────────────────────────────────

function Section({ title, children }) {
    return (
        <div>
            <h3 className="text-xs font-black text-gray-400 uppercase tracking-widest mb-3 border-b border-gray-100 pb-1">{title}</h3>
            {children}
        </div>
    );
}

function Grid({ children }) {
    return <div className="grid grid-cols-1 md:grid-cols-2 gap-3">{children}</div>;
}

function InfoRow({ label, value, highlight }) {
    return (
        <div>
            <div className="text-xs text-gray-400 uppercase font-bold">{label}</div>
            <div className={`mt-0.5 text-sm font-medium ${highlight ? 'text-blue-600' : 'text-gray-900'}`}>
                {value || <span className="text-gray-400 italic">Not provided</span>}
            </div>
        </div>
    );
}

function Badge({ active, color, label, subLabel }) {
    const colors = {
        orange: { on: 'bg-orange-100 text-orange-800 border-orange-200', off: 'bg-gray-100 text-gray-400 border-gray-200' },
        blue: { on: 'bg-blue-100 text-blue-800 border-blue-200', off: 'bg-gray-100 text-gray-400 border-gray-200' },
        green: { on: 'bg-green-100 text-green-800 border-green-200', off: 'bg-gray-100 text-gray-400 border-gray-200' },
    };
    const cls = active ? colors[color].on : colors[color].off;
    return (
        <div className={`px-3 py-2 rounded-xl border text-sm font-bold ${cls}`}>
            {label}
            {active && subLabel && <span className="block text-xs font-normal mt-0.5 opacity-75">{subLabel}</span>}
            {!active && <span className="block text-[10px] font-normal mt-0.5 opacity-60">Not enabled</span>}
        </div>
    );
}

function Label({ children, noMargin }) {
    return (
        <label className={`block text-sm font-semibold text-gray-700 ${noMargin ? '' : 'mb-1'}`}>{children}</label>
    );
}

function SaveButton({ onClick, saving }) {
    return (
        <div className="pt-2">
            <button
                type="button"
                onClick={onClick}
                disabled={saving}
                className="px-6 py-2.5 bg-orange-600 text-white font-bold rounded-xl hover:bg-orange-700 disabled:opacity-50 transition-colors text-sm"
            >
                {saving ? 'Saving…' : 'Save Changes'}
            </button>
        </div>
    );
}

function PreferenceToggle({ checked, onChange, color, icon, title, description, businessName, businessNameLabel }) {
    const borders = { orange: 'border-orange-400 bg-orange-50', blue: 'border-blue-400 bg-blue-50', green: 'border-green-400 bg-green-50' };
    const toggleColors = { orange: 'bg-orange-500', blue: 'bg-blue-500', green: 'bg-green-500' };

    return (
        <div className={`border-2 rounded-xl p-4 transition-all ${checked ? borders[color] : 'border-gray-200 bg-white'}`}>
            <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                    <span className="text-2xl">{icon}</span>
                    <div>
                        <div className="font-bold text-gray-900 text-sm">{title}</div>
                        <div className="text-xs text-gray-500 mt-0.5">{description}</div>
                        {checked && businessName && (
                            <div className="text-xs text-gray-600 mt-1">
                                <span className="font-semibold">{businessNameLabel}:</span> {businessName}
                            </div>
                        )}
                        {checked && !businessName && (
                            <div className="text-xs text-yellow-600 mt-1">⚠️ {businessNameLabel} not set — go to Business Names tab.</div>
                        )}
                    </div>
                </div>
                {/* Toggle switch */}
                <button
                    type="button"
                    onClick={() => onChange(!checked)}
                    className={`flex-shrink-0 relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${checked ? toggleColors[color] : 'bg-gray-300'}`}
                >
                    <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-6' : 'translate-x-1'}`} />
                </button>
            </div>
        </div>
    );
}
