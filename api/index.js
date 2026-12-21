// server/src/app.ts
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";

// server/src/config/db.ts
import mongoose from "mongoose";

// server/src/config/env.ts
import dotenv from "dotenv";
import { z } from "zod";
dotenv.config();
var envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5e3),
  MONGODB_URI: z.string().default(""),
  JWT_ACCESS_SECRET: z.string().min(16).default("dev-only-access-secret-change-in-production-32chars"),
  JWT_REFRESH_SECRET: z.string().min(16).default("dev-only-refresh-secret-change-in-production-32chars"),
  ACCESS_TOKEN_EXPIRES_IN: z.string().default("15m"),
  REFRESH_TOKEN_EXPIRES_IN: z.string().default("7d"),
  CLIENT_URL: z.string().default("http://localhost:5173"),
  VERCEL: z.string().optional(),
  VERCEL_URL: z.string().optional()
});
var parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment configuration:", parsed.error.flatten().fieldErrors);
  throw new Error("Invalid environment variables");
}
var env = parsed.data;
function assertProductionSecrets() {
  if (env.NODE_ENV === "production") {
    if (!env.MONGODB_URI) {
      throw new Error("MONGODB_URI must be set in production");
    }
    if (env.JWT_ACCESS_SECRET.startsWith("dev-only-") || env.JWT_REFRESH_SECRET.startsWith("dev-only-")) {
      throw new Error("Strong JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be set in production");
    }
  }
}
function getAllowedOrigins() {
  const origins = /* @__PURE__ */ new Set();
  env.CLIENT_URL.split(",").map((o) => o.trim().replace(/\/$/, "")).filter(Boolean).forEach((o) => origins.add(o));
  if (env.VERCEL_URL) {
    origins.add(`https://${env.VERCEL_URL.replace(/\/$/, "")}`);
  }
  if (env.NODE_ENV !== "production") {
    origins.add("http://localhost:5173");
    origins.add("http://127.0.0.1:5173");
    origins.add("http://localhost:3000");
  }
  return Array.from(origins);
}

// server/src/config/db.ts
var cached = globalThis.__taskflowMongooseCache ?? {
  conn: null,
  promise: null
};
globalThis.__taskflowMongooseCache = cached;
async function connectDB() {
  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }
  if (!env.MONGODB_URI) {
    throw new Error(
      "MONGODB_URI is not configured. Add it to .env locally or Vercel Environment Variables."
    );
  }
  if (!cached.promise) {
    mongoose.set("strictQuery", true);
    cached.promise = mongoose.connect(env.MONGODB_URI, {
      bufferCommands: false,
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 1e4
    }).then((m) => m).catch((err) => {
      cached.promise = null;
      throw err;
    });
  }
  cached.conn = await cached.promise;
  return cached.conn;
}
function getDbStateLabel() {
  switch (mongoose.connection.readyState) {
    case 1:
      return "connected";
    case 2:
      return "connecting";
    case 3:
      return "disconnecting";
    default:
      return "disconnected";
  }
}

// server/src/routes/index.ts
import { Router } from "express";
import rateLimit from "express-rate-limit";

// server/src/models/User.ts
import mongoose2, { Schema } from "mongoose";

// server/src/types/index.ts
var ROLES = ["ADMIN", "REVIEWER", "EMPLOYEE"];
var TASK_STATUSES = [
  "DRAFT",
  "PENDING_APPROVAL",
  "IN_REVIEW",
  "CHANGES_REQUESTED",
  "APPROVED",
  "REJECTED",
  "COMPLETED"
];
var TASK_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
var APPROVAL_STATUSES = [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "CHANGES_REQUESTED",
  "CANCELLED"
];
var NOTIFICATION_TYPES = [
  "TASK_ASSIGNED",
  "TASK_SUBMITTED",
  "APPROVAL_PENDING",
  "APPROVAL_APPROVED",
  "APPROVAL_REJECTED",
  "CHANGES_REQUESTED",
  "TASK_RESUBMITTED",
  "DEADLINE_APPROACHING",
  "TASK_OVERDUE",
  "COMMENT_ADDED",
  "USER_UPDATED"
];

// server/src/models/User.ts
var userSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true
    },
    passwordHash: {
      type: String,
      required: true,
      select: false
    },
    role: {
      type: String,
      enum: ROLES,
      default: "EMPLOYEE",
      required: true,
      index: true
    },
    department: {
      type: String,
      trim: true,
      default: "General",
      maxlength: 80
    },
    jobTitle: {
      type: String,
      trim: true,
      default: "Team Member",
      maxlength: 80
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true
    },
    lastLoginAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        delete ret.passwordHash;
        return ret;
      }
    }
  }
);
userSchema.index({ role: 1, isActive: 1 });
userSchema.index({ name: "text", email: "text", department: "text" });
var User = mongoose2.models.User || mongoose2.model("User", userSchema);

// server/src/models/RefreshToken.ts
import mongoose3, { Schema as Schema2 } from "mongoose";
var refreshTokenSchema = new Schema2(
  {
    userId: {
      type: Schema2.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    jti: {
      type: String,
      required: true,
      index: true
    },
    expiresAt: {
      type: Date,
      required: true
    },
    revokedAt: {
      type: Date,
      default: null
    },
    replacedByTokenHash: {
      type: String,
      default: null
    },
    userAgent: {
      type: String,
      default: "",
      maxlength: 300
    },
    ipAddress: {
      type: String,
      default: "",
      maxlength: 80
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false }
  }
);
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
var RefreshToken = mongoose3.models.RefreshToken || mongoose3.model("RefreshToken", refreshTokenSchema);

// server/src/models/Workflow.ts
import mongoose4, { Schema as Schema3 } from "mongoose";
var workflowStageSchema = new Schema3(
  {
    order: { type: Number, required: true, min: 1 },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, default: "", maxlength: 300 },
    approverId: { type: Schema3.Types.ObjectId, ref: "User", required: true },
    slaHours: { type: Number, required: true, min: 1, max: 720, default: 48 }
  },
  { _id: false }
);
var workflowSchema = new Schema3(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120
    },
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: 1e3
    },
    category: {
      type: String,
      trim: true,
      default: "General",
      maxlength: 60,
      index: true
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true
    },
    allowSelfApproval: {
      type: Boolean,
      default: false
    },
    stages: {
      type: [workflowStageSchema],
      required: true,
      validate: {
        validator(val) {
          if (!Array.isArray(val) || val.length < 1) return false;
          const orders = val.map((s) => s.order).sort((a, b) => a - b);
          return orders.every((o, i) => o === i + 1);
        },
        message: "Workflow must have at least one stage with sequential orders starting at 1."
      }
    },
    createdBy: {
      type: Schema3.Types.ObjectId,
      ref: "User",
      required: true
    },
    updatedBy: {
      type: Schema3.Types.ObjectId,
      ref: "User"
    },
    version: {
      type: Number,
      default: 1,
      min: 1
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        return ret;
      }
    }
  }
);
workflowSchema.index({ isActive: 1, name: 1 });
var Workflow = mongoose4.models.Workflow || mongoose4.model("Workflow", workflowSchema);

// server/src/models/Task.ts
import mongoose5, { Schema as Schema4 } from "mongoose";
var snapshotStageSchema = new Schema4(
  {
    order: { type: Number, required: true, min: 1 },
    name: { type: String, required: true },
    description: { type: String, default: "" },
    approverId: { type: Schema4.Types.ObjectId, ref: "User", required: true },
    approverName: { type: String, required: true },
    approverEmail: { type: String, required: true },
    slaHours: { type: Number, required: true, min: 1 }
  },
  { _id: false }
);
var workflowSnapshotSchema = new Schema4(
  {
    workflowId: { type: Schema4.Types.ObjectId, ref: "Workflow", required: true },
    workflowName: { type: String, required: true },
    workflowVersion: { type: Number, required: true },
    allowSelfApproval: { type: Boolean, default: false },
    capturedAt: { type: Date, required: true },
    stages: { type: [snapshotStageSchema], required: true }
  },
  { _id: false }
);
var taskSchema = new Schema4(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 160
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 5e3
    },
    taskCode: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    status: {
      type: String,
      enum: TASK_STATUSES,
      default: "DRAFT",
      required: true,
      index: true
    },
    priority: {
      type: String,
      enum: TASK_PRIORITIES,
      default: "MEDIUM",
      required: true,
      index: true
    },
    deadline: {
      type: Date,
      required: true,
      index: true
    },
    createdBy: {
      type: Schema4.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    assignedTo: {
      type: Schema4.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    workflowId: {
      type: Schema4.Types.ObjectId,
      ref: "Workflow",
      default: null,
      index: true
    },
    workflowSnapshot: {
      type: workflowSnapshotSchema,
      default: null
    },
    currentStageOrder: {
      type: Number,
      default: 0,
      min: 0
    },
    currentReviewerId: {
      type: Schema4.Types.ObjectId,
      ref: "User",
      default: null,
      index: true
    },
    submissionRound: {
      type: Number,
      default: 0,
      min: 0
    },
    submittedAt: {
      type: Date,
      default: null
    },
    completedAt: {
      type: Date,
      default: null
    },
    rejectionReason: {
      type: String,
      default: null,
      maxlength: 1e3
    },
    changesRequestedNote: {
      type: String,
      default: null,
      maxlength: 1e3
    },
    tags: {
      type: [String],
      default: []
    },
    version: {
      type: Number,
      default: 1
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        return ret;
      }
    }
  }
);
taskSchema.index({ status: 1, deadline: 1 });
taskSchema.index({ assignedTo: 1, status: 1 });
taskSchema.index({ createdBy: 1, createdAt: -1 });
taskSchema.index({ currentReviewerId: 1, status: 1 });
taskSchema.index({ priority: 1, createdAt: -1 });
taskSchema.index({ title: "text", description: "text", taskCode: "text" });
var Task = mongoose5.models.Task || mongoose5.model("Task", taskSchema);

// server/src/models/Approval.ts
import mongoose6, { Schema as Schema5 } from "mongoose";
var approvalSchema = new Schema5(
  {
    taskId: {
      type: Schema5.Types.ObjectId,
      ref: "Task",
      required: true,
      index: true
    },
    workflowId: {
      type: Schema5.Types.ObjectId,
      ref: "Workflow",
      required: true
    },
    stageOrder: {
      type: Number,
      required: true,
      min: 1
    },
    stageName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },
    submissionRound: {
      type: Number,
      required: true,
      default: 1,
      min: 1
    },
    reviewerId: {
      type: Schema5.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    status: {
      type: String,
      enum: APPROVAL_STATUSES,
      default: "PENDING",
      required: true,
      index: true
    },
    comment: {
      type: String,
      trim: true,
      default: "",
      maxlength: 1500
    },
    dueAt: {
      type: Date,
      required: true,
      index: true
    },
    decidedAt: {
      type: Date,
      default: null
    },
    decidedBy: {
      type: Schema5.Types.ObjectId,
      ref: "User",
      default: null
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        return ret;
      }
    }
  }
);
approvalSchema.index({ taskId: 1, submissionRound: 1, stageOrder: 1 }, { unique: true });
approvalSchema.index({ reviewerId: 1, status: 1, dueAt: 1 });
var Approval = mongoose6.models.Approval || mongoose6.model("Approval", approvalSchema);

// server/src/models/Comment.ts
import mongoose7, { Schema as Schema6 } from "mongoose";
var commentSchema = new Schema6(
  {
    taskId: {
      type: Schema6.Types.ObjectId,
      ref: "Task",
      required: true,
      index: true
    },
    authorId: {
      type: Schema6.Types.ObjectId,
      ref: "User",
      required: true
    },
    content: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 2e3
    },
    editedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        return ret;
      }
    }
  }
);
commentSchema.index({ taskId: 1, createdAt: 1 });
var Comment = mongoose7.models.Comment || mongoose7.model("Comment", commentSchema);

// server/src/models/Notification.ts
import mongoose8, { Schema as Schema7 } from "mongoose";
var notificationSchema = new Schema7(
  {
    userId: {
      type: Schema7.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      required: true
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500
    },
    entityType: {
      type: String,
      default: "TASK"
    },
    entityId: {
      type: Schema7.Types.ObjectId,
      default: null
    },
    link: {
      type: String,
      default: ""
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true
    },
    readAt: {
      type: Date,
      default: null
    },
    dedupeKey: {
      type: String,
      default: null
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        return ret;
      }
    }
  }
);
notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index(
  { userId: 1, dedupeKey: 1 },
  { unique: true, partialFilterExpression: { dedupeKey: { $type: "string" } } }
);
var Notification = mongoose8.models.Notification || mongoose8.model("Notification", notificationSchema);

