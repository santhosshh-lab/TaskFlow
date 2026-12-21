import { z } from 'zod';
import { ROLES, TASK_PRIORITIES, TASK_STATUSES } from '../types';

export const objectIdSchema = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, 'Invalid ID format');

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password is too long'),
  department: z.string().trim().max(80).optional().default('General'),
  jobTitle: z.string().trim().max(80).optional().default('Team Member'),
});

export const createUserSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(72),
  role: z.enum(ROLES),
  department: z.string().trim().max(80).optional().default('General'),
  jobTitle: z.string().trim().max(80).optional().default('Team Member'),
  isActive: z.boolean().optional().default(true),
});

export const updateUserSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    role: z.enum(ROLES).optional(),
    department: z.string().trim().max(80).optional(),
    jobTitle: z.string().trim().max(80).optional(),
    password: z.string().min(8).max(72).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'At least one field must be provided');

export const updateUserStatusSchema = z.object({
  isActive: z.boolean(),
});

export const workflowStageInputSchema = z.object({
  order: z.number().int().min(1),
  name: z.string().trim().min(2, 'Stage name is required').max(100),
  description: z.string().trim().max(300).optional().default(''),
  approverId: objectIdSchema,
  slaHours: z.coerce.number().int().min(1).max(720).default(48),
});

export const createWorkflowSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1000).optional().default(''),
  category: z.string().trim().max(60).optional().default('General'),
  isActive: z.boolean().optional().default(true),
  allowSelfApproval: z.boolean().optional().default(false),
  stages: z.array(workflowStageInputSchema).min(1, 'At least one stage is required').max(10),
});

export const updateWorkflowSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().max(1000).optional(),
    category: z.string().trim().max(60).optional(),
    isActive: z.boolean().optional(),
    allowSelfApproval: z.boolean().optional(),
    stages: z.array(workflowStageInputSchema).min(1).max(10).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'At least one field must be provided');

export const createTaskSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(160),
  description: z.string().trim().min(5, 'Description must be at least 5 characters').max(5000),
  priority: z.enum(TASK_PRIORITIES).default('MEDIUM'),
  deadline: z.coerce.date({ message: 'Valid deadline date is required' }),
  assignedTo: objectIdSchema.optional(),
  workflowId: objectIdSchema.nullable().optional(),
  tags: z.array(z.string().trim().max(32)).max(8).optional().default([]),
  submitImmediately: z.boolean().optional().default(false),
});

export const updateTaskSchema = z
  .object({
    title: z.string().trim().min(3).max(160).optional(),
    description: z.string().trim().min(5).max(5000).optional(),
    priority: z.enum(TASK_PRIORITIES).optional(),
    deadline: z.coerce.date().optional(),
    assignedTo: objectIdSchema.optional(),
    workflowId: objectIdSchema.nullable().optional(),
    status: z.enum(TASK_STATUSES).optional(),
    tags: z.array(z.string().trim().max(32)).max(8).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'At least one field must be provided');

export const taskQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z
    .string()
    .trim()
    .refine(
      (val) =>
        val
          .split(',')
          .every((s) => (TASK_STATUSES as readonly string[]).includes(s.trim())),
      'Invalid status filter'
    )
    .optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  assignedTo: objectIdSchema.optional(),
  workflowId: objectIdSchema.optional(),
  deadlineFrom: z.coerce.date().optional(),
  deadlineTo: z.coerce.date().optional(),
  overdueOnly: z.enum(['true', 'false']).optional(),
  sortBy: z.enum(['createdAt', 'deadline', 'priority', 'updatedAt', 'title']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const approveActionSchema = z.object({
  comment: z.string().trim().max(1500).optional().default(''),
});

export const rejectActionSchema = z.object({
  reason: z.string().trim().min(5, 'A rejection reason of at least 5 characters is required').max(1500),
});

export const requestChangesSchema = z.object({
  comment: z.string().trim().min(5, 'Please describe the requested changes (min 5 characters)').max(1500),
});

export const resubmitSchema = z.object({
  note: z.string().trim().max(1500).optional().default(''),
});

export const commentSchema = z.object({
  content: z.string().trim().min(1, 'Comment cannot be empty').max(2000),
});

export const updateSettingsSchema = z.object({
  organizationName: z.string().trim().min(2).max(120).optional(),
  supportEmail: z.string().trim().email().max(120).optional(),
  deadlineWarningHours: z.coerce.number().int().min(1).max(336).optional(),
  allowPublicRegistration: z.boolean().optional(),
  defaultSlaHours: z.coerce.number().int().min(1).max(720).optional(),
});
