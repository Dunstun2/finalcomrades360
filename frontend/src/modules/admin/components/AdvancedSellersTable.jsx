import React, { useEffect, useState } from 'react';
import { adminApi } from '@/shared/services/api';
import { toast } from 'react-toastify';
import UserActionDialog from '@/shared/components/UserActionDialog';

export default function AdvancedSellersTable() {
    const [sellers, setSellers] = useState([]);
    const [analytics, setAnalytics] = useState(null);
    const [loading, setLoading] = useState(false);
    const [filters, setFilters] = useState({
        search: '',
        status: '',
        verified: '',
        page: 1,
        limit: 20,
        sortBy: 'createdAt',
        sortOrder: 'DESC',
    });
    const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 20, totalPages: 0 });
    const [expandedSeller, setExpandedSeller] = useState(null);
    const [expandedTab, setExpandedTab] = useState('overview');
    const [sellerDetails, setSellerDetails] = useState(null);
    const [detailsLoading, setDetailsLoading] = useState(false);
    const [showActionDialog, setShowActionDialog] = useState(false);
    const [actionDialogSeller, setActionDialogSeller] = useState(null);
    const [profileSeller, setProfileSeller] = useState(null);

    useEffect(() => {
        loadSellers();
        loadAnalytics();
    }, [filters]);

    const loadSellers = async () => {
        try {
            setLoading(true);
            const response = await adminApi.getAllSellers(filters);
            setSellers(response.data.sellers || []);
            setPagination(response.data.pagination || {});
        } catch (error) {
            toast.error('Failed to load sellers');
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    const loadAnalytics = async () => {
        try {
            const response = await adminApi.getSellerAnalytics();
            setAnalytics(response.data.analytics);
        } catch (error) {
            console.error('Failed to load analytics:', error);
        }
    };

    const loadSellerDetails = async (sellerId) => {
        try {
            setDetailsLoading(true);
            const response = await adminApi.getSellerDetails(sellerId);
            setSellerDetails(response.data);
        } catch (error) {
            toast.error('Failed to load seller details');
            console.error(error);
        } finally {
            setDetailsLoading(false);
        }
    };

    const handleExpandSeller = async (sellerId) => {
        if (expandedSeller === sellerId) {
            setExpandedSeller(null);
            setSellerDetails(null);
        } else {
            setExpandedSeller(sellerId);
            setExpandedTab('overview');
            await loadSellerDetails(sellerId);
        }
    };

    const handleSearch = (value) => {
        setFilters(prev => ({ ...prev, search: value, page: 1 }));
    };

    const handleFilterChange = (key, value) => {
        setFilters(prev => ({ ...prev, [key]: value, page: 1 }));
    };

    const handleSort = (field) => {
        setFilters(prev => ({
            ...prev,
            sortBy: field,
            sortOrder: prev.sortBy === field && prev.sortOrder === 'DESC' ? 'ASC' : 'DESC',
        }));
    };

    const handleVerifySeller = async (sellerId, verify) => {
        if (!window.confirm(`${verify ? 'Verify' : 'Unverify'} this seller?`)) return;

        try {
            await adminApi.verifySellerAccount(sellerId, { verified: verify });
            toast.success(`Seller ${verify ? 'verified' : 'unverified'} successfully`);
            loadSellers();
        } catch (error) {
            toast.error(`Failed to ${verify ? 'verify' : 'unverify'} seller`);
        }
    };

    const handleSuspendSeller = async (sellerId, suspend) => {
        const reason = suspend ? window.prompt('Enter suspension reason:') : null;
        if (suspend && !reason) return;

        try {
            await adminApi.suspendSellerAccount(sellerId, { suspend, reason });
            toast.success(`Seller ${suspend ? 'suspended' : 'unsuspended'} successfully`);
            loadSellers();
            if (expandedSeller === sellerId) {
                await loadSellerDetails(sellerId);
            }
        } catch (error) {
            toast.error(`Failed to ${suspend ? 'suspend' : 'unsuspend'} seller`);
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

    return (
        <div className="space-y-6">
            {/* Analytics Cards */}
            {analytics && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <StatCard icon="🏪" label="Total Sellers" value={analytics.totalSellers} color="blue" />
                    <StatCard
                        icon="✅"
                        label="Active Sellers"
                        value={analytics.activeSellers}
                        color="green"
                        subtitle={`${((analytics.activeSellers / analytics.totalSellers) * 100).toFixed(1)}% of total`}
                    />
                    <StatCard
                        icon="⭐"
                        label="Verified Sellers"
                        value={analytics.verifiedSellers}
                        color="purple"
                        subtitle={`${((analytics.verifiedSellers / analytics.totalSellers) * 100).toFixed(1)}% verified`}
                    />
                    <StatCard icon="🚫" label="Suspended" value={analytics.suspendedSellers} color="red" />
                </div>
            )}

            {/* Filters */}
            <div className="card p-6">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    {/* Search */}
                    <div className="md:col-span-2">
                        <label className="block text-sm font-bold text-gray-700 mb-2">🔍 Search</label>
                        <input
                            type="text"
                            placeholder="Search by name, email, phone, business..."
                            value={filters.search}
                            onChange={(e) => handleSearch(e.target.value)}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                        />
                    </div>

                    {/* Status Filter */}
                    <div>
                        <label className="block text-sm font-bold text-gray-700 mb-2">Status</label>
                        <select
                            value={filters.status}
                            onChange={(e) => handleFilterChange('status', e.target.value)}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                        >
                            <option value="">All Statuses</option>
                            <option value="active">Active</option>
                            <option value="suspended">Suspended</option>
                            <option value="deactivated">Deactivated</option>
                        </select>
                    </div>

                    {/* Verified Filter */}
                    <div>
                        <label className="block text-sm font-bold text-gray-700 mb-2">Verification</label>
                        <select
                            value={filters.verified}
                            onChange={(e) => handleFilterChange('verified', e.target.value)}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                        >
                            <option value="">All Sellers</option>
                            <option value="true">Verified Only</option>
                            <option value="false">Unverified Only</option>
                        </select>
                    </div>
                </div>

                {/* Quick Stats */}
                <div className="mt-4 flex items-center gap-6 text-sm text-gray-600">
                    <div>
                        <span className="font-bold text-gray-800">{pagination.total}</span> total sellers
                    </div>
                    <div>
                        Showing <span className="font-bold text-gray-800">{sellers.length}</span> on this page
                    </div>
                </div>
            </div>

            {/* Table */}
            <div className="card overflow-hidden">
                {loading ? (
                    <div className="p-10 text-center">
                        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-orange-500 mx-auto"></div>
                    </div>
                ) : sellers.length === 0 ? (
                    <div className="p-10 text-center text-gray-500">
                        No sellers found. Try adjusting your filters.
                    </div>
                ) : (
                    <>
                        <div className="overflow-x-auto">
                            <table className="min-w-full text-sm">
                                <thead>
                                    <tr className="bg-gray-50 text-gray-500 text-xs font-bold uppercase tracking-wider">
                                        <SortableHeader label="Seller" field="name" current={filters.sortBy} order={filters.sortOrder} onSort={handleSort} />
                                        <th className="p-3 text-left">Business</th>
                                        <th className="p-3 text-left">Contact</th>
                                        <th className="p-3 text-left">Type</th>
                                        <th className="p-3 text-center">Status</th>
                                        <SortableHeader label="Sales (KES)" field="totalSales" current={filters.sortBy} order={filters.sortOrder} onSort={handleSort} align="right" />
                                        <th className="p-3 text-center">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {sellers.map(seller => (
                                        <React.Fragment key={seller.id}>
                                            {/* Main Row */}
                                            <tr className={`border-b transition-colors ${expandedSeller === seller.id ? 'bg-orange-50' : 'hover:bg-orange-50/50'}`}>
                                                <td className="p-3">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-orange-400 to-pink-500 flex items-center justify-center text-white font-black uppercase">
                                                            {seller.name.charAt(0)}
                                                        </div>
                                                        <div>
                                                            <div className="font-semibold text-gray-800 flex items-center gap-2">
                                                                {seller.name}
                                                                {seller.isVerified && <span className="text-orange-500">⭐</span>}
                                                            </div>
                                                            <div className="text-xs text-gray-500">ID: {seller.id}</div>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="p-3 text-gray-600 text-xs italic max-w-xs truncate">
                                                    {seller.businessNames?.kitchen || seller.businessNames?.store || seller.businessNames?.service || seller.businessName || 'N/A'}
                                                </td>
                                                <td className="p-3 text-xs">
                                                    <div className="text-gray-700">{seller.email}</div>
                                                    <div className="text-gray-500 font-mono">{seller.phone}</div>
                                                </td>
                                                <td className="p-3">
                                                    <div className="flex flex-wrap gap-1">
                                                        {seller.sellsFastFood && <TypeBadge label="🍔" color="orange" />}
                                                        {seller.sellsProducts && <TypeBadge label="📦" color="blue" />}
                                                        {seller.offersServices && <TypeBadge label="🛠️" color="green" />}
                                                    </div>
                                                </td>
                                                <td className="p-3 text-center">
                                                    <StatusBadge
                                                        active={!seller.isSellerSuspended && !seller.isDeactivated}
                                                        suspended={seller.isSellerSuspended || (seller.suspendedRoles || []).includes('seller')}
                                                    />
                                                </td>
                                                <td className="p-3 text-right">
                                                    <div className="font-bold text-green-600">
                                                        {seller.metrics?.totalSales?.toLocaleString() || '0'}
                                                    </div>
                                                    <div className="text-xs text-gray-500">
                                                        {seller.metrics?.totalOrders || 0} orders
                                                    </div>
                                                </td>
                                                <td className="p-3">
                                                    <div className="flex items-center justify-center gap-1">
                                                        <button
                                                            onClick={() => handleExpandSeller(seller.id)}
                                                            className={`px-3 py-1 ${expandedSeller === seller.id ? 'bg-orange-500' : 'bg-blue-500 hover:bg-blue-600'} text-white text-xs font-bold rounded transition-colors`}
                                                            title={expandedSeller === seller.id ? 'Collapse' : 'Expand Details'}
                                                        >
                                                            {expandedSeller === seller.id ? '▼' : '▶️'}
                                                        </button>
                                                        <button
                                                            onClick={() => handleVerifySeller(seller.id, !seller.isVerified)}
                                                            className={`px-3 py-1 ${seller.isVerified ? 'bg-gray-400' : 'bg-green-500 hover:bg-green-600'} text-white text-xs font-bold rounded transition-colors`}
                                                            title={seller.isVerified ? 'Remove Verification' : 'Verify Seller'}
                                                        >
                                                            {seller.isVerified ? '⭐' : '✅'}
                                                        </button>
                                                        <button
                                                            onClick={() => handleSuspendSeller(seller.id, !seller.isSellerSuspended)}
                                                            className={`px-3 py-1 ${seller.isSellerSuspended ? 'bg-yellow-500 hover:bg-yellow-600' : 'bg-red-500 hover:bg-red-600'} text-white text-xs font-bold rounded transition-colors`}
                                                            title={seller.isSellerSuspended ? 'Unsuspend' : 'Suspend'}
                                                        >
                                                            {seller.isSellerSuspended ? '🔓' : '🚫'}
                                                        </button>
                                                        <button
                                                            onClick={() => {
                                                                setActionDialogSeller(seller);
                                                                setShowActionDialog(true);
                                                            }}
                                                            className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white font-semibold text-xs rounded transition-colors shadow-sm hover:shadow-md ml-1"
                                                            title="More Actions"
                                                        >
                                                            Actions
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>

                                            {/* Expanded Details Row */}
                                            {expandedSeller === seller.id && (
                                                <tr className="bg-gradient-to-r from-orange-50 to-pink-50">
                                                    <td colSpan="7" className="p-0">
                                                        <div className="p-6 border-t-2 border-orange-200">
                                                            {detailsLoading ? (
                                                                <div className="flex items-center justify-center py-10">
                                                                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-orange-500"></div>
                                                                </div>
                                                            ) : sellerDetails ? (
                                                                <ExpandedSellerDetails
                                                                    seller={sellerDetails.seller}
                                                                    metrics={sellerDetails.metrics}
                                                                    recentOrders={sellerDetails.recentOrders}
                                                                    activeTab={expandedTab}
                                                                    onTabChange={setExpandedTab}
                                                                    sellerId={seller.id}
                                                                />
                                                            ) : null}
                                                        </div>
                                                    </td>
                                                </tr>
                                            )}
                                        </React.Fragment>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {/* Pagination */}
                        {pagination.totalPages > 1 && (
                            <div className="p-4 border-t border-gray-200 flex items-center justify-between">
                                <div className="text-sm text-gray-600">
                                    Page {pagination.page} of {pagination.totalPages}
                                </div>
                                <div className="flex gap-2">
                                    <button
                                        onClick={() => handleFilterChange('page', Math.max(1, filters.page - 1))}
                                        disabled={filters.page === 1}
                                        className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                        Previous
                                    </button>
                                    <button
                                        onClick={() => handleFilterChange('page', Math.min(pagination.totalPages, filters.page + 1))}
                                        disabled={filters.page === pagination.totalPages}
                                        className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                        Next
                                    </button>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>


        </div>
    );
}

// Expanded Details Component (Inline)
function ExpandedSellerDetails({ seller, metrics, recentOrders, activeTab, onTabChange, sellerId }) {
    const [products, setProducts] = useState([]);
    const [productsLoading, setProductsLoading] = useState(false);

    useEffect(() => {
        if (activeTab === 'products') {
            loadProducts();
        }
    }, [activeTab]);

    const loadProducts = async () => {
        try {
            setProductsLoading(true);
            const response = await adminApi.getSellerProducts(sellerId, { limit: 10 });
            setProducts(response.data.products || []);
        } catch (error) {
            toast.error('Failed to load products');
        } finally {
            setProductsLoading(false);
        }
    };

    const tabs = [
        { id: 'overview', label: '📊 Overview' },
        { id: 'sales', label: '💰 Sales' },
        { id: 'products', label: '📦 Products' },
        { id: 'orders', label: '🛍️ Orders' },
    ];

    return (
        <div className="space-y-4">
            {/* Tab Navigation */}
            <div className="flex gap-2 border-b border-gray-300 pb-2">
                {tabs.map(tab => (
                    <button
                        key={tab.id}
                        onClick={() => onTabChange(tab.id)}
                        className={`px-4 py-2 font-semibold rounded-t-lg transition-all ${activeTab === tab.id
                            ? 'bg-orange-500 text-white'
                            : 'bg-white text-gray-600 hover:bg-gray-100'
                            }`}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>

            {/* Tab Content */}
            <div className="bg-white rounded-lg p-6">
                {activeTab === 'overview' && (
                    <OverviewContent seller={seller} metrics={metrics} />
                )}
                {activeTab === 'sales' && (
                    <SalesContent metrics={metrics} />
                )}
                {activeTab === 'products' && (
                    <ProductsContent products={products} loading={productsLoading} metrics={metrics} />
                )}
                {activeTab === 'orders' && (
                    <OrdersContent recentOrders={recentOrders} />
                )}
            </div>

            {/* User Action Dialog */}
            <UserActionDialog
                isOpen={showActionDialog}
                onClose={() => {
                    setShowActionDialog(false);
                    setActionDialogSeller(null);
                }}
                user={actionDialogSeller}
                roleType="seller"
                actions={{
                    onView: actionDialogSeller ? () => {
                        setShowActionDialog(false);
                        setProfileSeller(actionDialogSeller);
                    } : null,
                    onImpersonate: actionDialogSeller ? () => {
                        setShowActionDialog(false);
                        handleImpersonate(actionDialogSeller.id);
                    } : null,
                    onSuspend: actionDialogSeller && !actionDialogSeller.isSellerSuspended ? () => {
                        setShowActionDialog(false);
                        handleSuspendSeller(actionDialogSeller.id, true);
                    } : null,
                    onReactivate: actionDialogSeller && actionDialogSeller.isSellerSuspended ? () => {
                        setShowActionDialog(false);
                        handleSuspendSeller(actionDialogSeller.id, false);
                    } : null,
                }}
            />

            {/* Seller Profile Modal */}
            {profileSeller && (
                <SellerProfileModal
                    seller={profileSeller}
                    onClose={() => {
                        setProfileSeller(null);
                        loadSellers();
                    }}
                    onUpdated={(updated) => {
                        setProfileSeller(prev => prev ? { ...prev, ...updated } : prev);
                        loadSellers();
                    }}
                />
            )}
        </div>
    );
}

function OverviewContent({ seller, metrics }) {
    return (
        <div className="space-y-6">
            {/* Key Metrics */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <MetricCard icon="💰" label="Total Sales" value={`KES ${parseFloat(metrics?.sales?.total || 0).toLocaleString()}`} color="green" />
                <MetricCard icon="📦" label="Total Orders" value={metrics?.orders?.total || 0} color="blue" />
                <MetricCard icon="🛍️" label="Active Products" value={metrics?.products?.byStatus?.active || 0} color="purple" />
                <MetricCard icon="💵" label="Available Balance" value={`KES ${parseFloat(metrics?.financial?.availableBalance || 0).toLocaleString()}`} color="orange" />
            </div>

            {/* Contact & Business Info */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="card p-4 bg-gray-50">
                    <h3 className="font-bold text-gray-800 mb-3 text-sm">📞 Contact</h3>
                    <div className="space-y-2 text-xs">
                        <InfoRow label="Email" value={seller?.email} />
                        <InfoRow label="Phone" value={seller?.phone} />
                        <InfoRow label="Business Phone" value={seller?.businessPhone} />
                    </div>
                </div>
                <div className="card p-4 bg-gray-50">
                    <h3 className="font-bold text-gray-800 mb-3 text-sm">🏪 Business</h3>
                    <div className="space-y-2 text-xs">
                        <InfoRow label="Kitchen Name" value={seller?.businessNames?.kitchen} />
                        <InfoRow label="Store Name" value={seller?.businessNames?.store} />
                        <InfoRow label="Service Name" value={seller?.businessNames?.service} />
                    </div>
                </div>
            </div>

            {/* Status */}
            <div className="card p-4 bg-gray-50">
                <h3 className="font-bold text-gray-800 mb-3 text-sm">✅ Status</h3>
                <div className="flex flex-wrap gap-3">
                    <StatusBadgeInline label="Verified" active={seller?.isVerified} />
                    <StatusBadgeInline label="Active" active={!seller?.isDeactivated && !seller?.isSellerSuspended} />
                    <StatusBadgeInline label="ID Verified" active={seller?.nationalIdStatus === 'approved'} />
                </div>
            </div>
        </div>
    );
}

function SalesContent({ metrics }) {
    return (
        <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="card p-4 bg-green-50 border-2 border-green-200">
                    <div className="text-xs font-bold text-green-600 mb-1">Total Sales</div>
                    <div className="text-2xl font-black text-green-700">
                        KES {parseFloat(metrics?.sales?.total || 0).toLocaleString()}
                    </div>
                </div>
                <div className="card p-4 bg-blue-50 border-2 border-blue-200">
                    <div className="text-xs font-bold text-blue-600 mb-1">Completed</div>
                    <div className="text-2xl font-black text-blue-700">
                        KES {parseFloat(metrics?.sales?.completed || 0).toLocaleString()}
                    </div>
                </div>
                <div className="card p-4 bg-purple-50 border-2 border-purple-200">
                    <div className="text-xs font-bold text-purple-600 mb-1">Avg Order</div>
                    <div className="text-2xl font-black text-purple-700">
                        KES {parseFloat(metrics?.sales?.averageOrderValue || 0).toLocaleString()}
                    </div>
                </div>
            </div>

            <div className="card p-4 bg-gray-50">
                <h3 className="font-bold text-gray-800 mb-3 text-sm">💵 Financial Summary</h3>
                <div className="space-y-2">
                    <FinancialRow label="Total Earnings" value={metrics?.financial?.totalEarnings} />
                    <FinancialRow label="Pending" value={metrics?.financial?.pending} />
                    <FinancialRow label="Available" value={metrics?.financial?.availableBalance} />
                </div>
            </div>
        </div>
    );
}

function ProductsContent({ products, loading, metrics }) {
    if (loading) {
        return <div className="text-center py-10 text-gray-500">Loading products...</div>;
    }

    return (
        <div className="space-y-4">
            {/* Product Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <StatBox label="Total" value={metrics?.products?.total || 0} />
                {metrics?.products?.byStatus && Object.entries(metrics.products.byStatus).map(([status, count]) => (
                    <StatBox key={status} label={status} value={count} />
                ))}
            </div>

            {/* Products List */}
            {products.length > 0 ? (
                <div className="space-y-2">
                    {products.map(product => (
                        <div key={product.id} className="card p-3 hover:bg-gray-50 flex items-center justify-between">
                            <div>
                                <div className="font-semibold text-gray-800 text-sm">{product.name}</div>
                                <div className="text-xs text-gray-500">SKU: {product.id}</div>
                            </div>
                            <div className="text-right">
                                <div className="font-bold text-green-600 text-sm">KES {parseFloat(product.price || 0).toLocaleString()}</div>
                                <div className={`text-xs px-2 py-1 rounded-full inline-block ${product.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
                                    }`}>
                                    {product.status}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <div className="text-center py-10 text-gray-500">No products found</div>
            )}
        </div>
    );
}

function OrdersContent({ recentOrders }) {
    if (!recentOrders || recentOrders.length === 0) {
        return <div className="text-center py-10 text-gray-500">No recent orders</div>;
    }

    return (
        <div className="space-y-2">
            {recentOrders.map(order => (
                <div key={order.id} className="card p-3 hover:bg-gray-50 flex items-center justify-between">
                    <div>
                        <div className="font-semibold text-gray-800 text-sm">{order.orderId}</div>
                        <div className="text-xs text-gray-500">
                            {new Date(order.createdAt).toLocaleDateString()}
                        </div>
                    </div>
                    <div className="text-right">
                        <div className="font-bold text-green-600 text-sm">KES {parseFloat(order.total || 0).toLocaleString()}</div>
                        <div className={`text-xs px-2 py-1 rounded-full inline-block ${getStatusColor(order.status)}`}>
                            {order.status}
                        </div>
                    </div>
                </div>
            ))}
        </div>
    );
}

// Helper Functions
function getStatusColor(status) {
    const statusColors = {
        pending: 'bg-yellow-100 text-yellow-700',
        processing: 'bg-blue-100 text-blue-700',
        completed: 'bg-green-100 text-green-700',
        delivered: 'bg-green-100 text-green-700',
        cancelled: 'bg-red-100 text-red-700',
        refunded: 'bg-gray-100 text-gray-700',
    };
    return statusColors[status?.toLowerCase()] || 'bg-gray-100 text-gray-600';
}

// Helper Components
function StatCard({ icon, label, value, color, subtitle }) {
    const colorClasses = {
        blue: 'bg-blue-50 text-blue-600 border-blue-200',
        green: 'bg-green-50 text-green-600 border-green-200',
        purple: 'bg-purple-50 text-purple-600 border-purple-200',
        red: 'bg-red-50 text-red-600 border-red-200',
        orange: 'bg-orange-50 text-orange-600 border-orange-200',
    };

    return (
        <div className={`card p-4 border-2 ${colorClasses[color]}`}>
            <div className="flex items-center justify-between mb-2">
                <span className="text-2xl">{icon}</span>
                <span className="text-xs font-bold uppercase tracking-wider opacity-60">{label}</span>
            </div>
            <div className="text-2xl font-black mb-1">{value?.toLocaleString() || 0}</div>
            {subtitle && <div className="text-xs opacity-75 font-medium">{subtitle}</div>}
        </div>
    );
}

function MetricCard({ icon, label, value, color }) {
    const colors = {
        green: 'bg-green-50 border-green-200',
        blue: 'bg-blue-50 border-blue-200',
        purple: 'bg-purple-50 border-purple-200',
        orange: 'bg-orange-50 border-orange-200',
    };

    return (
        <div className={`card p-3 border-2 ${colors[color]}`}>
            <div className="text-xl mb-1">{icon}</div>
            <div className="text-xs font-bold text-gray-500 uppercase mb-1">{label}</div>
            <div className="text-lg font-black text-gray-800">{value}</div>
        </div>
    );
}

function InfoRow({ label, value }) {
    return (
        <div className="flex justify-between">
            <span className="text-gray-600">{label}:</span>
            <span className="text-gray-800 font-medium">{value || 'N/A'}</span>
        </div>
    );
}

function StatusBadgeInline({ label, active }) {
    return (
        <span className={`px-3 py-1 rounded-full text-xs font-bold ${active ? 'bg-green-100 text-green-700' : 'bg-gray-200 text-gray-600'
            }`}>
            {active ? '✅' : '❌'} {label}
        </span>
    );
}

function FinancialRow({ label, value }) {
    return (
        <div className="flex justify-between p-2 bg-white rounded">
            <span className="text-sm font-medium text-gray-700">{label}</span>
            <span className="font-bold text-gray-800">
                KES {parseFloat(value || 0).toLocaleString()}
            </span>
        </div>
    );
}

function StatBox({ label, value }) {
    return (
        <div className="card p-3 text-center">
            <div className="text-xl font-black text-gray-800">{value}</div>
            <div className="text-xs text-gray-500 uppercase mt-1">{label}</div>
        </div>
    );
}

function SortableHeader({ label, field, current, order, onSort, align = 'left' }) {
    const isActive = current === field;
    return (
        <th
            className={`p-3 cursor-pointer hover:bg-gray-100 transition-colors ${align === 'right' ? 'text-right' : 'text-left'}`}
            onClick={() => onSort(field)}
        >
            <div className={`flex items-center gap-1 ${align === 'right' ? 'justify-end' : 'justify-start'}`}>
                {label}
                {isActive && (
                    <span className="text-orange-500">
                        {order === 'DESC' ? '↓' : '↑'}
                    </span>
                )}
            </div>
        </th>
    );
}

function TypeBadge({ label, color }) {
    return (
        <span className={`inline-block w-6 h-6 rounded-full text-center leading-6 text-sm bg-${color}-100 border border-${color}-200`}>
            {label}
        </span>
    );
}

function StatusBadge({ active, suspended }) {
    if (active) {
        return (
            <span className="inline-block px-2 py-1 rounded-full text-xs font-bold bg-green-100 text-green-700 border border-green-200">
                ✅ Active
            </span>
        );
    }
    if (suspended) {
        return (
            <span className="inline-block px-2 py-1 rounded-full text-xs font-bold bg-red-100 text-red-700 border border-red-200">
                🚫 Suspended
            </span>
        );
    }
    return (
        <span className="inline-block px-2 py-1 rounded-full text-xs font-bold bg-gray-100 text-gray-600 border border-gray-200">
            ⏸️ Inactive
        </span>
    );
}
