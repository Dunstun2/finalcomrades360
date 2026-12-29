import React from 'react';
import { Calendar, X } from 'lucide-react';

function fmtCurrency(n) {
  return Number(n || 0).toLocaleString('en-KE', { maximumFractionDigits: 2 });
}

function toLocalYMD(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getPresetDates(preset) {
  const now = new Date();
  const todayStr = toLocalYMD(now);
  if (preset === 'today') {
    return { startDate: todayStr, endDate: todayStr };
  }
  if (preset === '7days') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
    return { startDate: toLocalYMD(start), endDate: todayStr };
  }
  if (preset === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { startDate: toLocalYMD(start), endDate: todayStr };
  }
  if (preset === 'year') {
    const start = new Date(now.getFullYear(), 0, 1);
    return { startDate: toLocalYMD(start), endDate: todayStr };
  }
  return { startDate: '', endDate: '' };
}

const PRESETS = [
  { id: 'all', label: 'All Time' },
  { id: 'today', label: 'Today' },
  { id: '7days', label: 'Last 7 Days' },
  { id: 'month', label: 'This Month' },
  { id: 'year', label: 'This Year' }
];

/**
 * Shared Day/Month/Year + Filtered Range summary cards and time-range selector
 * for Deposit History, Withdrawal History, and Platform Treasury History.
 */
export default function PeriodStatsAndRangeBar({
  todayAmount = 0,
  monthAmount = 0,
  yearAmount = 0,
  filteredAmount = 0,
  todaySub = 'Today',
  monthSub = 'This month',
  yearSub = 'This year',
  filteredTitle = 'Selected Range Total',
  filteredSub = '',
  startDate = '',
  endDate = '',
  activePreset = 'all',
  onRangeChange
}) {
  const handlePresetClick = (presetId) => {
    const { startDate: s, endDate: e } = getPresetDates(presetId);
    onRangeChange({ startDate: s, endDate: e, preset: presetId });
  };

  return (
    <div className="space-y-3">
      {/* Day / Month / Year / Filtered Range Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">Today</p>
          <p className="text-lg font-black text-emerald-900 mt-0.5">KES {fmtCurrency(todayAmount)}</p>
          <p className="text-[11px] text-emerald-600 mt-0.5">{todaySub}</p>
        </div>

        <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-blue-700">This Month</p>
          <p className="text-lg font-black text-blue-900 mt-0.5">KES {fmtCurrency(monthAmount)}</p>
          <p className="text-[11px] text-blue-600 mt-0.5">{monthSub}</p>
        </div>

        <div className="bg-purple-50/70 border border-purple-200 rounded-xl p-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-purple-700">This Year</p>
          <p className="text-lg font-black text-purple-900 mt-0.5">KES {fmtCurrency(yearAmount)}</p>
          <p className="text-[11px] text-purple-600 mt-0.5">{yearSub}</p>
        </div>

        <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-indigo-700">{filteredTitle}</p>
          <p className="text-lg font-black text-indigo-900 mt-0.5">KES {fmtCurrency(filteredAmount)}</p>
          <p className="text-[11px] text-indigo-600 mt-0.5">{filteredSub || 'Matching current filters'}</p>
        </div>
      </div>

      {/* Time Range Presets + Custom From/To Inputs */}
      <div className="bg-gray-50 border border-gray-200 rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-gray-500 px-2">
            <Calendar size={13} /> Period:
          </span>
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => handlePresetClick(p.id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${activePreset === p.id
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-100'
                }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-1.5 text-gray-600 font-medium">
            <span>From:</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => onRangeChange({ startDate: e.target.value, endDate, preset: 'custom' })}
              className="border border-gray-200 bg-white rounded-lg px-2.5 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-400"
            />
          </label>
          <label className="flex items-center gap-1.5 text-gray-600 font-medium">
            <span>To:</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => onRangeChange({ startDate, endDate: e.target.value, preset: 'custom' })}
              className="border border-gray-200 bg-white rounded-lg px-2.5 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-400"
            />
          </label>
          {(startDate || endDate) && (
            <button
              type="button"
              onClick={() => handlePresetClick('all')}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50"
            >
              <X size={12} /> Reset Dates
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
