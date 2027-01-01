import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import subscriptionService from '@/shared/services/subscriptionService';
import { toast } from 'react-toastify';
import LoadingSpinner from '@/shared/components/LoadingSpinner';

export default function CustomerBenefitPackages() {
  const navigate = useNavigate();

  const [availablePackages, setAvailablePackages] = useState([]);
  const [mealPlans,         setMealPlans]         = useState([]);
  const [loading,           setLoading]           = useState(true);
  const [expandedPkgId,     setExpandedPkgId]     = useState(null);
  const [detailsModalPkg,   setDetailsModalPkg]   = useState(null);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [packagesRes, plansRes] = await Promise.all([
        subscriptionService.getAvailablePackages(),
        subscriptionService.getPlans('meal'),
      ]);
      setAvailablePackages(packagesRes || []);
      const publishedPlans = (plansRes || []).filter(p => p.status === 'Published' && p.isVisible);
      setMealPlans(publishedPlans);
    } catch (err) {
      console.error('Failed to load benefit packages:', err);
      toast.error('Failed to load available benefit packages');
    } finally {
      setLoading(false);
    }
  };

  const describeBenefit = (benefit) => {
    const name = benefit.feature?.name || benefit.featureName || benefit.featureCode || 'This feature';
    const val = benefit.value || {};

    if (benefit.limitType === 'counter') {
      const limit = val.limit ?? 0;
      const period = val.resetPeriod || 'monthly';
      const periodText = period === 'daily' ? 'day' : period === 'weekly' ? 'week' : 'month';
      return `The subscriber gets ${limit} ${name} every ${periodText}.`;
    }

    if (benefit.limitType === 'value') {
      const amount = val.amount ?? 0;
      const unit = val.unit || 'KES';
      return `The subscriber receives ${amount} ${unit} as ${name}.`;
    }

    if (benefit.limitType === 'rate') {
      const pct = val.discountPercent ?? 0;
      const minOrder = val.conditions?.minOrderValue;
      const maxLimit = val.maxDiscount;
      const limit = val.limit;
      const period = val.resetPeriod || 'monthly';
      const periodText = period === 'daily' ? 'day' : period === 'weekly' ? 'week' : 'month';

      let parts = [`The subscriber receives a ${pct}% ${name}`];
      if (minOrder > 0) parts.push(`on orders over ${minOrder} KES`);
      if (maxLimit > 0) parts.push(`up to a maximum discount of ${maxLimit} KES`);
      if (limit > 0) parts.push(`, limited to ${limit} times per ${periodText}`);
      else parts.push(`, with unlimited usage`);
      return parts.join(' ') + '.';
    }

    if (benefit.limitType === 'boolean') {
      const enabled = val.enabled ?? true;
      if (!enabled) return `${name} is currently disabled.`;

      if (benefit.featureCode === 'free_delivery' || benefit.feature?.code === 'free_delivery') {
        const minOrder = val.conditions?.minOrderValue;
        const maxDeliveries = val.maxFreeDeliveries;
        const period = val.resetPeriod || 'monthly';
        let msg = `The subscriber gets free delivery`;
        if (minOrder > 0) msg += ` on orders over ${minOrder} KES`;
        if (maxDeliveries > 0) msg += `, limited to ${maxDeliveries} times per ${period === 'daily' ? 'day' : period === 'weekly' ? 'week' : 'month'}`;
        else msg += `, with unlimited usage`;
        return msg + '.';
      }

      const category = benefit.category || benefit.feature?.category || '';
      if (category === 'Support') {
        const rt = val.responseTime;
        const ch = Array.isArray(val.supportChannels) ? val.supportChannels.join(', ') : val.supportChannels;
        let msg = `The subscriber has Priority Support enabled`;
        if (rt || ch) msg += ` (`;
        if (rt) msg += `Response time: ${rt}`;
        if (rt && ch) msg += `, `;
        if (ch) msg += `Channels: ${ch}`;
        if (rt || ch) msg += `)`;
        return msg + '.';
      }
      return `${name} is enabled.`;
    }

    return name;
  };

  const formatBulletBenefit = (benefit) => {
    const name = benefit.feature?.name || benefit.featureName || benefit.featureCode || 'Feature';
    const code = benefit.featureCode || benefit.feature?.code || '';
    const val = benefit.value || {};

    if (code === 'free_meals') {
      return `${val.limit || 0} Free Meals${val.maxMealValue ? ` (up to KES ${val.maxMealValue} each)` : ''}`;
    }

    if (code === 'free_delivery') {
      let desc = 'Free Delivery';
      if (val.maxFreeDeliveries || val.limit) desc += ` (Up to ${val.maxFreeDeliveries || val.limit})`;
      if (val.conditions?.minOrderValue || val.minOrderValue) desc += ` (Min: KES ${val.conditions?.minOrderValue || val.minOrderValue})`;
      return desc;
    }

    if (code === 'reduced_delivery_fee') {
      return `${val.discountPercent || val.amount || 0}% Off Delivery`;
    }

    if (code === 'meal_discount' || code === 'disc' || benefit.limitType === 'rate') {
      let desc = `${val.discountPercent || val.amount || 0}% Off ${name}`;
      if (val.conditions?.minOrderValue || val.minOrderValue) desc += ` (Min: KES ${val.conditions?.minOrderValue || val.minOrderValue})`;
      return desc;
    }

    if (code === 'cashback_orders') {
      return `${val.cashbackPercent || val.amount || 0}% Cashback on Orders`;
    }

    if (benefit.limitType === 'value') {
      return `${val.amount || 0} ${val.unit || 'KES'} ${name}`;
    }

    if (benefit.limitType === 'counter') {
      return `${val.limit || 0} ${name} / ${val.resetPeriod || 'month'}`;
    }

    return name;
  };

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-gray-50">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-4 px-3 sm:py-8 sm:px-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Back Button */}
        <div>
          <button
            type="button"
            onClick={() => navigate('/customer')}
            className="inline-flex items-center gap-2 text-gray-600 hover:text-gray-900 bg-white hover:bg-gray-100 border border-gray-200 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all shadow-sm"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            <span>Back to Dashboard</span>
          </button>
        </div>

        {/* Header */}
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 mb-2">
            Available Benefit Packages
          </h1>
          <p className="text-sm sm:text-base text-gray-600">
            Review packages that apply discounts, cashback, free food, or free delivery to your custom meal schedule.
          </p>
        </div>

        {/* Navigation Tabs: unified single-row, scrollable — no 2x2 grid wrap at any screen size */}
        <div className="mb-6 pb-2 border-b border-gray-200">
          <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide flex-nowrap">
            <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => navigate('/customer/meal-plans')}
                className="px-3 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 text-gray-600 hover:text-gray-900 hover:bg-gray-200/60 whitespace-nowrap"
              >
                <span>🍽️</span>
                <span>Available Meal Plans ({mealPlans.length})</span>
              </button>
              <button
                type="button"
                className="px-3 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 bg-white text-blue-600 shadow-sm cursor-default whitespace-nowrap"
              >
                <span>💎</span>
                <span>Benefit Packages ({availablePackages.length})</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/customer/subscriptions')}
                className="px-3 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 text-gray-600 hover:text-gray-900 hover:bg-gray-200/60 whitespace-nowrap"
              >
                <span>📋</span>
                <span>Subscribed Plans</span>
              </button>
            </div>
            <button
              onClick={() => navigate('/customer/meal-plans/create')}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-blue-600 text-white text-xs font-bold rounded-xl hover:bg-blue-700 transition-colors shadow-sm shrink-0 whitespace-nowrap ml-auto"
            >
              <span>+</span>
              <span>Build Custom Plan</span>
            </button>
          </div>
        </div>


        {/* Packages Grid using Clean Card Design */}
        {availablePackages.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center shadow-sm">
            <div className="text-4xl mb-3">💎</div>
            <h3 className="text-lg font-bold text-gray-800 mb-1">No Benefit Packages Available Yet</h3>
            <p className="text-sm text-gray-500 mb-6">Check back soon as new packages and discount bundles are added.</p>
            <button
              onClick={() => navigate('/customer/meal-plans')}
              className="px-5 py-2.5 bg-blue-600 text-white font-semibold rounded-xl hover:bg-blue-700 text-sm"
            >
              Browse Existing Meal Plans
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {availablePackages.map((pkg) => {
              const isExpanded = expandedPkgId === pkg.id;
              const plansUsingPkg = mealPlans.filter(
                (p) => String(p.benefitPackageId) === String(pkg.id) || p.benefitPackage?.id === pkg.id
              );

              return (
                <div
                  key={pkg.id}
                  className="border border-gray-200 rounded-xl p-5 bg-white shadow-sm hover:shadow-md transition-all flex flex-col h-full justify-between"
                >
                  <div>
                    {/* Header: Name + Badge */}
                    <div className="flex justify-between items-start gap-2 mb-1.5">
                      <h4 className="font-bold text-base sm:text-lg text-gray-900">{pkg.name}</h4>
                      <span className="text-xs font-bold text-blue-600 bg-blue-50 px-2.5 py-0.5 rounded-full whitespace-nowrap">
                        {pkg.price > 0 ? `KES ${pkg.price}` : 'Free'}
                      </span>
                    </div>

                    {/* Subtitle / Description */}
                    <p className="text-xs text-gray-500 mb-4 min-h-[1.25rem]">
                      {pkg.description || 'Save with Us'}
                    </p>

                    {/* Benefit Highlight Bullet Items */}
                    <div className="space-y-2 mb-4">
                      {(pkg.benefits || []).map((benefit, bIdx) => (
                        <div key={bIdx} className="flex items-start gap-2 text-xs sm:text-sm text-gray-700 font-medium">
                          <span className="text-blue-600 font-bold">✓</span>
                          <span>{formatBulletBenefit(benefit)}</span>
                        </div>
                      ))}
                      {(!pkg.benefits || pkg.benefits.length === 0) && (
                        <p className="text-xs text-gray-400 italic">No specific perks attached</p>
                      )}
                    </div>

                    {/* Detailed sentence descriptions if expanded */}
                    {isExpanded && pkg.benefits?.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-gray-100 bg-blue-50/40 rounded-xl p-3.5 space-y-2">
                        <h5 className="text-[10px] font-black text-blue-900 uppercase tracking-wider mb-1">
                          Full Specifications:
                        </h5>
                        {pkg.benefits.map((benefit, bIdx) => (
                          <div
                            key={bIdx}
                            className="text-xs text-blue-950/80 leading-relaxed pl-2 border-l-2 border-blue-300"
                          >
                            • {describeBenefit(benefit)}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Pre-bundled Plans Pill Links */}
                    {plansUsingPkg.length > 0 && (
                      <div className="mt-3 pt-2.5 border-t border-gray-100">
                        <p className="text-[11px] font-semibold text-gray-500 mb-1.5">
                          Already bundled in plans:
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {plansUsingPkg.map((p) => (
                            <button
                              key={p.id}
                              onClick={() => navigate('/customer/meal-plans')}
                              className="text-[11px] bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold px-2 py-0.5 rounded-lg border border-blue-200 transition-colors"
                            >
                              🍽️ {p.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="mt-5 pt-3 border-t border-gray-100 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setDetailsModalPkg(pkg)}
                      className="flex-1 py-2 bg-gray-50 hover:bg-gray-100 text-gray-700 rounded-lg text-xs font-semibold border border-gray-200 transition-colors shadow-sm whitespace-nowrap flex items-center justify-center gap-1"
                    >
                      <span>🔍</span>
                      <span>View Details</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/customer/meal-plans/create?packageId=${pkg.id}`)}
                      className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold transition-colors shadow-sm whitespace-nowrap flex items-center justify-center gap-1"
                    >
                      <span>✓</span>
                      <span>Apply Package</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* View Details Modal */}
        {detailsModalPkg && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl relative space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-xl font-black text-gray-900">{detailsModalPkg.name}</h3>
                    <span className="text-xs font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">
                      {detailsModalPkg.price > 0 ? `KES ${detailsModalPkg.price}` : 'Free'}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">{detailsModalPkg.description || 'Save with Us'}</p>
                </div>
                <button
                  onClick={() => setDetailsModalPkg(null)}
                  className="text-gray-400 hover:text-gray-600 p-1 rounded-lg text-lg font-bold"
                >
                  ✕
                </button>
              </div>

              <div>
                <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">
                  Included Benefits & Terms
                </h4>
                <div className="space-y-2">
                  {(detailsModalPkg.benefits || []).map((benefit, idx) => {
                    const name = benefit.feature?.name || benefit.featureName || benefit.featureCode || 'Feature';
                    return (
                      <div key={idx} className="bg-gray-50 rounded-xl p-3 border border-gray-100">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-blue-600 font-bold">✓</span>
                          <span className="text-xs font-bold text-gray-900">{name}</span>
                          <span className="text-[10px] text-gray-400 bg-white px-2 py-0.5 rounded border border-gray-200">
                            {benefit.limitType}
                          </span>
                        </div>
                        <p className="text-xs text-gray-600 pl-5 leading-relaxed">
                          {describeBenefit(benefit)}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  onClick={() => setDetailsModalPkg(null)}
                  className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl text-xs sm:text-sm"
                >
                  Close
                </button>
                <button
                  onClick={() => {
                    setDetailsModalPkg(null);
                    navigate(`/customer/meal-plans/create?packageId=${detailsModalPkg.id}`);
                  }}
                  className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs sm:text-sm shadow-md"
                >
                  ✓ Apply to Meal Plan
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