// server/src/models/AuditLog.ts
import mongoose9, { Schema as Schema8 } from "mongoose";
var auditLogSchema = new Schema8(
  {
    actorId: {
      type: Schema8.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    actorName: { type: String, required: true },
    actorEmail: { type: String, required: true },
    actorRole: { type: String, required: true },
    action: {
      type: String,
      required: true,
      index: true
    },
    entityType: {
      type: String,
      required: true,
      index: true
    },
    entityId: {
      type: String,
      required: true,
      index: true
    },
    summary: {
      type: String,
      required: true,
      maxlength: 500
    },
    metadata: {
      type: Schema8.Types.Mixed,
      default: {}
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: {
      transform(_doc, ret) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        return ret;
      }
    }
  }
);
auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
var AuditLog = mongoose9.models.AuditLog || mongoose9.model("AuditLog", auditLogSchema);

// server/src/models/AppSettings.ts
import mongoose10, { Schema as Schema9 } from "mongoose";
var appSettingsSchema = new Schema9(
  {
    key: {
      type: String,
      default: "global",
      unique: true,
      required: true
    },
    organizationName: {
      type: String,
      default: "TaskFlow Enterprise",
      trim: true,
      maxlength: 120
    },
    supportEmail: {
      type: String,
      default: "ops@taskflow.demo",
      trim: true,
      maxlength: 120
    },
    deadlineWarningHours: {
      type: Number,
      default: 48,
      min: 1,
      max: 336
    },
    allowPublicRegistration: {
      type: Boolean,
      default: false
    },
    defaultSlaHours: {
      type: Number,
      default: 48,
      min: 1,
      max: 720
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        return ret;
      }
    }
  }
);
var AppSettings = mongoose10.models.AppSettings || mongoose10.model("AppSettings", appSettingsSchema);

// server/src/utils/errors.ts
var AppError = class _AppError extends Error {
  statusCode;
  code;
  details;
  constructor(statusCode, message, code = "ERROR", details) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, _AppError.prototype);
  }
};
var asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};
function sendSuccess(res, data, statusCode = 200, meta) {
  return res.status(statusCode).json({
    success: true,
    data,
    ...meta ? { meta } : {}
  });
}
function isValidObjectId(id) {
  return /^[a-fA-F0-9]{24}$/.test(id);
}
function parsePagination(query, defaultLimit = 20, maxLimit = 100) {
  const pageRaw = Number(query.page);
  const limitRaw = Number(query.limit);
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;
  const limit = Number.isFinite(limitRaw) && limitRaw >= 1 ? Math.min(Math.floor(limitRaw), maxLimit) : defaultLimit;
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

// server/src/utils/jwt.ts
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
var REFRESH_COOKIE_NAME = "taskflow_refresh";
function signAccessToken(payload) {
  const options = {
    expiresIn: env.ACCESS_TOKEN_EXPIRES_IN
  };
  return jwt.sign({ ...payload, type: "access" }, env.JWT_ACCESS_SECRET, options);
}
function signRefreshToken(userId) {
  const jti = crypto.randomBytes(16).toString("hex");
  const options = {
    expiresIn: env.REFRESH_TOKEN_EXPIRES_IN
  };
  const token = jwt.sign({ sub: userId, jti, type: "refresh" }, env.JWT_REFRESH_SECRET, options);
  const decoded = jwt.decode(token);
  const expiresAt = decoded?.exp ? new Date(decoded.exp * 1e3) : new Date(Date.now() + 7 * 24 * 60 * 60 * 1e3);
  return { token, jti, expiresAt };
}
function verifyAccessToken(token) {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
  if (decoded.type !== "access") {
    throw new Error("Invalid token type");
  }
  return decoded;
}
function verifyRefreshToken(token) {
  const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET);
  if (decoded.type !== "refresh") {
    throw new Error("Invalid token type");
  }
  return decoded;
}
function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}
function getRefreshCookieOptions(expiresAt) {
  const isProd = env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? "lax" : "lax",
    path: "/api/v1/auth",
    ...expiresAt ? { expires: expiresAt } : {}
  };
}

// server/src/middleware/auth.ts
async function authenticate(req, _res, next) {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
      throw new AppError(401, "Authentication required", "AUTH_REQUIRED");
    }
    const token = header.slice(7).trim();
    if (!token) {
      throw new AppError(401, "Authentication token missing", "AUTH_REQUIRED");
    }
    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw new AppError(401, "Access token is invalid or expired", "TOKEN_EXPIRED");
    }
    const user = await User.findById(payload.sub).select(
      "_id name email role department jobTitle isActive"
    );
    if (!user) {
      throw new AppError(401, "Account not found", "AUTH_REQUIRED");
    }
    if (!user.isActive) {
      throw new AppError(403, "Your account has been deactivated", "ACCOUNT_DISABLED");
    }
    req.user = {
      id: String(user._id),
      email: user.email,
      name: user.name,
      role: user.role,
      department: user.department,
      jobTitle: user.jobTitle
    };
    next();
  } catch (err) {
    next(err);
  }
}
function authorize(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, "Authentication required", "AUTH_REQUIRED"));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          403,
          "You do not have permission to perform this action",
          "FORBIDDEN"
        )
      );
    }
    next();
  };
}

// server/src/middleware/validate.ts
import { ZodError } from "zod";
function validate(schemas) {
  return (req, _res, next) => {
    try {
      if (schemas.body) {
        req.body = schemas.body.parse(req.body);
      }
      if (schemas.query) {
        req.query = schemas.query.parse(req.query);
      }
      if (schemas.params) {
        req.params = schemas.params.parse(req.params);
      }
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        return next(
          new AppError(400, "Validation failed", "VALIDATION_ERROR", err.flatten().fieldErrors)
        );
      }
      next(err);
    }
  };
}

// server/src/controllers/auth.controller.ts
import bcrypt from "bcrypt";

// server/src/services/audit.service.ts
async function recordAudit(input) {
  const doc = {
    actorId: input.actor.id,
    actorName: input.actor.name,
    actorEmail: input.actor.email,
    actorRole: input.actor.role,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    summary: input.summary,
    metadata: input.metadata ?? {}
  };
  if (input.session) {
    const [created] = await AuditLog.create([doc], { session: input.session });
    return created;
  }
  return AuditLog.create(doc);
}

// server/src/controllers/auth.controller.ts
var BCRYPT_ROUNDS = 10;
async function issueSession(res, user, req) {
  const userId = String(user._id);
  const accessToken = signAccessToken({
    sub: userId,
    email: user.email,
    name: user.name,
    role: user.role
  });
  const { token: refreshToken, jti, expiresAt } = signRefreshToken(userId);
  await RefreshToken.create({
    userId,
    tokenHash: hashToken(refreshToken),
    jti,
    expiresAt,
    userAgent: String(req.headers["user-agent"] ?? "").slice(0, 300),
    ipAddress: String(req.ip ?? "").slice(0, 80)
  });
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions(expiresAt));
  return {
    accessToken,
    user: {
      id: userId,
      name: user.name,
      email: user.email,
      role: user.role,
      department: user.department,
      jobTitle: user.jobTitle
    }
  };
}
var login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email: email.toLowerCase() }).select("+passwordHash");
  if (!user) {
    throw new AppError(401, "Invalid email or password", "INVALID_CREDENTIALS");
  }
  if (!user.isActive) {
    throw new AppError(403, "Your account has been deactivated. Contact an administrator.", "ACCOUNT_DISABLED");
  }
  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    throw new AppError(401, "Invalid email or password", "INVALID_CREDENTIALS");
  }
  user.lastLoginAt = /* @__PURE__ */ new Date();
  await user.save();
  const session = await issueSession(res, user, req);
  return sendSuccess(res, session);
});
var register = asyncHandler(async (req, res) => {
  const settings = await AppSettings.findOne({ key: "global" }).lean();
  if (!settings?.allowPublicRegistration) {
    throw new AppError(
      403,
      "Public self-registration is disabled. Please ask your administrator to create an account.",
      "REGISTRATION_DISABLED"
    );
  }
  const { name, email, password, department, jobTitle } = req.body;
  const exists = await User.findOne({ email: email.toLowerCase() }).lean();
  if (exists) {
    throw new AppError(409, "An account with this email already exists", "EMAIL_EXISTS");
  }
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const user = await User.create({
    name,
    email: email.toLowerCase(),
    passwordHash,
    role: "EMPLOYEE",
    department: department || "General",
    jobTitle: jobTitle || "Team Member",
    isActive: true,
    lastLoginAt: /* @__PURE__ */ new Date()
  });
  await recordAudit({
    actor: { id: String(user._id), name: user.name, email: user.email, role: user.role },
    action: "USER_REGISTERED",
    entityType: "USER",
    entityId: String(user._id),
    summary: `${user.name} registered as an EMPLOYEE`
  });
  const session = await issueSession(res, user, req);
  return sendSuccess(res, session, 201);
});
var refresh = asyncHandler(async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE_NAME];
  if (!token) {
    throw new AppError(401, "Refresh token missing", "REFRESH_REQUIRED");
  }
  let payload;
  try {
    payload = verifyRefreshToken(token);
  } catch {
    res.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions());
    throw new AppError(401, "Refresh token expired or invalid", "REFRESH_INVALID");
  }
  const tokenHash = hashToken(token);
  const stored = await RefreshToken.findOne({ tokenHash });
  if (!stored || stored.revokedAt || stored.expiresAt.getTime() < Date.now()) {
    res.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions());
    throw new AppError(401, "Session has expired. Please log in again.", "SESSION_REVOKED");
  }
  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) {
    stored.revokedAt = /* @__PURE__ */ new Date();
    await stored.save();
    res.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions());
    throw new AppError(401, "Account unavailable", "ACCOUNT_DISABLED");
  }
  const { token: newRefreshToken, jti, expiresAt } = signRefreshToken(String(user._id));
  const newHash = hashToken(newRefreshToken);
  stored.revokedAt = /* @__PURE__ */ new Date();
  stored.replacedByTokenHash = newHash;
  await stored.save();
  await RefreshToken.create({
    userId: user._id,
    tokenHash: newHash,
    jti,
    expiresAt,
    userAgent: String(req.headers["user-agent"] ?? "").slice(0, 300),
    ipAddress: String(req.ip ?? "").slice(0, 80)
  });
  res.cookie(REFRESH_COOKIE_NAME, newRefreshToken, getRefreshCookieOptions(expiresAt));
  const accessToken = signAccessToken({
    sub: String(user._id),
    email: user.email,
    name: user.name,
    role: user.role
  });
  return sendSuccess(res, {
    accessToken,
    user: user.toJSON()
  });
});
var logout = asyncHandler(async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE_NAME];
  if (token) {
    await RefreshToken.updateOne(
      { tokenHash: hashToken(token), revokedAt: null },
      { $set: { revokedAt: /* @__PURE__ */ new Date() } }
    );
  }
  res.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions());
  return sendSuccess(res, { message: "Logged out successfully" });
});
var me = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) {
    throw new AppError(404, "User not found", "USER_NOT_FOUND");
  }
  return sendSuccess(res, user.toJSON());
});

// server/src/controllers/users.controller.ts
import bcrypt2 from "bcrypt";

// server/src/services/notification.service.ts
async function createNotification(input) {
  const payload = {
    userId: input.userId,
    type: input.type,
    title: input.title,
    message: input.message,
    entityType: input.entityType ?? "TASK",
    entityId: input.entityId ?? null,
    link: input.link ?? "",
    dedupeKey: input.dedupeKey ?? null
  };
  try {
    if (input.session) {
      const [created] = await Notification.create([payload], { session: input.session });
      return created;
    }
    return await Notification.create(payload);
  } catch (err) {
    if (typeof err === "object" && err !== null && "code" in err && err.code === 11e3) {
      return null;
    }
    throw err;
  }
}
async function syncDeadlineNotificationsForUser(userId) {
  const settings = await AppSettings.findOne({ key: "global" }).lean();
  const warningHours = settings?.deadlineWarningHours ?? 48;
  const now = /* @__PURE__ */ new Date();
  const soon = new Date(now.getTime() + warningHours * 60 * 60 * 1e3);
  const dateBucket = now.toISOString().slice(0, 10);
  const activeTasks = await Task.find({
    status: { $in: ["DRAFT", "PENDING_APPROVAL", "IN_REVIEW", "CHANGES_REQUESTED"] },
    $or: [{ assignedTo: userId }, { currentReviewerId: userId }],
    deadline: { $lte: soon }
  }).select("_id taskCode title deadline status assignedTo currentReviewerId").limit(25).lean();
  for (const task of activeTasks) {
    const isOverdue = new Date(task.deadline).getTime() < now.getTime();
    const type = isOverdue ? "TASK_OVERDUE" : "DEADLINE_APPROACHING";
    const title = isOverdue ? `Overdue: ${task.taskCode}` : `Deadline approaching: ${task.taskCode}`;
    const message = isOverdue ? `"${task.title}" passed its deadline.` : `"${task.title}" is due within ${warningHours} hours.`;
    await createNotification({
      userId,
      type,
      title,
      message,
      entityType: "TASK",
      entityId: task._id,
      link: `/tasks/${String(task._id)}`,
      dedupeKey: `${type}:${String(task._id)}:${dateBucket}`
    });
  }
}

