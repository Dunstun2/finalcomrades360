import React, { useState, useEffect } from 'react';
import { FaTimes, FaBox, FaUtensils, FaTools, FaChartLine, FaEye, FaEdit, FaTrash } from 'react-icons/fa';
import { toast } from 'react-toastify';
import { adminApi } from '@/shared/services/api';

/**
 * SellerInventoryModal - Comprehensive view of seller's offerings and earnings
 * Shows: Products, Fast Food, Services, and Earnings breakdown
 */
export default function SellerInventoryModal({ isOpen, onClose, seller }) {
    const [activeTab, setActiveTab] = useState('overview');
    const [loading, setLoading] = useState(false);
    const [data, setData] = useState({
        products: [],
        fastFood: [],
        services: [],
        earnings: {},
        stats: {},
    });

    useEffect(() => {
        if (isOpen && seller) {
            loadData();
        }
    }, [isOpen, seller]);

    useEffect(() => {
        // Auto-select first available tab based on what seller offers
        if (isOpen && seller) {
            if (seller.sellsProducts) {
                setActiveTab('products');
            } else if (seller.sellsFastFood) {
                setActiveTab('fastfood');
            } else if (seller.offersServices) {
                setActiveTab('services');
            } else {
                setActiveTab('overview');
            }
        }
    }, [isOpen, seller]);

    const loadData = async () => {
        try {
            setLoading(true);

            // Fetch products if seller sells products
            if (seller.sellsProducts) {
                const productsRes = await adminApi.get(`/admin/products?sellerId=${seller.id}&limit=100`);
                data.products = productsRes.data.products || [];
            }

            // Fetch fast food items if seller sells fast food
            if (seller.sellsFastFood) {
                const fastFoodRes = await adminApi.get(`/admin/fastfood?sellerId=${seller.id}&limit=100`);
                data.fastFood = fastFoodRes.data.meals || [];
            }

            // Fetch services if seller offers services
            if (seller.offersServices) {
                const servicesRes = await adminApi.get(`/admin/services?sellerId=${seller.id}&limit=100`);
                data.services = servicesRes.data.services || [];
            }

            // Fetch earnings breakdown
            const earningsRes = await adminApi.get(`/admin/sellers/${seller.id}/earnings`);
            data.earnings = earningsRes.data.earnings || {};
            data.stats = earningsRes.data.stats || {};

            setData({ ...data });
        } catch (error) {
            console.error('Error loading seller data:', error);
            // Don't show error toast, just set empty data
            setData({
                products: [],
                fastFood: [],
                services: [],
                earnings: {},
                stats: {},
            });
        } finally {
            setLoading(false);
        }
    };

    if (!isOpen || !seller) return null;

    const getBusinessName = () => {
        return [
            seller.businessNames?.kitchen,
            seller.businessNames?.store,
            seller.businessNames?.service,
            seller.businessName,
        ].find(n => n) || seller.name;
    };

    const tabs = [
        { id: 'overview', label: '📊 Overview', show: true },
        { id: 'products', label: '📦 Products', show: seller.sellsProducts, count: data.products.length },
        { id: 'fastfood', label: '🍔 Fast Food', show: seller.sellsFastFood, count: data.fastFood.length },
        { id: 'services', label: '🛠️ Services', show: seller.offersServices, count: data.services.length },
        { id: 'earnings', label: '💰 Earnings', show: true },
    ].filter(tab => tab.show);

    return (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-fadeIn">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-6xl max-h-[90vh] overflow-y-auto transform transition-all">
                {/* Header */}
                <div className="sticky top-0 bg-gradient-to-r from-blue-600 to-purple-600 text-white p-6 rounded-t-2xl z-10">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                            <div className="w-14 h-14 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center text-white font-black text-2xl uppercase border-2 border-white/30">
                                {seller.name?.charAt(0) || '?'}
                            </div>
                            <div>
                                <h2 className="text-2xl font-bold">{getBusinessName()}</h2>
                                <p className="text-blue-100 text-sm">{seller.name} • Inventory & Earnings</p>
                            </div>
                        </div>
                        <button
                            onClick={onClose}
                            disabled={loading}
                            className="p-2 hover:bg-white/20 rounded-lg transition-all"
                        >
                            <FaTimes className="w-6 h-6" />
                        </button>
                    </div>
                </div>

                {/* Tabs */}
                <div className="sticky top-[88px] bg-white border-b border-gray-200 px-6 z-10">
                    <div className="flex gap-2 overflow-x-auto no-scrollbar">
                        {tabs.map((tab) => (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={`px-4 py-3 font-semibold text-sm whitespace-nowrap transition-all border-b-2 ${
                                    activeTab === tab.id
                                        ? 'border-blue-500 text-blue-600'
                                        : 'border-transparent text-gray-600 hover:text-gray-900'
                                }`}
                            >
                                {tab.label}
                                {tab.count !== undefined && (
                                    <span className="ml-2 px-2 py-0.5 rounded-full bg-gray-200 text-xs font-bold">
                                        {tab.count}
                                    </span>
                                )}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Content */}
                <div className="p-6">
                    {loading ? (
                        <div className="flex items-center justify-center py-20">
                            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
                        </div>
                    ) : (
                        <>
                            {activeTab === 'overview' && <OverviewTab seller={seller} data={data} />}
                            {activeTab === 'products' && <ProductsTab products={data.products} seller={seller} />}
                            {activeTab === 'fastfood' && <FastFoodTab items={data.fastFood} seller={seller} />}
                            {activeTab === 'services' && <ServicesTab services={data.services} seller={seller} />}
                            {activeTab === 'earnings' && <EarningsTab earnings={data.earnings} stats={data.stats} seller={seller} />}
                        </>
                    )}
                </div>

                {/* Footer */}
                <div className="sticky bottom-0 bg-gray-50 px-6 py-4 border-t border-gray-200 rounded-b-2xl flex justify-end">
                    <button
                        onClick={onClose}
                        className="px-6 py-2.5 bg-gray-200 hover:bg-gray-300 text-gray-700 font-semibold rounded-lg transition-colors"
                    >
                        Close
                    </button>
                </div>
            </div>
        </div>
    );
}

// Overview Tab
function OverviewTab({ seller, data }) {
    return (
        <div className="space-y-6">
            {/* Quick Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {seller.sellsProducts && (
                    <StatCard
                        icon={<FaBox className="w-6 h-6" />}
                        label="Products"
                        value={data.products.length}
                        color="blue"
                    />
                )}
                {seller.sellsFastFood && (
                    <StatCard
                        icon={<FaUtensils className="w-6 h-6" />}
                        label="Food Items"
                        value={data.fastFood.length}
                        color="orange"
                    />
                )}
                {seller.offersServices && (
                    <StatCard
                        icon={<FaTools className="w-6 h-6" />}
                        label="Services"
                        value={data.services.length}
                        color="green"
                    />
                )}
                <StatCard
                    icon={<FaChartLine className="w-6 h-6" />}
                    label="Total Sales"
                    value={`KES ${(seller.wallet?.successBalance || 0).toLocaleString()}`}
                    color="purple"
                />
            </div>

            {/* Business Categories */}
            <div className="card p-6">
                <h3 className="text-lg font-bold text-gray-800 mb-4">What This Seller Offers</h3>
                <div className="space-y-3">
                    {seller.sellsProducts && (
                        <CategoryRow
                            icon="📦"
                            label="Physical Products"
                            businessName={seller.businessNames?.store}
                            count={data.products.length}
                            status="active"
                        />
                    )}
                    {seller.sellsFastFood && (
                        <CategoryRow
                            icon="🍔"
                            label="Fast Food & Meals"
                            businessName={seller.businessNames?.kitchen}
                            count={data.fastFood.length}
                            status="active"
                        />
                    )}
                    {seller.offersServices && (
                        <CategoryRow
                            icon="🛠️"
                            label="Services"
                            businessName={seller.businessNames?.service}
                            count={data.services.length}
                            status="active"
                        />
                    )}
                </div>
            </div>

            {/* Summary Message */}
            <div className="bg-blue-50 border-2 border-blue-200 rounded-lg p-4">
                <p className="text-sm text-blue-800">
                    <strong>{seller.name}</strong> has{' '}
                    <strong>{data.products.length + data.fastFood.length + data.services.length}</strong> total items/services listed.
                    Click on the tabs above to see detailed information for each category.
                </p>
            </div>
        </div>
    );
}

// Products Tab
function ProductsTab({ products, seller }) {
    if (products.length === 0) {
        return (
            <div className="text-center py-20">
                <FaBox className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <h3 className="text-xl font-bold text-gray-700 mb-2">No Products Yet</h3>
                <p className="text-gray-500">This seller hasn't added any products.</p>
            </div>
        );
    }

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-gray-800">Products ({products.length})</h3>
                <div className="text-sm text-gray-600">
                    Store: <strong>{seller.businessNames?.store || 'N/A'}</strong>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {products.map((product) => (
                    <ProductCard key={product.id} product={product} />
                ))}
            </div>
        </div>
    );
}

// Fast Food Tab
function FastFoodTab({ items, seller }) {
    if (items.length === 0) {
        return (
            <div className="text-center py-20">
                <FaUtensils className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <h3 className="text-xl font-bold text-gray-700 mb-2">No Food Items Yet</h3>
                <p className="text-gray-500">This seller hasn't added any food items.</p>
            </div>
        );
    }

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-gray-800">Fast Food Items ({items.length})</h3>
                <div className="text-sm text-gray-600">
                    Kitchen: <strong>{seller.businessNames?.kitchen || 'N/A'}</strong>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {items.map((item) => (
                    <FastFoodCard key={item.id} item={item} />
                ))}
            </div>
        </div>
    );
}

