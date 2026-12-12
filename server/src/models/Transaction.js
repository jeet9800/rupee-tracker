import mongoose from 'mongoose';

const owedBySchema = new mongoose.Schema(
  {
    personId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Person',
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'owedBy amount must be an integer in minor units',
      },
    },
  },
  { _id: false }
);

const transactionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    type: {
      type: String,
      enum: ['expense', 'settlement'],
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'amount must be a positive integer in minor units',
      },
    },
    category: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 40,
      default: undefined,
    },
    paidBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Person',
      default: undefined,
    },
    owedBy: {
      type: [owedBySchema],
      default: undefined,
    },
    groupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Group',
      default: undefined,
    },
    date: {
      type: Date,
      required: true,
    },
    note: {
      type: String,
      trim: true,
      maxlength: 200,
      default: undefined,
    },
  },
  {
    versionKey: false,
  }
);

transactionSchema.index({ userId: 1, date: -1 });
transactionSchema.index({ groupId: 1, date: -1 });

export const Transaction = mongoose.model('Transaction', transactionSchema);