// server/src/controllers/users.controller.ts
var BCRYPT_ROUNDS2 = 10;
var listUsers = asyncHandler(async (req, res) => {
  const { search, role, isActive } = req.query;
  const { page, limit, skip } = parsePagination(req.query, 50, 100);
  const filter = {};
  if (role && ["ADMIN", "REVIEWER", "EMPLOYEE"].includes(role)) {
    filter.role = role;
  }
  if (isActive === "true") filter.isActive = true;
  if (isActive === "false") filter.isActive = false;
  if (req.user.role !== "ADMIN") {
    filter.isActive = true;
  }
  if (search && search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ name: regex }, { email: regex }, { department: regex }, { jobTitle: regex }];
  }
  const projection = req.user.role === "ADMIN" ? "-passwordHash" : "name email role department jobTitle isActive";
  const [users, total] = await Promise.all([
    User.find(filter).select(projection).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    User.countDocuments(filter)
  ]);
  const data = users.map((u) => ({
    ...u,
    id: String(u._id),
    _id: void 0,
    __v: void 0
  }));
  return sendSuccess(res, data, 200, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1
  });
});
var getUserById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, "Invalid user ID", "INVALID_ID");
  const user = await User.findById(id).select("-passwordHash").lean();
  if (!user) throw new AppError(404, "User not found", "USER_NOT_FOUND");
  const [assignedCount, createdCount, pendingReviewCount] = await Promise.all([
    Task.countDocuments({ assignedTo: id }),
    Task.countDocuments({ createdBy: id }),
    Task.countDocuments({
      currentReviewerId: id,
      status: { $in: ["PENDING_APPROVAL", "IN_REVIEW"] }
    })
  ]);
  return sendSuccess(res, {
    ...user,
    id: String(user._id),
    _id: void 0,
    __v: void 0,
    stats: { assignedCount, createdCount, pendingReviewCount }
  });
});
var createUser = asyncHandler(async (req, res) => {
  const { name, email, password, role, department, jobTitle, isActive } = req.body;
  const exists = await User.findOne({ email: email.toLowerCase() }).lean();
  if (exists) {
    throw new AppError(409, "A user with this email already exists", "EMAIL_EXISTS");
  }
  const passwordHash = await bcrypt2.hash(password, BCRYPT_ROUNDS2);
  const user = await User.create({
    name,
    email: email.toLowerCase(),
    passwordHash,
    role,
    department,
    jobTitle,
    isActive
  });
  await recordAudit({
    actor: req.user,
    action: "USER_CREATED",
    entityType: "USER",
    entityId: String(user._id),
    summary: `${req.user.name} created user ${user.name} (${user.email}) with role ${user.role}`,
    metadata: { role: user.role, department: user.department }
  });
  return sendSuccess(res, user.toJSON(), 201);
});
var updateUser = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, "Invalid user ID", "INVALID_ID");
  const user = await User.findById(id);
  if (!user) throw new AppError(404, "User not found", "USER_NOT_FOUND");
  const { name, role, department, jobTitle, password } = req.body;
  const previousRole = user.role;
  if (name !== void 0) user.name = name;
  if (department !== void 0) user.department = department;
  if (jobTitle !== void 0) user.jobTitle = jobTitle;
  if (role !== void 0) {
    if (String(user._id) === req.user.id && role !== "ADMIN") {
      throw new AppError(400, "You cannot remove your own ADMIN role", "CANNOT_DEMOTE_SELF");
    }
    user.role = role;
  }
  if (password) {
    user.passwordHash = await bcrypt2.hash(password, BCRYPT_ROUNDS2);
  }
  await user.save();
  const roleChanged = role !== void 0 && role !== previousRole;
  await recordAudit({
    actor: req.user,
    action: roleChanged ? "USER_ROLE_CHANGED" : "USER_UPDATED",
    entityType: "USER",
    entityId: String(user._id),
    summary: roleChanged ? `${req.user.name} changed ${user.name}'s role from ${previousRole} to ${user.role}` : `${req.user.name} updated profile for ${user.name}`,
    metadata: roleChanged ? { previousRole, newRole: user.role } : void 0
  });
  if (roleChanged) {
    await createNotification({
      userId: user._id,
      type: "USER_UPDATED",
      title: "Your role has been updated",
      message: `${req.user.name} updated your TaskFlow role from ${previousRole} to ${user.role}.`,
      entityType: "USER",
      entityId: user._id,
      link: "/dashboard"
    });
  }
  return sendSuccess(res, user.toJSON());
});
var updateUserStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, "Invalid user ID", "INVALID_ID");
  const { isActive } = req.body;
  if (String(id) === req.user.id && !isActive) {
    throw new AppError(400, "You cannot deactivate your own account", "CANNOT_DEACTIVATE_SELF");
  }
  const user = await User.findByIdAndUpdate(
    id,
    { $set: { isActive } },
    { new: true }
  );
  if (!user) throw new AppError(404, "User not found", "USER_NOT_FOUND");
  if (!isActive) {
    await RefreshToken.updateMany(
      { userId: id, revokedAt: null },
      { $set: { revokedAt: /* @__PURE__ */ new Date() } }
    );
  }
  await recordAudit({
    actor: req.user,
    action: isActive ? "USER_ACTIVATED" : "USER_DEACTIVATED",
    entityType: "USER",
    entityId: String(user._id),
    summary: `${req.user.name} ${isActive ? "activated" : "deactivated"} user ${user.name} (${user.email})`
  });
  return sendSuccess(res, user.toJSON());
});

// server/src/controllers/workflows.controller.ts
async function validateAndNormalizeStages(stages) {
  const sorted = [...stages].sort((a, b) => a.order - b.order);
  const normalized = sorted.map((s, idx) => ({
    order: idx + 1,
    name: s.name.trim(),
    description: (s.description ?? "").trim(),
    approverId: s.approverId,
    slaHours: s.slaHours
  }));
  const approverIds = normalized.map((s) => s.approverId);
  const approvers = await User.find({ _id: { $in: approverIds } }).select("_id name isActive").lean();
  const approverMap = new Map(approvers.map((u) => [String(u._id), u]));
  for (const stage of normalized) {
    const approver = approverMap.get(stage.approverId);
    if (!approver) {
      throw new AppError(
        400,
        `Approver for stage "${stage.name}" does not exist`,
        "APPROVER_NOT_FOUND"
      );
    }
    if (!approver.isActive) {
      throw new AppError(
        400,
        `Approver "${approver.name}" for stage "${stage.name}" is inactive`,
        "APPROVER_INACTIVE"
      );
    }
  }
  return normalized;
}
var listWorkflows = asyncHandler(async (req, res) => {
  const { activeOnly } = req.query;
  const filter = {};
  if (activeOnly === "true" || req.user.role !== "ADMIN") {
    filter.isActive = true;
  }
  const workflows = await Workflow.find(filter).populate("stages.approverId", "name email role department jobTitle isActive").populate("createdBy", "name email").sort({ createdAt: -1 }).lean();
  const data = workflows.map((wf) => ({
    ...wf,
    id: String(wf._id),
    _id: void 0,
    __v: void 0,
    stages: wf.stages.map((s) => ({
      ...s,
      approver: s.approverId && typeof s.approverId === "object" ? {
        id: String(s.approverId._id),
        name: s.approverId.name,
        email: s.approverId.email,
        role: s.approverId.role,
        department: s.approverId.department
      } : null,
      approverId: s.approverId && typeof s.approverId === "object" ? String(s.approverId._id) : String(s.approverId)
    }))
  }));
  return sendSuccess(res, data);
});
var getWorkflowById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, "Invalid workflow ID", "INVALID_ID");
  const wf = await Workflow.findById(id).populate("stages.approverId", "name email role department jobTitle isActive").populate("createdBy", "name email").lean();
  if (!wf) throw new AppError(404, "Workflow not found", "WORKFLOW_NOT_FOUND");
  const taskCount = await Task.countDocuments({ workflowId: id });
  return sendSuccess(res, {
    ...wf,
    id: String(wf._id),
    _id: void 0,
    __v: void 0,
    taskCount,
    stages: wf.stages.map((s) => ({
      ...s,
      approver: s.approverId && typeof s.approverId === "object" ? {
        id: String(s.approverId._id),
        name: s.approverId.name,
        email: s.approverId.email,
        role: s.approverId.role,
        department: s.approverId.department
      } : null,
      approverId: s.approverId && typeof s.approverId === "object" ? String(s.approverId._id) : String(s.approverId)
    }))
  });
});
var createWorkflow = asyncHandler(async (req, res) => {
  const { name, description, category, isActive, allowSelfApproval, stages } = req.body;
  const normalizedStages = await validateAndNormalizeStages(stages);
  const wf = await Workflow.create({
    name,
    description,
    category,
    isActive,
    allowSelfApproval,
    stages: normalizedStages,
    createdBy: req.user.id,
    updatedBy: req.user.id,
    version: 1
  });
  await recordAudit({
    actor: req.user,
    action: "WORKFLOW_CREATED",
    entityType: "WORKFLOW",
    entityId: String(wf._id),
    summary: `${req.user.name} created workflow "${wf.name}" with ${wf.stages.length} stage(s)`,
    metadata: { stageCount: wf.stages.length, category: wf.category }
  });
  return sendSuccess(res, wf.toJSON(), 201);
});
var updateWorkflow = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, "Invalid workflow ID", "INVALID_ID");
  const wf = await Workflow.findById(id);
  if (!wf) throw new AppError(404, "Workflow not found", "WORKFLOW_NOT_FOUND");
  const { name, description, category, isActive, allowSelfApproval, stages } = req.body;
  if (name !== void 0) wf.name = name;
  if (description !== void 0) wf.description = description;
  if (category !== void 0) wf.category = category;
  if (isActive !== void 0) wf.isActive = isActive;
  if (allowSelfApproval !== void 0) wf.allowSelfApproval = allowSelfApproval;
  if (stages !== void 0) {
    wf.stages = await validateAndNormalizeStages(stages);
    wf.version += 1;
  }
  wf.updatedBy = req.user.id;
  await wf.save();
  await recordAudit({
    actor: req.user,
    action: "WORKFLOW_UPDATED",
    entityType: "WORKFLOW",
    entityId: String(wf._id),
    summary: `${req.user.name} updated workflow "${wf.name}" (v${wf.version})`,
    metadata: { version: wf.version, isActive: wf.isActive }
  });
  return sendSuccess(res, wf.toJSON());
});
var deleteWorkflow = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, "Invalid workflow ID", "INVALID_ID");
  const wf = await Workflow.findById(id);
  if (!wf) throw new AppError(404, "Workflow not found", "WORKFLOW_NOT_FOUND");
  const linkedTasks = await Task.countDocuments({ workflowId: id });
  if (linkedTasks > 0) {
    throw new AppError(
      409,
      `Cannot delete workflow because ${linkedTasks} task(s) reference it. Deactivate it instead.`,
      "WORKFLOW_IN_USE"
    );
  }
  await Workflow.deleteOne({ _id: id });
  await recordAudit({
    actor: req.user,
    action: "WORKFLOW_DELETED",
    entityType: "WORKFLOW",
    entityId: id,
    summary: `${req.user.name} deleted workflow "${wf.name}"`
  });
  return sendSuccess(res, { message: "Workflow deleted successfully" });
});

// server/src/controllers/tasks.controller.ts
import crypto2 from "node:crypto";
import mongoose13 from "mongoose";

// server/src/services/approval.service.ts
import mongoose12 from "mongoose";

// server/src/utils/transaction.ts
import mongoose11 from "mongoose";
async function withOptionalTransaction(work) {
  let session = null;
  try {
    session = await mongoose11.startSession();
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const isTxnUnsupported = message.includes("Transaction numbers are only allowed on a replica set member or mongos") || message.includes("Sessions are not supported") || message.includes("does not support retryable writes");
    if (isTxnUnsupported) {
      return work(null);
    }
    throw err;
  } finally {
    if (session) {
      await session.endSession();
    }
  }
}

