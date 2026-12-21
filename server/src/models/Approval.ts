import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { APPROVAL_STATUSES, type ApprovalStatus } from '../types';

export interface IApproval extends Document {
  taskId: Types.ObjectId;
  workflowId: Types.ObjectId;
  stageOrder: number;
  stageName: string;
  submissionRound: number;
  reviewerId: Types.ObjectId;
  status: ApprovalStatus;
  comment: string;
  dueAt: Date;
  decidedAt?: Date | null;
  decidedBy?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const approvalSchema = new Schema<IApproval>(
  {
    taskId: {
      type: Schema.Types.ObjectId,
      ref: 'Task',
      required: true,
      index: true,
    },
    workflowId: {
      type: Schema.Types.ObjectId,
      ref: 'Workflow',
      required: true,
    },
    stageOrder: {
      type: Number,
      required: true,
      min: 1,
    },
    stageName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    submissionRound: {
      type: Number,
      required: true,
      default: 1,
      min: 1,
    },
    reviewerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: APPROVAL_STATUSES,
      default: 'PENDING',
      required: true,
      index: true,
    },
    comment: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1500,
    },
    dueAt: {
      type: Date,
      required: true,
      index: true,
    },
    decidedAt: {
      type: Date,
      default: null,
    },
    decidedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Prevent duplicate approval records for the same task, round, and stage at the DB level
approvalSchema.index({ taskId: 1, submissionRound: 1, stageOrder: 1 }, { unique: true });
approvalSchema.index({ reviewerId: 1, status: 1, dueAt: 1 });

export const Approval: mongoose.Model<IApproval> =
  (mongoose.models.Approval as mongoose.Model<IApproval>) ||
  mongoose.model<IApproval>('Approval', approvalSchema);
