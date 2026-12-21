import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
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
import { Avatar } from '@/components/ui/Avatar';
import {
  ApprovalStatusBadge,
  PriorityBadge,
  StatusBadge,
} from '@/components/ui/Badge';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/Modal';
import { PageLoader } from '@/components/ui/EmptyState';
import {
  cn,
  extractErrorMessage,
  formatDate,
  formatDateTime,
  formatRelative,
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
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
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
      toast.success('Submitted for approval');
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
      setConfirmDeleteOpen(false);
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

  if (isLoading) return <PageLoader label="Loading task..." />;
  if (error || !data) {
    return (
      <div className="tf-card p-8 text-center">
        <AlertTriangle className="mx-auto h-6 w-6 text-amber-600" />
        <p className="mt-2.5 text-[13px] font-medium text-zinc-900">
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
  const currentReviewer =
    typeof task.currentReviewerId === 'object' ? task.currentReviewerId : null;
  const isOwner = createdByUser?.id === user?.id || assignedToUser?.id === user?.id;
  const canEdit =
    user?.role === 'ADMIN' || (isOwner && ['DRAFT', 'CHANGES_REQUESTED'].includes(task.status));
  const canDelete =
    user?.role === 'ADMIN' || (createdByUser?.id === user?.id && task.status === 'DRAFT');
  const canSubmit =
    (user?.role === 'ADMIN' || isOwner) && ['DRAFT', 'CHANGES_REQUESTED'].includes(task.status);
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
    <div className="space-y-5">
      {/* Top Title & Action Bar */}
      <div className="flex flex-col gap-3 border-b border-zinc-200 pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <Link
            to="/tasks"
            className="mt-0.5 rounded-md border border-zinc-200 bg-white p-1.5 text-zinc-500 transition-colors hover:bg-zinc-50 hover:text-zinc-900"
            aria-label="Back to tasks"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[12px] text-zinc-500">{task.taskCode}</span>
              <StatusBadge status={task.status} />
              <PriorityBadge priority={task.priority} />
            </div>
            <h2 className="mt-1.5 text-[20px] font-semibold tracking-[-0.02em] text-zinc-900">
              {task.title}
            </h2>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {canEdit && (
            <button type="button" onClick={openEditModal} className="tf-btn-secondary">
              <Edit3 className="h-3.5 w-3.5" />
              Edit
            </button>
          )}
          {canSubmit && (
            <button
              type="button"
              disabled={submitMutation.isPending || !task.workflowId}
              title={!task.workflowId ? 'Assign a workflow via Edit first' : undefined}
              onClick={() => submitMutation.mutate()}
              className="tf-btn-primary"
            >
              {submitMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : task.status === 'CHANGES_REQUESTED' ? (
                <RotateCcw className="h-3.5 w-3.5" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              {task.status === 'CHANGES_REQUESTED' ? 'Resubmit' : 'Submit for approval'}
            </button>
          )}
          {task.status === 'APPROVED' && (user?.role === 'ADMIN' || isOwner) && (
            <button
              type="button"
              onClick={() => completeMutation.mutate()}
              disabled={completeMutation.isPending}
              className="tf-btn-primary"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Mark completed
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              className="tf-btn-danger px-2.5"
              title="Delete task"
              aria-label="Delete task"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Reviewer Action Banner */}
      {canReview && activeApproval && (
        <div className="flex flex-col gap-3 rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[13px] font-semibold text-amber-900">
              Pending your review — Stage {activeApproval.stageOrder}:{' '}
              {activeApproval.stageName}
            </p>
            <p className="text-[12px] text-amber-800/90 tabular-nums">
              SLA target {formatDateTime(activeApproval.dueAt)} · Round{' '}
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
              className="tf-btn-approve"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Approve
            </button>
            <button
              type="button"
              onClick={() => {
                setDecisionNote('');
                setDecisionModal('changes');
              }}
              className="tf-btn-secondary border-orange-200 text-orange-800 hover:bg-orange-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Request changes
            </button>
            <button
              type="button"
              onClick={() => {
                setDecisionNote('');
                setDecisionModal('reject');
              }}
              className="tf-btn-danger"
            >
              <XCircle className="h-3.5 w-3.5" />
              Reject
            </button>
          </div>
        </div>
      )}

      {/* Outcome Notices */}
      {task.status === 'REJECTED' && task.rejectionReason && (
        <div className="rounded-lg border border-red-200 bg-red-50/70 px-4 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-red-800">
            Rejection reason
          </p>
          <p className="mt-1 text-[13px] text-red-900">{task.rejectionReason}</p>
        </div>
      )}
      {task.status === 'CHANGES_REQUESTED' && task.changesRequestedNote && (
        <div className="rounded-lg border border-orange-200 bg-orange-50/70 px-4 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-orange-800">
            Changes requested
          </p>
          <p className="mt-1 text-[13px] text-orange-900">{task.changesRequestedNote}</p>
        </div>
      )}

      {/* Two-Column Linear / Pipefy Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        {/* Primary Column */}
        <div className="min-w-0 space-y-6">
          {/* Pipefy-style Stage Pipeline */}
          {snapshotStages.length > 0 && (
            <section className="tf-card p-4">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-[13px] font-semibold text-zinc-900">
                  {task.workflowSnapshot?.workflowName}
                </h3>
                <span className="text-[11px] text-zinc-500 tabular-nums">
                  Snapshot v{task.workflowSnapshot?.workflowVersion} · Round{' '}
                  {task.submissionRound} · Captured{' '}
                  {formatDate(task.workflowSnapshot?.capturedAt)}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3">
                {snapshotStages.map((stage) => {
                  const stageApproval = approvals.find(
                    (a) =>
                      a.submissionRound === task.submissionRound &&
                      a.stageOrder === stage.order
                  );
                  const isCurrent =
                    stage.order === task.currentStageOrder &&
                    ['PENDING_APPROVAL', 'IN_REVIEW'].includes(task.status);
                  const st = stageApproval?.status ?? 'WAITING';
                  return (
                    <div
                      key={stage.order}
                      className={cn(
                        'rounded-md border p-3',
                        st === 'APPROVED' && 'border-emerald-200 bg-emerald-50/40',
                        st === 'REJECTED' && 'border-red-200 bg-red-50/40',
                        st === 'CHANGES_REQUESTED' && 'border-orange-200 bg-orange-50/40',
                        isCurrent && 'border-blue-300 bg-blue-50/50',
                        !stageApproval && !isCurrent && 'border-zinc-200 bg-zinc-50/60'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-zinc-500 tabular-nums">
                          Stage {stage.order} · {stage.slaHours}h SLA
                        </span>
                        {st === 'APPROVED' ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <span
                            className={cn(
                              'text-[10px] font-semibold uppercase tracking-wide',
                              st === 'REJECTED' && 'text-red-700',
                              st === 'CHANGES_REQUESTED' && 'text-orange-700',
                              st === 'PENDING' && 'text-blue-700',
                              st === 'WAITING' && 'text-zinc-400'
                            )}
                          >
                            {st.replace('_', ' ')}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[13px] font-medium text-zinc-900">
                        {stage.name}
                      </p>
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <Avatar name={stage.approverName} size="xs" />
                        <span className="truncate text-[11px] text-zinc-600">
                          {stage.approverName}
                        </span>
                      </div>
                      {stageApproval?.comment && (
                        <p className="mt-2 rounded border border-zinc-200/80 bg-white px-2 py-1 text-[11px] text-zinc-700">
                          {stageApproval.comment}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Description */}
          <section className="space-y-2">
            <h3 className="text-[13px] font-semibold text-zinc-900">Description</h3>
            <div className="tf-card p-4">
              <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-zinc-700">
                {task.description}
              </p>
              {task.tags?.length > 0 && (
                <div className="mt-3.5 flex flex-wrap gap-1.5 border-t border-zinc-100 pt-3">
                  {task.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] text-zinc-600"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Comments Thread */}
          <section className="space-y-3">
            <div className="flex items-center gap-1.5">
              <MessageSquare className="h-4 w-4 text-zinc-400" />
              <h3 className="text-[13px] font-semibold text-zinc-900">
                Discussion ({comments.length})
              </h3>
            </div>

            <div className="tf-card overflow-hidden">
              <div className="divide-y divide-zinc-100">
                {comments.length === 0 ? (
                  <p className="px-4 py-6 text-[13px] text-zinc-400">
                    No comments yet. Add a note below for reviewers or teammates.
                  </p>
                ) : (
                  comments.map((c) => {
                    const isAuthor = c.author?.id === user?.id || user?.role === 'ADMIN';
                    const isEditing = editingCommentId === c.id;
                    return (
                      <div key={c.id} className="flex gap-3 px-4 py-3">
                        <Avatar name={c.author?.name} size="md" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2 text-[12px]">
                              <span className="font-semibold text-zinc-900">
                                {c.author?.name}
                              </span>
                              <span className="text-zinc-400">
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
                                  className="text-zinc-500 hover:text-zinc-900"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deleteCommentMutation.mutate(c.id)}
                                  className="text-red-600 hover:text-red-700"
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
                              <div className="flex gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    editCommentMutation.mutate({
                                      commentId: c.id,
                                      content: editingCommentText,
                                    })
                                  }
                                  className="tf-btn-primary py-1 text-[12px]"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingCommentId(null)}
                                  className="tf-btn-secondary py-1 text-[12px]"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed text-zinc-700">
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
                className="flex flex-col gap-2 border-t border-zinc-200 bg-zinc-50/60 p-3 sm:flex-row"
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
                  className="tf-btn-primary"
                >
                  {addCommentMutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  Comment
                </button>
              </form>
            </div>
          </section>
        </div>

        {/* Right Metadata Rail */}
        <aside className="space-y-5">
          <div className="tf-card p-4">
            <h3 className="mb-3 text-[12px] font-semibold uppercase tracking-wider text-zinc-500">
              Properties
            </h3>
            <dl className="space-y-2.5 text-[13px]">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-zinc-500">Status</dt>
                <dd><StatusBadge status={task.status} /></dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-zinc-500">Priority</dt>
                <dd><PriorityBadge priority={task.priority} /></dd>
              </div>
              <div className="border-t border-zinc-100 pt-2.5 flex items-center justify-between gap-2">
                <dt className="text-zinc-500">Created by</dt>
                <dd className="flex items-center gap-1.5 font-medium text-zinc-900">
                  <Avatar name={createdByUser?.name} size="xs" />
                  <span>{createdByUser?.name ?? '—'}</span>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-zinc-500">Assignee</dt>
                <dd className="flex items-center gap-1.5 font-medium text-zinc-900">
                  <Avatar name={assignedToUser?.name} size="xs" />
                  <span>{assignedToUser?.name ?? '—'}</span>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-zinc-500">Current reviewer</dt>
                <dd className="font-medium text-zinc-900">
                  {currentReviewer?.name ?? '—'}
                </dd>
              </div>
              <div className="border-t border-zinc-100 pt-2.5 flex items-center justify-between gap-2">
                <dt className="text-zinc-500">Deadline</dt>
                <dd
                  className={cn(
                    'flex items-center gap-1 text-[12px] font-medium tabular-nums',
                    overdue ? 'text-red-600' : 'text-zinc-800'
                  )}
                >
                  <Calendar className="h-3.5 w-3.5" />
                  {formatDate(task.deadline)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-zinc-500">Created</dt>
                <dd className="text-[12px] text-zinc-600 tabular-nums">
                  {formatDate(task.createdAt)}
                </dd>
              </div>
              {task.submittedAt && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-zinc-500">Submitted</dt>
                  <dd className="text-[12px] text-zinc-600 tabular-nums">
                    {formatDate(task.submittedAt)}
                  </dd>
                </div>
              )}
              {task.completedAt && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-zinc-500">Completed</dt>
                  <dd className="text-[12px] text-zinc-600 tabular-nums">
                    {formatDate(task.completedAt)}
                  </dd>
                </div>
              )}
            </dl>
          </div>

          {/* Approval History */}
          <div className="tf-card p-4">
            <h3 className="mb-3 text-[12px] font-semibold uppercase tracking-wider text-zinc-500">
              Approval history
            </h3>
            {approvals.length === 0 ? (
              <p className="text-[12px] text-zinc-400">Not submitted yet.</p>
            ) : (
              <div className="space-y-2.5">
                {approvals.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-md border border-zinc-200 bg-zinc-50/50 p-2.5 text-[12px] space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-zinc-900">
                        R{a.submissionRound} · {a.stageName}
                      </span>
                      <ApprovalStatusBadge status={a.status} />
                    </div>
                    <p className="text-zinc-500">{a.reviewer?.name ?? '—'}</p>
                    {a.comment && <p className="text-zinc-700">{a.comment}</p>}
                    <p className="text-[11px] text-zinc-400 tabular-nums">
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
          <div className="tf-card p-4">
            <div className="mb-3 flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-zinc-400" />
              <h3 className="text-[12px] font-semibold uppercase tracking-wider text-zinc-500">
                Activity
              </h3>
            </div>
            {auditHistory.length === 0 ? (
              <p className="text-[12px] text-zinc-400">No events logged.</p>
            ) : (
              <ol className="space-y-3 border-l border-zinc-200 pl-3">
                {auditHistory.map((log) => (
                  <li key={log.id} className="relative text-[12px]">
                    <span className="absolute -left-[16.5px] top-1.5 h-1.5 w-1.5 rounded-full bg-zinc-400 ring-2 ring-white" />
                    <p className="text-zinc-700 leading-snug">{log.summary}</p>
                    <p className="mt-0.5 text-[11px] text-zinc-400">
                      {formatRelative(log.createdAt)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </aside>
      </div>

      {/* Decision Dialog */}
      <Modal
        open={Boolean(decisionModal)}
        onClose={() => setDecisionModal(null)}
        title={
          decisionModal === 'approve'
            ? 'Approve stage'
            : decisionModal === 'reject'
              ? 'Reject request'
              : 'Request changes'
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
            if (
              (decisionModal === 'reject' || decisionModal === 'changes') &&
              decisionNote.trim().length < 5
            ) {
              toast.error('Please enter at least 5 characters explaining your decision.');
              return;
            }
            decisionMutation.mutate({ type: decisionModal, note: decisionNote });
          }}
          className="space-y-4"
        >
          <div>
            <label className="tf-label">
              {decisionModal === 'approve'
                ? 'Comment (optional)'
                : decisionModal === 'reject'
                  ? 'Rejection reason *'
                  : 'Requested changes *'}
            </label>
            <textarea
              rows={4}
              value={decisionNote}
              onChange={(e) => setDecisionNote(e.target.value)}
              placeholder={
                decisionModal === 'approve'
                  ? 'Optional notes for the next reviewer or requester...'
                  : 'Explain clearly what needs to be revised...'
              }
              className="tf-input"
              required={decisionModal !== 'approve'}
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-zinc-200 pt-3">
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
                  ? 'tf-btn-approve'
                  : decisionModal === 'reject'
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

      {/* Edit Task Dialog */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit task" size="lg">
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="tf-label">Priority</label>
              <select
                className="tf-select"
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="tf-label">Assignee</label>
              <select
                className="tf-select"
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
                className="tf-select"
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
          <div className="flex justify-end gap-2 border-t border-zinc-200 pt-3.5">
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
              {updateMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save changes
            </button>
          </div>
        </form>
      </Modal>

      {/* Proper Confirmation Dialog (replaces window.confirm) */}
      <ConfirmDialog
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={() => deleteMutation.mutate()}
        title="Delete task"
        description={`Are you sure you want to permanently delete "${task.title}" (${task.taskCode})? Associated approvals and comments will also be removed.`}
        confirmLabel="Delete task"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}
