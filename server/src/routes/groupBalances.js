import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import { computeGroupBalances } from '../services/balance.js';
import { resolveUserGroup } from '../services/groupHelper.js';

const router = express.Router();
router.use(requireAuth);

// GET /api/group/balances?groupId=...
router.get('/balances', async (req, res, next) => {
  try {
    const requestedGroupId =
      typeof req.query.groupId === 'string' ? req.query.groupId.trim() : '';
    const group = await resolveUserGroup(req.userId, requestedGroupId || undefined);
    if (!group) {
      return res.status(404).json({ error: 'Group not found.' });
    }

    const { balances, simplifiedDebts } = await computeGroupBalances(
      req.userId,
      group._id
    );
    return res.json({ balances, simplifiedDebts });
  } catch (err) {
    return next(err);
  }
});

export default router;
