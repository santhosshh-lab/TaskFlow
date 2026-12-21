import mongoose, { Schema, type Document } from 'mongoose';

export interface IAppSettings extends Document {
  key: string;
  organizationName: string;
  supportEmail: string;
  deadlineWarningHours: number;
  allowPublicRegistration: boolean;
  defaultSlaHours: number;
  updatedAt: Date;
}

const appSettingsSchema = new Schema<IAppSettings>(
  {
    key: {
      type: String,
      default: 'global',
      unique: true,
      required: true,
    },
    organizationName: {
      type: String,
      default: 'TaskFlow Enterprise',
      trim: true,
      maxlength: 120,
    },
    supportEmail: {
      type: String,
      default: 'ops@taskflow.demo',
      trim: true,
      maxlength: 120,
    },
    deadlineWarningHours: {
      type: Number,
      default: 48,
      min: 1,
      max: 336,
    },
    allowPublicRegistration: {
      type: Boolean,
      default: false,
    },
    defaultSlaHours: {
      type: Number,
      default: 48,
      min: 1,
      max: 720,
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

export const AppSettings: mongoose.Model<IAppSettings> =
  (mongoose.models.AppSettings as mongoose.Model<IAppSettings>) ||
  mongoose.model<IAppSettings>('AppSettings', appSettingsSchema);
