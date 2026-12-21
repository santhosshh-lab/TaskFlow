import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  Loader2,
  MessageSquare,
  RotateCcw,
  Send,
  Trash2,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { ApprovalStatusBadge, PriorityBadge, StatusBadge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { PageLoader } from '@/components/ui/EmptyState';
import {
  cn,
  extractErrorMessage,
  formatDate,
  formatDateTime,
  formatRelative,
  getInitials,
  isTaskOverdue,
} from '@/utils/format';
import type {
  ApprovalRecord,
  AuditLogItem,
  CommentItem,
  Task,
  TaskPriority,
  UserSummary,
  Workflow,
} from '@/types';

type DecisionModalType = 'approve' | 'reject' | 'changes' | null;

export function TaskDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [commentText, setCommentText] = useState('');
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState('');
  const [decisionModal, setDecisionModal] = useState<DecisionModalType>(null);
  const [decisionNote, setDecisionNote] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [editState, setEditState] = useState({
    title: '',
    description: '',
    priority: 'MEDIUM' as TaskPriority,
    deadline: '',
    workflowId: '',
    assignedTo: '',
  });

  const { data, isLoading, error } = useQuery({
    queryKey: ['task-detail', id],
    queryFn: async () => {
      const res = await api.get(`/tasks/${id}`);
      return res.data.data as {
        task: Task;
        approvals: ApprovalRecord[];
        comments: CommentItem[];
        auditHistory: AuditLogItem[];
      };
    },
    enabled: Boolean(id),
  });

  const { data: workflows = [] } = useQuery({
    queryKey: ['workflows-active'],
    queryFn: async () => {
      const res = await api.get('/workflows', { params: { activeOnly: 'true' } });
      return res.data.data as Workflow[];
    },
    enabled: editOpen,
  });

  const { data: users = [] } = useQuery({
    queryKey: ['users-picker'],
    queryFn: async () => {
      const res = await api.get('/users', { params: { limit: 100, isActive: 'true' } });
      return res.data.data as UserSummary[];
    },
    enabled: editOpen,
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['task-detail', id] });
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
    queryClient.invalidateQueries({ queryKey: ['approvals'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const submitMutation = useMutation({
    mutationFn: async () => api.post(`/tasks/${id}/submit`),
    onSuccess: () => {
      toast.success('Task submitted for approval');
      invalidateAll();
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const completeMutation = useMutation({
    mutationFn: async () => api.patch(`/tasks/${id}`, { status: 'COMPLETED' }),
    onSuccess: () => {
      toast.success('Task marked as completed');
      invalidateAll();
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: async () => api.delete(`/tasks/${id}`),
    onSuccess: () => {
      toast.success('Task deleted');
      invalidateAll();
      navigate('/tasks');
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const updateMutation = useMutation({
    mutationFn: async () =>
      api.patch(`/tasks/${id}`, {
        title: editState.title,
        description: editState.description,
        priority: editState.priority,
        deadline: new Date(editState.deadline).toISOString(),
        workflowId: editState.workflowId || null,
        assignedTo: editState.assignedTo,
      }),
    onSuccess: () => {
      toast.success('Task updated');
      setEditOpen(false);
      invalidateAll();
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const addCommentMutation = useMutation({
    mutationFn: async (content: string) => api.post(`/tasks/${id}/comments`, { content }),
    onSuccess: () => {
      setCommentText('');
      toast.success('Comment posted');
      queryClient.invalidateQueries({ queryKey: ['task-detail', id] });
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const editCommentMutation = useMutation({
    mutationFn: async ({ commentId, content }: { commentId: string; content: string }) =>
      api.patch(`/tasks/${id}/comments/${commentId}`, { content }),
    onSuccess: () => {
      setEditingCommentId(null);
      toast.success('Comment updated');
      queryClient.invalidateQueries({ queryKey: ['task-detail', id] });
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const deleteCommentMutation = useMutation({
    mutationFn: async (commentId: string) => api.delete(`/tasks/${id}/comments/${commentId}`),
    onSuccess: () => {
      toast.success('Comment deleted');
      queryClient.invalidateQueries({ queryKey: ['task-detail', id] });
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const activeApproval = data?.approvals.find(
    (a) =>
      a.status === 'PENDING' &&
      a.stageOrder === data.task.currentStageOrder &&
      a.submissionRound === data.task.submissionRound
  );

  const decisionMutation = useMutation({
    mutationFn: async ({ type, note }: { type: DecisionModalType; note: string }) => {
      if (!activeApproval) throw new Error('No active approval stage found');
      if (type === 'approve') {
        return api.post(`/approvals/${activeApproval.id}/approve`, { comment: note });
      }
      if (type === 'reject') {
        return api.post(`/approvals/${activeApproval.id}/reject`, { reason: note });
      }
      return api.post(`/approvals/${activeApproval.id}/request-changes`, { comment: note });
    },
    onSuccess: (_res, vars) => {
      toast.success(
        vars.type === 'approve'
          ? 'Stage approved'
          : vars.type === 'reject'
            ? 'Request rejected'
            : 'Changes requested'
      );
      setDecisionModal(null);
      setDecisionNote('');
      invalidateAll();
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  if (isLoading) return <PageLoader label="Loading task details..." />;
  if (error || !data) {
    return (
      <div className="tf-card p-8 text-center">
        <AlertTriangle className="mx-auto h-8 w-8 text-amber-500" />
        <p className="mt-3 text-sm font-medium text-zinc-100">
          {extractErrorMessage(error, 'Task not found or access denied.')}
        </p>
        <Link to="/tasks" className="tf-btn-secondary mt-4">
          Back to Tasks
        </Link>
      </div>
    );
  }

  const { task, approvals, comments, auditHistory } = data;
  const createdByUser = typeof task.createdBy === 'object' ? task.createdBy : null;
  const assignedToUser = typeof task.assignedTo === 'object' ? task.assignedTo : null;
  const currentReviewer = typeof task.currentReviewerId === 'object' ? task.currentReviewerId : null;
  const isOwner = createdByUser?.id === user?.id || assignedToUser?.id === user?.id;
  const canEdit = user?.role === 'ADMIN' || (isOwner && ['DRAFT', 'CHANGES_REQUESTED'].includes(task.status));
  const canDelete = user?.role === 'ADMIN' || (createdByUser?.id === user?.id && task.status === 'DRAFT');
  const canSubmit = (user?.role === 'ADMIN' || isOwner) && ['DRAFT', 'CHANGES_REQUESTED'].includes(task.status);
  const canReview =
    Boolean(activeApproval) &&
    (user?.role === 'ADMIN' || activeApproval?.reviewerId === user?.id);
  const overdue = isTaskOverdue(task.deadline, task.status);

  const snapshotStages = task.workflowSnapshot?.stages
    ? [...task.workflowSnapshot.stages].sort((a, b) => a.order - b.order)
    : [];

  const openEditModal = () => {
    setEditState({
      title: task.title,
      description: task.description,
      priority: task.priority,
      deadline: new Date(task.deadline).toISOString().slice(0, 10),
      workflowId:
        typeof task.workflowId === 'object' && task.workflowId
          ? task.workflowId.id
          : typeof task.workflowId === 'string'
            ? task.workflowId
            : '',
      assignedTo: assignedToUser?.id ?? '',
    });
    setEditOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Breadcrumb & Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link
            to="/tasks"
            className="rounded-lg border border-zinc-800 bg-[#111114] p-2 text-zinc-400 hover:bg-zinc-900/60"
            aria-label="Back to tasks"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-medium text-zinc-400">{task.taskCode}</span>
              <StatusBadge status={task.status} />
              <PriorityBadge priority={task.priority} />
            </div>
            <h2 className="mt-1 text-xl font-semibold text-zinc-100">{task.title}</h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <button type="button" onClick={openEditModal} className="tf-btn-secondary">
              <Edit3 className="h-4 w-4" />
              Edit
            </button>
          )}
          {canSubmit && (
            <button
              type="button"
              disabled={submitMutation.isPending || !task.workflowId}
              title={!task.workflowId ? 'Assign a workflow first via Edit' : undefined}
              onClick={() => submitMutation.mutate()}
              className="tf-btn-primary"
            >
              {submitMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : task.status === 'CHANGES_REQUESTED' ? (
                <RotateCcw className="h-4 w-4" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              {task.status === 'CHANGES_REQUESTED' ? 'Resubmit' : 'Submit for Approval'}
            </button>
          )}
          {task.status === 'APPROVED' && (user?.role === 'ADMIN' || isOwner) && (
            <button
              type="button"
              onClick={() => completeMutation.mutate()}
              disabled={completeMutation.isPending}
              className="tf-btn-navy"
            >
              <CheckCircle2 className="h-4 w-4" />
              Mark Completed
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => {
                if (confirm('Delete this task permanently?')) deleteMutation.mutate();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-[#111114] px-3 py-2 text-sm font-medium text-red-400 hover:bg-red-500/10"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Reviewer Action Bar */}
      {canReview && activeApproval && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-amber-200">
              Action Required — Stage {activeApproval.stageOrder}: {activeApproval.stageName}
            </p>
            <p className="text-xs text-amber-300">
              SLA target: {formatDateTime(activeApproval.dueAt)} · Round{' '}
              {activeApproval.submissionRound}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setDecisionNote('');
                setDecisionModal('approve');
              }}
              className="tf-btn-success"
            >
              <CheckCircle2 className="h-4 w-4" />
              Approve
            </button>
            <button
              type="button"
              onClick={() => {
                setDecisionNote('');
                setDecisionModal('changes');
              }}
              className="tf-btn-secondary border-orange-500/40 text-orange-300 hover:bg-orange-500/10"
            >
              <RotateCcw className="h-4 w-4" />
              Request Changes
            </button>
            <button
              type="button"
              onClick={() => {
                setDecisionNote('');
                setDecisionModal('reject');
              }}
              className="tf-btn-danger"
            >
              <XCircle className="h-4 w-4" />
              Reject
            </button>
          </div>
        </div>
      )}

      {/* Alerts for Rejected / Changes Requested */}
      {task.status === 'REJECTED' && task.rejectionReason && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-red-300">
            Rejection Reason
          </p>
          <p className="mt-1 text-sm text-red-200">{task.rejectionReason}</p>
        </div>
      )}
      {task.status === 'CHANGES_REQUESTED' && task.changesRequestedNote && (
        <div className="rounded-xl border border-orange-500/30 bg-orange-500/10 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-orange-300">
            Changes Requested
          </p>
          <p className="mt-1 text-sm text-orange-200">{task.changesRequestedNote}</p>
        </div>
      )}

      {/* Main Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left 2 cols */}
        <div className="space-y-6 lg:col-span-2">
          {/* Workflow Stepper */}
          {snapshotStages.length > 0 && (
            <div className="tf-card p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-100">
                    Workflow Progress — {task.workflowSnapshot?.workflowName}
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Snapshot v{task.workflowSnapshot?.workflowVersion} · Captured{' '}
                    {formatDate(task.workflowSnapshot?.capturedAt)} · Round {task.submissionRound}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
                {snapshotStages.map((stage) => {
                  const stageApproval = approvals.find(
                    (a) =>
                      a.submissionRound === task.submissionRound && a.stageOrder === stage.order
                  );
                  const isCurrent =
                    stage.order === task.currentStageOrder &&
                    ['PENDING_APPROVAL', 'IN_REVIEW'].includes(task.status);
                  const statusLabel = stageApproval?.status ?? 'WAITING';
                  return (
                    <div
                      key={stage.order}
                      className={cn(
                        'rounded-lg border p-3.5',
                        stageApproval?.status === 'APPROVED' &&
                          'border-emerald-500/30 bg-emerald-500/[0.08]',
                        stageApproval?.status === 'REJECTED' && 'border-red-500/30 bg-red-500/[0.08]',
                        stageApproval?.status === 'CHANGES_REQUESTED' &&
                          'border-orange-500/30 bg-orange-500/[0.08]',
                        isCurrent && 'border-emerald-500/50 bg-emerald-500/10 ring-1 ring-emerald-500/20',
                        !stageApproval && !isCurrent && 'border-zinc-800 bg-zinc-900/50'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase text-zinc-400">
                          Stage {stage.order}
                        </span>
                        <span
                          className={cn(
                            'text-[11px] font-semibold',
                            statusLabel === 'APPROVED' && 'text-emerald-300',
                            statusLabel === 'REJECTED' && 'text-red-300',
                            statusLabel === 'CHANGES_REQUESTED' && 'text-orange-300',
                            statusLabel === 'PENDING' && 'text-emerald-300',
                            statusLabel === 'WAITING' && 'text-zinc-500'
                          )}
                        >
                          {statusLabel.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-medium text-zinc-100">{stage.name}</p>
                      <p className="mt-0.5 text-xs text-zinc-400">{stage.approverName}</p>
                      {stageApproval?.comment && (
                        <p className="mt-2 rounded bg-zinc-900/80 px-2 py-1 text-xs text-zinc-300 border border-zinc-800/70">
                          “{stageApproval.comment}”
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Description */}
          <div className="tf-card p-5">
            <h3 className="text-sm font-semibold text-zinc-100">Description</h3>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-zinc-300">
              {task.description}
            </p>
            {task.tags?.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {task.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md bg-zinc-800/80 px-2 py-0.5 text-xs font-medium text-zinc-400"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Comments */}
          <div className="tf-card p-5">
            <div className="mb-4 flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-zinc-400" />
              <h3 className="text-sm font-semibold text-zinc-100">
                Discussion ({comments.length})
              </h3>
            </div>

            <div className="space-y-4">
              {comments.length === 0 ? (
                <p className="text-sm text-zinc-500">
                  No comments yet. Start the discussion below.
                </p>
              ) : (
                comments.map((c) => {
                  const isAuthor = c.author?.id === user?.id || user?.role === 'ADMIN';
                  const isEditing = editingCommentId === c.id;
                  return (
                    <div key={c.id} className="flex gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-emerald-500/25 bg-emerald-500/10 text-xs font-semibold text-emerald-300 uppercase">
                        {getInitials(c.author?.name)}
                      </div>
                      <div className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-900/50 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-semibold text-zinc-100">{c.author?.name}</span>
                            <span className="text-zinc-500">
                              {formatRelative(c.createdAt)}
                              {c.editedAt ? ' (edited)' : ''}
                            </span>
                          </div>
                          {isAuthor && !isEditing && (
                            <div className="flex items-center gap-2 text-[11px]">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCommentId(c.id);
                                  setEditingCommentText(c.content);
                                }}
                                className="text-zinc-400 hover:text-zinc-100"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteCommentMutation.mutate(c.id)}
                                className="text-red-400 hover:text-red-300"
                              >
                                Delete
                              </button>
                            </div>
                          )}
                        </div>
                        {isEditing ? (
                          <div className="mt-2 space-y-2">
                            <textarea
                              rows={2}
                              value={editingCommentText}
                              onChange={(e) => setEditingCommentText(e.target.value)}
                              className="tf-input"
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  editCommentMutation.mutate({
                                    commentId: c.id,
                                    content: editingCommentText,
                                  })
                                }
                                className="tf-btn-primary py-1 text-xs"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingCommentId(null)}
                                className="tf-btn-secondary py-1 text-xs"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="mt-1 whitespace-pre-wrap text-sm text-zinc-300">
                            {c.content}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <form
              className="mt-5 flex flex-col gap-2 border-t border-zinc-800/70 pt-4 sm:flex-row"
              onSubmit={(e) => {
                e.preventDefault();
                if (!commentText.trim()) return;
                addCommentMutation.mutate(commentText.trim());
              }}
            >
              <input
                type="text"
                placeholder="Write a comment..."
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                className="tf-input flex-1"
              />
              <button
                type="submit"
                disabled={addCommentMutation.isPending || !commentText.trim()}
                className="tf-btn-navy"
              >
                {addCommentMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Post
              </button>
            </form>
          </div>
        </div>

        {/* Right Metadata Column */}
        <div className="space-y-6">
          <div className="tf-card p-5 space-y-4">
            <h3 className="text-sm font-semibold text-zinc-100">Task Details</h3>
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-zinc-400">Created by</dt>
                <dd className="font-medium text-zinc-100 text-right">
                  {createdByUser?.name ?? '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-zinc-400">Assigned to</dt>
                <dd className="font-medium text-zinc-100 text-right">
                  {assignedToUser?.name ?? '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-zinc-400">Current reviewer</dt>
                <dd className="font-medium text-zinc-100 text-right">
                  {currentReviewer?.name ?? '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-zinc-400">Deadline</dt>
                <dd
                  className={cn(
                    'flex items-center gap-1 font-medium',
                    overdue ? 'text-red-400' : 'text-zinc-100'
                  )}
                >
                  <Calendar className="h-3.5 w-3.5" />
                  {formatDate(task.deadline)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-zinc-400">Created</dt>
                <dd className="text-zinc-300">{formatDate(task.createdAt)}</dd>
              </div>
              {task.submittedAt && (
                <div className="flex justify-between gap-2">
                  <dt className="text-zinc-400">Submitted</dt>
                  <dd className="text-zinc-300">{formatDate(task.submittedAt)}</dd>
                </div>
              )}
              {task.completedAt && (
                <div className="flex justify-between gap-2">
                  <dt className="text-zinc-400">Completed</dt>
                  <dd className="text-zinc-300">{formatDate(task.completedAt)}</dd>
                </div>
              )}
            </dl>
          </div>

          {/* Approval History */}
          <div className="tf-card p-5">
            <h3 className="mb-3 text-sm font-semibold text-zinc-100">Approval History</h3>
            {approvals.length === 0 ? (
              <p className="text-xs text-zinc-500">Not yet submitted for approval.</p>
            ) : (
              <div className="space-y-3">
                {approvals.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-lg border border-zinc-800 p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-zinc-100">
                        R{a.submissionRound} · S{a.stageOrder} {a.stageName}
                      </span>
                      <ApprovalStatusBadge status={a.status} />
                    </div>
                    <p className="text-zinc-400">Reviewer: {a.reviewer?.name ?? '—'}</p>
                    {a.comment && <p className="text-zinc-300 italic">“{a.comment}”</p>}
                    <p className="text-[11px] text-zinc-500">
                      {a.decidedAt
                        ? `Decided ${formatDateTime(a.decidedAt)}`
                        : `Due ${formatDateTime(a.dueAt)}`}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Activity Timeline */}
          <div className="tf-card p-5">
            <div className="mb-3 flex items-center gap-2">
              <Clock className="h-4 w-4 text-zinc-400" />
              <h3 className="text-sm font-semibold text-zinc-100">Activity Timeline</h3>
            </div>
            {auditHistory.length === 0 ? (
              <p className="text-xs text-zinc-500">No events logged.</p>
            ) : (
              <ol className="space-y-3 border-l border-zinc-800 pl-3">
                {auditHistory.map((log) => (
                  <li key={log.id} className="relative text-xs">
                    <span className="absolute -left-[17px] top-1.5 h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-[#111114]" />
                    <p className="text-zinc-300">{log.summary}</p>
                    <p className="mt-0.5 text-[11px] text-zinc-500">
                      {formatRelative(log.createdAt)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>

      {/* Decision Modal */}
      <Modal
        open={Boolean(decisionModal)}
        onClose={() => setDecisionModal(null)}
        title={
          decisionModal === 'approve'
            ? 'Approve Stage'
            : decisionModal === 'reject'
              ? 'Reject Request'
              : 'Request Changes'
        }
        description={
          activeApproval
            ? `Stage ${activeApproval.stageOrder}: ${activeApproval.stageName}`
            : undefined
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if ((decisionModal === 'reject' || decisionModal === 'changes') && decisionNote.trim().length < 5) {
              toast.error('Please provide at least 5 characters explaining your decision.');
              return;
            }
            decisionMutation.mutate({ type: decisionModal, note: decisionNote });
          }}
          className="space-y-4"
        >
          <div>
            <label className="tf-label">
              {decisionModal === 'approve'
                ? 'Approval Comment (optional)'
                : decisionModal === 'reject'
                  ? 'Rejection Reason *'
                  : 'Requested Changes *'}
            </label>
            <textarea
              rows={4}
              value={decisionNote}
              onChange={(e) => setDecisionNote(e.target.value)}
              placeholder={
                decisionModal === 'approve'
                  ? 'Optional notes for the next reviewer or requester...'
                  : 'Explain clearly so the requester knows what to address...'
              }
              className="tf-input"
              required={decisionModal !== 'approve'}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDecisionModal(null)}
              className="tf-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={decisionMutation.isPending}
              className={
                decisionModal === 'approve'
                  ? 'tf-btn-success'
                  : decisionModal === 'reject'
                    ? 'tf-btn-danger'
                    : 'tf-btn-navy'
              }
            >
              {decisionMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Confirm
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Task Modal */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit Task" size="lg">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="tf-label">Title</label>
            <input
              className="tf-input"
              value={editState.title}
              onChange={(e) => setEditState({ ...editState, title: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="tf-label">Description</label>
            <textarea
              rows={4}
              className="tf-input"
              value={editState.description}
              onChange={(e) => setEditState({ ...editState, description: e.target.value })}
              required
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="tf-label">Priority</label>
              <select
                className="tf-input"
                value={editState.priority}
                onChange={(e) =>
                  setEditState({ ...editState, priority: e.target.value as TaskPriority })
                }
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="CRITICAL">Critical</option>
              </select>
            </div>
            <div>
              <label className="tf-label">Deadline</label>
              <input
                type="date"
                className="tf-input"
                value={editState.deadline}
                onChange={(e) => setEditState({ ...editState, deadline: e.target.value })}
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="tf-label">Assigned To</label>
              <select
                className="tf-input"
                value={editState.assignedTo}
                onChange={(e) => setEditState({ ...editState, assignedTo: e.target.value })}
              >
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="tf-label">Workflow</label>
              <select
                className="tf-input"
                value={editState.workflowId}
                onChange={(e) => setEditState({ ...editState, workflowId: e.target.value })}
              >
                <option value="">None</option>
                {workflows.map((wf) => (
                  <option key={wf.id} value={wf.id}>
                    {wf.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-zinc-800/70 pt-4">
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              className="tf-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={updateMutation.isPending}
              className="tf-btn-primary"
            >
              {updateMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Changes
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
