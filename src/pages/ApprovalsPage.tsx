import { useState } from 'react';
import { Link } from 'react-router-dom';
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
import { ApprovalStatusBadge, PriorityBadge } from '@/components/ui/Badge';
import { EmptyState, PageLoader } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { cn, extractErrorMessage, formatDate, formatRelative } from '@/utils/format';
import type { ApprovalRecord } from '@/types';

const STATUS_TABS = [
  { key: 'PENDING', label: 'Pending' },
  { key: 'APPROVED', label: 'Approved' },
  { key: 'CHANGES_REQUESTED', label: 'Changes Requested' },
  { key: 'REJECTED', label: 'Rejected' },
  { key: 'ALL', label: 'All' },
];

export function ApprovalsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState('PENDING');
  const [scope, setScope] = useState<'mine' | 'all'>('mine');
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
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-navy-900">Approval Inbox</h2>
          <p className="text-sm text-slate-500">
            Review assigned workflow stages, approve requests, or request revisions.
          </p>
        </div>
        {user?.role === 'ADMIN' && (
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setScope('mine')}
              className={cn(
                'rounded-md px-3 py-1.5 font-medium transition',
                scope === 'mine' ? 'bg-navy-900 text-white' : 'text-slate-600'
              )}
            >
              Assigned to Me
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={cn(
                'rounded-md px-3 py-1.5 font-medium transition',
                scope === 'all' ? 'bg-navy-900 text-white' : 'text-slate-600'
              )}
            >
              All Organization
            </button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 overflow-x-auto border-b border-slate-200 pb-px">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setStatusFilter(tab.key)}
            className={cn(
              'whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition',
              statusFilter === tab.key
                ? 'border-brand-600 text-brand-600'
                : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800'
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <PageLoader label="Loading approval queue..." />
      ) : approvals.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title={
            statusFilter === 'PENDING'
              ? 'No pending approvals'
              : 'No approval records in this view'
          }
          description="Requests assigned to you for review will appear here automatically."
        />
      ) : (
        <div className="space-y-3">
          {approvals.map((record) => {
            const task = record.task;
            if (!task) return null;
            const isOverdue =
              record.status === 'PENDING' && new Date(record.dueAt).getTime() < Date.now();
            return (
              <div key={record.id} className="tf-card p-5 transition hover:shadow-elevated">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-slate-500">{task.taskCode}</span>
                      <ApprovalStatusBadge status={record.status} />
                      <PriorityBadge priority={task.priority} />
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        Stage {record.stageOrder}/{task.totalStages}: {record.stageName}
                      </span>
                    </div>
                    <Link
                      to={`/tasks/${task.id}`}
                      className="inline-flex items-center gap-1.5 text-base font-semibold text-navy-900 hover:text-brand-600"
                    >
                      {task.title}
                      <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                    </Link>
                    <p className="text-xs text-slate-500">
                      {task.workflowName} · Submitted by{' '}
                      <span className="font-medium text-slate-700">
                        {task.createdBy?.name ?? '—'}
                      </span>
                      {scope === 'all' && record.reviewer && (
                        <>
                          {' '}
                          · Reviewer:{' '}
                          <span className="font-medium text-slate-700">{record.reviewer.name}</span>
                        </>
                      )}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 pt-0.5">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1',
                          isOverdue && 'font-semibold text-red-600'
                        )}
                      >
                        <Clock className="h-3.5 w-3.5" />
                        {record.decidedAt
                          ? `Decided ${formatRelative(record.decidedAt)}`
                          : `SLA due ${formatDate(record.dueAt)}`}
                      </span>
                      <span>Round {record.submissionRound}</span>
                    </div>
                    {record.comment && (
                      <p className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 italic">
                        “{record.comment}”
                      </p>
                    )}
                  </div>

                  {record.status === 'PENDING' && (
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setNote('');
                          setActiveAction({ record, type: 'approve' });
                        }}
                        className="tf-btn-success py-1.5 text-xs"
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
                        className="tf-btn-secondary border-orange-300 py-1.5 text-xs text-orange-800 hover:bg-orange-50"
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
                        className="tf-btn-danger py-1.5 text-xs"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    </div>
                  )}
                </div>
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
            ? 'Approve Request'
            : activeAction?.type === 'reject'
              ? 'Reject Request'
              : 'Request Changes'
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
            if (
              activeAction &&
              activeAction.type !== 'approve' &&
              note.trim().length < 5
            ) {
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
                  ? 'Rejection Reason *'
                  : 'Requested Changes *'}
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
          <div className="flex justify-end gap-2">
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
                  ? 'tf-btn-success'
                  : activeAction?.type === 'reject'
                    ? 'tf-btn-danger'
                    : 'tf-btn-navy'
              }
            >
              {decisionMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Confirm Decision
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
