import crypto from 'node:crypto';
import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { Person } from '../models/Person.js';
import { env } from '../config/env.js';
import { sendVerificationEmail } from '../services/email.js';
import { requireAuth } from '../middleware/auth.js';
import { ensureDefaultGroupForUser } from '../migrations/migrateDefaultGroups.js';

const router = express.Router();

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VERIFICATION_TTL_MS = 30 * 60 * 1000;

function formatUserResponse(user, selfPerson) {
  return {
    id: user._id.toString(),
    username: user.username,
    email: user.email,
    budgetResetDay: user.budgetResetDay ?? 1,
    currencySymbol: user.currencySymbol ?? '₹',
    selfPersonId: selfPerson?._id?.toString() ?? null,
  };
}

// POST /api/auth/register
router.post('/register', async (req, res, next) => {
  try {
    const username = typeof req.body.username === 'string' ? req.body.username.trim() : '';
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (username.length < 2 || username.length > 40) {
      return res.status(400).json({ error: 'Username must be between 2 and 40 characters.' });
    }
    if (!EMAIL_REGEX.test(email)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const existing = await User.findOne({ email });
    if (existing && existing.emailVerified) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const verificationToken = crypto.randomInt(100000, 1000000).toString();
    const verificationExpiresAt = new Date(Date.now() + VERIFICATION_TTL_MS);

    if (existing) {
      existing.username = username;
      existing.passwordHash = passwordHash;
      existing.verificationToken = verificationToken;
      existing.verificationExpiresAt = verificationExpiresAt;
      await existing.save();
    } else {
      await User.create({
        username,
        email,
        passwordHash,
        emailVerified: false,
        verificationToken,
        verificationExpiresAt,
      });
    }

    await sendVerificationEmail({
      toEmail: email,
      toName: username,
      otp: verificationToken,
    });

    return res.status(201).json({
      message: 'Verification OTP sent. Please check your email and enter the code.',
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/auth/verify-email?email=...&token=...
router.get('/verify-email', async (req, res, next) => {
  try {
    const email =
      typeof req.query.email === 'string' ? req.query.email.trim().toLowerCase() : '';
    const token =
      typeof req.query.token === 'string'
        ? req.query.token.trim()
        : typeof req.query.otp === 'string'
          ? req.query.otp.trim()
          : '';

    if (!email || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({ error: 'Valid email is required.' });
    }
    if (!/^\d{6}$/.test(token)) {
      return res.status(400).json({ error: 'Please enter the 6-digit verification OTP.' });
    }

    const user = await User.findOne({
      email,
      verificationToken: token,
      verificationExpiresAt: { $gt: new Date() },
    });

    if (!user) {
      return res.status(400).json({ error: 'Invalid or expired verification code.' });
    }

    await User.updateOne(
      { _id: user._id },
      {
        $set: { emailVerified: true },
        $unset: { verificationToken: 1, verificationExpiresAt: 1 },
      }
    );

    await ensureDefaultGroupForUser(user);

    return res.json({ message: 'Email verified successfully. You can now log in.' });
  } catch (err) {
    return next(err);
  }
});

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (!user.emailVerified) {
      return res.status(403).json({ error: 'Please verify your email before logging in.' });
    }

    const selfPerson = await Person.findOne({
      $or: [{ userId: user._id }, { ownerId: user._id, isSelf: true }],
    })
      .select('_id')
      .lean();
    const token = jwt.sign({ userId: user._id.toString() }, env.jwtSecret, {
      expiresIn: env.jwtExpiresIn,
    });

    return res.json({
      token,
      user: formatUserResponse(user, selfPerson),
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await User.findById(req.userId).select(
      'username email budgetResetDay currencySymbol'
    );
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const selfPerson = await Person.findOne({
      $or: [{ userId: user._id }, { ownerId: user._id, isSelf: true }],
    })
      .select('_id')
      .lean();
    return res.json(formatUserResponse(user, selfPerson));
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/auth/settings
router.patch('/settings', requireAuth, async (req, res, next) => {
  try {
    const $set = {};
    const $unset = {};

    if (req.body.budgetResetDay !== undefined) {
      const day = Number(req.body.budgetResetDay);
      if (!Number.isInteger(day) || day < 1 || day > 28) {
        return res.status(400).json({ error: 'Budget reset day must be an integer from 1 to 28.' });
      }
      if (day === 1) {
        $unset.budgetResetDay = 1;
      } else {
        $set.budgetResetDay = day;
      }
    }

    if (req.body.currencySymbol !== undefined) {
      const sym = typeof req.body.currencySymbol === 'string' ? req.body.currencySymbol.trim() : '';
      if (!sym || sym.length > 4) {
        return res.status(400).json({ error: 'Currency symbol must be 1 to 4 characters.' });
      }
      if (sym === '₹') {
        $unset.currencySymbol = 1;
      } else {
        $set.currencySymbol = sym;
      }
    }

    const update = {};
    if (Object.keys($set).length > 0) update.$set = $set;
    if (Object.keys($unset).length > 0) update.$unset = $unset;

    const user =
      Object.keys(update).length > 0
        ? await User.findByIdAndUpdate(req.userId, update, { new: true }).select(
            'budgetResetDay currencySymbol'
          )
        : await User.findById(req.userId).select('budgetResetDay currencySymbol');

    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    return res.json({
      budgetResetDay: user.budgetResetDay ?? 1,
      currencySymbol: user.currencySymbol ?? '₹',
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
