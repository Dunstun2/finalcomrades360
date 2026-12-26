import React, { useMemo } from 'react';
import { formatScheduleDateTime, formatTime12 } from '@/shared/utils/scheduleDateTime';

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

const parseScheduleString = (str) => {
  if (!str) return { dateStr: '', shortTimeStr: '' };
  const parts = str.trim().split(' ');
  if (parts.length >= 2) {
    const day = parts[0];
    const time = parts.slice(1).join(' ');
    return formatScheduleDateTime(day, time);
  }
  return formatScheduleDateTime(str);
};

/**
 * SavedCostProjectionTable - Displays pre-calculated cost projection snapshot
 * 
 * When startDate is provided (e.g. from subscription.startDate), it anchors the schedule
 * to the subscription's start date and displays actual, chronological delivery dates.
 * 
 * Props:
 * - snapshot: The costProjectionSnapshot object from the subscription
 * - startDate: Optional subscription start date to anchor delivery calendar dates
 * - title: Optional title override
 * - description: Optional description override
 */
export default function SavedCostProjectionTable({ snapshot, startDate, occurrences = [], title, description }) {
  if (!snapshot || !snapshot.rows || snapshot.rows.length === 0) {
    return (
      <div className="mt-6 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
        <p className="text-sm text-yellow-700">No cost projection data available for this subscription.</p>
      </div>
    );
  }

  const { rows, totals, benefitsApplied, billingCycle } = snapshot;
  const hasSavings = totals?.totalSavings > 0;

  // Helper to determine delivery status of a meal row against occurrences
  const getRowDeliveryStatus = (row) => {
    if (!occurrences || occurrences.length === 0) return null;

    // Get YYYY-MM-DD from row.dt.deliveryDate or parse dateStr
    let rowYMD = null;
    if (row.dt?.deliveryDate instanceof Date && !isNaN(row.dt.deliveryDate.getTime())) {
      const y = row.dt.deliveryDate.getFullYear();
      const m = String(row.dt.deliveryDate.getMonth() + 1).padStart(2, '0');
      const d = String(row.dt.deliveryDate.getDate()).padStart(2, '0');
      rowYMD = `${y}-${m}-${d}`;
    } else if (row.dt?.dateStr) {
      const p = new Date(row.dt.dateStr);
      if (!isNaN(p.getTime())) {
        const y = p.getFullYear();
        const m = String(p.getMonth() + 1).padStart(2, '0');
        const d = String(p.getDate()).padStart(2, '0');
        rowYMD = `${y}-${m}-${d}`;
      }
    }

    const rowItemNames = (row.items || []).map(i => (i.name || '').toLowerCase().trim());
    const rowTime = (row.timeRaw || row.dt?.shortTimeStr || '').toLowerCase().replace(/[^0-9:]/g, '');

    const matched = occurrences.find(occ => {
      const occRaw = occ.date || occ.scheduledDate || occ.deliveryDate;
      if (rowYMD && occRaw) {
        const occYMD = String(occRaw).substring(0, 10);
        if (rowYMD !== occYMD) return false;
      }

      const occItemName = (
        occ.schedule?.preferredFastFoodItem?.name ||
        occ.order?.items?.[0]?.name ||
        occ.order?.orderItems?.[0]?.name ||
        ''
      ).toLowerCase().trim();

      if (occItemName && rowItemNames.length > 0) {
        const matches = rowItemNames.some(rn => rn.includes(occItemName) || occItemName.includes(rn));
        if (!matches) return false;
      }

      const occTime = String(occ.schedule?.preferredTime || '').replace(/[^0-9:]/g, '');
      if (occTime && rowTime && !rowTime.includes(occTime) && !occTime.includes(rowTime)) {
        return false;
      }

      return true;
    });

    return matched ? (matched.status || matched.order?.status || 'scheduled') : null;
  };

  const renderStatusBadge = (status) => {
    if (status === 'delivered') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black uppercase tracking-wide bg-emerald-100 text-emerald-800 border border-emerald-300 shadow-2xs">
          <span className="text-sm font-bold text-emerald-600">✓</span>
          <span>Delivered</span>
        </span>
      );
    }
    if (status === 'skipped') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-50 text-amber-800 border border-amber-200">
          <span>⏭️</span>
          <span>Skipped</span>
        </span>
      );
    }
    if (status === 'scheduled') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-blue-50 text-blue-700 border border-blue-200">
          <span>⏳</span>
          <span>Scheduled</span>
        </span>
      );
    }
    return <span className="text-gray-400 text-xs font-medium">—</span>;
  };


  // Process rows into chronological order anchored to startDate
  const processedRows = useMemo(() => {
    if (!rows || rows.length === 0) return [];
    if (!startDate) {
      return rows.map((r, i) => ({
        ...r,
        originalIndex: i,
        dt: parseScheduleString(r.schedule)
      }));
    }

    const rawDate = new Date(startDate);
    if (isNaN(rawDate.getTime())) {
      return rows.map((r, i) => ({
        ...r,
        originalIndex: i,
        dt: parseScheduleString(r.schedule)
      }));
    }

    // Local calendar normalization for consistent day counting
    const startYear = rawDate.getFullYear();
    const startMonth = rawDate.getMonth();
    const startDay = rawDate.getDate();
    const startDayIdx = new Date(startYear, startMonth, startDay).getDay();

    return rows.map((row, i) => {
      const parts = (row.schedule || '').trim().split(' ');
      const dayName = parts[0]?.toLowerCase();
      const timeRaw = parts.slice(1).join(' ');

      // If slot already contains a full date (YYYY-MM-DD)
      if (dayName && (dayName.includes('-') || dayName.includes('/'))) {
        return {
          ...row,
          originalIndex: i,
          offsetDays: 0,
          timeRaw,
          dt: parseScheduleString(row.schedule)
        };
      }

      const dayIdx = DAY_NAMES.indexOf(dayName);
      if (dayIdx === -1) {
        return {
          ...row,
          originalIndex: i,
          offsetDays: 999,
          timeRaw,
          dt: parseScheduleString(row.schedule)
        };
      }

      // Exact day offset in cycle starting on subscription start date
      const offsetDays = (dayIdx - startDayIdx + 7) % 7;
      const deliveryDate = new Date(startYear, startMonth, startDay + offsetDays);

      const weekdayShort = deliveryDate.toLocaleDateString('en-US', { weekday: 'short' });
      const monthShort = deliveryDate.toLocaleDateString('en-US', { month: 'short' });
      const dayNum = deliveryDate.getDate();
      const yearNum = deliveryDate.getFullYear();
      const dateStr = `${weekdayShort}, ${monthShort} ${dayNum}, ${yearNum}`;
      const shortTimeStr = formatTime12(timeRaw);

      return {
        ...row,
        originalIndex: i,
        offsetDays,
        timeRaw,
        dt: {
          dateStr,
          shortTimeStr,
          dayOfWeek: weekdayShort,
          deliveryDate,
          isSpecificDate: true
        }
      };
    }).sort((a, b) => {
      if (a.offsetDays !== b.offsetDays) return a.offsetDays - b.offsetDays;
      return (a.timeRaw || '').localeCompare(b.timeRaw || '');
    });
  }, [rows, startDate]);

  return (
    <div className="mt-6 border-t pt-5">
      <h4 className="text-sm font-bold text-gray-800 mb-1">
        {title || "📊 Schedule & Projected Cost"}
      </h4>
      <p className="text-xs text-gray-500 mb-3">
        {description || `Breakdown of your scheduled meals and costs per ${billingCycle || 'cycle'}.`}
      </p>
      
      {/* ===== DESKTOP TABLE (hidden on mobile) ===== */}
      <div className="hidden sm:block overflow-x-auto rounded-lg border border-gray-200">
        <table className="min-w-full divide-y divide-gray-200 text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 whitespace-nowrap">📅 Delivery Date & Time</th>
              <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 whitespace-nowrap">Item</th>
              <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 whitespace-nowrap">Base Food</th>
              <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 whitespace-nowrap">Delivery</th>
              <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 whitespace-nowrap">Benefits Applied</th>
              <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 whitespace-nowrap">Final Cost</th>
              <th className="px-3 py-2 text-center text-xs font-semibold text-gray-600 whitespace-nowrap">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 bg-white">
            {processedRows.map((row, idx) => {
              const dt = row.dt;
              return (
                <tr key={idx}>
                  <td className="px-3 py-2 text-xs text-gray-700 align-top whitespace-nowrap">
                    <div className="font-bold text-gray-900 flex items-center gap-1">
                      <span>📅</span> {dt.dateStr}
                    </div>
                    <div className="text-[11px] text-gray-500 flex items-center gap-1 mt-0.5 font-medium">
                      <span>⏰</span> {dt.shortTimeStr}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-xs font-medium text-gray-900 align-top">
                    {row.items.map((item, itemIdx) => (
                      <div key={itemIdx}>
                        {item.name}
                        {item.quantity > 1 && (
                          <span className="ml-1 text-gray-400 font-normal">×{item.quantity}</span>
                        )}
                      </div>
                    ))}
                  </td>
                  <td className="px-3 py-2 text-xs text-gray-500 text-right align-top">
                    {row.items.map((item, itemIdx) => (
                      <div key={itemIdx}>KES {item.totalPrice.toFixed(0)}</div>
                    ))}
                  </td>
                  <td className="px-3 py-2 text-xs text-gray-500 text-right align-top">
                    KES {row.baseDeliveryFee.toFixed(0)}
                  </td>
                  <td className="px-3 py-2 text-xs align-top">
                    {row.benefitsApplied.map((benefit, benefitIdx) => (
                      <span
                        key={benefitIdx}
                        className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium mr-1 mt-1 ${
                          benefit === 'None'
                            ? 'text-gray-400 italic'
                            : benefit.includes('Free Meal')
                            ? 'bg-green-100 text-green-800'
                            : benefit.includes('Delivery')
                            ? 'bg-purple-100 text-purple-800'
                            : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {benefit}
                      </span>
                    ))}
                  </td>
                  <td className="px-3 py-2 text-xs font-bold text-gray-900 text-right align-top">
                    KES {row.finalTotal.toFixed(0)}
                  </td>
                  <td className="px-3 py-2 text-center align-middle whitespace-nowrap">
                    {renderStatusBadge(getRowDeliveryStatus(row))}
                  </td>
                </tr>
              );
            })}
            
            {/* Raw Totals Row */}
            {totals && (
              <tr className="bg-gray-50 border-t-2 border-gray-200">
                <td colSpan="2" className="px-3 py-2 text-xs font-semibold text-gray-600 text-right">
                  Raw Totals:
                </td>
                <td className="px-3 py-2 text-xs font-semibold text-gray-600 text-right">
                  KES {totals.rawFoodCost?.toFixed(0) || 0}
                </td>
                <td className="px-3 py-2 text-xs font-semibold text-gray-600 text-right">
                  KES {totals.rawDeliveryFee?.toFixed(0) || 0}
                </td>
                <td />
                <td className="px-3 py-2 text-xs font-semibold text-gray-600 text-right">
                  KES {totals.rawTotal?.toFixed(0) || 0}
                </td>
                <td />
              </tr>
            )}

            {/* Benefit Savings Row (if applicable) */}
            {hasSavings && (
              <tr className="bg-green-50 border-t border-gray-200">
                <td colSpan="2" className="px-3 py-2 text-xs font-medium text-green-700 text-right">
                  Benefit Savings:
                </td>
                <td className="px-3 py-2 text-xs font-medium text-green-700 text-right">
                  - KES {totals.foodSavings?.toFixed(0) || 0}
                </td>
                <td className="px-3 py-2 text-xs font-medium text-green-700 text-right">
                  - KES {totals.deliverySavings?.toFixed(0) || 0}
                </td>
                <td />
                <td className="px-3 py-2 text-xs font-medium text-green-700 text-right">
                  - KES {totals.totalSavings?.toFixed(0) || 0}
                </td>
                <td />
              </tr>
            )}

            {/* Final Totals Row */}
            {totals && (
              <tr className="bg-blue-50/70 border-t-2 border-blue-200 font-bold">
                <td colSpan="2" className="px-3 py-2.5 text-xs font-bold text-blue-900 text-right">
                  Final Totals (Entire Schedule):
                </td>
                <td className="px-3 py-2.5 text-xs font-bold text-blue-900 text-right">
                  KES {totals.finalFoodCost?.toFixed(0) || 0}
                </td>
                <td className="px-3 py-2.5 text-xs font-bold text-blue-900 text-right">
                  KES {totals.finalDeliveryFee?.toFixed(0) || 0}
                </td>
                <td />
                <td className="px-3 py-2.5 text-xs font-black text-blue-900 text-right">
                  KES {totals.finalTotal?.toFixed(0) || 0}
                </td>
                <td />
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* ===== MOBILE CARD LAYOUT (visible only on mobile) ===== */}
      <div className="sm:hidden space-y-3">
        {processedRows.map((row, idx) => {
          const dt = row.dt;
          return (
            <div key={idx} className="bg-white rounded-lg border border-gray-200 overflow-hidden">
              {/* Card Header - Schedule date & time */}
              <div className="bg-gray-50 px-3 py-2 border-b border-gray-200 flex items-start justify-between gap-2">
                <div className="flex flex-col">
                  <span className="text-xs font-bold text-gray-900 flex items-center gap-1">
                    <span>📅</span> {dt.dateStr}
                  </span>
                  <span className="text-[11px] text-gray-500 flex items-center gap-1 mt-0.5 font-medium">
                    <span>⏰</span> {dt.shortTimeStr}
                  </span>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className="text-sm font-bold text-gray-900 flex-shrink-0">
                    KES {row.finalTotal?.toFixed(0) || 0}
                  </span>
                  {renderStatusBadge(getRowDeliveryStatus(row))}
                </div>
              </div>

              {/* Card Body - Items */}
              <div className="px-3 py-2 space-y-1.5">
                {row.items.map((item, itemIdx) => (
                  <div key={itemIdx} className="flex items-center justify-between text-[11px]">
                    <span className="text-gray-800 font-medium truncate mr-2">
                      {item.name}
                      {item.quantity > 1 && (
                        <span className="text-gray-400 font-normal ml-1">×{item.quantity}</span>
                      )}
                    </span>
                    <span className="text-gray-500 whitespace-nowrap">KES {item.totalPrice?.toFixed(0) || 0}</span>
                  </div>
                ))}
              </div>

              {/* Card Footer - Delivery & Benefits */}
              <div className="px-3 py-2 bg-gray-50 border-t border-gray-100 flex items-center justify-between gap-2">
                <span className="text-[10px] text-gray-500">
                  🚚 KES {row.baseDeliveryFee?.toFixed(0) || 0}
                </span>
                <div className="flex flex-wrap justify-end gap-1">
                  {row.benefitsApplied.map((benefit, benefitIdx) => (
                    benefit !== 'None' && (
                      <span
                        key={benefitIdx}
                        className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-medium ${
                          benefit.includes('Free Meal')
                            ? 'bg-green-100 text-green-800'
                            : benefit.includes('Delivery')
                            ? 'bg-purple-100 text-purple-800'
                            : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {benefit}
                      </span>
                    )
                  ))}
                </div>
              </div>
            </div>
          );
        })}

        {/* Mobile Summary Card */}
        {totals && (
          <div className="bg-gray-50 rounded-lg border border-gray-200 p-3 space-y-2 text-xs">
            <div className="flex justify-between text-gray-600">
              <span>Raw Food Total:</span>
              <span className="font-medium">KES {totals.rawFoodCost?.toFixed(0) || 0}</span>
            </div>
            <div className="flex justify-between text-gray-600">
              <span>Raw Delivery Total:</span>
              <span className="font-medium">KES {totals.rawDeliveryFee?.toFixed(0) || 0}</span>
            </div>
            {hasSavings && (
              <div className="flex justify-between text-green-700 font-medium">
                <span>Benefit Savings:</span>
                <span>- KES {totals.totalSavings?.toFixed(0) || 0}</span>
              </div>
            )}
            <div className="flex justify-between text-blue-900 font-bold border-t border-gray-200 pt-2 text-sm">
              <span>Final Total:</span>
              <span>KES {totals.finalTotal?.toFixed(0) || 0}</span>
            </div>
          </div>
        )}
      </div>

      {/* Benefits Summary Section */}
      {benefitsApplied && benefitsApplied.length > 0 && (
        <div className="mt-4 p-3 bg-blue-50/50 rounded-lg border border-blue-100">
          <p className="text-xs font-semibold text-blue-900 mb-1">Benefits Applied:</p>
          <ul className="text-xs text-blue-800 space-y-0.5 list-disc list-inside">
            {benefitsApplied.map((b, idx) => (
              <li key={idx}>{b}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