// Services Tab
function ServicesTab({ services, seller }) {
    if (services.length === 0) {
        return (
            <div className="text-center py-20">
                <FaTools className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <h3 className="text-xl font-bold text-gray-700 mb-2">No Services Yet</h3>
                <p className="text-gray-500">This seller hasn't added any services.</p>
            </div>
        );
    }

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-gray-800">Services ({services.length})</h3>
                <div className="text-sm text-gray-600">
                    Provider: <strong>{seller.businessNames?.service || 'N/A'}</strong>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {services.map((service) => (
                    <ServiceCard key={service.id} service={service} />
                ))}
            </div>
        </div>
    );
}

// Earnings Tab
function EarningsTab({ earnings, stats, seller }) {
    return (
        <div className="space-y-6">
            {/* Total Earnings */}
            <div className="card p-6 bg-gradient-to-r from-green-500 to-emerald-600 text-white">
                <div className="text-sm font-bold opacity-90 mb-2">TOTAL EARNINGS</div>
                <div className="text-4xl font-black mb-4">
                    KES {(seller.wallet?.successBalance || 0).toLocaleString()}
                </div>
                <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                        <div className="opacity-75">Pending</div>
                        <div className="font-bold">KES {(seller.wallet?.pendingBalance || 0).toLocaleString()}</div>
                    </div>
                    <div>
                        <div className="opacity-75">Total Orders</div>
                        <div className="font-bold">{stats.totalOrders || 0}</div>
                    </div>
                </div>
            </div>

            {/* Earnings by Category */}
            <div className="card p-6">
                <h3 className="text-lg font-bold text-gray-800 mb-4">Earnings Breakdown</h3>
                <div className="space-y-3">
                    {seller.sellsProducts && (
                        <EarningRow
                            icon="📦"
                            label="Products"
                            amount={earnings.products || 0}
                            orders={stats.productsOrders || 0}
                        />
                    )}
                    {seller.sellsFastFood && (
                        <EarningRow
                            icon="🍔"
                            label="Fast Food"
                            amount={earnings.fastfood || 0}
                            orders={stats.fastfoodOrders || 0}
                        />
                    )}
                    {seller.offersServices && (
                        <EarningRow
                            icon="🛠️"
                            label="Services"
                            amount={earnings.services || 0}
                            orders={stats.servicesOrders || 0}
                        />
                    )}
                </div>
            </div>

            {/* Recent Activity */}
            <div className="card p-6">
                <h3 className="text-lg font-bold text-gray-800 mb-4">Performance Summary</h3>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    <PerformanceMetric label="Avg Order Value" value={`KES ${(stats.avgOrderValue || 0).toLocaleString()}`} />
                    <PerformanceMetric label="Completion Rate" value={`${(stats.completionRate || 0).toFixed(1)}%`} />
                    <PerformanceMetric label="Total Items" value={stats.totalItems || 0} />
                </div>
            </div>
        </div>
    );
}

