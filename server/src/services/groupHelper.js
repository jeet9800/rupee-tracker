import mongoose from 'mongoose';
import { Group } from '../models/Group.js';
import { Person } from '../models/Person.js';
import { User } from '../models/User.js';
import { ensureDefaultGroupForUser } from '../migrations/migrateDefaultGroups.js';

export async function resolveUserGroup(userId, requestedGroupId) {
  if (requestedGroupId) {
    if (!mongoose.isValidObjectId(requestedGroupId)) {
      return null;
    }
    return Group.findOne({ _id: requestedGroupId, members: userId }).lean();
  }

  const existing = await Group.findOne({ members: userId })
    .sort({ createdAt: 1 })
    .lean();
  if (existing) {
    return existing;
  }

  const user = await User.findById(userId).select('_id username').lean();
  if (!user) return null;
  const created = await ensureDefaultGroupForUser(user);
  return created.toObject();
}

export async function getMyPersonObjectIds(userId) {
  const docs = await Person.find({
    $or: [{ userId }, { ownerId: userId, isSelf: true }],
  })
    .select('_id')
    .lean();
  return docs.map((d) => d._id);
}
