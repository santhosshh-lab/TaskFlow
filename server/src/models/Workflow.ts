import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface IWorkflowStage {
  order: number;
  name: string;
  description?: string;
  approverId: Types.ObjectId;
  approverName?: string;
  approverEmail?: string;
  slaHours: number;
}

export interface IWorkflow extends Document {
  name: string;
  description: string;
  category: string;
  isActive: boolean;
  allowSelfApproval: boolean;
  stages: IWorkflowStage[];
  createdBy: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

const workflowStageSchema = new Schema<IWorkflowStage>(
  {
    order: { type: Number, required: true, min: 1 },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, default: '', maxlength: 300 },
    approverId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    slaHours: { type: Number, required: true, min: 1, max: 720, default: 48 },
  },
  { _id: false }
);

const workflowSchema = new Schema<IWorkflow>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },
    category: {
      type: String,
      trim: true,
      default: 'General',
      maxlength: 60,
      index: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    allowSelfApproval: {
      type: Boolean,
      default: false,
    },
    stages: {
      type: [workflowStageSchema],
      required: true,
      validate: {
        validator(val: IWorkflowStage[]) {
          if (!Array.isArray(val) || val.length < 1) return false;
          const orders = val.map((s) => s.order).sort((a, b) => a - b);
          return orders.every((o, i) => o === i + 1);
        },
        message: 'Workflow must have at least one stage with sequential orders starting at 1.',
      },
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    version: {
      type: Number,
      default: 1,
      min: 1,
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

workflowSchema.index({ isActive: 1, name: 1 });

export const Workflow: mongoose.Model<IWorkflow> =
  (mongoose.models.Workflow as mongoose.Model<IWorkflow>) ||
  mongoose.model<IWorkflow>('Workflow', workflowSchema);
