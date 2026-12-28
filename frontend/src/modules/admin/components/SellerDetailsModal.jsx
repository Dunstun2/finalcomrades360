import React, { useEffect, useState } from 'react';
import { adminApi } from '@/shared/services/api';
import { toast } from 'react-toastify';

export default function SellerDetailsModal({ sellerId, onClose }) {
    const [seller, setSeller] = useState(null);
    const [metrics, setMetrics] = useState(null);
    const [recentOrders, setRecentOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState('overview');

    useEffect(() => {
        if (sellerId) {
            loadSellerDetails();
        }
    }, [sellerId]);

    const loadSellerDetails = async () => {
        try {
            setLoading(true);
            const response = await adminApi.getSellerDetails(sellerId);
            setSeller(response.data.seller);
            setMetrics(response.data.metrics);
            setRecentOrders(response.data.recentOrders || []);
        } catch (error) {
            toast.error('Failed to load seller details');
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    if (!sellerId) return null;

    return (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] overflow-hidden flex flex-col">
                
                {/* Header */}
                <div className="sticky top-0 bg-gradient-to-r from-orange-500 to-pink-500 text-white p-6 flex items-center justify-between z-10">
                    <div className="flex items-center gap-4">
                        <div className="w-16 h-16 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center text-white font-black text-2xl uppercase border-2 border-white/40">
                            {seller?.name?.charAt(0) || '?'}
                        </div>
                        <div>
                            <h2 className="text-2xl font-black">{seller?.name || 'Loading...'}</h2>
                            <p className="text-white/80 text-sm">Seller ID: {sellerId}</p>
                        </div>
                    </div>
                    <button 
                        onClick={onClose}
                        className="p-3 hover:bg-white/20 rounded-full transition-colors text-white text-2xl font-bold"
                    >
                        ✕
                    </button>
                </div>

                {/* Tabs */}
                <div className="flex gap-2 px-6 pt-4 border-b border-gray-200 overflow-x-auto">
                    {[
                        { id: 'overview', label: '📊 Overview', icon: '📊' },
                        { id: 'sales', label: '💰 Sales', icon: '💰' },
                        { id: 'products', label: '📦 Products', icon: '📦' },
                        { id: 'orders', label: '🛍️ Orders', icon: '🛍️' },
                    ].map(tab => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={`px-4 py-2 font-semibold rounded-t-lg transition-all whitespace-nowrap ${
                                activeTab === tab.id
                                    ? 'bg-orange-500 text-white'
                                    : 'text-gray-600 hover:bg-gray-100'
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-6">
                    {loading ? (
                        <div className="flex items-center justify-center py-20">
                            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-orange-500"></div>
                        </div>
                    ) : (
                        <div>
                            {activeTab === 'overview' && (
                                <OverviewTab seller={seller} metrics={metrics} />
                            )}
                            {activeTab === 'sales' && (
                                <SalesTab metrics={metrics} />
                            )}
                            {activeTab === 'products' && (
                                <ProductsTab metrics={metrics} sellerId={sellerId} />
                            )}
                            {activeTab === 'orders' && (
                                <OrdersTab recentOrders={recentOrders} sellerId={sellerId} />
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

function OverviewTab({ seller, metrics }) {
    return (
        <div className="space-y-6">
            {/* Key Metrics Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <MetricCard
                    icon="💰"
                    label="Total Sales"
                    value={`KES ${parseFloat(metrics?.sales?.total || 0).toLocaleString()}`}
                    color="green"
                />
                <MetricCard
                    icon="📦"
                    label="Total Orders"
                    value={metrics?.orders?.total || 0}
                    color="blue"
                />
                <MetricCard
                    icon="🛍️"
                    label="Active Products"
                    value={metrics?.products?.byStatus?.active || 0}
                    color="purple"
                />
                <MetricCard
                    icon="💵"
                    label="Available Balance"
                    value={`KES ${parseFloat(metrics?.financial?.availableBalance || 0).toLocaleString()}`}
                    color="orange"
                />
            </div>

            {/* Contact Information */}
            <div className="card p-6">
                <h3 className="text-lg font-bold text-gray-800 mb-4">📞 Contact Information</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                    <InfoRow label="Email" value={seller?.email} />
                    <InfoRow label="Phone" value={seller?.phone} />
                    <InfoRow label="Business Address" value={seller?.businessAddress} />
                    <InfoRow label="Location" value={`${seller?.businessCounty || ''}, ${seller?.businessTown || ''}`} />
                </div>
            </div>

            {/* Business Info */}
            <div className="card p-6">
                <h3 className="text-lg font-bold text-gray-800 mb-4">🏪 Business Information</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                    <InfoRow label="Business Names (Kitchen)" value={seller?.businessNames?.kitchen} />
                    <InfoRow label="Business Names (Store)" value={seller?.businessNames?.store} />
                    <InfoRow label="Business Names (Service)" value={seller?.businessNames?.service} />
                    <InfoRow label="Landmark" value={seller?.businessLandmark} />
                </div>
            </div>

            {/* Status & Verification */}
            <div className="card p-6">
                <h3 className="text-lg font-bold text-gray-800 mb-4">✅ Status & Verification</h3>
                <div className="space-y-3">
                    <StatusBadge
                        label="Account Status"
                        active={!seller?.isDeactivated && !seller?.isSellerSuspended}
                        activeText="Active"
                        inactiveText="Suspended/Deactivated"
                    />
                    <StatusBadge
                        label="Verified"
                        active={seller?.isVerified}
                        activeText="Verified ⭐"
                        inactiveText="Not Verified"
                    />
                    <StatusBadge
                        label="National ID"
                        active={seller?.nationalIdStatus === 'approved'}
                        activeText="Approved"
                        inactiveText={seller?.nationalIdStatus || 'Not Submitted'}
                    />
                </div>
            </div>
        </div>
    );
}

function SalesTab({ metrics }) {
    return (
        <div className="space-y-6">
            {/* Sales Overview */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="card p-6 bg-green-50 border-2 border-green-200">
                    <div className="text-sm font-bold text-green-600 mb-2">Total Sales</div>
                    <div className="text-3xl font-black text-green-700">
                        KES {parseFloat(metrics?.sales?.total || 0).toLocaleString()}
                    </div>
                </div>
                <div className="card p-6 bg-blue-50 border-2 border-blue-200">
                    <div className="text-sm font-bold text-blue-600 mb-2">Completed Sales</div>
                    <div className="text-3xl font-black text-blue-700">
                        KES {parseFloat(metrics?.sales?.completed || 0).toLocaleString()}
                    </div>
                </div>
                <div className="card p-6 bg-purple-50 border-2 border-purple-200">
                    <div className="text-sm font-bold text-purple-600 mb-2">Average Order Value</div>
                    <div className="text-3xl font-black text-purple-700">
                        KES {parseFloat(metrics?.sales?.averageOrderValue || 0).toLocaleString()}
                    </div>
                </div>
            </div>

            {/* Financial Details */}
            <div className="card p-6">
                <h3 className="text-lg font-bold text-gray-800 mb-4">💵 Financial Summary</h3>
                <div className="space-y-3">
                    <FinancialRow label="Total Earnings" value={metrics?.financial?.totalEarnings} color="green" />
                    <FinancialRow label="Pending" value={metrics?.financial?.pending} color="yellow" />
                    <FinancialRow label="Completed" value={metrics?.financial?.completed} color="blue" />
                    <FinancialRow label="Available Balance" value={metrics?.financial?.availableBalance} color="purple" />
                </div>
            </div>

            {/* Orders Breakdown */}
            <div className="card p-6">
                <h3 className="text-lg font-bold text-gray-800 mb-4">📊 Orders Breakdown</h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {metrics?.orders?.byStatus && Object.entries(metrics.orders.byStatus).map(([status, count]) => (
                        <div key={status} className="text-center">
                            <div className="text-2xl font-bold text-gray-700">{count}</div>
                            <div className="text-xs text-gray-500 uppercase">{status}</div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}

function ProductsTab({ metrics, sellerId }) {
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        loadProducts();
    }, [sellerId]);

    const loadProducts = async () => {
        try {
            setLoading(true);
            const response = await adminApi.getSellerProducts(sellerId, { limit: 10 });
            setProducts(response.data.products || []);
        } catch (error) {
            toast.error('Failed to load products');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="space-y-6">
            {/* Product Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <StatBox label="Total Products" value={metrics?.products?.total || 0} />
                {metrics?.products?.byStatus && Object.entries(metrics.products.byStatus).map(([status, count]) => (
                    <StatBox key={status} label={status} value={count} />
                ))}
            </div>

            {/* Products List */}
            <div className="card">
                <div className="p-4 border-b border-gray-200">
                    <h3 className="font-bold text-gray-800">Recent Products</h3>
                </div>
                {loading ? (
                    <div className="p-10 text-center text-gray-500">Loading...</div>
                ) : products.length > 0 ? (
                    <div className="divide-y divide-gray-200">
                        {products.map(product => (
                            <div key={product.id} className="p-4 hover:bg-gray-50 flex items-center justify-between">
                                <div>
                                    <div className="font-semibold text-gray-800">{product.name}</div>
                                    <div className="text-xs text-gray-500">SKU: {product.id}</div>
                                </div>
                                <div className="text-right">
                                    <div className="font-bold text-green-600">KES {parseFloat(product.price || 0).toLocaleString()}</div>
                                    <div className={`text-xs px-2 py-1 rounded-full inline-block ${
                                        product.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
                                    }`}>
                                        {product.status}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="p-10 text-center text-gray-500">No products found</div>
                )}
            </div>
        </div>
    );
}

function OrdersTab({ recentOrders, sellerId }) {
    return (
        <div className="space-y-6">
            <div className="card">
                <div className="p-4 border-b border-gray-200">
                    <h3 className="font-bold text-gray-800">Recent Orders</h3>
                </div>
                {recentOrders.length > 0 ? (
                    <div className="divide-y divide-gray-200">
                        {recentOrders.map(order => (
                            <div key={order.id} className="p-4 hover:bg-gray-50 flex items-center justify-between">
                                <div>
                                    <div className="font-semibold text-gray-800">{order.orderId}</div>
                                    <div className="text-xs text-gray-500">
                                        {new Date(order.createdAt).toLocaleDateString()}
                                    </div>
                                </div>
                                <div className="text-right">
                                    <div className="font-bold text-green-600">KES {parseFloat(order.total || 0).toLocaleString()}</div>
                                    <div className={`text-xs px-2 py-1 rounded-full inline-block ${getStatusColor(order.status)}`}>
                                        {order.status}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="p-10 text-center text-gray-500">No recent orders</div>
                )}
            </div>
        </div>
    );
}

// Helper Components
function MetricCard({ icon, label, value, color }) {
    const colors = {
        green: 'bg-green-50 border-green-200',
        blue: 'bg-blue-50 border-blue-200',
        purple: 'bg-purple-50 border-purple-200',
        orange: 'bg-orange-50 border-orange-200',
    };

    return (
        <div className={`card p-4 border-2 ${colors[color]}`}>
            <div className="text-2xl mb-2">{icon}</div>
            <div className="text-xs font-bold text-gray-500 uppercase mb-1">{label}</div>
            <div className="text-2xl font-black text-gray-800">{value}</div>
        </div>
    );
}

function InfoRow({ label, value }) {
    return (
        <div>
            <div className="text-xs font-bold text-gray-500 uppercase mb-1">{label}</div>
            <div className="text-gray-800 font-medium">{value || 'N/A'}</div>
        </div>
    );
}

function StatusBadge({ label, active, activeText, inactiveText }) {
    return (
        <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
            <span className="text-sm font-medium text-gray-700">{label}</span>
            <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                active ? 'bg-green-100 text-green-700' : 'bg-gray-200 text-gray-600'
            }`}>
                {active ? activeText : inactiveText}
            </span>
        </div>
    );
}

function FinancialRow({ label, value, color }) {
    const colors = {
        green: 'text-green-600',
        yellow: 'text-yellow-600',
        blue: 'text-blue-600',
        purple: 'text-purple-600',
    };

    return (
        <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
            <span className="text-sm font-medium text-gray-700">{label}</span>
            <span className={`font-bold ${colors[color]}`}>
                KES {parseFloat(value || 0).toLocaleString()}
            </span>
        </div>
    );
}

function StatBox({ label, value }) {
    return (
        <div className="card p-4 text-center">
            <div className="text-2xl font-black text-gray-800">{value}</div>
            <div className="text-xs text-gray-500 uppercase mt-1">{label}</div>
        </div>
    );
}

function getStatusColor(status) {
    const colors = {
        completed: 'bg-green-100 text-green-700',
        delivered: 'bg-blue-100 text-blue-700',
        pending: 'bg-yellow-100 text-yellow-700',
        cancelled: 'bg-red-100 text-red-700',
    };
    return colors[status] || 'bg-gray-100 text-gray-700';
}
