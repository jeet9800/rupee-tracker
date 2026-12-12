import express from 'express';
import { Transaction } from '../models/Transaction.js';
import { User } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import {
  getBudgetPeriodRange,
  getCurrentBudgetMonth,
  MONTH_REGEX,
} from '../services/budgetCalc.js';
import { getMyPersonObjectIds } from '../services/groupHelper.js';

const router = express.Router();
router.use(requireAuth);

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function extractMyAmount(tx, myPersonIdSet) {
  if (!tx.groupId) {
    return tx.amount;
  }
  if (!Array.isArray(tx.owedBy)) return 0;
  const entry = tx.owedBy.find((item) =>
    myPersonIdSet.has(item.personId?.toString())
  );
  return entry ? entry.amount : 0;
}

// GET /api/stats?month=YYYY-MM
router.get('/', async (req, res, next) => {
  try {
    const user = await User.findById(req.userId).select('budgetResetDay').lean();
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const resetDay = user.budgetResetDay ?? 1;
    const requestedMonth =
      typeof req.query.month === 'string' ? req.query.month.trim() : '';
    const month = requestedMonth || getCurrentBudgetMonth(resetDay);

    if (!MONTH_REGEX.test(month)) {
      return res.status(400).json({ error: 'Invalid month format. Expected YYYY-MM.' });
    }

    const { start, endExclusive, periodStart, periodEnd } = getBudgetPeriodRange(
      month,
      resetDay
    );

    const myPersonIds = await getMyPersonObjectIds(req.userId);
    const myPersonIdSet = new Set(myPersonIds.map((id) => id.toString()));

    const ownerFilter = {
      type: 'expense',
      $or: [
        { userId: req.userId, groupId: { $exists: false } },
        ...(myPersonIds.length > 0
          ? [{ groupId: { $exists: true }, 'owedBy.personId': { $in: myPersonIds } }]
          : []),
      ],
    };

    const now = new Date();
    const todayEndExclusive = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0, 0)
    );
    const thisWeekStart = new Date(todayEndExclusive.getTime() - 7 * MS_PER_DAY);
    const lastWeekStart = new Date(todayEndExclusive.getTime() - 14 * MS_PER_DAY);

    const [periodDocs, twoWeekDocs] = await Promise.all([
      Transaction.find({
        ...ownerFilter,
        date: { $gte: start, $lt: endExclusive },
      })
        .select('amount category groupId owedBy')
        .lean(),
      Transaction.find({
        ...ownerFilter,
        date: { $gte: lastWeekStart, $lt: todayEndExclusive },
      })
        .select('amount category groupId owedBy date')
        .lean(),
    ]);

    let totalSpent = 0;
    const catTotals = new Map();

    for (const tx of periodDocs) {
      const myAmt = extractMyAmount(tx, myPersonIdSet);
      if (myAmt > 0) {
        totalSpent += myAmt;
        const cat = tx.category || 'other';
        catTotals.set(cat, (catTotals.get(cat) || 0) + myAmt);
      }
    }

    const byCategory = Array.from(catTotals.entries())
      .map(([category, amount]) => ({
        category,
        amount,
        percent: totalSpent > 0 ? Math.round((amount / totalSpent) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    // Weekly comparison across the last 7 days vs prior 7 days
    const thisWeekMap = new Map();
    const lastWeekMap = new Map();

    for (const tx of twoWeekDocs) {
      const myAmt = extractMyAmount(tx, myPersonIdSet);
      if (myAmt <= 0) continue;
      const cat = tx.category || 'other';
      const txTime = tx.date.getTime();
      if (txTime >= thisWeekStart.getTime()) {
        thisWeekMap.set(cat, (thisWeekMap.get(cat) || 0) + myAmt);
      } else {
        lastWeekMap.set(cat, (lastWeekMap.get(cat) || 0) + myAmt);
      }
    }

    let weeklyHighlight = null;
    if (thisWeekMap.size > 0) {
      // Pick highest-spend category this week
      const [topCat, topThisWeek] = Array.from(thisWeekMap.entries()).sort(
        (a, b) => b[1] - a[1]
      )[0];
      const prevWeek = lastWeekMap.get(topCat) || 0;
      const changePercent =
        prevWeek > 0 ? Math.round(((topThisWeek - prevWeek) / prevWeek) * 100) : null;

      weeklyHighlight = {
        category: topCat,
        thisWeek: topThisWeek,
        lastWeek: prevWeek,
        changePercent,
      };
    }

    return res.json({
      month,
      periodStart,
      periodEnd,
      totalSpent,
      byCategory,
      weeklyHighlight,
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
