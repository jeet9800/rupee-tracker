import express from 'express';
import mongoose from 'mongoose';
import { Transaction } from '../models/Transaction.js';
import { User } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { isValidPositiveInt } from '../utils/money.js';
import { getBudgetPeriodRange, MONTH_REGEX, parseCalendarDate } from '../services/budgetCalc.js';
import { getMyPersonObjectIds } from '../services/groupHelper.js';

const router = express.Router();
router.use(requireAuth);

const DEFAULT_CATEGORIES = [
  'food',
  'transport',
  'clothing',
  'bills',
  'entertainment',
  'other',
];

function serializeExpense(tx, myPersonIdSet) {
  const isGroup = Boolean(tx.groupId);
  let amount = tx.amount;

  if (isGroup && myPersonIdSet && Array.isArray(tx.owedBy)) {
    const myEntry = tx.owedBy.find((item) =>
      myPersonIdSet.has(item.personId?.toString())
    );
    amount = myEntry ? myEntry.amount : 0;
  }

  const out = {
    id: tx._id.toString(),
    type: tx.type,
    amount,
    category: tx.category,
    date: tx.date.toISOString().slice(0, 10),
    isGroup,
  };
  if (tx.note) out.note = tx.note;
  if (tx.groupId) out.groupId = tx.groupId.toString();
  return out;
}

// GET /api/expenses?month=YYYY-MM&limit=20&includeGroupMyShare=true
router.get('/', async (req, res, next) => {
  try {
    const includeGroupMyShare = req.query.includeGroupMyShare === 'true';
    const rawLimit = Number(req.query.limit);
    const limit =
      Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 500) : 50;

    const month = typeof req.query.month === 'string' ? req.query.month.trim() : '';
    if (month && !MONTH_REGEX.test(month)) {
      return res.status(400).json({ error: 'Invalid month format. Expected YYYY-MM.' });
    }

    const [user, myPersonIds, recentCategoryDocs] = await Promise.all([
      month ? User.findById(req.userId).select('budgetResetDay').lean() : null,
      includeGroupMyShare ? getMyPersonObjectIds(req.userId) : Promise.resolve([]),
      Transaction.find({ userId: req.userId, type: 'expense', category: { $exists: true } })
        .sort({ date: -1, _id: -1 })
        .limit(100)
        .select('category')
        .lean(),
    ]);

    const myPersonIdSet = new Set(myPersonIds.map((id) => id.toString()));

    const query = { type: 'expense' };

    if (includeGroupMyShare && myPersonIds.length > 0) {
      query.$or = [
        { userId: req.userId, groupId: { $exists: false } },
        { groupId: { $exists: true }, 'owedBy.personId': { $in: myPersonIds } },
      ];
    } else {
      query.userId = req.userId;
      query.groupId = { $exists: false };
    }

    if (month) {
      const resetDay = user?.budgetResetDay ?? 1;
      const { start, endExclusive } = getBudgetPeriodRange(month, resetDay);
      query.date = { $gte: start, $lt: endExclusive };
    }

    const docs = await Transaction.find(query)
      .sort({ date: -1, _id: -1 })
      .limit(limit)
      .lean();

    const expenses = docs
      .map((doc) => serializeExpense(doc, myPersonIdSet))
      .filter((item) => item.amount > 0);

    const seen = new Set();
    const categories = [];
    for (const doc of recentCategoryDocs) {
      if (doc.category && !seen.has(doc.category)) {
        seen.add(doc.category);
        categories.push(doc.category);
      }
    }
    for (const def of DEFAULT_CATEGORIES) {
      if (!seen.has(def)) {
        seen.add(def);
        categories.push(def);
      }
    }

    return res.json({ expenses, categories });
  } catch (err) {
    return next(err);
  }
});

// POST /api/expenses
router.post('/', async (req, res, next) => {
  try {
    const amount = req.body.amount;
    const category =
      typeof req.body.category === 'string' ? req.body.category.trim().toLowerCase() : '';
    const date = parseCalendarDate(req.body.date);
    const note = typeof req.body.note === 'string' ? req.body.note.trim() : '';

    if (!isValidPositiveInt(amount)) {
      return res
        .status(400)
        .json({ error: 'Amount must be a positive integer in minor units.' });
    }
    if (!category || category.length > 40) {
      return res.status(400).json({ error: 'Category must be 1 to 40 characters.' });
    }
    if (!date) {
      return res.status(400).json({ error: 'A valid date is required.' });
    }
    if (note.length > 200) {
      return res.status(400).json({ error: 'Note must be 200 characters or fewer.' });
    }

    const doc = await Transaction.create({
      userId: req.userId,
      type: 'expense',
      amount,
      category,
      date,
      note: note || undefined,
    });

    return res.status(201).json({ expense: serializeExpense(doc.toObject(), null) });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/expenses/:id
router.patch('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid expense ID.' });
    }

    const $set = {};
    const $unset = {};

    if (req.body.amount !== undefined) {
      if (!isValidPositiveInt(req.body.amount)) {
        return res
          .status(400)
          .json({ error: 'Amount must be a positive integer in minor units.' });
      }
      $set.amount = req.body.amount;
    }

    if (req.body.category !== undefined) {
      const category =
        typeof req.body.category === 'string' ? req.body.category.trim().toLowerCase() : '';
      if (!category || category.length > 40) {
        return res.status(400).json({ error: 'Category must be 1 to 40 characters.' });
      }
      $set.category = category;
    }

    if (req.body.date !== undefined) {
      const date = parseCalendarDate(req.body.date);
      if (!date) {
        return res.status(400).json({ error: 'A valid date is required.' });
      }
      $set.date = date;
    }

    if (req.body.note !== undefined) {
      const note = typeof req.body.note === 'string' ? req.body.note.trim() : '';
      if (note.length > 200) {
        return res.status(400).json({ error: 'Note must be 200 characters or fewer.' });
      }
      if (note) {
        $set.note = note;
      } else {
        $unset.note = 1;
      }
    }

    const update = {};
    if (Object.keys($set).length > 0) update.$set = $set;
    if (Object.keys($unset).length > 0) update.$unset = $unset;

    if (Object.keys(update).length === 0) {
      return res.status(400).json({ error: 'No fields provided to update.' });
    }

    const updated = await Transaction.findOneAndUpdate(
      {
        _id: req.params.id,
        userId: req.userId,
        type: 'expense',
        groupId: { $exists: false },
      },
      update,
      { new: true }
    ).lean();

    if (!updated) {
      return res.status(404).json({ error: 'Expense not found.' });
    }

    return res.json({ expense: serializeExpense(updated, null) });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/expenses/:id
router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid expense ID.' });
    }

    const deleted = await Transaction.findOneAndDelete({
      _id: req.params.id,
      userId: req.userId,
      type: 'expense',
      groupId: { $exists: false },
    }).select('_id');

    if (!deleted) {
      return res.status(404).json({ error: 'Expense not found.' });
    }

    return res.json({ deletedId: deleted._id.toString() });
  } catch (err) {
    return next(err);
  }
});

export default router;
