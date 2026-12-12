import express from 'express';
import mongoose from 'mongoose';
import { Transaction } from '../models/Transaction.js';
import { Person } from '../models/Person.js';
import { Group } from '../models/Group.js';
import { requireAuth } from '../middleware/auth.js';
import { isValidNonNegativeInt, isValidPositiveInt, splitEqualInt } from '../utils/money.js';
import { parseCalendarDate } from '../services/budgetCalc.js';
import { resolveUserGroup } from '../services/groupHelper.js';
import { emitGroupUpdated } from '../services/socket.js';

const router = express.Router();
router.use(requireAuth);

function serializeGroupEntry(tx) {
  const out = {
    id: tx._id.toString(),
    type: tx.type,
    amount: tx.amount,
    paidBy: tx.paidBy?.toString(),
    owedBy: Array.isArray(tx.owedBy)
      ? tx.owedBy.map((item) => ({
          personId: item.personId.toString(),
          amount: item.amount,
        }))
      : [],
    groupId: tx.groupId?.toString(),
    date: tx.date.toISOString().slice(0, 10),
  };
  if (tx.category) out.category = tx.category;
  if (tx.note) out.note = tx.note;
  return out;
}

async function getGroupPersonIds(groupId) {
  const docs = await Person.find({ groupId }).select('_id').lean();
  return new Set(docs.map((d) => d._id.toString()));
}

function buildOwedBy({ amount, splitMode, participantIds, owedBy, groupPersonIds }) {
  if (splitMode === 'equal') {
    if (!Array.isArray(participantIds) || participantIds.length === 0) {
      return { error: 'Select at least one participant.' };
    }
    const uniqueIds = [...new Set(participantIds.map(String))];
    for (const pid of uniqueIds) {
      if (!groupPersonIds.has(pid)) {
        return { error: 'Invalid participant selected.' };
      }
    }
    const shares = splitEqualInt(amount, uniqueIds.length);
    return {
      owedBy: uniqueIds.map((personId, idx) => ({
        personId,
        amount: shares[idx],
      })),
    };
  }

  if (splitMode === 'custom') {
    if (!Array.isArray(owedBy) || owedBy.length === 0) {
      return { error: 'Provide custom amounts for at least one participant.' };
    }
    const seen = new Set();
    let total = 0;
    const normalized = [];

    for (const item of owedBy) {
      const pid = String(item?.personId || '');
      if (!groupPersonIds.has(pid) || seen.has(pid)) {
        return { error: 'Invalid or duplicate participant in custom split.' };
      }
      if (!isValidNonNegativeInt(item?.amount)) {
        return { error: 'Custom split amounts must be non-negative integers.' };
      }
      seen.add(pid);
      total += item.amount;
      normalized.push({ personId: pid, amount: item.amount });
    }

    if (total !== amount) {
      return { error: 'Custom split amounts must add up to the total expense.' };
    }

    return { owedBy: normalized };
  }

  return { error: 'splitMode must be "equal" or "custom".' };
}

