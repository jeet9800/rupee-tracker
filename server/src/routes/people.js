import express from 'express';
import mongoose from 'mongoose';
import { Person } from '../models/Person.js';
import { Group } from '../models/Group.js';
import { Transaction } from '../models/Transaction.js';
import { requireAuth } from '../middleware/auth.js';
import { resolveUserGroup } from '../services/groupHelper.js';
import { emitGroupUpdated } from '../services/socket.js';

const router = express.Router();
router.use(requireAuth);

function serializePerson(doc, userIdStr) {
  const isSelf =
    doc.userId?.toString() === userIdStr ||
    Boolean(doc.isSelf && doc.ownerId?.toString() === userIdStr);
  const out = {
    id: doc._id.toString(),
    name: doc.name,
    groupId: doc.groupId.toString(),
  };
  if (isSelf) out.isSelf = true;
  if (doc.userId) out.userId = doc.userId.toString();
  return out;
}

// GET /api/people?groupId=...
router.get('/', async (req, res, next) => {
  try {
    const requestedGroupId =
      typeof req.query.groupId === 'string' ? req.query.groupId.trim() : '';
    const group = await resolveUserGroup(req.userId, requestedGroupId || undefined);
    if (!group) {
      return res.status(404).json({ error: 'Group not found.' });
    }

    const docs = await Person.find({ groupId: group._id })
      .sort({ isSelf: -1, _id: 1 })
      .lean();

    const userIdStr = req.userId.toString();
    const serialized = docs
      .map((d) => serializePerson(d, userIdStr))
      .sort((a, b) => Number(Boolean(b.isSelf)) - Number(Boolean(a.isSelf)));

    return res.json({ people: serialized });
  } catch (err) {
    return next(err);
  }
});

// POST /api/people
router.post('/', async (req, res, next) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const requestedGroupId =
      typeof req.body.groupId === 'string' ? req.body.groupId.trim() : '';

    if (!name || name.length > 60) {
      return res.status(400).json({ error: 'Name must be between 1 and 60 characters.' });
    }

    const group = await resolveUserGroup(req.userId, requestedGroupId || undefined);
    if (!group) {
      return res.status(404).json({ error: 'Group not found.' });
    }

    const person = await Person.create({
      name,
      ownerId: req.userId,
      groupId: group._id,
    });

    emitGroupUpdated(group._id);

    return res
      .status(201)
      .json({ person: serializePerson(person.toObject(), req.userId.toString()) });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/people/:id
router.patch('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid person ID.' });
    }

    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    if (!name || name.length > 60) {
      return res.status(400).json({ error: 'Name must be between 1 and 60 characters.' });
    }

    const existing = await Person.findById(req.params.id).lean();
    if (!existing) {
      return res.status(404).json({ error: 'Person not found.' });
    }

    const isMember = await Group.exists({
      _id: existing.groupId,
      members: req.userId,
    });
    if (!isMember) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const updated = await Person.findByIdAndUpdate(
      existing._id,
      { $set: { name } },
      { new: true }
    ).lean();

    emitGroupUpdated(existing.groupId);

    return res.json({
      person: serializePerson(updated, req.userId.toString()),
    });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/people/:id
router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid person ID.' });
    }

    const person = await Person.findById(req.params.id).lean();
    if (!person) {
      return res.status(404).json({ error: 'Person not found.' });
    }

    const isMember = await Group.exists({
      _id: person.groupId,
      members: req.userId,
    });
    if (!isMember) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    if (person.userId || person.isSelf) {
      return res
        .status(400)
        .json({ error: 'Cannot delete a registered group member.' });
    }

    const refCount = await Transaction.countDocuments({
      groupId: person.groupId,
      $or: [{ paidBy: person._id }, { 'owedBy.personId': person._id }],
    });

    if (refCount > 0) {
      return res.status(409).json({
        error: `This person is used in ${refCount} ${
          refCount === 1 ? 'transaction' : 'transactions'
        }. Edit or delete those first.`,
      });
    }

    await Person.deleteOne({ _id: person._id });
    emitGroupUpdated(person.groupId);

    return res.json({ deletedId: person._id.toString() });
  } catch (err) {
    return next(err);
  }
});

export default router;