// server/src/services/approval.service.ts
async function buildWorkflowSnapshot(workflowId, session) {
  const wfQuery = Workflow.findById(workflowId);
  if (session) wfQuery.session(session);
  const workflow = await wfQuery;
  if (!workflow) {
    throw new AppError(404, "Selected workflow was not found", "WORKFLOW_NOT_FOUND");
  }
  if (!workflow.isActive) {
    throw new AppError(400, "Selected workflow is inactive", "WORKFLOW_INACTIVE");
  }
  if (!workflow.stages || workflow.stages.length === 0) {
    throw new AppError(400, "Workflow has no approval stages configured", "WORKFLOW_EMPTY");
  }
  const approverIds = workflow.stages.map((s) => s.approverId);
  const userQuery = User.find({ _id: { $in: approverIds } }).select("_id name email isActive");
  if (session) userQuery.session(session);
  const approvers = await userQuery.lean();
  const approverMap = new Map(approvers.map((u) => [String(u._id), u]));
  const sortedStages = [...workflow.stages].sort((a, b) => a.order - b.order);
  const snapshotStages = sortedStages.map((stage) => {
    const approver = approverMap.get(String(stage.approverId));
    if (!approver) {
      throw new AppError(
        400,
        `Approver for stage "${stage.name}" no longer exists`,
        "APPROVER_NOT_FOUND"
      );
    }
    if (!approver.isActive) {
      throw new AppError(
        400,
        `Approver ${approver.name} for stage "${stage.name}" is inactive`,
        "APPROVER_INACTIVE"
      );
    }
    return {
      order: stage.order,
      name: stage.name,
      description: stage.description ?? "",
      approverId: stage.approverId,
      approverName: approver.name,
      approverEmail: approver.email,
      slaHours: stage.slaHours
    };
  });
  return {
    workflowId: workflow._id,
    workflowName: workflow.name,
    workflowVersion: workflow.version,
    allowSelfApproval: Boolean(workflow.allowSelfApproval),
    capturedAt: /* @__PURE__ */ new Date(),
    stages: snapshotStages
  };
}
async function submitTaskForApproval(taskId, actor) {
  return withOptionalTransaction(async (session) => {
    const taskQuery = Task.findById(taskId);
    if (session) taskQuery.session(session);
    const task = await taskQuery;
    if (!task) throw new AppError(404, "Task not found", "TASK_NOT_FOUND");
    const isOwner = String(task.createdBy) === actor.id || String(task.assignedTo) === actor.id;
    if (actor.role !== "ADMIN" && !isOwner) {
      throw new AppError(403, "Only the task owner or an admin can submit this task", "FORBIDDEN");
    }
    if (!["DRAFT", "CHANGES_REQUESTED"].includes(task.status)) {
      throw new AppError(
        409,
        `Task cannot be submitted while in "${task.status}" status`,
        "INVALID_TRANSITION"
      );
    }
    if (!task.workflowId) {
      throw new AppError(
        400,
        "Assign a workflow to this task before submitting for approval",
        "WORKFLOW_REQUIRED"
      );
    }
    const snapshot = task.status === "CHANGES_REQUESTED" && task.workflowSnapshot ? task.workflowSnapshot : await buildWorkflowSnapshot(task.workflowId, session);
    const firstStage = snapshot.stages[0];
    const nextRound = (task.submissionRound ?? 0) + 1;
    const now = /* @__PURE__ */ new Date();
    const dueAt = new Date(now.getTime() + firstStage.slaHours * 60 * 60 * 1e3);
    const updatedTask = await Task.findOneAndUpdate(
      {
        _id: task._id,
        status: task.status,
        submissionRound: task.submissionRound
      },
      {
        $set: {
          status: "PENDING_APPROVAL",
          workflowSnapshot: snapshot,
          currentStageOrder: firstStage.order,
          currentReviewerId: firstStage.approverId,
          submissionRound: nextRound,
          submittedAt: now,
          rejectionReason: null,
          changesRequestedNote: null
        },
        $inc: { version: 1 }
      },
      { new: true, ...session ? { session } : {} }
    );
    if (!updatedTask) {
      throw new AppError(
        409,
        "Task was modified concurrently. Please refresh and try again.",
        "CONCURRENT_CONFLICT"
      );
    }
    const approvalDoc = {
      taskId: updatedTask._id,
      workflowId: snapshot.workflowId,
      stageOrder: firstStage.order,
      stageName: firstStage.name,
      submissionRound: nextRound,
      reviewerId: firstStage.approverId,
      status: "PENDING",
      comment: "",
      dueAt
    };
    const [approval] = session ? await Approval.create([approvalDoc], { session }) : [await Approval.create(approvalDoc)];
    const isResubmission = task.status === "CHANGES_REQUESTED";
    await recordAudit({
      actor,
      action: isResubmission ? "TASK_RESUBMITTED" : "TASK_SUBMITTED",
      entityType: "TASK",
      entityId: String(updatedTask._id),
      summary: `${actor.name} ${isResubmission ? "resubmitted" : "submitted"} "${updatedTask.title}" (${updatedTask.taskCode}) to stage "${firstStage.name}" (round ${nextRound})`,
      metadata: {
        stageOrder: firstStage.order,
        stageName: firstStage.name,
        reviewerId: String(firstStage.approverId),
        submissionRound: nextRound
      },
      session
    });
    await createNotification({
      userId: firstStage.approverId,
      type: isResubmission ? "TASK_RESUBMITTED" : "APPROVAL_PENDING",
      title: isResubmission ? `Resubmitted for review: ${updatedTask.taskCode}` : `Approval required: ${updatedTask.taskCode}`,
      message: `${actor.name} submitted "${updatedTask.title}" for stage "${firstStage.name}".`,
      entityType: "TASK",
      entityId: updatedTask._id,
      link: `/tasks/${String(updatedTask._id)}`,
      session
    });
    return { task: updatedTask, approval };
  });
}
function assertReviewerAuthorized(approvalReviewerId, task, actor) {
  const isAssignedReviewer = String(approvalReviewerId) === actor.id;
  if (!isAssignedReviewer && actor.role !== "ADMIN") {
    throw new AppError(
      403,
      "Only the assigned reviewer can act on this approval stage",
      "NOT_ASSIGNED_REVIEWER"
    );
  }
  const isRequester = String(task.createdBy) === actor.id || String(task.assignedTo) === actor.id;
  if (isRequester && !task.workflowSnapshot?.allowSelfApproval && actor.role !== "ADMIN") {
    throw new AppError(
      403,
      "Self-approval is disabled for this workflow",
      "SELF_APPROVAL_FORBIDDEN"
    );
  }
}
async function approveStage(approvalId, actor, comment = "") {
  return withOptionalTransaction(async (session) => {
    const approvalQuery = Approval.findById(approvalId);
    if (session) approvalQuery.session(session);
    const existing = await approvalQuery;
    if (!existing) {
      throw new AppError(404, "Approval record not found", "APPROVAL_NOT_FOUND");
    }
    const taskQuery = Task.findById(existing.taskId);
    if (session) taskQuery.session(session);
    const task = await taskQuery;
    if (!task) throw new AppError(404, "Task not found", "TASK_NOT_FOUND");
    assertReviewerAuthorized(existing.reviewerId, task, actor);
    if (existing.status !== "PENDING") {
      throw new AppError(
        409,
        `This stage has already been processed (${existing.status})`,
        "STAGE_ALREADY_DECIDED"
      );
    }
    if (task.currentStageOrder !== existing.stageOrder || task.submissionRound !== existing.submissionRound) {
      throw new AppError(
        409,
        "Sequential stage check failed: this is not the active approval stage",
        "OUT_OF_SEQUENCE"
      );
    }
    const now = /* @__PURE__ */ new Date();
    const updatedApproval = await Approval.findOneAndUpdate(
      { _id: existing._id, status: "PENDING" },
      {
        $set: {
          status: "APPROVED",
          comment: comment.trim(),
          decidedAt: now,
          decidedBy: actor.id
        }
      },
      { new: true, ...session ? { session } : {} }
    );
    if (!updatedApproval) {
      throw new AppError(
        409,
        "Duplicate approval prevented: this stage was already approved",
        "CONCURRENT_APPROVAL"
      );
    }
    const stages = [...task.workflowSnapshot?.stages ?? []].sort((a, b) => a.order - b.order);
    const nextStage = stages.find((s) => s.order === existing.stageOrder + 1);
    if (nextStage) {
      const updatedTask2 = await Task.findOneAndUpdate(
        {
          _id: task._id,
          status: { $in: ["PENDING_APPROVAL", "IN_REVIEW"] },
          currentStageOrder: existing.stageOrder,
          submissionRound: existing.submissionRound
        },
        {
          $set: {
            status: "IN_REVIEW",
            currentStageOrder: nextStage.order,
            currentReviewerId: nextStage.approverId
          },
          $inc: { version: 1 }
        },
        { new: true, ...session ? { session } : {} }
      );
      if (!updatedTask2) {
        throw new AppError(
          409,
          "Task state changed concurrently. Approval aborted.",
          "CONCURRENT_CONFLICT"
        );
      }
      const nextApprovalDoc = {
        taskId: updatedTask2._id,
        workflowId: task.workflowSnapshot.workflowId,
        stageOrder: nextStage.order,
        stageName: nextStage.name,
        submissionRound: existing.submissionRound,
        reviewerId: nextStage.approverId,
        status: "PENDING",
        comment: "",
        dueAt: new Date(now.getTime() + nextStage.slaHours * 60 * 60 * 1e3)
      };
      const [nextApproval] = session ? await Approval.create([nextApprovalDoc], { session }) : [await Approval.create(nextApprovalDoc)];
      await recordAudit({
        actor,
        action: "APPROVAL_APPROVED",
        entityType: "APPROVAL",
        entityId: String(updatedApproval._id),
        summary: `${actor.name} approved stage "${existing.stageName}" for "${updatedTask2.title}" (${updatedTask2.taskCode}); moved to "${nextStage.name}"`,
        metadata: {
          taskId: String(updatedTask2._id),
          stageOrder: existing.stageOrder,
          nextStageOrder: nextStage.order,
          comment
        },
        session
      });
      await createNotification({
        userId: nextStage.approverId,
        type: "APPROVAL_PENDING",
        title: `Approval required: ${updatedTask2.taskCode}`,
        message: `Stage "${existing.stageName}" was approved. "${updatedTask2.title}" is now awaiting your review at "${nextStage.name}".`,
        entityType: "TASK",
        entityId: updatedTask2._id,
        link: `/tasks/${String(updatedTask2._id)}`,
        session
      });
      await createNotification({
        userId: updatedTask2.createdBy,
        type: "APPROVAL_APPROVED",
        title: `Stage approved: ${updatedTask2.taskCode}`,
        message: `${actor.name} approved stage "${existing.stageName}". Moving to "${nextStage.name}".`,
        entityType: "TASK",
        entityId: updatedTask2._id,
        link: `/tasks/${String(updatedTask2._id)}`,
        session
      });
      return { task: updatedTask2, approval: updatedApproval, nextApproval };
    }
    const updatedTask = await Task.findOneAndUpdate(
      {
        _id: task._id,
        status: { $in: ["PENDING_APPROVAL", "IN_REVIEW"] },
        currentStageOrder: existing.stageOrder,
        submissionRound: existing.submissionRound
      },
      {
        $set: {
          status: "APPROVED",
          currentReviewerId: null,
          completedAt: now
        },
        $inc: { version: 1 }
      },
      { new: true, ...session ? { session } : {} }
    );
    if (!updatedTask) {
      throw new AppError(
        409,
        "Task state changed concurrently. Approval aborted.",
        "CONCURRENT_CONFLICT"
      );
    }
    await recordAudit({
      actor,
      action: "APPROVAL_FINAL_APPROVED",
      entityType: "APPROVAL",
      entityId: String(updatedApproval._id),
      summary: `${actor.name} completed final approval stage "${existing.stageName}" for "${updatedTask.title}" (${updatedTask.taskCode})`,
      metadata: {
        taskId: String(updatedTask._id),
        stageOrder: existing.stageOrder,
        comment
      },
      session
    });
    await createNotification({
      userId: updatedTask.createdBy,
      type: "APPROVAL_APPROVED",
      title: `Approved: ${updatedTask.taskCode}`,
      message: `All workflow stages for "${updatedTask.title}" have been approved.`,
      entityType: "TASK",
      entityId: updatedTask._id,
      link: `/tasks/${String(updatedTask._id)}`,
      session
    });
    if (String(updatedTask.assignedTo) !== String(updatedTask.createdBy)) {
      await createNotification({
        userId: updatedTask.assignedTo,
        type: "APPROVAL_APPROVED",
        title: `Approved: ${updatedTask.taskCode}`,
        message: `All workflow stages for "${updatedTask.title}" have been approved.`,
        entityType: "TASK",
        entityId: updatedTask._id,
        link: `/tasks/${String(updatedTask._id)}`,
        session
      });
    }
    return { task: updatedTask, approval: updatedApproval, nextApproval: null };
  });
}
async function rejectStage(approvalId, actor, reason) {
  return withOptionalTransaction(async (session) => {
    const approvalQuery = Approval.findById(approvalId);
    if (session) approvalQuery.session(session);
    const existing = await approvalQuery;
    if (!existing) {
      throw new AppError(404, "Approval record not found", "APPROVAL_NOT_FOUND");
    }
    const taskQuery = Task.findById(existing.taskId);
    if (session) taskQuery.session(session);
    const task = await taskQuery;
    if (!task) throw new AppError(404, "Task not found", "TASK_NOT_FOUND");
    assertReviewerAuthorized(existing.reviewerId, task, actor);
    if (existing.status !== "PENDING") {
      throw new AppError(
        409,
        `This stage has already been processed (${existing.status})`,
        "STAGE_ALREADY_DECIDED"
      );
    }
    const now = /* @__PURE__ */ new Date();
    const updatedApproval = await Approval.findOneAndUpdate(
      { _id: existing._id, status: "PENDING" },
      {
        $set: {
          status: "REJECTED",
          comment: reason.trim(),
          decidedAt: now,
          decidedBy: actor.id
        }
      },
      { new: true, ...session ? { session } : {} }
    );
    if (!updatedApproval) {
      throw new AppError(
        409,
        "This approval stage was already processed concurrently",
        "CONCURRENT_APPROVAL"
      );
    }
    const updatedTask = await Task.findOneAndUpdate(
      {
        _id: task._id,
        status: { $in: ["PENDING_APPROVAL", "IN_REVIEW"] },
        currentStageOrder: existing.stageOrder,
        submissionRound: existing.submissionRound
      },
      {
        $set: {
          status: "REJECTED",
          currentReviewerId: null,
          rejectionReason: reason.trim()
        },
        $inc: { version: 1 }
      },
      { new: true, ...session ? { session } : {} }
    );
    if (!updatedTask) {
      throw new AppError(409, "Task state changed concurrently", "CONCURRENT_CONFLICT");
    }
    await recordAudit({
      actor,
      action: "APPROVAL_REJECTED",
      entityType: "APPROVAL",
      entityId: String(updatedApproval._id),
      summary: `${actor.name} rejected "${updatedTask.title}" (${updatedTask.taskCode}) at stage "${existing.stageName}"`,
      metadata: { taskId: String(updatedTask._id), stageOrder: existing.stageOrder, reason },
      session
    });
    await createNotification({
      userId: updatedTask.createdBy,
      type: "APPROVAL_REJECTED",
      title: `Rejected: ${updatedTask.taskCode}`,
      message: `${actor.name} rejected "${updatedTask.title}": ${reason.trim()}`,
      entityType: "TASK",
      entityId: updatedTask._id,
      link: `/tasks/${String(updatedTask._id)}`,
      session
    });
    return { task: updatedTask, approval: updatedApproval };
  });
}
async function requestChangesOnStage(approvalId, actor, comment) {
  return withOptionalTransaction(async (session) => {
    const approvalQuery = Approval.findById(approvalId);
    if (session) approvalQuery.session(session);
    const existing = await approvalQuery;
    if (!existing) {
      throw new AppError(404, "Approval record not found", "APPROVAL_NOT_FOUND");
    }
    const taskQuery = Task.findById(existing.taskId);
    if (session) taskQuery.session(session);
    const task = await taskQuery;
    if (!task) throw new AppError(404, "Task not found", "TASK_NOT_FOUND");
    assertReviewerAuthorized(existing.reviewerId, task, actor);
    if (existing.status !== "PENDING") {
      throw new AppError(
        409,
        `This stage has already been processed (${existing.status})`,
        "STAGE_ALREADY_DECIDED"
      );
    }
    const now = /* @__PURE__ */ new Date();
    const updatedApproval = await Approval.findOneAndUpdate(
      { _id: existing._id, status: "PENDING" },
      {
        $set: {
          status: "CHANGES_REQUESTED",
          comment: comment.trim(),
          decidedAt: now,
          decidedBy: actor.id
        }
      },
      { new: true, ...session ? { session } : {} }
    );
    if (!updatedApproval) {
      throw new AppError(
        409,
        "This approval stage was already processed concurrently",
        "CONCURRENT_APPROVAL"
      );
    }
    const updatedTask = await Task.findOneAndUpdate(
      {
        _id: task._id,
        status: { $in: ["PENDING_APPROVAL", "IN_REVIEW"] },
        currentStageOrder: existing.stageOrder,
        submissionRound: existing.submissionRound
      },
      {
        $set: {
          status: "CHANGES_REQUESTED",
          currentReviewerId: null,
          changesRequestedNote: comment.trim()
        },
        $inc: { version: 1 }
      },
      { new: true, ...session ? { session } : {} }
    );
    if (!updatedTask) {
      throw new AppError(409, "Task state changed concurrently", "CONCURRENT_CONFLICT");
    }
    await recordAudit({
      actor,
      action: "CHANGES_REQUESTED",
      entityType: "APPROVAL",
      entityId: String(updatedApproval._id),
      summary: `${actor.name} requested changes on "${updatedTask.title}" (${updatedTask.taskCode}) at stage "${existing.stageName}"`,
      metadata: { taskId: String(updatedTask._id), stageOrder: existing.stageOrder, comment },
      session
    });
    await createNotification({
      userId: updatedTask.createdBy,
      type: "CHANGES_REQUESTED",
      title: `Changes requested: ${updatedTask.taskCode}`,
      message: `${actor.name} requested changes on "${updatedTask.title}": ${comment.trim()}`,
      entityType: "TASK",
      entityId: updatedTask._id,
      link: `/tasks/${String(updatedTask._id)}`,
      session
    });
    return { task: updatedTask, approval: updatedApproval };
  });
}
async function resubmitFromApproval(approvalId, actor, note = "") {
  const approval = await Approval.findById(approvalId).lean();
  if (!approval) {
    throw new AppError(404, "Approval record not found", "APPROVAL_NOT_FOUND");
  }
  const result = await submitTaskForApproval(String(approval.taskId), actor);
  if (note.trim()) {
    await mongoose12.model("Comment").create({
      taskId: approval.taskId,
      authorId: actor.id,
      content: `Resubmission note: ${note.trim()}`
    });
  }
  return result;
}

