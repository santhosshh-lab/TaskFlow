import type { Request } from 'express';

export const ROLES = ['ADMIN', 'REVIEWER', 'EMPLOYEE'] as const;
export type Role = (typeof ROLES)[number];

export const TASK_STATUSES = [
  'DRAFT',
  'PENDING_APPROVAL',
  'IN_REVIEW',
  'CHANGES_REQUESTED',
  'APPROVED',
  'REJECTED',
  'COMPLETED',
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const APPROVAL_STATUSES = [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'CHANGES_REQUESTED',
  'CANCELLED',
] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

export const NOTIFICATION_TYPES = [
  'TASK_ASSIGNED',
  'TASK_SUBMITTED',
  'APPROVAL_PENDING',
  'APPROVAL_APPROVED',
  'APPROVAL_REJECTED',
  'CHANGES_REQUESTED',
  'TASK_RESUBMITTED',
  'DEADLINE_APPROACHING',
  'TASK_OVERDUE',
  'COMMENT_ADDED',
  'USER_UPDATED',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  department: string;
  jobTitle: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}
