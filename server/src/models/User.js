import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 40,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    emailVerified: {
      type: Boolean,
      default: false,
    },
    verificationToken: {
      type: String,
      default: undefined,
    },
    verificationExpiresAt: {
      type: Date,
      default: undefined,
    },
    budgetResetDay: {
      type: Number,
      min: 1,
      max: 28,
      default: undefined,
    },
    currencySymbol: {
      type: String,
      trim: true,
      maxlength: 4,
      default: undefined,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

export const User = mongoose.model('User', userSchema);