// server/src/controllers/tasks.controller.ts
function serializeRef(ref) {
  if (!ref) return null;
  if (typeof ref === "object" && "_id" in ref) {
    const r = ref;
    return {
      id: String(r._id),
      ...r.name ? { name: r.name } : {},
      ...r.email ? { email: r.email } : {},
      ...r.role ? { role: r.role } : {},
      ...r.department ? { department: r.department } : {},
      ...r.jobTitle ? { jobTitle: r.jobTitle } : {}
    };
  }
  return String(ref);
}
function serializeTask(t) {
  return {
    ...t,
    id: String(t._id),
    _id: void 0,
    __v: void 0,
    createdBy: serializeRef(t.createdBy),
    assignedTo: serializeRef(t.assignedTo),
    currentReviewerId: serializeRef(t.currentReviewerId),
    workflowId: serializeRef(t.workflowId)
  };
}
function canViewTask(task, user) {
  if (!user) return false;
  if (user.role === "ADMIN") return true;
  const uid = user.id;
  if (String(task.createdBy) === uid || String(task.assignedTo) === uid) return true;
  if (task.currentReviewerId && String(task.currentReviewerId) === uid) return true;
  if (task.workflowSnapshot?.stages?.some((s) => String(s.approverId) === uid)) return true;
  return false;
}
var PRIORITY_RANK_MAP = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };
async function generateTaskCode() {
  const count = await Task.estimatedDocumentCount();
  const suffix = crypto2.randomBytes(2).toString("hex").toUpperCase();
  return `TF-${String(count + 101).padStart(3, "0")}-${suffix}`;
}
var listTasks = asyncHandler(async (req, res) => {
  const {
    search,
    status,
    priority,
    assignedTo,
    workflowId,
    deadlineFrom,
    deadlineTo,
    overdueOnly,
    sortBy = "createdAt",
    sortOrder = "desc"
  } = req.query;
  const { page, limit, skip } = parsePagination(req.query, 20, 100);
  const filter = {};
  const uid = new mongoose13.Types.ObjectId(req.user.id);
  if (req.user.role === "EMPLOYEE") {
    filter.$or = [{ createdBy: uid }, { assignedTo: uid }];
  } else if (req.user.role === "REVIEWER") {
    filter.$or = [
      { createdBy: uid },
      { assignedTo: uid },
      { currentReviewerId: uid },
      { "workflowSnapshot.stages.approverId": uid }
    ];
  }
  if (status) {
    const statuses = status.split(",").map((s) => s.trim()).filter(Boolean);
    filter.status = statuses.length === 1 ? statuses[0] : { $in: statuses };
  }
  if (priority) filter.priority = priority;
  if (assignedTo) filter.assignedTo = new mongoose13.Types.ObjectId(assignedTo);
  if (workflowId) filter.workflowId = new mongoose13.Types.ObjectId(workflowId);
  if (deadlineFrom || deadlineTo || overdueOnly === "true") {
    const deadlineFilter = {};
    if (deadlineFrom) deadlineFilter.$gte = new Date(deadlineFrom);
    if (deadlineTo) deadlineFilter.$lte = new Date(deadlineTo);
    if (overdueOnly === "true") {
      deadlineFilter.$lt = /* @__PURE__ */ new Date();
      if (!status) {
        filter.status = { $in: ["DRAFT", "PENDING_APPROVAL", "IN_REVIEW", "CHANGES_REQUESTED"] };
      }
    }
    filter.deadline = deadlineFilter;
  }
  if (search && search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const searchClause = { $or: [{ title: regex }, { taskCode: regex }, { description: regex }] };
    if (filter.$or) {
      filter.$and = [{ $or: filter.$or }, searchClause];
      delete filter.$or;
    } else {
      filter.$or = searchClause.$or;
    }
  }
  const direction = sortOrder === "asc" ? 1 : -1;
  let tasks;
  let total;
  if (sortBy === "priority") {
    const pipeline = [
      { $match: filter },
      {
        $addFields: {
          priorityRank: {
            $switch: {
              branches: [
                { case: { $eq: ["$priority", "CRITICAL"] }, then: 4 },
                { case: { $eq: ["$priority", "HIGH"] }, then: 3 },
                { case: { $eq: ["$priority", "MEDIUM"] }, then: 2 }
              ],
              default: 1
            }
          }
        }
      },
      { $sort: { priorityRank: direction, createdAt: -1 } },
      { $skip: skip },
      { $limit: limit }
    ];
    const [rawTasks, count] = await Promise.all([
      Task.aggregate(pipeline),
      Task.countDocuments(filter)
    ]);
    const populated = await Task.populate(rawTasks, [
      { path: "createdBy", select: "name email role department" },
      { path: "assignedTo", select: "name email role department" },
      { path: "currentReviewerId", select: "name email role department" },
      { path: "workflowId", select: "name category isActive" }
    ]);
    tasks = populated;
    total = count;
  } else {
    const sortField = ["createdAt", "deadline", "updatedAt", "title"].includes(sortBy) ? sortBy : "createdAt";
    const [rawTasks, count] = await Promise.all([
      Task.find(filter).populate("createdBy", "name email role department").populate("assignedTo", "name email role department").populate("currentReviewerId", "name email role department").populate("workflowId", "name category isActive").sort({ [sortField]: direction }).skip(skip).limit(limit).lean(),
      Task.countDocuments(filter)
    ]);
    tasks = rawTasks;
    total = count;
  }
  return sendSuccess(res, tasks.map(serializeTask), 200, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1,
    priorityRanks: PRIORITY_RANK_MAP
  });
});
var createTask = asyncHandler(async (req, res) => {
  const {
    title,
    description,
    priority,
    deadline,
    assignedTo,
    workflowId,
    tags,
    submitImmediately
  } = req.body;
  const assigneeId = assignedTo || req.user.id;
  const assignee = await User.findById(assigneeId).select("_id name isActive").lean();
  if (!assignee || !assignee.isActive) {
    throw new AppError(400, "Assigned user not found or inactive", "INVALID_ASSIGNEE");
  }
  if (workflowId) {
    const wf = await Workflow.findById(workflowId).select("_id isActive").lean();
    if (!wf || !wf.isActive) {
      throw new AppError(400, "Selected workflow not found or inactive", "INVALID_WORKFLOW");
    }
  }
  const taskCode = await generateTaskCode();
  const task = await Task.create({
    title,
    description,
    taskCode,
    priority,
    deadline,
    status: "DRAFT",
    createdBy: req.user.id,
    assignedTo: assigneeId,
    workflowId: workflowId || null,
    tags: tags ?? []
  });
  await recordAudit({
    actor: req.user,
    action: "TASK_CREATED",
    entityType: "TASK",
    entityId: String(task._id),
    summary: `${req.user.name} created task "${task.title}" (${task.taskCode})`,
    metadata: { priority: task.priority, assignedTo: assigneeId, workflowId: workflowId ?? null }
  });
  if (assigneeId !== req.user.id) {
    await createNotification({
      userId: assigneeId,
      type: "TASK_ASSIGNED",
      title: `Task assigned: ${task.taskCode}`,
      message: `${req.user.name} assigned you "${task.title}".`,
      entityType: "TASK",
      entityId: task._id,
      link: `/tasks/${String(task._id)}`
    });
  }
  if (submitImmediately && workflowId) {
    await submitTaskForApproval(String(task._id), req.user);
  }
  const hydrated = await Task.findById(task._id).populate("createdBy", "name email role department").populate("assignedTo", "name email role department").populate("currentReviewerId", "name email role department").populate("workflowId", "name category isActive").lean();
  return sendSuccess(res, serializeTask(hydrated), 201);
});
var getTaskById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, "Invalid task ID", "INVALID_ID");
  const rawTask = await Task.findById(id).lean();
  if (!rawTask) throw new AppError(404, "Task not found", "TASK_NOT_FOUND");
  const hasApprovalAccess = await Approval.exists({ taskId: id, reviewerId: req.user.id });
  if (!canViewTask(rawTask, req.user) && !hasApprovalAccess) {
    throw new AppError(403, "You do not have access to this task", "FORBIDDEN");
  }
  const [hydrated, approvals, comments, auditHistory] = await Promise.all([
    Task.findById(id).populate("createdBy", "name email role department jobTitle").populate("assignedTo", "name email role department jobTitle").populate("currentReviewerId", "name email role department jobTitle").populate("workflowId", "name category isActive version").lean(),
    Approval.find({ taskId: id }).populate("reviewerId", "name email role department jobTitle").populate("decidedBy", "name email role").sort({ submissionRound: -1, stageOrder: 1 }).lean(),
    Comment.find({ taskId: id }).populate("authorId", "name email role department jobTitle").sort({ createdAt: 1 }).lean(),
    AuditLog.find({
      $or: [
        { entityType: "TASK", entityId: id },
        { "metadata.taskId": id }
      ]
    }).sort({ createdAt: -1 }).limit(50).lean()
  ]);
  return sendSuccess(res, {
    task: serializeTask(hydrated),
    approvals: approvals.map((a) => ({
      ...a,
      id: String(a._id),
      _id: void 0,
      __v: void 0,
      reviewer: serializeRef(a.reviewerId),
      decidedByUser: serializeRef(a.decidedBy),
      reviewerId: a.reviewerId && typeof a.reviewerId === "object" ? String(a.reviewerId._id) : String(a.reviewerId)
    })),
    comments: comments.map((c) => ({
      ...c,
      id: String(c._id),
      _id: void 0,
      __v: void 0,
      author: serializeRef(c.authorId)
    })),
    auditHistory: auditHistory.map((log) => ({
      ...log,
      id: String(log._id),
      _id: void 0,
      __v: void 0
    }))
  });
});
var updateTask = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, "Invalid task ID", "INVALID_ID");
  const task = await Task.findById(id);
  if (!task) throw new AppError(404, "Task not found", "TASK_NOT_FOUND");
  const isOwner = String(task.createdBy) === req.user.id || String(task.assignedTo) === req.user.id;
  if (req.user.role !== "ADMIN" && !isOwner) {
    throw new AppError(403, "You do not have permission to edit this task", "FORBIDDEN");
  }
  const { title, description, priority, deadline, assignedTo, workflowId, status, tags } = req.body;
  if (req.user.role !== "ADMIN" && !["DRAFT", "CHANGES_REQUESTED"].includes(task.status) && (title !== void 0 || description !== void 0 || workflowId !== void 0)) {
    throw new AppError(
      409,
      "Task details cannot be edited while it is in review or finalized",
      "TASK_LOCKED"
    );
  }
  const previousAssignee = String(task.assignedTo);
  const changedFields = [];
  if (title !== void 0 && title !== task.title) {
    task.title = title;
    changedFields.push("title");
  }
  if (description !== void 0 && description !== task.description) {
    task.description = description;
    changedFields.push("description");
  }
  if (priority !== void 0 && priority !== task.priority) {
    task.priority = priority;
    changedFields.push("priority");
  }
  if (deadline !== void 0) {
    task.deadline = deadline;
    changedFields.push("deadline");
  }
  if (tags !== void 0) {
    task.tags = tags;
    changedFields.push("tags");
  }
  if (workflowId !== void 0) {
    if (task.status !== "DRAFT" && req.user.role !== "ADMIN") {
      throw new AppError(400, "Workflow can only be changed on draft tasks", "TASK_LOCKED");
    }
    if (workflowId) {
      const wf = await Workflow.findById(workflowId).select("_id isActive").lean();
      if (!wf || !wf.isActive) {
        throw new AppError(400, "Selected workflow is invalid or inactive", "INVALID_WORKFLOW");
      }
      task.workflowId = wf._id;
    } else {
      task.workflowId = null;
    }
    changedFields.push("workflow");
  }
  if (assignedTo !== void 0 && assignedTo !== previousAssignee) {
    const newAssignee = await User.findById(assignedTo).select("_id name isActive").lean();
    if (!newAssignee || !newAssignee.isActive) {
      throw new AppError(400, "Assigned user not found or inactive", "INVALID_ASSIGNEE");
    }
    task.assignedTo = newAssignee._id;
    changedFields.push("assignedTo");
  }
  if (status !== void 0 && status !== task.status) {
    if (status === "COMPLETED" && task.status === "APPROVED") {
      task.status = "COMPLETED";
      task.completedAt = /* @__PURE__ */ new Date();
      changedFields.push("status");
    } else if (req.user.role === "ADMIN" && status === "DRAFT" && task.status === "REJECTED") {
      task.status = "DRAFT";
      task.currentStageOrder = 0;
      task.currentReviewerId = null;
      task.workflowSnapshot = null;
      changedFields.push("status");
    } else {
      throw new AppError(
        400,
        "Approval status transitions must go through the Approval Engine endpoints",
        "INVALID_STATUS_TRANSITION"
      );
    }
  }
  task.version += 1;
  await task.save();
  const assigneeChanged = assignedTo !== void 0 && assignedTo !== previousAssignee;
  await recordAudit({
    actor: req.user,
    action: assigneeChanged ? "TASK_ASSIGNED" : "TASK_UPDATED",
    entityType: "TASK",
    entityId: String(task._id),
    summary: `${req.user.name} updated "${task.title}" (${task.taskCode}) [${changedFields.join(", ") || "no changes"}]`,
    metadata: { changedFields, assignedTo: assigneeChanged ? assignedTo : void 0 }
  });
  if (assigneeChanged && assignedTo) {
    await createNotification({
      userId: assignedTo,
      type: "TASK_ASSIGNED",
      title: `Task assigned: ${task.taskCode}`,
      message: `${req.user.name} assigned you "${task.title}".`,
      entityType: "TASK",
      entityId: task._id,
      link: `/tasks/${String(task._id)}`
    });
  }
  const hydrated = await Task.findById(task._id).populate("createdBy", "name email role department").populate("assignedTo", "name email role department").populate("currentReviewerId", "name email role department").populate("workflowId", "name category isActive").lean();
  return sendSuccess(res, serializeTask(hydrated));
});
var submitTask = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, "Invalid task ID", "INVALID_ID");
  const result = await submitTaskForApproval(id, req.user);
  return sendSuccess(res, result);
});
var deleteTask = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, "Invalid task ID", "INVALID_ID");
  const task = await Task.findById(id);
  if (!task) throw new AppError(404, "Task not found", "TASK_NOT_FOUND");
  const isOwner = String(task.createdBy) === req.user.id;
  if (req.user.role !== "ADMIN") {
    if (!isOwner || task.status !== "DRAFT") {
      throw new AppError(
        403,
        "Only draft tasks owned by you (or any task by an admin) can be deleted",
        "FORBIDDEN"
      );
    }
  }
  await Promise.all([
    Task.deleteOne({ _id: id }),
    Approval.deleteMany({ taskId: id }),
    Comment.deleteMany({ taskId: id })
  ]);
  await recordAudit({
    actor: req.user,
    action: "TASK_DELETED",
    entityType: "TASK",
    entityId: id,
    summary: `${req.user.name} deleted task "${task.title}" (${task.taskCode})`
  });
  return sendSuccess(res, { message: "Task deleted successfully" });
});

