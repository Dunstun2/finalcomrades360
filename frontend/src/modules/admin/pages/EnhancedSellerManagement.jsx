import React from 'react';
import AdvancedSellersTable from '../components/AdvancedSellersTable';

export default function EnhancedSellerManagement() {
    return (
        <div className="space-y-6 p-6">
            {/* Header */}
            <div className="bg-gradient-to-r from-orange-500 to-pink-500 rounded-2xl shadow-lg p-6 text-white">
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-3xl font-black mb-2">🏪 Seller Management</h1>
                        <p className="text-white/90">Unified dashboard with analytics, sellers, and detailed insights</p>
                    </div>
                    <div className="text-5xl">🛍️</div>
                </div>
            </div>

            {/* Unified Seller Table (includes analytics, filters, table, and inline expandable details) */}
            <AdvancedSellersTable />
        </div>
    );
}
