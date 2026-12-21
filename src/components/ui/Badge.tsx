import {
  APPROVAL_STATUS_META,
  PRIORITY_META,
  ROLE_META,
  STATUS_META,
  cn,
} from '@/utils/format';
import type { ApprovalStatus, Role, TaskPriority, TaskStatus } from '@/types';

export function StatusBadge({
  status,
  className,
}: {
  status: TaskStatus;
  className?: string;
}) {
  const meta = STATUS_META[status] ?? STATUS_META.DRAFT;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap',
        meta.badge,
        className
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', meta.dot)} />
      {meta.label}
    </span>
  );
}

/**
 * Linear-inspired restrained priority indicator using compact signal bars + text label.
 */
export function PriorityBadge({
  priority,
  className,
  showPill = false,
}: {
  priority: TaskPriority;
  className?: string;
  showPill?: boolean;
}) {
  const meta = PRIORITY_META[priority] ?? PRIORITY_META.MEDIUM;
  const barHeights = [5, 7, 9, 11];

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-[12px] font-medium whitespace-nowrap',
        showPill ? `rounded-md border px-2 py-0.5 text-[11px] ${meta.bg}` : meta.text,
        className
      )}
    >
      <span className="inline-flex items-end gap-[1.5px] h-[11px]" aria-hidden="true">
        {barHeights.map((h, i) => (
          <span
            key={i}
            className="w-[2.5px] rounded-[1px]"
            style={{
              height: `${h}px`,
              backgroundColor: i < meta.bars ? meta.bar : '#e4e4e7',
            }}
          />
        ))}
      </span>
      {meta.label}
    </span>
  );
}

export function RoleBadge({ role, className }: { role: Role; className?: string }) {
  const meta = ROLE_META[role] ?? ROLE_META.EMPLOYEE;
  return (
    <span
      className={cn(
        'inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap',
        meta.badge,
        className
      )}
    >
      {meta.label}
    </span>
  );
}

export function ApprovalStatusBadge({
  status,
  className,
}: {
  status: ApprovalStatus;
  className?: string;
}) {
  const meta = APPROVAL_STATUS_META[status] ?? APPROVAL_STATUS_META.PENDING;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap',
        meta.badge,
        className
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', meta.dot)} />
      {meta.label}
    </span>
  );
}
