import mongoose from 'mongoose';
import { pathToFileURL } from 'node:url';
import { env } from '../config/env.js';
import { connectDB } from '../config/db.js';
import { Group } from '../models/Group.js';
import { User } from '../models/User.js';

/**
 * Ensures a user has at least one Group and migrates any legacy
 * groupId: "default" Person/Transaction records to that Group's ObjectId.
 */
export async function ensureDefaultGroupForUser(user) {
  const userId = user._id;
  let group = await Group.findOne({ ownerId: userId }).sort({ createdAt: 1 });
  if (!group) {
    group = await Group.findOne({ members: userId }).sort({ createdAt: 1 });
  }
  if (!group) {
    group = await Group.create({
      name: 'Shared Group',
      ownerId: userId,
      members: [userId],
    });
  }

  const db = mongoose.connection.db;
  const peopleCol = db.collection('people');
  const txCol = db.collection('transactions');

  // Migrate legacy string groupId: "default" (or missing groupId) on Person docs
  await peopleCol.updateMany(
    {
      ownerId: userId,
      $or: [{ groupId: 'default' }, { groupId: { $exists: false } }],
    },
    { $set: { groupId: group._id } }
  );

  // Backfill userId on existing self Person docs
  await peopleCol.updateMany(
    {
      ownerId: userId,
      isSelf: true,
      userId: { $exists: false },
    },
    { $set: { userId } }
  );

  // Ensure a self Person exists in the user's default group
  const selfPerson = await peopleCol.findOne({
    groupId: group._id,
    $or: [{ userId }, { ownerId: userId, isSelf: true }],
  });

  if (!selfPerson) {
    await peopleCol.insertOne({
      name: user.username,
      ownerId: userId,
      userId,
      groupId: group._id,
      isSelf: true,
    });
  }

  // Migrate legacy string groupId: "default" on Transaction docs
  await txCol.updateMany(
    {
      userId,
      groupId: 'default',
    },
    { $set: { groupId: group._id } }
  );

  return group;
}

/**
 * Idempotent startup/CLI migration across all verified users and legacy docs.
 */
export async function migrateDefaultGroups() {
  const users = await User.find({ emailVerified: true })
    .select('_id username')
    .lean();

  let migratedCount = 0;
  for (const user of users) {
    await ensureDefaultGroupForUser(user);
    migratedCount += 1;
  }

  return migratedCount;
}

const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  connectDB(env.mongoUri)
    .then(async () => {
      const count = await migrateDefaultGroups();
      console.log(`Migration complete for ${count} verified user(s).`);
      await mongoose.disconnect();
      process.exit(0);
    })
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}
