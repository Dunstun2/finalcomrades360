import React from 'react';
import FastFoodWorkerManagement from '../components/FastFoodWorkerManagement';

const Workers = () => {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="bg-white rounded-2xl shadow-xs border border-gray-100 p-6">
        <h1 className="text-2xl font-extrabold text-gray-900 tracking-tight flex items-center gap-2.5">
          <span>👨‍🍳</span>
          <span>FastFood Kitchen Workers</span>
        </h1>
        <p className="text-sm text-gray-500 mt-1.5">
          Assign kitchen staff to specific fastfood items. Assigned workers receive real-time order alerts and manage meal preparation from their dedicated dashboard.
        </p>
      </div>
      
      <FastFoodWorkerManagement />
    </div>
  );
};

export default Workers;
