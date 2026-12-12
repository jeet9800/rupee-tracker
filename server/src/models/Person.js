import mongoose from 'mongoose';

const personSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: undefined,
    },
    groupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Group',
      required: true,
    },
    isSelf: {
      type: Boolean,
      default: undefined,
    },
  },
  {
    versionKey: false,
  }
);

personSchema.index({ groupId: 1 });
personSchema.index({ userId: 1 });

export const Person = mongoose.model('Person', personSchema);
