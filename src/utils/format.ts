import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { format, formatDistanceToNow, isPast } from 'date-fns';
import axios from 'axios';
import type { ApprovalStatus, Role, TaskPriority, TaskStatus } from '@/types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(date?: string | Date | null, fmt = 'MMM d, yyyy') {
  if (!date) return '—';
  try {
    return format(new Date(date), fmt);
  } catch {
    return '—';
  }
}

export function formatDateTime(date?: string | Date | null) {
  if (!date) return '—';
  try {
    return format(new Date(date), 'MMM d, yyyy · h:mm a');
  } catch {
    return '—';
  }
}

export function formatRelative(date?: string | Date | null) {
  if (!date) return '—';
  try {
    return formatDistanceToNow(new Date(date), { addSuffix: true });
  } catch {
    return '—';
  }
}

export function isTaskOverdue(deadline: string, status: TaskStatus) {
  if (['APPROVED', 'COMPLETED', 'REJECTED'].includes(status)) return false;
  try {
    return isPast(new Date(deadline));
  } catch {
    return false;
  }
}

export function getInitials(name?: string) {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  return (parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? parts[0]?.[1] ?? '');
}

export function extractErrorMessage(err: unknown, fallback = 'Something went wrong') {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as
      | { error?: { message?: string; details?: Record<string, string[]> }; message?: string }
      | undefined;
    if (data?.error?.details) {
      const firstFieldErr = Object.values(data.error.details).flat()[0];
      if (firstFieldErr) return firstFieldErr;
    }
    if (data?.error?.message) return data.error.message;
    if (data?.message) return data.message;
    if (err.message) return err.message;
  }
  if (err instanceof Error) return err.message;
  return fallback;
}

export const STATUS_META: Record<
  TaskStatus,
  { label: string; badge: string; dot: string; columnAccent: string }
> = {
  DRAFT: {
    label: 'Draft',
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    dot: 'bg-slate-400',
    columnAccent: 'border-t-slate-400',
  },
  PENDING_APPROVAL: {
    label: 'Pending Approval',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
    columnAccent: 'border-t-amber-500',
  },
  IN_REVIEW: {
    label: 'In Review',
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
    dot: 'bg-blue-500',
    columnAccent: 'border-t-blue-500',
  },
  CHANGES_REQUESTED: {
    label: 'Changes Requested',
    badge: 'bg-orange-50 text-orange-800 border-orange-200',
    dot: 'bg-orange-500',
    columnAccent: 'border-t-orange-500',
  },
  APPROVED: {
    label: 'Approved',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500',
    columnAccent: 'border-t-emerald-500',
  },
  REJECTED: {
    label: 'Rejected',
    badge: 'bg-red-50 text-red-700 border-red-200',
    dot: 'bg-red-500',
    columnAccent: 'border-t-red-500',
  },
  COMPLETED: {
    label: 'Completed',
    badge: 'bg-navy-50 text-navy-800 border-navy-200',
    dot: 'bg-navy-700',
    columnAccent: 'border-t-navy-700',
  },
};

export const PRIORITY_META: Record<
  TaskPriority,
  { label: string; badge: string; bar: string }
> = {
  LOW: {
    label: 'Low',
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
    bar: '#94a3b8',
  },
  MEDIUM: {
    label: 'Medium',
    badge: 'bg-sky-50 text-sky-700 border-sky-200',
    bar: '#0284c7',
  },
  HIGH: {
    label: 'High',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    bar: '#d97706',
  },
  CRITICAL: {
    label: 'Critical',
    badge: 'bg-red-50 text-red-700 border-red-200',
    bar: '#dc2626',
  },
};

export const ROLE_META: Record<Role, { label: string; badge: string }> = {
  ADMIN: { label: 'Admin', badge: 'bg-navy-900 text-white border-navy-900' },
  REVIEWER: { label: 'Reviewer', badge: 'bg-brand-50 text-brand-700 border-brand-200' },
  EMPLOYEE: { label: 'Employee', badge: 'bg-slate-100 text-slate-700 border-slate-200' },
};

export const APPROVAL_STATUS_META: Record<
  ApprovalStatus,
  { label: string; badge: string }
> = {
  PENDING: { label: 'Pending', badge: 'bg-amber-50 text-amber-800 border-amber-200' },
  APPROVED: { label: 'Approved', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  REJECTED: { label: 'Rejected', badge: 'bg-red-50 text-red-700 border-red-200' },
  CHANGES_REQUESTED: {
    label: 'Changes Requested',
    badge: 'bg-orange-50 text-orange-800 border-orange-200',
  },
  CANCELLED: { label: 'Cancelled', badge: 'bg-slate-100 text-slate-600 border-slate-200' },
};