// GET /api/group-expenses?groupId=...&personId=...
router.get('/', async (req, res, next) => {
  try {
    const requestedGroupId =
      typeof req.query.groupId === 'string' ? req.query.groupId.trim() : '';
    const group = await resolveUserGroup(req.userId, requestedGroupId || undefined);
    if (!group) {
      return res.status(404).json({ error: 'Group not found.' });
    }

    const query = {
      groupId: group._id,
    };

    const personId =
      typeof req.query.personId === 'string' ? req.query.personId.trim() : '';
    if (personId) {
      if (!mongoose.isValidObjectId(personId)) {
        return res.status(400).json({ error: 'Invalid personId filter.' });
      }
      const pidObj = new mongoose.Types.ObjectId(personId);
      query.$or = [{ paidBy: pidObj }, { 'owedBy.personId': pidObj }];
    }

    const docs = await Transaction.find(query)
      .sort({ date: -1, _id: -1 })
      .limit(200)
      .lean();

    return res.json({ entries: docs.map(serializeGroupEntry) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/group-expenses
router.post('/', async (req, res, next) => {
  try {
    const amount = req.body.amount;
    const category =
      typeof req.body.category === 'string' ? req.body.category.trim().toLowerCase() : '';
    const date = parseCalendarDate(req.body.date);
    const note = typeof req.body.note === 'string' ? req.body.note.trim() : '';
    const paidBy = typeof req.body.paidBy === 'string' ? req.body.paidBy.trim() : '';
    const splitMode = req.body.splitMode;
    const requestedGroupId =
      typeof req.body.groupId === 'string' ? req.body.groupId.trim() : '';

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

    const group = await resolveUserGroup(req.userId, requestedGroupId || undefined);
    if (!group) {
      return res.status(404).json({ error: 'Group not found.' });
    }

    const groupPersonIds = await getGroupPersonIds(group._id);
    if (!groupPersonIds.has(paidBy)) {
      return res.status(400).json({ error: 'Invalid payer selected.' });
    }

    const splitResult = buildOwedBy({
      amount,
      splitMode,
      participantIds: req.body.participantIds,
      owedBy: req.body.owedBy,
      groupPersonIds,
    });
    if (splitResult.error) {
      return res.status(400).json({ error: splitResult.error });
    }

    const doc = await Transaction.create({
      userId: req.userId,
      type: 'expense',
      amount,
      category,
      paidBy,
      owedBy: splitResult.owedBy,
      groupId: group._id,
      date,
      note: note || undefined,
    });

    emitGroupUpdated(group._id);

    return res.status(201).json({ expense: serializeGroupEntry(doc.toObject()) });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/group-expenses/:id
router.patch('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid group expense ID.' });
    }

    const existing = await Transaction.findOne({
      _id: req.params.id,
      type: 'expense',
      groupId: { $exists: true },
    }).lean();

    if (!existing) {
      return res.status(404).json({ error: 'Group expense not found.' });
    }

    const isMember = await Group.exists({
      _id: existing.groupId,
      members: req.userId,
    });
    if (!isMember) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const nextAmount = req.body.amount !== undefined ? req.body.amount : existing.amount;
    if (!isValidPositiveInt(nextAmount)) {
      return res
        .status(400)
        .json({ error: 'Amount must be a positive integer in minor units.' });
    }

    const $set = { amount: nextAmount };
    const $unset = {};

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

    const groupPersonIds = await getGroupPersonIds(existing.groupId);

    if (req.body.paidBy !== undefined) {
      const paidBy = typeof req.body.paidBy === 'string' ? req.body.paidBy.trim() : '';
      if (!groupPersonIds.has(paidBy)) {
        return res.status(400).json({ error: 'Invalid payer selected.' });
      }
      $set.paidBy = paidBy;
    }

    if (
      req.body.splitMode !== undefined ||
      req.body.participantIds !== undefined ||
      req.body.owedBy !== undefined
    ) {
      const splitMode = req.body.splitMode || 'custom';
      const splitResult = buildOwedBy({
        amount: nextAmount,
        splitMode,
        participantIds: req.body.participantIds,
        owedBy: req.body.owedBy,
        groupPersonIds,
      });
      if (splitResult.error) {
        return res.status(400).json({ error: splitResult.error });
      }
      $set.owedBy = splitResult.owedBy;
    } else if (req.body.amount !== undefined) {
      const existingSum = (existing.owedBy || []).reduce((s, x) => s + x.amount, 0);
      if (existingSum !== nextAmount) {
        return res.status(400).json({
          error: 'When changing amount, also send splitMode and participants/owedBy.',
        });
      }
    }

    const update = { $set };
    if (Object.keys($unset).length > 0) update.$unset = $unset;

    const updated = await Transaction.findByIdAndUpdate(existing._id, update, {
      new: true,
    }).lean();

    emitGroupUpdated(existing.groupId);

    return res.json({ expense: serializeGroupEntry(updated) });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/group-expenses/:id
router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid group expense ID.' });
    }

    const existing = await Transaction.findOne({
      _id: req.params.id,
      type: 'expense',
      groupId: { $exists: true },
    })
      .select('_id groupId')
      .lean();

    if (!existing) {
      return res.status(404).json({ error: 'Group expense not found.' });
    }

    const isMember = await Group.exists({
      _id: existing.groupId,
      members: req.userId,
    });
    if (!isMember) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    await Transaction.deleteOne({ _id: existing._id });
    emitGroupUpdated(existing.groupId);

    return res.json({ deletedId: existing._id.toString() });
  } catch (err) {
    return next(err);
  }
});

export default router;