// server/src/controllers/approvals.controller.ts
var getApprovalInbox = asyncHandler(async (req, res) => {
  const { status = "PENDING", scope = "mine" } = req.query;
  const filter = {};
  if (scope === "all" && req.user.role === "ADMIN") {
  } else {
    filter.reviewerId = req.user.id;
  }
  if (status && status !== "ALL") {
    filter.status = status;
  }
  const approvals = await Approval.find(filter).populate({
    path: "taskId",
    select: "title taskCode status priority deadline description createdBy assignedTo currentStageOrder workflowSnapshot submissionRound",
    populate: [
      { path: "createdBy", select: "name email department" },
      { path: "assignedTo", select: "name email department" }
    ]
  }).populate("reviewerId", "name email role department").populate("decidedBy", "name email role").sort({ status: 1, dueAt: 1, createdAt: -1 }).lean();
  const data = approvals.filter((a) => Boolean(a.taskId)).map((a) => {
    const task = a.taskId;
    const rev = a.reviewerId;
    const dec = a.decidedBy;
    return {
      id: String(a._id),
      stageOrder: a.stageOrder,
      stageName: a.stageName,
      submissionRound: a.submissionRound,
      status: a.status,
      comment: a.comment,
      dueAt: a.dueAt,
      decidedAt: a.decidedAt,
      createdAt: a.createdAt,
      reviewer: rev && typeof rev === "object" && "_id" in rev ? {
        id: String(rev._id),
        name: rev.name,
        email: rev.email,
        role: rev.role
      } : null,
      decidedByUser: dec && typeof dec === "object" && "_id" in dec ? {
        id: String(dec._id),
        name: dec.name,
        email: dec.email
      } : null,
      task: {
        id: String(task._id),
        title: task.title,
        taskCode: task.taskCode,
        status: task.status,
        priority: task.priority,
        deadline: task.deadline,
        description: task.description,
        currentStageOrder: task.currentStageOrder,
        totalStages: task.workflowSnapshot?.stages?.length ?? 0,
        workflowName: task.workflowSnapshot?.workflowName ?? "",
        createdBy: task.createdBy && typeof task.createdBy === "object" ? {
          id: String(task.createdBy._id),
          name: task.createdBy.name,
          email: task.createdBy.email,
          department: task.createdBy.department
        } : null,
        assignedTo: task.assignedTo && typeof task.assignedTo === "object" ? {
          id: String(task.assignedTo._id),
          name: task.assignedTo.name
        } : null
      }
    };
  });
  return sendSuccess(res, data);
});
var approve = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, "Invalid approval ID", "INVALID_ID");
  const { comment } = req.body;
  const result = await approveStage(id, req.user, comment ?? "");
  return sendSuccess(res, result);
});
var reject = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, "Invalid approval ID", "INVALID_ID");
  const { reason } = req.body;
  const result = await rejectStage(id, req.user, reason);
  return sendSuccess(res, result);
});
var requestChanges = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, "Invalid approval ID", "INVALID_ID");
  const { comment } = req.body;
  const result = await requestChangesOnStage(id, req.user, comment);
  return sendSuccess(res, result);
});
var resubmit = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, "Invalid approval ID", "INVALID_ID");
  const { note } = req.body;
  const result = await resubmitFromApproval(id, req.user, note ?? "");
  return sendSuccess(res, result);
});

