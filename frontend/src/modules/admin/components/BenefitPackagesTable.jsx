import React, { useState } from 'react';
import { toast } from 'react-toastify';
import subscriptionService from '@/shared/services/subscriptionService';
import BenefitPackagePoster from '@/shared/components/BenefitPackagePoster';

export default function BenefitPackagesTable({ 
  packages, 
  onEdit, 
  onDuplicate,
  onDelete, 
  loading 
}) {
  const [exportingId, setExportingId] = useState(null);
  const [posterPkg, setPosterPkg] = useState(null);

  const handleExport = async (pkg) => {
    try {
      setExportingId(pkg.id);
      const blob = await subscriptionService.exportBenefitPackage(pkg.id);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${pkg.name.replace(/[^a-z0-9]/gi, '_')}_export.json`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      toast.success('Package exported successfully');
    } catch (err) {
      toast.error('Failed to export package');
    } finally {
      setExportingId(null);
    }
  };

  const getTypeColor = (type) => {
    const colors = {
      meal: 'bg-orange-100 text-orange-800',
      seller: 'bg-blue-100 text-blue-800',
      service: 'bg-green-100 text-green-800',
      laundry: 'bg-purple-100 text-purple-800',
      delivery: 'bg-yellow-100 text-yellow-800',
      premium_customer: 'bg-pink-100 text-pink-800'
    };
    return colors[type] || 'bg-gray-100 text-gray-800';
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (!packages || packages.length === 0) {
    return (
      <div className="text-center py-12">
        <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
        </svg>
        <h3 className="mt-2 text-sm font-medium text-gray-900">No benefit packages</h3>
        <p className="mt-1 text-sm text-gray-500">Get started by creating a new benefit package.</p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden shadow ring-1 ring-black ring-opacity-5 rounded-lg">
      <table className="min-w-full divide-y divide-gray-200">
        <thead className="bg-gray-50">
          <tr>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Package Name
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Type
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Benefits
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Usage
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Status
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Created By
            </th>
            <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="bg-white divide-y divide-gray-100">
          {packages.map((pkg) => (
            <tr key={pkg.id} className="hover:bg-gray-50/60 transition-colors">
              <td className="px-6 py-4">
                <div className="flex flex-col">
                  <span className="text-sm font-semibold text-gray-900">{pkg.name}</span>
                  {pkg.description && (
                    <span className="text-xs text-gray-500 line-clamp-1">{pkg.description}</span>
                  )}
                  {pkg.updatedBy && (
                    <span className="text-xs text-gray-400 mt-1">
                      Updated by {pkg.updater?.name || 'Unknown'}
                    </span>
                  )}
                </div>
              </td>
              <td className="px-6 py-4 whitespace-nowrap">
                <span className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${getTypeColor(pkg.type)}`}>
                  {pkg.type}
                </span>
              </td>
              <td className="px-6 py-4 whitespace-nowrap">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-gray-900">
                    {pkg.benefits?.length || 0}
                  </span>
                  <span className="text-xs text-gray-500">benefits</span>
                </div>
              </td>
              <td className="px-6 py-4">
                {pkg.usageStats ? (
                  <div className="flex flex-col gap-1">
                    {pkg.usageStats.publishedPlans === 0 && pkg.usageStats.draftPlans === 0 ? (
                      <span className="text-xs text-gray-400">Not linked to any plan</span>
                    ) : (
                      <>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-gray-900">
                            {pkg.usageStats.publishedPlans}
                          </span>
                          <span className="text-xs text-gray-500">published</span>
                        </div>
                        {pkg.usageStats.draftPlans > 0 && (
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-medium text-gray-600">
                              {pkg.usageStats.draftPlans}
                            </span>
                            <span className="text-xs text-gray-400">draft</span>
                          </div>
                        )}
                        {pkg.usageStats.activeSubscribers > 0 && (
                          <div className="flex items-center gap-1 text-[11px] text-emerald-700 font-medium">
                            <span>👥</span>
                            <span>{pkg.usageStats.activeSubscribers} subscriber{pkg.usageStats.activeSubscribers > 1 ? 's' : ''}</span>
                          </div>
                        )}
                        {pkg.usageStats.planNames && pkg.usageStats.planNames.length > 0 && (
                          <div className="text-xs text-gray-500 mt-0.5 line-clamp-1" title={pkg.usageStats.planNames.join(', ')}>
                            {pkg.usageStats.planNames.slice(0, 2).join(', ')}
                            {pkg.usageStats.planNames.length > 2 && ` +${pkg.usageStats.planNames.length - 2} more`}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                ) : (
                  <span className="text-xs text-gray-400">No usage data</span>
                )}
              </td>
              <td className="px-6 py-4 whitespace-nowrap">
                <span className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${
                  pkg.isActive ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
                }`}>
                  {pkg.isActive ? 'Active' : 'Inactive'}
                </span>
              </td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                {pkg.creator?.name || 'System'}
              </td>
              <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                <div className="flex items-center justify-end gap-2.5">
                  <button
                    onClick={() => onEdit(pkg)}
                    className="text-blue-600 hover:text-blue-900 font-semibold"
                    title="Edit package"
                  >
                    Edit
                  </button>
                  {onDuplicate && (
                    <button
                      onClick={() => onDuplicate(pkg)}
                      className="text-emerald-600 hover:text-emerald-900 font-semibold"
                      title="Duplicate package"
                    >
                      Duplicate
                    </button>
                  )}
                  <button
                    onClick={() => setPosterPkg(pkg)}
                    className="text-indigo-600 hover:text-indigo-900 font-semibold flex items-center gap-1"
                    title="Export promotional poster"
                  >
                    <span>🖼️</span>
                    <span>Poster</span>
                  </button>
                  <button
                    onClick={() => handleExport(pkg)}
                    disabled={exportingId === pkg.id}
                    className="text-purple-600 hover:text-purple-900 font-semibold disabled:opacity-50"
                    title="Export as JSON data"
                  >
                    {exportingId === pkg.id ? '...' : 'Export'}
                  </button>
                  <button
                    onClick={() => onDelete(pkg)}
                    className="text-red-600 hover:text-red-900 font-semibold"
                    title="Delete package"
                  >
                    Delete
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Benefit Package Marketing Poster Modal */}
      {posterPkg && (
        <BenefitPackagePoster
          pkg={posterPkg}
          onClose={() => setPosterPkg(null)}
          onExportJson={handleExport}
        />
      )}
    </div>
  );
}
