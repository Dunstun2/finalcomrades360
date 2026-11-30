/**
 * scheduleDateTime.js
 * Utility functions to format Dates and Times clearly across all meal plan schedules.
 */

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/**
 * Format raw 24-hr time string (e.g. "23:02", "12:30", "19:00") into a clean 12-hr format.
 */
export function formatTime12(preferredTime) {
  if (!preferredTime) return '';
  const parts = String(preferredTime).split(':');
  if (parts.length < 2) return preferredTime;

  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  if (isNaN(h) || isNaN(m)) return preferredTime;

  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  const minuteStr = String(m).padStart(2, '0');
  return `${h12}:${minuteStr} ${ampm}`;
}

/**
 * Resolves a date string or day of week (e.g. "2026-07-29", "monday") into a clear calendar Date or recurring schedule label.
 * Specific dates (e.g. "2026-10-28") are formatted as calendar dates ("Wed, Oct 28, 2026").
 * Weekday names (e.g. "monday", "saturday") are formatted as recurring days ("Every Saturday") to avoid
 * confusing visitors with synthetic out-of-order calendar dates, unless options.resolveUpcomingDate is true.
 */
export function formatScheduleDateTime(dayOrDate, preferredTime, referenceDate = null, options = {}) {
  if (!dayOrDate) {
    return {
      dayOfWeek: '',
      dateStr: '',
      fullDateStr: '',
      timeStr: formatTime12(preferredTime),
      shortTimeStr: formatTime12(preferredTime),
      displaySchedule: formatTime12(preferredTime),
      rawDate: null,
      isSpecificDate: false
    };
  }

  // Handle case where referenceDate parameter is an options object
  if (referenceDate && typeof referenceDate === 'object' && !(referenceDate instanceof Date)) {
    options = referenceDate;
    referenceDate = options.referenceDate || null;
  }

  const raw = String(dayOrDate).trim();
  let targetDate = null;
  let isSpecificDate = false;

  // Check if it's a specific date string like "2026-07-29" or contains dashes/slashes
  if (raw.includes('-') || raw.includes('/')) {
    try {
      const parts = raw.split(/[-/]/).map(Number);
      if (parts.length >= 3) {
        // Assume YYYY-MM-DD or MM/DD/YYYY
        if (parts[0] > 1000) {
          targetDate = new Date(parts[0], parts[1] - 1, parts[2]);
        } else {
          targetDate = new Date(parts[2], parts[0] - 1, parts[1]);
        }
        isSpecificDate = true;
      } else {
        targetDate = new Date(raw);
        isSpecificDate = true;
      }
    } catch {
      targetDate = null;
    }
  }

  const timeFormatted = formatTime12(preferredTime);
  const dayIdx = DAY_NAMES.indexOf(raw.toLowerCase());
  const isWeekdayName = dayIdx !== -1;

  // Only resolve weekday name to a specific upcoming calendar date if explicitly requested
  if (!isSpecificDate && isWeekdayName && options.resolveUpcomingDate) {
    const ref = referenceDate ? new Date(referenceDate) : new Date();
    const currentDay = ref.getDay();
    let diff = dayIdx - currentDay;
    if (diff < 0) diff += 7; // Next upcoming occurrence
    targetDate = new Date(ref);
    targetDate.setDate(targetDate.getDate() + diff);
  }

  // If we have a valid specific date (or explicitly resolved upcoming date)
  if (targetDate && !isNaN(targetDate.getTime()) && (isSpecificDate || options.resolveUpcomingDate)) {
    const weekday = targetDate.toLocaleDateString('en-US', { weekday: 'short' });
    const fullWeekday = targetDate.toLocaleDateString('en-US', { weekday: 'long' });
    const month = targetDate.toLocaleDateString('en-US', { month: 'short' });
    const fullMonth = targetDate.toLocaleDateString('en-US', { month: 'long' });
    const day = targetDate.getDate();
    const year = targetDate.getFullYear();

    // e.g. "Sat, Oct 31, 2026"
    const dateStr = `${weekday}, ${month} ${day}, ${year}`;
    // e.g. "Saturday, October 31, 2026"
    const fullDateStr = `${fullWeekday}, ${fullMonth} ${day}, ${year}`;

    return {
      dayOfWeek: fullWeekday,
      dateStr,
      fullDateStr,
      timeStr: timeFormatted ? `${timeFormatted} (${preferredTime})` : '',
      shortTimeStr: timeFormatted || preferredTime || '',
      displaySchedule: timeFormatted ? `${dateStr} · ${timeFormatted}` : dateStr,
      rawDate: targetDate,
      isSpecificDate: true
    };
  }

  // Recurring weekday representation (e.g. "Saturday", "Every Saturday")
  const capitalizedDay = raw.charAt(0).toUpperCase() + raw.slice(1);
  const recurringPrefix = options.noPrefix ? capitalizedDay : `Every ${capitalizedDay}`;

  return {
    dayOfWeek: capitalizedDay,
    dateStr: recurringPrefix,
    fullDateStr: recurringPrefix,
    timeStr: timeFormatted ? `${timeFormatted} (${preferredTime})` : preferredTime || '',
    shortTimeStr: timeFormatted || preferredTime || '',
    displaySchedule: timeFormatted ? `${recurringPrefix} · ${timeFormatted}` : recurringPrefix,
    rawDate: null,
    isSpecificDate: false
  };
}