// server/src/controllers/comments.controller.ts
async function ensureTaskAccess(taskId, user) {
  const task = await Task.findById(taskId).lean();
  if (!task) throw new AppError(404, "Task not found", "TASK_NOT_FOUND");
  if (user.role === "ADMIN") return task;
  const uid = user.id;
  const isParticipant = String(task.createdBy) === uid || String(task.assignedTo) === uid || String(task.currentReviewerId ?? "") === uid || Boolean(task.workflowSnapshot?.stages?.some((s) => String(s.approverId) === uid));
  if (!isParticipant) {
    const hasApproval = await Approval.exists({ taskId, reviewerId: uid });
    if (!hasApproval) {
      throw new AppError(403, "You do not have access to this task discussion", "FORBIDDEN");
    }
  }
  return task;
}
var listComments = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, "Invalid task ID", "INVALID_ID");
  await ensureTaskAccess(id, req.user);
  const comments = await Comment.find({ taskId: id }).populate("authorId", "name email role department jobTitle").sort({ createdAt: 1 }).lean();
  const data = comments.map((c) => {
    const author = c.authorId;
    return {
      id: String(c._id),
      taskId: String(c.taskId),
      content: c.content,
      editedAt: c.editedAt,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
      author: author && typeof author === "object" && "_id" in author ? {
        id: String(author._id),
        name: author.name,
        email: author.email,
        role: author.role,
        department: author.department
      } : null
    };
  });
  return sendSuccess(res, data);
});
var addComment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, "Invalid task ID", "INVALID_ID");
  const task = await ensureTaskAccess(id, req.user);
  const { content } = req.body;
  const comment = await Comment.create({
    taskId: id,
    authorId: req.user.id,
    content
  });
  const recipients = /* @__PURE__ */ new Set([
    String(task.createdBy),
    String(task.assignedTo),
    ...task.currentReviewerId ? [String(task.currentReviewerId)] : []
  ]);
  recipients.delete(req.user.id);
  await Promise.all(
    Array.from(recipients).map(
      (uid) => createNotification({
        userId: uid,
        type: "COMMENT_ADDED",
        title: `New comment on ${task.taskCode}`,
        message: `${req.user.name}: ${content.slice(0, 120)}`,
        entityType: "TASK",
        entityId: task._id,
        link: `/tasks/${String(task._id)}`
      })
    )
  );
  const hydrated = await Comment.findById(comment._id).populate("authorId", "name email role department jobTitle").lean();
  const createdAuthor = hydrated.authorId;
  return sendSuccess(
    res,
    {
      id: String(hydrated._id),
      taskId: String(hydrated.taskId),
      content: hydrated.content,
      editedAt: hydrated.editedAt,
      createdAt: hydrated.createdAt,
      updatedAt: hydrated.updatedAt,
      author: createdAuthor && typeof createdAuthor === "object" && "_id" in createdAuthor ? {
        id: String(createdAuthor._id),
        name: createdAuthor.name,
        email: createdAuthor.email,
        role: createdAuthor.role,
        department: createdAuthor.department
      } : null
    },
    201
  );
});
var updateComment = asyncHandler(async (req, res) => {
  const { id, commentId } = req.params;
  if (!isValidObjectId(id) || !isValidObjectId(commentId)) {
    throw new AppError(400, "Invalid ID", "INVALID_ID");
  }
  const comment = await Comment.findOne({ _id: commentId, taskId: id });
  if (!comment) throw new AppError(404, "Comment not found", "COMMENT_NOT_FOUND");
  if (String(comment.authorId) !== req.user.id && req.user.role !== "ADMIN") {
    throw new AppError(403, "You can only edit your own comments", "FORBIDDEN");
  }
  comment.content = req.body.content;
  comment.editedAt = /* @__PURE__ */ new Date();
  await comment.save();
  return sendSuccess(res, comment.toJSON());
});
var deleteComment = asyncHandler(async (req, res) => {
  const { id, commentId } = req.params;
  if (!isValidObjectId(id) || !isValidObjectId(commentId)) {
    throw new AppError(400, "Invalid ID", "INVALID_ID");
  }
  const comment = await Comment.findOne({ _id: commentId, taskId: id });
  if (!comment) throw new AppError(404, "Comment not found", "COMMENT_NOT_FOUND");
  if (String(comment.authorId) !== req.user.id && req.user.role !== "ADMIN") {
    throw new AppError(403, "You can only delete your own comments", "FORBIDDEN");
  }
  await Comment.deleteOne({ _id: commentId });
  return sendSuccess(res, { message: "Comment deleted" });
});

// server/src/controllers/notifications.controller.ts
var listNotifications = asyncHandler(
  async (req, res) => {
    const userId = req.user.id;
    const { unreadOnly, sync } = req.query;
    if (sync !== "false") {
      await syncDeadlineNotificationsForUser(userId);
    }
    const filter = { userId };
    if (unreadOnly === "true") filter.isRead = false;
    const [notifications, unreadCount] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1 }).limit(50).lean(),
      Notification.countDocuments({ userId, isRead: false })
    ]);
    const data = notifications.map((n) => ({
      ...n,
      id: String(n._id),
      _id: void 0,
      __v: void 0
    }));
    return sendSuccess(res, { notifications: data, unreadCount });
  }
);
var markAsRead = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, "Invalid notification ID", "INVALID_ID");
  const notification = await Notification.findOneAndUpdate(
    { _id: id, userId: req.user.id },
    { $set: { isRead: true, readAt: /* @__PURE__ */ new Date() } },
    { new: true }
  );
  if (!notification) {
    throw new AppError(404, "Notification not found", "NOTIFICATION_NOT_FOUND");
  }
  return sendSuccess(res, notification.toJSON());
});
var markAllAsRead = asyncHandler(async (req, res) => {
  await Notification.updateMany(
    { userId: req.user.id, isRead: false },
    { $set: { isRead: true, readAt: /* @__PURE__ */ new Date() } }
  );
  return sendSuccess(res, { message: "All notifications marked as read" });
});

// server/src/controllers/dashboard.controller.ts
import mongoose14 from "mongoose";
var getDashboardStats = asyncHandler(
  async (req, res) => {
    const user = req.user;
    const now = /* @__PURE__ */ new Date();
    const soon = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1e3);
    const uid = new mongoose14.Types.ObjectId(user.id);
    if (user.role === "ADMIN") {
      const [
        totalUsers,
        activeUsers,
        totalTasks,
        pendingApprovals,
        completedTasks2,
        rejectedTasks,
        overdueTasks2,
        statusAgg2,
        priorityAgg2,
        recentActivity,
        upcomingDeadlines
      ] = await Promise.all([
        User.countDocuments(),
        User.countDocuments({ isActive: true }),
        Task.countDocuments(),
        Approval.countDocuments({ status: "PENDING" }),
        Task.countDocuments({ status: { $in: ["APPROVED", "COMPLETED"] } }),
        Task.countDocuments({ status: "REJECTED" }),
        Task.countDocuments({
          deadline: { $lt: now },
          status: { $in: ["DRAFT", "PENDING_APPROVAL", "IN_REVIEW", "CHANGES_REQUESTED"] }
        }),
        Task.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
        Task.aggregate([{ $group: { _id: "$priority", count: { $sum: 1 } } }]),
        AuditLog.find().sort({ createdAt: -1 }).limit(10).lean(),
        Task.find({
          status: { $in: ["DRAFT", "PENDING_APPROVAL", "IN_REVIEW", "CHANGES_REQUESTED"] },
          deadline: { $gte: now, $lte: soon }
        }).select("title taskCode status priority deadline assignedTo").populate("assignedTo", "name").sort({ deadline: 1 }).limit(6).lean()
      ]);
      return sendSuccess(res, {
        role: "ADMIN",
        metrics: {
          totalUsers,
          activeUsers,
          totalTasks,
          pendingApprovals,
          completedTasks: completedTasks2,
          rejectedTasks,
          overdueTasks: overdueTasks2
        },
        statusDistribution: statusAgg2.map((s) => ({ status: s._id, count: s.count })),
        priorityDistribution: priorityAgg2.map((p) => ({ priority: p._id, count: p.count })),
        recentActivity: recentActivity.map((a) => ({
          ...a,
          id: String(a._id),
          _id: void 0
        })),
        upcomingDeadlines: upcomingDeadlines.map((t) => ({
          ...t,
          id: String(t._id),
          _id: void 0
        }))
      });
    }
    if (user.role === "REVIEWER") {
      const [
        pendingApprovals,
        approvedRequests,
        rejectedRequests,
        changesRequested2,
        upcomingDeadlines,
        recentActivity,
        priorityAgg2
      ] = await Promise.all([
        Approval.countDocuments({ reviewerId: uid, status: "PENDING" }),
        Approval.countDocuments({ reviewerId: uid, status: "APPROVED" }),
        Approval.countDocuments({ reviewerId: uid, status: "REJECTED" }),
        Approval.countDocuments({ reviewerId: uid, status: "CHANGES_REQUESTED" }),
        Approval.find({ reviewerId: uid, status: "PENDING" }).populate("taskId", "title taskCode priority deadline status").sort({ dueAt: 1 }).limit(6).lean(),
        Approval.find({ reviewerId: uid, status: { $ne: "PENDING" } }).populate("taskId", "title taskCode status priority").sort({ decidedAt: -1 }).limit(8).lean(),
        Task.aggregate([
          { $match: { currentReviewerId: uid, status: { $in: ["PENDING_APPROVAL", "IN_REVIEW"] } } },
          { $group: { _id: "$priority", count: { $sum: 1 } } }
        ])
      ]);
      return sendSuccess(res, {
        role: "REVIEWER",
        metrics: {
          pendingApprovals,
          approvedRequests,
          rejectedRequests,
          changesRequested: changesRequested2
        },
        statusDistribution: [
          { status: "PENDING", count: pendingApprovals },
          { status: "APPROVED", count: approvedRequests },
          { status: "CHANGES_REQUESTED", count: changesRequested2 },
          { status: "REJECTED", count: rejectedRequests }
        ],
        priorityDistribution: priorityAgg2.map((p) => ({ priority: p._id, count: p.count })),
        upcomingDeadlines: upcomingDeadlines.filter((a) => Boolean(a.taskId)).map((a) => ({
          id: String(a._id),
          stageName: a.stageName,
          dueAt: a.dueAt,
          task: a.taskId
        })),
        recentActivity: recentActivity.filter((a) => Boolean(a.taskId)).map((a) => ({
          id: String(a._id),
          status: a.status,
          stageName: a.stageName,
          comment: a.comment,
          decidedAt: a.decidedAt,
          task: a.taskId
        }))
      });
    }
    const myFilter = { $or: [{ createdBy: uid }, { assignedTo: uid }] };
    const [
      myTasks,
      pendingTasks,
      completedTasks,
      overdueTasks,
      changesRequested,
      statusAgg,
      priorityAgg,
      approvalProgress,
      recentNotifications
    ] = await Promise.all([
      Task.countDocuments(myFilter),
      Task.countDocuments({
        ...myFilter,
        status: { $in: ["PENDING_APPROVAL", "IN_REVIEW"] }
      }),
      Task.countDocuments({
        ...myFilter,
        status: { $in: ["APPROVED", "COMPLETED"] }
      }),
      Task.countDocuments({
        ...myFilter,
        deadline: { $lt: now },
        status: { $in: ["DRAFT", "PENDING_APPROVAL", "IN_REVIEW", "CHANGES_REQUESTED"] }
      }),
      Task.countDocuments({ ...myFilter, status: "CHANGES_REQUESTED" }),
      Task.aggregate([
        { $match: myFilter },
        { $group: { _id: "$status", count: { $sum: 1 } } }
      ]),
      Task.aggregate([
        { $match: myFilter },
        { $group: { _id: "$priority", count: { $sum: 1 } } }
      ]),
      Task.find({
        ...myFilter,
        status: { $in: ["PENDING_APPROVAL", "IN_REVIEW", "CHANGES_REQUESTED"] }
      }).select("title taskCode status currentStageOrder workflowSnapshot deadline priority").populate("currentReviewerId", "name").sort({ updatedAt: -1 }).limit(6).lean(),
      Notification.find({ userId: uid }).sort({ createdAt: -1 }).limit(6).lean()
    ]);
    return sendSuccess(res, {
      role: "EMPLOYEE",
      metrics: {
        myTasks,
        pendingTasks,
        completedTasks,
        overdueTasks,
        changesRequested
      },
      statusDistribution: statusAgg.map((s) => ({ status: s._id, count: s.count })),
      priorityDistribution: priorityAgg.map((p) => ({ priority: p._id, count: p.count })),
      approvalProgress: approvalProgress.map((t) => ({
        id: String(t._id),
        title: t.title,
        taskCode: t.taskCode,
        status: t.status,
        priority: t.priority,
        deadline: t.deadline,
        currentStageOrder: t.currentStageOrder,
        totalStages: t.workflowSnapshot?.stages?.length ?? 0,
        workflowName: t.workflowSnapshot?.workflowName ?? "",
        currentReviewer: t.currentReviewerId
      })),
      recentNotifications: recentNotifications.map((n) => ({
        ...n,
        id: String(n._id),
        _id: void 0
      }))
    });
  }
);

// server/src/controllers/audit.controller.ts
var listAuditLogs = asyncHandler(async (req, res) => {
  const { action, entityType, search } = req.query;
  const { page, limit, skip } = parsePagination(req.query, 30, 100);
  const filter = {};
  if (action) filter.action = action;
  if (entityType) filter.entityType = entityType;
  if (search && search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ summary: regex }, { actorName: regex }, { actorEmail: regex }, { action: regex }];
  }
  const [logs, total] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    AuditLog.countDocuments(filter)
  ]);
  return sendSuccess(
    res,
    logs.map((l) => ({ ...l, id: String(l._id), _id: void 0, __v: void 0 })),
    200,
    {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1
    }
  );
});

