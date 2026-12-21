import mongoose, { Schema, type Document, type Types } from 'mongoose';
import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  type TaskPriority,
  type TaskStatus,
} from '../types';

export interface IWorkflowSnapshotStage {
  order: number;
  name: string;
  description: string;
  approverId: Types.ObjectId;
  approverName: string;
  approverEmail: string;
  slaHours: number;
}

export interface ITaskWorkflowSnapshot {
  workflowId: Types.ObjectId;
  workflowName: string;
  workflowVersion: number;
  allowSelfApproval: boolean;
  capturedAt: Date;
  stages: IWorkflowSnapshotStage[];
}

export interface ITask extends Document {
  title: string;
  description: string;
  taskCode: string;
  status: TaskStatus;
  priority: TaskPriority;
  deadline: Date;
  createdBy: Types.ObjectId;
  assignedTo: Types.ObjectId;
  workflowId?: Types.ObjectId | null;
  workflowSnapshot?: ITaskWorkflowSnapshot | null;
  currentStageOrder: number;
  currentReviewerId?: Types.ObjectId | null;
  submissionRound: number;
  submittedAt?: Date | null;
  completedAt?: Date | null;
  rejectionReason?: string | null;
  changesRequestedNote?: string | null;
  tags: string[];
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

const snapshotStageSchema = new Schema<IWorkflowSnapshotStage>(
  {
    order: { type: Number, required: true, min: 1 },
    name: { type: String, required: true },
    description: { type: String, default: '' },
    approverId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    approverName: { type: String, required: true },
    approverEmail: { type: String, required: true },
    slaHours: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const workflowSnapshotSchema = new Schema<ITaskWorkflowSnapshot>(
  {
    workflowId: { type: Schema.Types.ObjectId, ref: 'Workflow', required: true },
    workflowName: { type: String, required: true },
    workflowVersion: { type: Number, required: true },
    allowSelfApproval: { type: Boolean, default: false },
    capturedAt: { type: Date, required: true },
    stages: { type: [snapshotStageSchema], required: true },
  },
  { _id: false }
);

const taskSchema = new Schema<ITask>(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 160,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 5000,
    },
    taskCode: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    status: {
      type: String,
      enum: TASK_STATUSES,
      default: 'DRAFT',
      required: true,
      index: true,
    },
    priority: {
      type: String,
      enum: TASK_PRIORITIES,
      default: 'MEDIUM',
      required: true,
      index: true,
    },
    deadline: {
      type: Date,
      required: true,
      index: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    assignedTo: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    workflowId: {
      type: Schema.Types.ObjectId,
      ref: 'Workflow',
      default: null,
      index: true,
    },
    workflowSnapshot: {
      type: workflowSnapshotSchema,
      default: null,
    },
    currentStageOrder: {
      type: Number,
      default: 0,
      min: 0,
    },
    currentReviewerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    submissionRound: {
      type: Number,
      default: 0,
      min: 0,
    },
    submittedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      default: null,
      maxlength: 1000,
    },
    changesRequestedNote: {
      type: String,
      default: null,
      maxlength: 1000,
    },
    tags: {
      type: [String],
      default: [],
    },
    version: {
      type: Number,
      default: 1,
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

taskSchema.index({ status: 1, deadline: 1 });
taskSchema.index({ assignedTo: 1, status: 1 });
taskSchema.index({ createdBy: 1, createdAt: -1 });
taskSchema.index({ currentReviewerId: 1, status: 1 });
taskSchema.index({ priority: 1, createdAt: -1 });
taskSchema.index({ title: 'text', description: 'text', taskCode: 'text' });

export const Task: mongoose.Model<ITask> =
  (mongoose.models.Task as mongoose.Model<ITask>) || mongoose.model<ITask>('Task', taskSchema);
