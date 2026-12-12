import express from 'express';
import { Budget } from '../models/Budget.js';
import { User } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { isValidNonNegativeInt } from '../utils/money.js';
import {
  computeBudgetSummary,
  getCurrentBudgetMonth,
  MONTH_REGEX,
} from '../services/budgetCalc.js';

const router = express.Router();
router.use(requireAuth);

// GET /api/budget?month=YYYY-MM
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

    const summary = await computeBudgetSummary({
      userId: req.userId,
      month,
      resetDay,
    });

    return res.json(summary);
  } catch (err) {
    return next(err);
  }
});

// PUT /api/budget
router.put('/', async (req, res, next) => {
  try {
    const month = typeof req.body.month === 'string' ? req.body.month.trim() : '';
    const totalAmount = req.body.totalAmount;

    if (!MONTH_REGEX.test(month)) {
      return res.status(400).json({ error: 'Invalid month format. Expected YYYY-MM.' });
    }
    if (!isValidNonNegativeInt(totalAmount)) {
      return res
        .status(400)
        .json({ error: 'totalAmount must be a non-negative integer in minor units.' });
    }

    const budget = await Budget.findOneAndUpdate(
      { userId: req.userId, month },
      { $set: { totalAmount } },
      { upsert: true, new: true }
    ).lean();

    return res.json({
      budget: {
        month: budget.month,
        totalAmount: budget.totalAmount,
      },
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
