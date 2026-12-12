import express from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { Group } from '../models/Group.js';
import { Person } from '../models/Person.js';
import { User } from '../models/User.js';
import { env } from '../config/env.js';
import { requireAuth } from '../middleware/auth.js';
import { sendGroupInviteEmail } from '../services/email.js';
import { resolveUserGroup } from '../services/groupHelper.js';
import { emitGroupUpdated } from '../services/socket.js';

const router = express.Router();
router.use(requireAuth);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function serializeGroup(group, userIdStr, myPersonMap) {
  const id = group._id.toString();
  return {
    id,
    name: group.name,
    ownerId: group.ownerId.toString(),
    memberCount: Array.isArray(group.members) ? group.members.length : 1,
    isOwner: group.ownerId.toString() === userIdStr,
    myPersonId: myPersonMap.get(id) ?? null,
  };
}

// GET /api/groups
router.get('/', async (req, res, next) => {
  try {
    let groups = await Group.find({ members: req.userId })
      .sort({ createdAt: 1 })
      .lean();

    if (groups.length === 0) {
      const created = await resolveUserGroup(req.userId);
      if (created) groups = [created];
    }

    const groupIds = groups.map((g) => g._id);
    const myPeople = await Person.find({
      groupId: { $in: groupIds },
      $or: [{ userId: req.userId }, { ownerId: req.userId, isSelf: true }],
    })
      .select('_id groupId')
      .lean();

    const myPersonMap = new Map(
      myPeople.map((p) => [p.groupId.toString(), p._id.toString()])
    );

    const userIdStr = req.userId.toString();
    return res.json({
      groups: groups.map((g) => serializeGroup(g, userIdStr, myPersonMap)),
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/groups
router.post('/', async (req, res, next) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    if (!name || name.length > 60) {
      return res.status(400).json({ error: 'Group name must be 1 to 60 characters.' });
    }

    const user = await User.findById(req.userId).select('username').lean();
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const group = await Group.create({
      name,
      ownerId: req.userId,
      members: [req.userId],
    });

    const selfPerson = await Person.create({
      name: user.username,
      ownerId: req.userId,
      userId: req.userId,
      groupId: group._id,
      isSelf: true,
    });

    const myPersonMap = new Map([[group._id.toString(), selfPerson._id.toString()]]);
    return res.status(201).json({
      group: serializeGroup(group.toObject(), req.userId.toString(), myPersonMap),
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/groups/:id/invite
router.post('/:id/invite', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid group ID.' });
    }

    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!EMAIL_REGEX.test(email)) {
      return res.status(400).json({ error: 'Please provide a valid invitee email.' });
    }

    const [group, inviter] = await Promise.all([
      Group.findOne({ _id: req.params.id, members: req.userId }).lean(),
      User.findById(req.userId).select('username email').lean(),
    ]);

    if (!group) {
      return res.status(404).json({ error: 'Group not found.' });
    }
    if (!inviter) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const token = jwt.sign(
      {
        purpose: 'group-invite',
        groupId: group._id.toString(),
        email,
      },
      env.jwtSecret,
      { expiresIn: '48h' }
    );

    await sendGroupInviteEmail({
      toEmail: email,
      inviterName: inviter.username,
      groupName: group.name,
      token,
    });

    return res.json({ message: `Invite sent to ${email}.` });
  } catch (err) {
    return next(err);
  }
});

// POST /api/groups/join
router.post('/join', async (req, res, next) => {
  try {
    const token = typeof req.body.token === 'string' ? req.body.token.trim() : '';
    if (!token) {
      return res.status(400).json({ error: 'Invite token is required.' });
    }

    let payload;
    try {
      payload = jwt.verify(token, env.jwtSecret);
    } catch {
      return res.status(400).json({ error: 'Invalid or expired group invite link.' });
    }

    if (
      !payload ||
      payload.purpose !== 'group-invite' ||
      !mongoose.isValidObjectId(payload.groupId)
    ) {
      return res.status(400).json({ error: 'Invalid group invite token.' });
    }

    const [group, user] = await Promise.all([
      Group.findByIdAndUpdate(
        payload.groupId,
        { $addToSet: { members: req.userId } },
        { new: true }
      ).lean(),
      User.findById(req.userId).select('username').lean(),
    ]);

    if (!group) {
      return res.status(404).json({ error: 'This group no longer exists.' });
    }
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const existingPerson = await Person.findOne({
      groupId: group._id,
      $or: [{ userId: req.userId }, { ownerId: req.userId, isSelf: true }],
    })
      .select('_id')
      .lean();

    if (!existingPerson) {
      await Person.create({
        name: user.username,
        ownerId: group.ownerId,
        userId: req.userId,
        groupId: group._id,
      });
    }

    emitGroupUpdated(group._id);

    return res.json({
      groupId: group._id.toString(),
      groupName: group.name,
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
