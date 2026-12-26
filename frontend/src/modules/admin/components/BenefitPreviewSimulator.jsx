import React, { useState } from 'react';

export default function BenefitPreviewSimulator({ benefits, packageType }) {
  const [simulationScenario, setSimulationScenario] = useState({
    orderValue: 1000,
    deliveryFee: 100,
    itemCount: 3,
    monthlyOrders: 12
  });

  const simulateBenefits = () => {
    const results = [];
    let totalSavings = 0;

    benefits.forEach(benefit => {
      const result = { 
        name: benefit.featureName || benefit.featureCode, 
        applied: false, 
        savings: 0,
        description: ''
      };

      try {
        const val = benefit.value || {};

        // Simulate based on limitType
        if (benefit.limitType === 'boolean' && val.enabled) {
          if (benefit.featureCode === 'free_delivery') {
            const minOrder = val.conditions?.minOrderValue || 0;
            if (simulationScenario.orderValue >= minOrder) {
              const maxDeliveries = val.maxFreeDeliveries || simulationScenario.monthlyOrders;
              const applicableDeliveries = Math.min(simulationScenario.monthlyOrders, maxDeliveries);
              result.applied = true;
              result.savings = simulationScenario.deliveryFee * applicableDeliveries;
              result.description = `Free delivery on ${applicableDeliveries} orders × KES ${simulationScenario.deliveryFee}`;
            } else {
              result.description = `Minimum order KES ${minOrder} required (current: KES ${simulationScenario.orderValue})`;
            }
          } else {
            result.applied = true;
            result.description = 'Feature enabled';
          }
        }

        if (benefit.limitType === 'rate') {
          const discount = val.discountPercent || 0;
          const minOrder = val.conditions?.minOrderValue || 0;
          const maxDiscount = val.maxDiscount || Infinity;
          const limit = val.limit || simulationScenario.monthlyOrders;

          if (simulationScenario.orderValue >= minOrder) {
            const applicableOrders = Math.min(simulationScenario.monthlyOrders, limit);
            let savingsPerOrder = (simulationScenario.orderValue * discount) / 100;
            savingsPerOrder = Math.min(savingsPerOrder, maxDiscount);
            result.applied = true;
            result.savings = savingsPerOrder * applicableOrders;
            result.description = `${discount}% discount on ${applicableOrders} orders = KES ${savingsPerOrder.toFixed(2)} per order`;
          } else {
            result.description = `Minimum order KES ${minOrder} required`;
          }
        }

        if (benefit.limitType === 'counter') {
          const count = val.limit || 0;
          const maxValue = val.maxMealValue || simulationScenario.orderValue;
          result.applied = true;
          result.savings = count * maxValue;
          result.description = `${count} free items/services worth up to KES ${maxValue} each`;
        }

        if (benefit.limitType === 'value') {
          const amount = val.amount || 0;
          const unit = val.unit || 'KES';
          result.applied = true;
          result.savings = unit === 'KES' ? amount : 0;
          result.description = `${amount} ${unit} value`;
        }

        totalSavings += result.savings;
        results.push(result);
      } catch (err) {
        results.push({ 
          ...result, 
          description: 'Configuration error' 
        });
      }
    });

    return { results, totalSavings };
  };

  const { results, totalSavings } = simulateBenefits();
  const monthlyCost = simulationScenario.orderValue * simulationScenario.monthlyOrders;
  const effectiveCost = monthlyCost - totalSavings;
  const savingsPercent = monthlyCost > 0 ? ((totalSavings / monthlyCost) * 100).toFixed(1) : 0;

  return (
    <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-xl p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-bold text-gray-900">💡 Benefit Preview Simulator</h3>
        <span className="text-xs text-gray-500">
          Simulates how benefits apply to real scenarios
        </span>
      </div>

      {/* Simulation Inputs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 bg-white rounded-lg p-4 shadow-sm">
        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-1">
            Order Value (KES)
          </label>
          <input
            type="number"
            value={simulationScenario.orderValue}
            onChange={(e) => setSimulationScenario(prev => ({ 
              ...prev, 
              orderValue: parseInt(e.target.value) || 0 
            }))}
            className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-1">
            Delivery Fee (KES)
          </label>
          <input
            type="number"
            value={simulationScenario.deliveryFee}
            onChange={(e) => setSimulationScenario(prev => ({ 
              ...prev, 
              deliveryFee: parseInt(e.target.value) || 0 
            }))}
            className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-1">
            Items per Order
          </label>
          <input
            type="number"
            value={simulationScenario.itemCount}
            onChange={(e) => setSimulationScenario(prev => ({ 
              ...prev, 
              itemCount: parseInt(e.target.value) || 0 
            }))}
            className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-1">
            Monthly Orders
          </label>
          <input
            type="number"
            value={simulationScenario.monthlyOrders}
            onChange={(e) => setSimulationScenario(prev => ({ 
              ...prev, 
              monthlyOrders: parseInt(e.target.value) || 0 
            }))}
            className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
          />
        </div>
      </div>

      {/* Results */}
      <div className="space-y-3">
        <h4 className="text-sm font-bold text-gray-700">Benefit Applications:</h4>
        {results.length === 0 ? (
          <p className="text-sm text-gray-500 italic">No benefits to simulate</p>
        ) : (
          <div className="space-y-2">
            {results.map((result, index) => (
              <div 
                key={index}
                className={`flex items-start justify-between p-3 rounded-lg ${
                  result.applied ? 'bg-green-50 border border-green-200' : 'bg-gray-50 border border-gray-200'
                }`}
              >
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className={`text-sm font-semibold ${
                      result.applied ? 'text-green-900' : 'text-gray-600'
                    }`}>
                      {result.applied ? '✅' : '⚠️'} {result.name}
                    </span>
                  </div>
                  <p className="text-xs text-gray-600 mt-1">{result.description}</p>
                </div>
                {result.savings > 0 && (
                  <span className="text-sm font-bold text-green-600 ml-4">
                    +KES {result.savings.toFixed(2)}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Summary */}
      <div className="bg-white rounded-lg p-4 shadow-md border-2 border-blue-200">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <span className="text-xs text-gray-500">Monthly Cost (Before)</span>
            <p className="text-lg font-bold text-gray-900">KES {monthlyCost.toLocaleString()}</p>
          </div>
          <div>
            <span className="text-xs text-gray-500">Total Monthly Savings</span>
            <p className="text-lg font-bold text-green-600">KES {totalSavings.toLocaleString()}</p>
          </div>
          <div>
            <span className="text-xs text-gray-500">Effective Cost (After)</span>
            <p className="text-lg font-bold text-blue-600">KES {effectiveCost.toLocaleString()}</p>
          </div>
          <div>
            <span className="text-xs text-gray-500">Savings Percentage</span>
            <p className="text-lg font-bold text-purple-600">{savingsPercent}%</p>
          </div>
        </div>
      </div>

      <div className="text-xs text-gray-500 italic">
        * This is a simulation based on the configured scenario. Actual savings may vary based on usage patterns and benefit terms.
      </div>
    </div>
  );
}