// Helper Components
function StatCard({ icon, label, value, color }) {
    const colorClasses = {
        blue: 'from-blue-500 to-blue-600',
        orange: 'from-orange-500 to-orange-600',
        green: 'from-green-500 to-green-600',
        purple: 'from-purple-500 to-purple-600',
    };

    return (
        <div className={`card p-4 bg-gradient-to-r ${colorClasses[color]} text-white`}>
            <div className="mb-2">{icon}</div>
            <div className="text-2xl font-black mb-1">{value}</div>
            <div className="text-xs opacity-90 font-medium uppercase">{label}</div>
        </div>
    );
}

function CategoryRow({ icon, label, businessName, count, status }) {
    return (
        <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
            <div className="flex items-center gap-3">
                <span className="text-2xl">{icon}</span>
                <div>
                    <div className="font-semibold text-gray-800">{label}</div>
                    {businessName && <div className="text-xs text-gray-500">{businessName}</div>}
                </div>
            </div>
            <div className="text-right">
                <div className="font-bold text-blue-600">{count} items</div>
                <div className="text-xs text-green-600">● Active</div>
            </div>
        </div>
    );
}

function ProductCard({ product }) {
    return (
        <div className="card p-4 hover:shadow-md transition-shadow">
            {product.images?.[0] && (
                <img
                    src={product.images[0]}
                    alt={product.name}
                    className="w-full h-32 object-cover rounded-lg mb-3"
                />
            )}
            <h4 className="font-bold text-gray-800 mb-1 truncate">{product.name}</h4>
            <p className="text-xs text-gray-500 mb-2 line-clamp-2">{product.description}</p>
            <div className="flex items-center justify-between">
                <span className="text-lg font-black text-green-600">KES {parseFloat(product.price || 0).toLocaleString()}</span>
                <span className={`text-xs px-2 py-1 rounded-full font-bold ${
                    product.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
                }`}>
                    {product.status}
                </span>
            </div>
            {product.stock !== undefined && (
                <div className="mt-2 text-xs text-gray-600">
                    Stock: <strong>{product.stock}</strong>
                </div>
            )}
        </div>
    );
}

