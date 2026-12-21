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
    return format(new Date(date), 'MMM d, yyyy, h:mm a');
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
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? parts[0]?.[1] ?? '')).toUpperCase();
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
  { label: string; badge: string; dot: string; color: string }
> = {
  DRAFT: {
    label: 'Draft',
    badge: 'bg-zinc-100 text-zinc-700 border-zinc-200',
    dot: 'bg-zinc-400',
    color: '#a1a1aa',
  },
  PENDING_APPROVAL: {
    label: 'Pending approval',
    badge: 'bg-amber-50 text-amber-800 border-amber-200/80',
    dot: 'bg-amber-500',
    color: '#d97706',
  },
  IN_REVIEW: {
    label: 'In review',
    badge: 'bg-blue-50 text-blue-700 border-blue-200/80',
    dot: 'bg-blue-500',
    color: '#2563eb',
  },
  CHANGES_REQUESTED: {
    label: 'Changes requested',
    badge: 'bg-orange-50 text-orange-800 border-orange-200/80',
    dot: 'bg-orange-500',
    color: '#ea580c',
  },
  APPROVED: {
    label: 'Approved',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    dot: 'bg-emerald-500',
    color: '#059669',
  },
  REJECTED: {
    label: 'Rejected',
    badge: 'bg-red-50 text-red-700 border-red-200/80',
    dot: 'bg-red-500',
    color: '#dc2626',
  },
  COMPLETED: {
    label: 'Completed',
    badge: 'bg-zinc-100 text-zinc-800 border-zinc-300/80',
    dot: 'bg-zinc-700',
    color: '#3f3f46',
  },
};

export const PRIORITY_META: Record<
  TaskPriority,
  { label: string; text: string; bar: string; bars: number; bg: string }
> = {
  LOW: {
    label: 'Low',
    text: 'text-zinc-600',
    bar: '#a1a1aa',
    bars: 1,
    bg: 'bg-zinc-100 border-zinc-200 text-zinc-600',
  },
  MEDIUM: {
    label: 'Medium',
    text: 'text-blue-700',
    bar: '#3b82f6',
    bars: 2,
    bg: 'bg-blue-50 border-blue-200/80 text-blue-700',
  },
  HIGH: {
    label: 'High',
    text: 'text-amber-700',
    bar: '#d97706',
    bars: 3,
    bg: 'bg-amber-50 border-amber-200/80 text-amber-800',
  },
  CRITICAL: {
    label: 'Critical',
    text: 'text-red-700',
    bar: '#dc2626',
    bars: 4,
    bg: 'bg-red-50 border-red-200/80 text-red-700',
  },
};

export const ROLE_META: Record<Role, { label: string; badge: string }> = {
  ADMIN: { label: 'Admin', badge: 'bg-zinc-900 text-white border-zinc-900' },
  REVIEWER: { label: 'Reviewer', badge: 'bg-blue-50 text-blue-700 border-blue-200/80' },
  EMPLOYEE: { label: 'Employee', badge: 'bg-zinc-100 text-zinc-700 border-zinc-200' },
};

export const APPROVAL_STATUS_META: Record<
  ApprovalStatus,
  { label: string; badge: string; dot: string }
> = {
  PENDING: {
    label: 'Pending',
    badge: 'bg-amber-50 text-amber-800 border-amber-200/80',
    dot: 'bg-amber-500',
  },
  APPROVED: {
    label: 'Approved',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    dot: 'bg-emerald-500',
  },
  REJECTED: {
    label: 'Rejected',
    badge: 'bg-red-50 text-red-700 border-red-200/80',
    dot: 'bg-red-500',
  },
  CHANGES_REQUESTED: {
    label: 'Changes requested',
    badge: 'bg-orange-50 text-orange-800 border-orange-200/80',
    dot: 'bg-orange-500',
  },
  CANCELLED: {
    label: 'Cancelled',
    badge: 'bg-zinc-100 text-zinc-600 border-zinc-200',
    dot: 'bg-zinc-400',
  },
};
