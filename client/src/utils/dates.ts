const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function toLocalDateString(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Budget period rule (shared with server/src/services/budgetCalc.js):
 * `month` (YYYY-MM) labels the period STARTING in that month.
 * With budgetResetDay = 15, "2026-12" covers Dec 15 – Jan 14.
 */
export function getCurrentBudgetMonth(resetDay = 1, now = new Date()): string {
  const safeResetDay = Math.min(28, Math.max(1, Math.trunc(resetDay) || 1));
  const year = now.getFullYear();
  const monthIndex = now.getMonth();
  const day = now.getDate();

  const target =
    day >= safeResetDay
      ? new Date(year, monthIndex, 1)
      : new Date(year, monthIndex - 1, 1);

  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}`;
}

export function getBudgetPeriodLabel(monthStr: string, resetDay = 1): string {
  const [yStr, mStr] = monthStr.split('-');
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  const safeResetDay = Math.min(28, Math.max(1, Math.trunc(resetDay) || 1));

  if (Number.isNaN(year) || Number.isNaN(monthIdx)) return monthStr;
  if (safeResetDay === 1) {
    return `${SHORT_MONTHS[monthIdx]} ${year}`;
  }

  const start = new Date(year, monthIdx, safeResetDay);
  const end = new Date(year, monthIdx + 1, safeResetDay - 1);
  return `${SHORT_MONTHS[start.getMonth()]} ${start.getDate()} – ${SHORT_MONTHS[end.getMonth()]} ${end.getDate()}`;
}

export function formatShortDate(isoDateStr: string): string {
  const parts = isoDateStr.split('-');
  if (parts.length !== 3) return isoDateStr;
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (monthIdx < 0 || monthIdx > 11 || Number.isNaN(day)) return isoDateStr;
  return `${SHORT_MONTHS[monthIdx]} ${day}`;
}
