import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  Loader2,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { PageHeader } from '@/components/ui/PageHeader';
import { ApprovalStatusBadge, PriorityBadge } from '@/components/ui/Badge';
import { EmptyState, PageLoader } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { cn, extractErrorMessage, formatDate, formatRelative } from '@/utils/format';
import type { ApprovalRecord } from '@/types';

const STATUS_TABS = [
  { key: 'PENDING', label: 'Pending' },
  { key: 'APPROVED', label: 'Approved' },
  { key: 'CHANGES_REQUESTED', label: 'Changes requested' },
  { key: 'REJECTED', label: 'Rejected' },
  { key: 'ALL', label: 'All' },
];

export function ApprovalsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();

  const initialStatus = searchParams.get('status') ?? 'PENDING';
  const initialScope =
    user?.role === 'ADMIN' && searchParams.get('scope') === 'all' ? 'all' : 'mine';

  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [scope, setScope] = useState<'mine' | 'all'>(initialScope);
  const [activeAction, setActiveAction] = useState<{
    record: ApprovalRecord;
    type: 'approve' | 'reject' | 'changes';
  } | null>(null);
  const [note, setNote] = useState('');

  const { data: approvals = [], isLoading } = useQuery({
    queryKey: ['approvals', statusFilter, scope],
    queryFn: async () => {
      const res = await api.get('/approvals/inbox', {
        params: { status: statusFilter, scope },
      });
      return res.data.data as ApprovalRecord[];
    },
  });

  const decisionMutation = useMutation({
    mutationFn: async () => {
      if (!activeAction) return;
      const { record, type } = activeAction;
      if (type === 'approve') {
        return api.post(`/approvals/${record.id}/approve`, { comment: note });
      }
      if (type === 'reject') {
        return api.post(`/approvals/${record.id}/reject`, { reason: note });
      }
      return api.post(`/approvals/${record.id}/request-changes`, { comment: note });
    },
    onSuccess: () => {
      toast.success(
        activeAction?.type === 'approve'
          ? 'Approval recorded'
          : activeAction?.type === 'reject'
            ? 'Request rejected'
            : 'Changes requested'
      );
      setActiveAction(null);
      setNote('');
      queryClient.invalidateQueries({ queryKey: ['approvals'] });
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Approval inbox"
        description="Review assigned workflow stages, approve requests, or return items with feedback."
        meta={
          <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 tabular-nums">
            {approvals.length}
          </span>
        }
        actions={
          user?.role === 'ADMIN' ? (
            <div className="inline-flex rounded-md border border-zinc-200 bg-zinc-50 p-0.5 text-[12px]">
              <button
                type="button"
                onClick={() => setScope('mine')}
                className={cn(
                  'rounded px-2.5 py-1 font-medium transition-colors',
                  scope === 'mine'
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-800'
                )}
              >
                Assigned to me
              </button>
              <button
                type="button"
                onClick={() => setScope('all')}
                className={cn(
                  'rounded px-2.5 py-1 font-medium transition-colors',
                  scope === 'all'
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-800'
                )}
              >
                All organization
              </button>
            </div>
          ) : undefined
        }
      />

      {/* Underline tabs */}
      <div className="flex gap-1 overflow-x-auto border-b border-zinc-200">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setStatusFilter(tab.key)}
            className={cn(
              'whitespace-nowrap border-b-2 px-3 py-2 text-[13px] font-medium transition-colors',
              statusFilter === tab.key
                ? 'border-zinc-900 text-zinc-900'
                : 'border-transparent text-zinc-500 hover:border-zinc-300 hover:text-zinc-800'
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <PageLoader label="Loading approval inbox..." />
      ) : approvals.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title={
            statusFilter === 'PENDING'
              ? 'Inbox is clear'
              : 'No approval records in this view'
          }
          description="Requests routed to you for review will appear here."
        />
      ) : (
        <div className="tf-card divide-y divide-zinc-200 overflow-hidden">
          {approvals.map((record) => {
            const task = record.task;
            if (!task) return null;
            const isOverdue =
              record.status === 'PENDING' && new Date(record.dueAt).getTime() < Date.now();
            return (
              <div
                key={record.id}
                className="flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-zinc-50/70 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] text-zinc-500">
                      {task.taskCode}
                    </span>
                    <ApprovalStatusBadge status={record.status} />
                    <PriorityBadge priority={task.priority} />
                    <span className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 tabular-nums">
                      Stage {record.stageOrder}/{task.totalStages} · {record.stageName}
                    </span>
                  </div>

                  <Link
                    to={`/tasks/${task.id}`}
                    className="inline-flex items-center gap-1.5 text-[14px] font-medium text-zinc-900 hover:text-blue-600"
                  >
                    {task.title}
                    <ExternalLink className="h-3 w-3 text-zinc-400" />
                  </Link>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-zinc-500">
                    <span>{task.workflowName}</span>
                    <span>·</span>
                    <span>
                      Submitted by{' '}
                      <span className="text-zinc-700">{task.createdBy?.name ?? '—'}</span>
                    </span>
                    {scope === 'all' && record.reviewer && (
                      <>
                        <span>·</span>
                        <span>
                          Reviewer:{' '}
                          <span className="text-zinc-700">{record.reviewer.name}</span>
                        </span>
                      </>
                    )}
                    <span>·</span>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 tabular-nums',
                        isOverdue && 'font-medium text-red-600'
                      )}
                    >
                      <Clock className="h-3 w-3" />
                      {record.decidedAt
                        ? `Decided ${formatRelative(record.decidedAt)}`
                        : `SLA ${formatDate(record.dueAt)}`}
                    </span>
                    <span>· R{record.submissionRound}</span>
                  </div>

                  {record.comment && (
                    <p className="mt-1.5 max-w-2xl rounded border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-[12px] text-zinc-700">
                      {record.comment}
                    </p>
                  )}
                </div>

                {record.status === 'PENDING' && (
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setNote('');
                        setActiveAction({ record, type: 'approve' });
                      }}
                      className="tf-btn-approve py-1 text-[12px]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNote('');
                        setActiveAction({ record, type: 'changes' });
                      }}
                      className="tf-btn-secondary py-1 text-[12px]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Changes
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNote('');
                        setActiveAction({ record, type: 'reject' });
                      }}
                      className="tf-btn-danger py-1 text-[12px]"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(activeAction)}
        onClose={() => setActiveAction(null)}
        title={
          activeAction?.type === 'approve'
            ? 'Approve request'
            : activeAction?.type === 'reject'
              ? 'Reject request'
              : 'Request changes'
        }
        description={
          activeAction
            ? `${activeAction.record.task?.taskCode} — Stage ${activeAction.record.stageOrder}: ${activeAction.record.stageName}`
            : undefined
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (activeAction && activeAction.type !== 'approve' && note.trim().length < 5) {
              toast.error('Please enter at least 5 characters explaining your decision.');
              return;
            }
            decisionMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="tf-label">
              {activeAction?.type === 'approve'
                ? 'Comment (optional)'
                : activeAction?.type === 'reject'
                  ? 'Rejection reason *'
                  : 'Requested changes *'}
            </label>
            <textarea
              rows={4}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="tf-input"
              placeholder="Add decision notes for the audit log..."
              required={activeAction?.type !== 'approve'}
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-zinc-200 pt-3">
            <button
              type="button"
              onClick={() => setActiveAction(null)}
              className="tf-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={decisionMutation.isPending}
              className={
                activeAction?.type === 'approve'
                  ? 'tf-btn-approve'
                  : activeAction?.type === 'reject'
                    ? 'tf-btn-danger-solid'
                    : 'tf-btn-primary'
              }
            >
              {decisionMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Confirm decision
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
