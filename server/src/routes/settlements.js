import express from 'express';
import mongoose from 'mongoose';
import { Transaction } from '../models/Transaction.js';
import { Person } from '../models/Person.js';
import { Group } from '../models/Group.js';
import { requireAuth } from '../middleware/auth.js';
import { isValidPositiveInt } from '../utils/money.js';
import { parseCalendarDate } from '../services/budgetCalc.js';
import { resolveUserGroup } from '../services/groupHelper.js';
import { emitGroupUpdated } from '../services/socket.js';

const router = express.Router();
router.use(requireAuth);

function serializeSettlement(tx) {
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
  if (tx.note) out.note = tx.note;
  return out;
}

// POST /api/settlements
router.post('/', async (req, res, next) => {
  try {
    const paidBy = typeof req.body.paidBy === 'string' ? req.body.paidBy.trim() : '';
    const toPersonId =
      typeof req.body.toPersonId === 'string' ? req.body.toPersonId.trim() : '';
    const amount = req.body.amount;
    const date = parseCalendarDate(req.body.date);
    const note = typeof req.body.note === 'string' ? req.body.note.trim() : '';
    const requestedGroupId =
      typeof req.body.groupId === 'string' ? req.body.groupId.trim() : '';

    if (!paidBy || !toPersonId || paidBy === toPersonId) {
      return res
        .status(400)
        .json({ error: 'Select two different people for a settlement.' });
    }
    if (!isValidPositiveInt(amount)) {
      return res
        .status(400)
        .json({ error: 'Amount must be a positive integer in minor units.' });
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

    const people = await Person.find({
      _id: { $in: [paidBy, toPersonId] },
      groupId: group._id,
    })
      .select('_id')
      .lean();

    if (people.length !== 2) {
      return res.status(400).json({ error: 'Invalid person selected for settlement.' });
    }

    const doc = await Transaction.create({
      userId: req.userId,
      type: 'settlement',
      amount,
      paidBy,
      owedBy: [{ personId: toPersonId, amount }],
      groupId: group._id,
      date,
      note: note || undefined,
    });

    emitGroupUpdated(group._id);

    return res.status(201).json({ settlement: serializeSettlement(doc.toObject()) });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/settlements/:id (v1 supports create + delete; edit-and-recreate)
router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid settlement ID.' });
    }

    const existing = await Transaction.findOne({
      _id: req.params.id,
      type: 'settlement',
      groupId: { $exists: true },
    })
      .select('_id groupId')
      .lean();

    if (!existing) {
      return res.status(404).json({ error: 'Settlement not found.' });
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