function FastFoodCard({ item }) {
    return (
        <div className="card p-4 hover:shadow-md transition-shadow">
            {item.images?.[0] && (
                <img
                    src={item.images[0]}
                    alt={item.name}
                    className="w-full h-32 object-cover rounded-lg mb-3"
                />
            )}
            <h4 className="font-bold text-gray-800 mb-1 truncate">{item.name}</h4>
            <p className="text-xs text-gray-500 mb-2 line-clamp-2">{item.description}</p>
            <div className="flex items-center justify-between">
                <span className="text-lg font-black text-orange-600">KES {parseFloat(item.price || 0).toLocaleString()}</span>
                <span className={`text-xs px-2 py-1 rounded-full font-bold ${
                    item.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
                }`}>
                    {item.status}
                </span>
            </div>
            {item.preparationMode && (
                <div className="mt-2 text-xs text-gray-600">
                    Mode: <strong>{item.preparationMode}</strong>
                </div>
            )}
        </div>
    );
}

function ServiceCard({ service }) {
    return (
        <div className="card p-4 hover:shadow-md transition-shadow">
            {service.images?.[0] && (
                <img
                    src={service.images[0]}
                    alt={service.name}
                    className="w-full h-32 object-cover rounded-lg mb-3"
                />
            )}
            <h4 className="font-bold text-gray-800 mb-1">{service.name}</h4>
            <p className="text-xs text-gray-500 mb-3 line-clamp-2">{service.description}</p>
            <div className="flex items-center justify-between mb-2">
                <span className="text-lg font-black text-green-600">KES {parseFloat(service.price || 0).toLocaleString()}</span>
                <span className={`text-xs px-2 py-1 rounded-full font-bold ${
                    service.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
                }`}>
                    {service.status}
                </span>
            </div>
            {service.duration && (
                <div className="text-xs text-gray-600">
                    Duration: <strong>{service.duration}</strong>
                </div>
            )}
        </div>
    );
}

function EarningRow({ icon, label, amount, orders }) {
    return (
        <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
            <div className="flex items-center gap-3">
                <span className="text-2xl">{icon}</span>
                <div>
                    <div className="font-semibold text-gray-800">{label}</div>
                    <div className="text-xs text-gray-500">{orders} orders</div>
                </div>
            </div>
            <div className="text-right">
                <div className="font-black text-green-600 text-lg">KES {amount.toLocaleString()}</div>
            </div>
        </div>
    );
}

function PerformanceMetric({ label, value }) {
    return (
        <div className="text-center p-3 bg-gray-50 rounded-lg">
            <div className="text-xs text-gray-500 mb-1">{label}</div>
            <div className="text-xl font-black text-gray-800">{value}</div>
        </div>
    );
}