// server/src/controllers/settings.controller.ts
var getSettings = asyncHandler(async (_req, res) => {
  let settings = await AppSettings.findOne({ key: "global" });
  if (!settings) {
    settings = await AppSettings.create({ key: "global" });
  }
  return sendSuccess(res, settings.toJSON());
});
var updateSettings = asyncHandler(async (req, res) => {
  const settings = await AppSettings.findOneAndUpdate(
    { key: "global" },
    { $set: req.body },
    { new: true, upsert: true, runValidators: true }
  );
  await recordAudit({
    actor: req.user,
    action: "SETTINGS_UPDATED",
    entityType: "SETTINGS",
    entityId: "global",
    summary: `${req.user.name} updated application settings`,
    metadata: req.body
  });
  return sendSuccess(res, settings.toJSON());
});

// server/src/validators/index.ts
import { z as z2 } from "zod";
var objectIdSchema = z2.string().regex(/^[a-fA-F0-9]{24}$/, "Invalid ID format");
var loginSchema = z2.object({
  email: z2.string().trim().email("Valid email is required").toLowerCase(),
  password: z2.string().min(1, "Password is required")
});
var registerSchema = z2.object({
  name: z2.string().trim().min(2, "Name must be at least 2 characters").max(100),
  email: z2.string().trim().email("Valid email is required").toLowerCase(),
  password: z2.string().min(8, "Password must be at least 8 characters").max(72, "Password is too long"),
  department: z2.string().trim().max(80).optional().default("General"),
  jobTitle: z2.string().trim().max(80).optional().default("Team Member")
});
var createUserSchema = z2.object({
  name: z2.string().trim().min(2).max(100),
  email: z2.string().trim().email().toLowerCase(),
  password: z2.string().min(8, "Password must be at least 8 characters").max(72),
  role: z2.enum(ROLES),
  department: z2.string().trim().max(80).optional().default("General"),
  jobTitle: z2.string().trim().max(80).optional().default("Team Member"),
  isActive: z2.boolean().optional().default(true)
});
var updateUserSchema = z2.object({
  name: z2.string().trim().min(2).max(100).optional(),
  role: z2.enum(ROLES).optional(),
  department: z2.string().trim().max(80).optional(),
  jobTitle: z2.string().trim().max(80).optional(),
  password: z2.string().min(8).max(72).optional()
}).refine((v) => Object.keys(v).length > 0, "At least one field must be provided");
var updateUserStatusSchema = z2.object({
  isActive: z2.boolean()
});
var workflowStageInputSchema = z2.object({
  order: z2.number().int().min(1),
  name: z2.string().trim().min(2, "Stage name is required").max(100),
  description: z2.string().trim().max(300).optional().default(""),
  approverId: objectIdSchema,
  slaHours: z2.coerce.number().int().min(1).max(720).default(48)
});
var createWorkflowSchema = z2.object({
  name: z2.string().trim().min(2).max(120),
  description: z2.string().trim().max(1e3).optional().default(""),
  category: z2.string().trim().max(60).optional().default("General"),
  isActive: z2.boolean().optional().default(true),
  allowSelfApproval: z2.boolean().optional().default(false),
  stages: z2.array(workflowStageInputSchema).min(1, "At least one stage is required").max(10)
});
var updateWorkflowSchema = z2.object({
  name: z2.string().trim().min(2).max(120).optional(),
  description: z2.string().trim().max(1e3).optional(),
  category: z2.string().trim().max(60).optional(),
  isActive: z2.boolean().optional(),
  allowSelfApproval: z2.boolean().optional(),
  stages: z2.array(workflowStageInputSchema).min(1).max(10).optional()
}).refine((v) => Object.keys(v).length > 0, "At least one field must be provided");
var createTaskSchema = z2.object({
  title: z2.string().trim().min(3, "Title must be at least 3 characters").max(160),
  description: z2.string().trim().min(5, "Description must be at least 5 characters").max(5e3),
  priority: z2.enum(TASK_PRIORITIES).default("MEDIUM"),
  deadline: z2.coerce.date({ message: "Valid deadline date is required" }),
  assignedTo: objectIdSchema.optional(),
  workflowId: objectIdSchema.nullable().optional(),
  tags: z2.array(z2.string().trim().max(32)).max(8).optional().default([]),
  submitImmediately: z2.boolean().optional().default(false)
});
var updateTaskSchema = z2.object({
  title: z2.string().trim().min(3).max(160).optional(),
  description: z2.string().trim().min(5).max(5e3).optional(),
  priority: z2.enum(TASK_PRIORITIES).optional(),
  deadline: z2.coerce.date().optional(),
  assignedTo: objectIdSchema.optional(),
  workflowId: objectIdSchema.nullable().optional(),
  status: z2.enum(TASK_STATUSES).optional(),
  tags: z2.array(z2.string().trim().max(32)).max(8).optional()
}).refine((v) => Object.keys(v).length > 0, "At least one field must be provided");
var taskQuerySchema = z2.object({
  search: z2.string().trim().max(120).optional(),
  status: z2.string().trim().refine(
    (val) => val.split(",").every((s) => TASK_STATUSES.includes(s.trim())),
    "Invalid status filter"
  ).optional(),
  priority: z2.enum(TASK_PRIORITIES).optional(),
  assignedTo: objectIdSchema.optional(),
  workflowId: objectIdSchema.optional(),
  deadlineFrom: z2.coerce.date().optional(),
  deadlineTo: z2.coerce.date().optional(),
  overdueOnly: z2.enum(["true", "false"]).optional(),
  sortBy: z2.enum(["createdAt", "deadline", "priority", "updatedAt", "title"]).optional(),
  sortOrder: z2.enum(["asc", "desc"]).optional(),
  page: z2.coerce.number().int().min(1).optional(),
  limit: z2.coerce.number().int().min(1).max(100).optional()
});
var approveActionSchema = z2.object({
  comment: z2.string().trim().max(1500).optional().default("")
});
var rejectActionSchema = z2.object({
  reason: z2.string().trim().min(5, "A rejection reason of at least 5 characters is required").max(1500)
});
var requestChangesSchema = z2.object({
  comment: z2.string().trim().min(5, "Please describe the requested changes (min 5 characters)").max(1500)
});
var resubmitSchema = z2.object({
  note: z2.string().trim().max(1500).optional().default("")
});
var commentSchema2 = z2.object({
  content: z2.string().trim().min(1, "Comment cannot be empty").max(2e3)
});
var updateSettingsSchema = z2.object({
  organizationName: z2.string().trim().min(2).max(120).optional(),
  supportEmail: z2.string().trim().email().max(120).optional(),
  deadlineWarningHours: z2.coerce.number().int().min(1).max(336).optional(),
  allowPublicRegistration: z2.boolean().optional(),
  defaultSlaHours: z2.coerce.number().int().min(1).max(720).optional()
});

// server/src/routes/index.ts
var router = Router();
var authLimiter = rateLimit({
  windowMs: 15 * 60 * 1e3,
  max: env.NODE_ENV === "production" ? 40 : 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: "RATE_LIMITED", message: "Too many auth attempts. Please wait a moment." }
  }
});
router.get("/health", (_req, res) => {
  res.json({
    success: true,
    data: {
      status: "ok",
      service: "taskflow-api",
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      environment: env.NODE_ENV,
      database: getDbStateLabel()
    }
  });
});
router.post("/auth/login", authLimiter, validate({ body: loginSchema }), login);
router.post("/auth/register", authLimiter, validate({ body: registerSchema }), register);
router.post("/auth/refresh", refresh);
router.post("/auth/logout", logout);
router.get("/auth/me", authenticate, me);
router.use(authenticate);
router.get("/dashboard/stats", getDashboardStats);
router.get("/users", listUsers);
router.post("/users", authorize("ADMIN"), validate({ body: createUserSchema }), createUser);
router.get("/users/:id", authorize("ADMIN"), getUserById);
router.patch("/users/:id", authorize("ADMIN"), validate({ body: updateUserSchema }), updateUser);
router.patch(
  "/users/:id/status",
  authorize("ADMIN"),
  validate({ body: updateUserStatusSchema }),
  updateUserStatus
);
router.get("/workflows", listWorkflows);
router.post(
  "/workflows",
  authorize("ADMIN"),
  validate({ body: createWorkflowSchema }),
  createWorkflow
);
router.get("/workflows/:id", getWorkflowById);
router.patch(
  "/workflows/:id",
  authorize("ADMIN"),
  validate({ body: updateWorkflowSchema }),
  updateWorkflow
);
router.delete("/workflows/:id", authorize("ADMIN"), deleteWorkflow);
router.get("/tasks", validate({ query: taskQuerySchema }), listTasks);
router.post("/tasks", validate({ body: createTaskSchema }), createTask);
router.get("/tasks/:id", getTaskById);
router.patch("/tasks/:id", validate({ body: updateTaskSchema }), updateTask);
router.post("/tasks/:id/submit", submitTask);
router.delete("/tasks/:id", deleteTask);
router.get("/tasks/:id/comments", listComments);
router.post("/tasks/:id/comments", validate({ body: commentSchema2 }), addComment);
router.patch(
  "/tasks/:id/comments/:commentId",
  validate({ body: commentSchema2 }),
  updateComment
);
router.delete("/tasks/:id/comments/:commentId", deleteComment);
router.get("/approvals/inbox", getApprovalInbox);
router.post(
  "/approvals/:id/approve",
  validate({ body: approveActionSchema }),
  approve
);
router.post(
  "/approvals/:id/reject",
  validate({ body: rejectActionSchema }),
  reject
);
router.post(
  "/approvals/:id/request-changes",
  validate({ body: requestChangesSchema }),
  requestChanges
);
router.post(
  "/approvals/:id/resubmit",
  validate({ body: resubmitSchema }),
  resubmit
);
router.get("/notifications", listNotifications);
router.patch("/notifications/read-all", markAllAsRead);
router.patch("/notifications/:id/read", markAsRead);
router.get("/audit-logs", authorize("ADMIN"), listAuditLogs);
router.get("/settings", getSettings);
router.patch(
  "/settings",
  authorize("ADMIN"),
  validate({ body: updateSettingsSchema }),
  updateSettings
);
var routes_default = router;

// server/src/middleware/errorHandler.ts
import mongoose15 from "mongoose";
import { ZodError as ZodError2 } from "zod";
function notFoundHandler(req, res) {
  return res.status(404).json({
    success: false,
    error: {
      code: "NOT_FOUND",
      message: `API route not found: ${req.method} ${req.originalUrl}`
    }
  });
}
function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...err.details ? { details: err.details } : {}
      }
    });
  }
  if (err instanceof ZodError2) {
    return res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Validation failed",
        details: err.flatten().fieldErrors
      }
    });
  }
  if (err instanceof mongoose15.Error.CastError) {
    return res.status(400).json({
      success: false,
      error: {
        code: "INVALID_ID",
        message: `Invalid identifier for field "${err.path}"`
      }
    });
  }
  if (err instanceof mongoose15.Error.ValidationError) {
    const details = {};
    for (const [key, val] of Object.entries(err.errors)) {
      details[key] = [val.message];
    }
    return res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Database validation failed",
        details
      }
    });
  }
  if (typeof err === "object" && err !== null && "code" in err && err.code === 11e3) {
    const keyValue = err.keyValue ?? {};
    const fields = Object.keys(keyValue).join(", ") || "field";
    return res.status(409).json({
      success: false,
      error: {
        code: "DUPLICATE_KEY",
        message: `A record with the same ${fields} already exists.`
      }
    });
  }
  const message = err instanceof Error ? err.message : "An unexpected server error occurred";
  if (env.NODE_ENV !== "test") {
    console.error("[API Error]", err);
  }
  return res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_ERROR",
      message: env.NODE_ENV === "production" ? "Internal server error" : message
    }
  });
}

// server/src/app.ts
assertProductionSecrets();
var app = express();
app.set("trust proxy", 1);
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" }
  })
);
var allowedOrigins = getAllowedOrigins();
app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      const normalized = origin.replace(/\/$/, "");
      if (allowedOrigins.includes(normalized)) {
        return callback(null, true);
      }
      if (process.env.VERCEL && /\.vercel\.app$/.test(normalized)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"]
  })
);
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(cookieParser());
app.get("/api/v1/health", async (req, res, next) => {
  try {
    await connectDB().catch(() => void 0);
    next();
  } catch (err) {
    next(err);
  }
});
app.use("/api/v1", async (req, res, next) => {
  if (req.path === "/health") return next();
  try {
    await connectDB();
    next();
  } catch (err) {
    next(err);
  }
});
app.use("/api/v1", routes_default);
app.use("/api", notFoundHandler);
app.use(errorHandler);
var app_default = app;
export {
  app_default as default
};
