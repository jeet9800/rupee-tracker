import { Transaction } from '../models/Transaction.js';
import { Budget } from '../models/Budget.js';
import { getMyPersonObjectIds } from './groupHelper.js';
import { computeOwedToMeAcrossGroups } from './balance.js';

export const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Budget period rule (shared with client/src/utils/dates.ts):
 * `month` (YYYY-MM) labels the period STARTING in that month.
 * With budgetResetDay = 15, "2026-12" covers Dec 15, 2026 through Jan 14, 2027
 * (represented as [2026-12-15T00:00:00.000Z, 2027-01-15T00:00:00.000Z)).
 */
export function getBudgetPeriodRange(monthStr, resetDay = 1) {
  const [yearStr, monthNumStr] = monthStr.split('-');
  const year = Number(yearStr);
  const monthIndex = Number(monthNumStr) - 1;
  const safeResetDay = Math.min(28, Math.max(1, Number(resetDay) || 1));

  const start = new Date(Date.UTC(year, monthIndex, safeResetDay, 0, 0, 0, 0));
  const endExclusive = new Date(Date.UTC(year, monthIndex + 1, safeResetDay, 0, 0, 0, 0));

  return {
    start,
    endExclusive,
    periodStart: start.toISOString().slice(0, 10),
    periodEnd: new Date(endExclusive.getTime() - MS_PER_DAY).toISOString().slice(0, 10),
    totalDays: Math.round((endExclusive.getTime() - start.getTime()) / MS_PER_DAY),
  };
}

export function getCurrentBudgetMonth(resetDay = 1, now = new Date()) {
  const safeResetDay = Math.min(28, Math.max(1, Number(resetDay) || 1));
  const year = now.getUTCFullYear();
  const monthIndex = now.getUTCMonth();
  const day = now.getUTCDate();

  const targetDate =
    day >= safeResetDay
      ? new Date(Date.UTC(year, monthIndex, 1))
      : new Date(Date.UTC(year, monthIndex - 1, 1));

  const y = targetDate.getUTCFullYear();
  const m = String(targetDate.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function parseCalendarDate(input) {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const parsed = new Date(`${trimmed}T12:00:00.000Z`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export async function computeBudgetSummary({ userId, month, resetDay, now = new Date() }) {
  const { start, endExclusive, periodStart, periodEnd, totalDays } = getBudgetPeriodRange(
    month,
    resetDay
  );

  const myPersonIds = await getMyPersonObjectIds(userId);
  const myPersonIdSet = new Set(myPersonIds.map((id) => id.toString()));

  const txQuery = {
    type: 'expense',
    date: { $gte: start, $lt: endExclusive },
    $or: [
      { userId, groupId: { $exists: false } },
      ...(myPersonIds.length > 0
        ? [{ groupId: { $exists: true }, 'owedBy.personId': { $in: myPersonIds } }]
        : []),
    ],
  };

  const [budgetDoc, periodTransactions, owedToMe] = await Promise.all([
    Budget.findOne({ userId, month }).lean(),
    Transaction.find(txQuery).select('amount category groupId owedBy').lean(),
    computeOwedToMeAcrossGroups(userId),
  ]);

  let spentAmount = 0;
  const categoryTotals = new Map();

  for (const tx of periodTransactions) {
    let myAmount = 0;
    if (!tx.groupId) {
      myAmount = tx.amount;
    } else if (Array.isArray(tx.owedBy)) {
      const myEntry = tx.owedBy.find((item) =>
        myPersonIdSet.has(item.personId?.toString())
      );
      myAmount = myEntry ? myEntry.amount : 0;
    }

    if (myAmount > 0) {
      spentAmount += myAmount;
      const cat = tx.category || 'other';
      categoryTotals.set(cat, (categoryTotals.get(cat) || 0) + myAmount);
    }
  }

  let topCategory = null;
  let topCategoryAmount = 0;
  for (const [cat, amt] of categoryTotals.entries()) {
    if (amt > topCategoryAmount) {
      topCategory = cat;
      topCategoryAmount = amt;
    }
  }

  const totalAmount = budgetDoc ? budgetDoc.totalAmount : 0;
  const remainingAmount = totalAmount - spentAmount;

  const todayUtcNoon = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
    12,
    0,
    0
  );
  const rawElapsed = Math.floor((todayUtcNoon - start.getTime()) / MS_PER_DAY) + 1;
  const elapsedDays = Math.min(totalDays, Math.max(1, rawElapsed));

  const dailyRate = spentAmount > 0 ? Math.round(spentAmount / elapsedDays) : 0;
  const runwayDays =
    remainingAmount <= 0
      ? 0
      : dailyRate > 0
        ? Math.floor(remainingAmount / dailyRate)
        : Math.max(0, totalDays - elapsedDays + 1);

  return {
    month,
    periodStart,
    periodEnd,
    hasBudget: Boolean(budgetDoc),
    totalAmount,
    spentAmount,
    remainingAmount,
    dailyRate,
    runwayDays,
    topCategory,
    owedToMe,
  };
}
