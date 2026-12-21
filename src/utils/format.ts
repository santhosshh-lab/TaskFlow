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
    badge: 'bg-zinc-800/80 text-zinc-300 border-zinc-700',
    dot: 'bg-zinc-400',
    columnAccent: 'border-t-zinc-500',
  },
  PENDING_APPROVAL: {
    label: 'Pending Approval',
    badge: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
    dot: 'bg-amber-400',
    columnAccent: 'border-t-amber-500',
  },
  IN_REVIEW: {
    label: 'In Review',
    badge: 'bg-sky-500/10 text-sky-300 border-sky-500/30',
    dot: 'bg-sky-400',
    columnAccent: 'border-t-sky-500',
  },
  CHANGES_REQUESTED: {
    label: 'Changes Requested',
    badge: 'bg-orange-500/10 text-orange-300 border-orange-500/30',
    dot: 'bg-orange-400',
    columnAccent: 'border-t-orange-500',
  },
  APPROVED: {
    label: 'Approved',
    badge: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
    dot: 'bg-emerald-400',
    columnAccent: 'border-t-emerald-500',
  },
  REJECTED: {
    label: 'Rejected',
    badge: 'bg-red-500/10 text-red-300 border-red-500/30',
    dot: 'bg-red-400',
    columnAccent: 'border-t-red-500',
  },
  COMPLETED: {
    label: 'Completed',
    badge: 'bg-zinc-200/10 text-zinc-200 border-zinc-600',
    dot: 'bg-emerald-400',
    columnAccent: 'border-t-zinc-300',
  },
};

export const PRIORITY_META: Record<
  TaskPriority,
  { label: string; badge: string; bar: string }
> = {
  LOW: {
    label: 'Low',
    badge: 'bg-zinc-800/80 text-zinc-400 border-zinc-700/80',
    bar: '#71717a',
  },
  MEDIUM: {
    label: 'Medium',
    badge: 'bg-sky-500/10 text-sky-300 border-sky-500/25',
    bar: '#38bdf8',
  },
  HIGH: {
    label: 'High',
    badge: 'bg-amber-500/10 text-amber-300 border-amber-500/25',
    bar: '#f59e0b',
  },
  CRITICAL: {
    label: 'Critical',
    badge: 'bg-red-500/10 text-red-300 border-red-500/30',
    bar: '#f87171',
  },
};

export const ROLE_META: Record<Role, { label: string; badge: string }> = {
  ADMIN: { label: 'Admin', badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  REVIEWER: { label: 'Reviewer', badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  EMPLOYEE: { label: 'Employee', badge: 'bg-zinc-800 text-zinc-300 border-zinc-700' },
};

export const APPROVAL_STATUS_META: Record<
  ApprovalStatus,
  { label: string; badge: string }
> = {
  PENDING: { label: 'Pending', badge: 'bg-amber-500/10 text-amber-300 border-amber-500/30' },
  APPROVED: { label: 'Approved', badge: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30' },
  REJECTED: { label: 'Rejected', badge: 'bg-red-500/10 text-red-300 border-red-500/30' },
  CHANGES_REQUESTED: {
    label: 'Changes Requested',
    badge: 'bg-orange-500/10 text-orange-300 border-orange-500/30',
  },
  CANCELLED: { label: 'Cancelled', badge: 'bg-zinc-800 text-zinc-400 border-zinc-700' },
};
