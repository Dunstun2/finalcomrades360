import React, { useEffect, useState } from 'react';
import { adminApi } from '@/shared/services/api';
import { toast } from 'react-toastify';

export default function SellerAnalyticsDashboard() {
    const [analytics, setAnalytics] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        loadAnalytics();
    }, []);

    const loadAnalytics = async () => {
        try {
            setLoading(true);
            const response = await adminApi.getSellerAnalytics();
            setAnalytics(response.data.analytics);
        } catch (error) {
            toast.error('Failed to load seller analytics');
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center p-10">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-orange-500"></div>
            </div>
        );
    }

    if (!analytics) {
        return (
            <div className="card p-6 text-center text-gray-600">
                No analytics data available
            </div>
        );
    }

    return (
        <div className="space-y-6">
            {/* Overview Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                    icon="🏪"
                    label="Total Sellers"
                    value={analytics.totalSellers}
                    color="blue"
                />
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
                <StatCard
                    icon="🚫"
                    label="Suspended"
                    value={analytics.suspendedSellers}
                    color="red"
                />
            </div>

            {/* Top Sellers Table */}
            <div className="card">
                <div className="p-6 border-b border-gray-100">
                    <h2 className="text-xl font-bold text-gray-800">🏆 Top Performing Sellers</h2>
                    <p className="text-sm text-gray-500 mt-1">Sellers with highest sales volume</p>
                </div>

                <div className="overflow-x-auto">
                    <table className="min-w-full text-sm">
                        <thead>
                            <tr className="bg-gray-50 text-gray-500 text-xs font-bold uppercase tracking-wider">
                                <th className="p-4 text-left">Rank</th>
                                <th className="p-4 text-left">Seller</th>
                                <th className="p-4 text-left">Business Name</th>
                                <th className="p-4 text-right">Total Orders</th>
                                <th className="p-4 text-right">Total Sales (KES)</th>
                            </tr>
                        </thead>
                        <tbody>
                            {analytics.topSellers && analytics.topSellers.length > 0 ? (
                                analytics.topSellers.map((item, index) => (
                                    <tr key={item.seller?.id || index} className="border-b hover:bg-gray-50 transition-colors">
                                        <td className="p-4">
                                            <div className="flex items-center justify-center w-8 h-8 rounded-full bg-gradient-to-br from-orange-400 to-pink-500 text-white font-black">
                                                {index + 1}
                                            </div>
                                        </td>
                                        <td className="p-4">
                                            <div className="font-semibold text-gray-800">{item.seller?.name}</div>
                                            <div className="text-xs text-gray-500">{item.seller?.email}</div>
                                        </td>
                                        <td className="p-4 text-gray-600 italic">
                                            {item.seller?.businessName || 'N/A'}
                                        </td>
                                        <td className="p-4 text-right font-bold text-blue-600">
                                            {item.totalOrders.toLocaleString()}
                                        </td>
                                        <td className="p-4 text-right font-bold text-green-600">
                                            KES {parseFloat(item.totalSales).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan="5" className="p-8 text-center text-gray-500">
                                        No top sellers data available
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}

function StatCard({ icon, label, value, color, subtitle }) {
    const colorClasses = {
        blue: 'bg-blue-50 text-blue-600 border-blue-200',
        green: 'bg-green-50 text-green-600 border-green-200',
        purple: 'bg-purple-50 text-purple-600 border-purple-200',
        red: 'bg-red-50 text-red-600 border-red-200',
        orange: 'bg-orange-50 text-orange-600 border-orange-200',
    };

    return (
        <div className={`card p-6 border-2 ${colorClasses[color]}`}>
            <div className="flex items-center justify-between mb-2">
                <span className="text-3xl">{icon}</span>
                <span className="text-xs font-bold uppercase tracking-wider opacity-60">{label}</span>
            </div>
            <div className="text-3xl font-black mb-1">{value?.toLocaleString() || 0}</div>
            {subtitle && <div className="text-xs opacity-75 font-medium">{subtitle}</div>}
        </div>
    );
}
