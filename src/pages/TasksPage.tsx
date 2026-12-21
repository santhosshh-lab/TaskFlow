import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertCircle,
  Calendar,
  CheckSquare,
  Kanban,
  List,
  Loader2,
  Plus,
  RotateCcw,
  Search,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { PageHeader } from '@/components/ui/PageHeader';
import { Avatar } from '@/components/ui/Avatar';
import { Modal } from '@/components/ui/Modal';
import { PriorityBadge, StatusBadge } from '@/components/ui/Badge';
import { EmptyState, PageLoader } from '@/components/ui/EmptyState';
import { Pagination } from '@/components/ui/Pagination';
import {
  cn,
  extractErrorMessage,
  formatDate,
  isTaskOverdue,
  STATUS_META,
} from '@/utils/format';
import type {
  PaginationMeta,
  Task,
  TaskStatus,
  UserSummary,
  Workflow,
} from '@/types';

const createTaskSchema = z.object({
  title: z.string().min(3, 'Title must be at least 3 characters').max(160),
  description: z.string().min(5, 'Description must be at least 5 characters').max(5000),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  deadline: z.string().min(1, 'Deadline is required'),
  assignedTo: z.string().optional(),
  workflowId: z.string().optional(),
  tags: z.string().optional(),
  submitImmediately: z.boolean().optional(),
});

type CreateTaskForm = z.infer<typeof createTaskSchema>;

const KANBAN_COLUMNS: TaskStatus[] = [
  'DRAFT',
  'PENDING_APPROVAL',
  'IN_REVIEW',
  'CHANGES_REQUESTED',
  'APPROVED',
  'REJECTED',
  'COMPLETED',
];

export function TasksPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();

  const [view, setView] = useState<'table' | 'kanban'>('table');
  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const [status, setStatus] = useState(searchParams.get('status') ?? '');
  const [priority, setPriority] = useState(searchParams.get('priority') ?? '');
  const [workflowId, setWorkflowId] = useState(searchParams.get('workflowId') ?? '');
  const [overdueOnly, setOverdueOnly] = useState(searchParams.get('overdueOnly') === 'true');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);

  const limit = view === 'kanban' ? 100 : 12;

  const queryParams = useMemo(() => {
    const p: Record<string, string | number> = { page, limit, sortBy, sortOrder };
    if (search.trim()) p.search = search.trim();
    if (status) p.status = status;
    if (priority) p.priority = priority;
    if (workflowId) p.workflowId = workflowId;
    if (overdueOnly) p.overdueOnly = 'true';
    return p;
  }, [page, limit, sortBy, sortOrder, search, status, priority, workflowId, overdueOnly]);

  const { data, isLoading } = useQuery({
    queryKey: ['tasks', queryParams],
    queryFn: async () => {
      const res = await api.get('/tasks', { params: queryParams });
      return {
        tasks: res.data.data as Task[],
        meta: res.data.meta as PaginationMeta,
      };
    },
  });

  const { data: usersList = [] } = useQuery({
    queryKey: ['users-picker'],
    queryFn: async () => {
      const res = await api.get('/users', { params: { limit: 100, isActive: 'true' } });
      return res.data.data as UserSummary[];
    },
    staleTime: 60000,
  });

  const { data: workflowsList = [] } = useQuery({
    queryKey: ['workflows-active'],
    queryFn: async () => {
      const res = await api.get('/workflows', { params: { activeOnly: 'true' } });
      return res.data.data as Workflow[];
    },
    staleTime: 60000,
  });

  const defaultDeadline = useMemo(() => {
    const d = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 10);
  }, []);

  const form = useForm<CreateTaskForm>({
    resolver: zodResolver(createTaskSchema),
    defaultValues: {
      title: '',
      description: '',
      priority: 'MEDIUM',
      deadline: defaultDeadline,
      assignedTo: user?.id ?? '',
      workflowId: '',
      tags: '',
      submitImmediately: false,
    },
  });

  useEffect(() => {
    if (createOpen && !form.getValues('assignedTo') && user?.id) {
      form.setValue('assignedTo', user.id);
    }
  }, [createOpen, user?.id, form]);

  const createMutation = useMutation({
    mutationFn: async (values: CreateTaskForm) => {
      const payload = {
        title: values.title,
        description: values.description,
        priority: values.priority,
        deadline: new Date(values.deadline).toISOString(),
        assignedTo: values.assignedTo || user?.id,
        workflowId: values.workflowId || null,
        tags: values.tags
          ? values.tags
              .split(',')
              .map((t) => t.trim())
              .filter(Boolean)
          : [],
        submitImmediately: Boolean(values.submitImmediately && values.workflowId),
      };
      const res = await api.post('/tasks', payload);
      return res.data.data as Task;
    },
    onSuccess: () => {
      toast.success('Task created');
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      setCreateOpen(false);
      form.reset({
        title: '',
        description: '',
        priority: 'MEDIUM',
        deadline: defaultDeadline,
        assignedTo: user?.id ?? '',
        workflowId: '',
        tags: '',
        submitImmediately: false,
      });
    },
    onError: (err) => toast.error(extractErrorMessage(err, 'Could not create task')),
  });

  const selectedWf = form.watch('workflowId');
  const tasks = data?.tasks ?? [];
  const meta = data?.meta;
  const hasActiveFilters = Boolean(search || status || priority || workflowId || overdueOnly);

  const resetFilters = () => {
    setSearch('');
    setStatus('');
    setPriority('');
    setWorkflowId('');
    setOverdueOnly(false);
    setSortBy('createdAt');
    setSortOrder('desc');
    setPage(1);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Tasks"
        description="Track operational work, filter by status or SLA, and route tasks for approval."
        meta={
          meta ? (
            <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 tabular-nums">
              {meta.total}
            </span>
          ) : null
        }
        actions={
          <>
            <div className="inline-flex rounded-md border border-zinc-200 bg-zinc-50 p-0.5">
              <button
                type="button"
                onClick={() => {
                  setView('table');
                  setPage(1);
                }}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[12px] font-medium transition-colors',
                  view === 'table'
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-800'
                )}
              >
                <List className="h-3.5 w-3.5" />
                List
              </button>
              <button
                type="button"
                onClick={() => {
                  setView('kanban');
                  setPage(1);
                }}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[12px] font-medium transition-colors',
                  view === 'kanban'
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-800'
                )}
              >
                <Kanban className="h-3.5 w-3.5" />
                Board
              </button>
            </div>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="tf-btn-primary"
            >
              <Plus className="h-3.5 w-3.5" />
              New task
            </button>
          </>
        }
      />

      {/* Compact filter bar */}
      <div className="flex flex-col gap-2 rounded-lg border border-zinc-200 bg-zinc-50/60 p-2.5 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            placeholder="Search by title, code, or description..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="tf-input pl-8"
          />
        </div>
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="tf-select sm:w-[168px]"
        >
          <option value="">All statuses</option>
          <option value="PENDING_APPROVAL,IN_REVIEW">Pending &amp; In review</option>
          <option value="APPROVED,COMPLETED">Approved &amp; Completed</option>
          {KANBAN_COLUMNS.map((st) => (
            <option key={st} value={st}>
              {STATUS_META[st].label}
            </option>
          ))}
        </select>
        <select
          value={priority}
          onChange={(e) => {
            setPriority(e.target.value);
            setPage(1);
          }}
          className="tf-select sm:w-[132px]"
        >
          <option value="">All priorities</option>
          <option value="CRITICAL">Critical</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </select>
        <select
          value={workflowId}
          onChange={(e) => {
            setWorkflowId(e.target.value);
            setPage(1);
          }}
          className="tf-select sm:w-[168px]"
        >
          <option value="">All workflows</option>
          {workflowsList.map((wf) => (
            <option key={wf.id} value={wf.id}>
              {wf.name}
            </option>
          ))}
        </select>
        <select
          value={`${sortBy}:${sortOrder}`}
          onChange={(e) => {
            const [sb, so] = e.target.value.split(':');
            setSortBy(sb);
            setSortOrder(so as 'asc' | 'desc');
          }}
          className="tf-select sm:w-[146px]"
        >
          <option value="createdAt:desc">Newest first</option>
          <option value="createdAt:asc">Oldest first</option>
          <option value="deadline:asc">Due soonest</option>
          <option value="priority:desc">Highest priority</option>
          <option value="title:asc">Title A–Z</option>
        </select>

        <div className="flex items-center gap-2 sm:ml-auto">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-[12px] font-medium text-zinc-600 hover:bg-zinc-50 whitespace-nowrap">
            <input
              type="checkbox"
              checked={overdueOnly}
              onChange={(e) => {
                setOverdueOnly(e.target.checked);
                setPage(1);
              }}
              className="rounded border-zinc-300 text-blue-600 focus:ring-blue-600/20"
            />
            Overdue only
          </label>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="tf-btn-ghost text-[12px]"
              title="Reset filters"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Main Content */}
      {isLoading ? (
        <PageLoader label="Loading tasks..." />
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No tasks found"
          description={
            hasActiveFilters
              ? 'Adjust or clear your filters to see matching tasks.'
              : 'Create your first task to start routing requests for approval.'
          }
          action={
            hasActiveFilters ? (
              <button type="button" onClick={resetFilters} className="tf-btn-secondary">
                Clear filters
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="tf-btn-primary"
              >
                <Plus className="h-3.5 w-3.5" />
                New task
              </button>
            )
          }
        />
      ) : view === 'table' ? (
        <div className="tf-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse">
              <thead>
                <tr>
                  <th className="tf-table-th w-[116px]">ID</th>
                  <th className="tf-table-th">Task</th>
                  <th className="tf-table-th w-[156px]">Status</th>
                  <th className="tf-table-th w-[108px]">Priority</th>
                  <th className="tf-table-th w-[160px]">Assignee</th>
                  <th className="tf-table-th w-[180px]">Workflow</th>
                  <th className="tf-table-th w-[124px]">Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {tasks.map((task) => {
                  const overdue = isTaskOverdue(task.deadline, task.status);
                  const assignee =
                    typeof task.assignedTo === 'object' ? task.assignedTo?.name : '—';
                  const wfName =
                    task.workflowSnapshot?.workflowName ||
                    (typeof task.workflowId === 'object' && task.workflowId?.name) ||
                    '—';
                  return (
                    <tr
                      key={task.id}
                      className="group transition-colors duration-75 hover:bg-zinc-50/90"
                    >
                      <td className="tf-table-td font-mono text-[12px] text-zinc-500">
                        <Link to={`/tasks/${task.id}`} className="hover:text-blue-600">
                          {task.taskCode}
                        </Link>
                      </td>
                      <td className="tf-table-td">
                        <Link
                          to={`/tasks/${task.id}`}
                          className="block max-w-md truncate font-medium text-zinc-900 group-hover:text-blue-600"
                        >
                          {task.title}
                        </Link>
                      </td>
                      <td className="tf-table-td">
                        <StatusBadge status={task.status} />
                      </td>
                      <td className="tf-table-td">
                        <PriorityBadge priority={task.priority} />
                      </td>
                      <td className="tf-table-td">
                        <div className="flex items-center gap-2 min-w-0">
                          <Avatar name={assignee} size="xs" />
                          <span className="truncate text-zinc-700">{assignee}</span>
                        </div>
                      </td>
                      <td className="tf-table-td">
                        <span className="block truncate max-w-[165px] text-[12px] text-zinc-700">
                          {wfName}
                        </span>
                        {task.workflowSnapshot && task.currentStageOrder > 0 && (
                          <span className="block text-[11px] text-zinc-400 tabular-nums">
                            Stage {task.currentStageOrder}/{task.workflowSnapshot.stages.length}
                          </span>
                        )}
                      </td>
                      <td className="tf-table-td">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 text-[12px] tabular-nums whitespace-nowrap',
                            overdue ? 'font-medium text-red-600' : 'text-zinc-500'
                          )}
                        >
                          {overdue ? (
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <Calendar className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                          )}
                          {formatDate(task.deadline, 'MMM d, yyyy')}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {meta && (
            <Pagination
              page={meta.page}
              totalPages={meta.totalPages}
              total={meta.total}
              limit={meta.limit}
              onPageChange={setPage}
            />
          )}
        </div>
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-3">
          {KANBAN_COLUMNS.map((colStatus) => {
            const colTasks = tasks.filter((t) => t.status === colStatus);
            const colMeta = STATUS_META[colStatus];
            return (
              <div
                key={colStatus}
                className="flex w-[268px] shrink-0 flex-col rounded-lg border border-zinc-200 bg-[#f7f7f8] max-h-[72vh]"
              >
                <div className="flex items-center justify-between border-b border-zinc-200/80 px-3 py-2.5">
                  <span className="flex items-center gap-2 text-[12px] font-semibold text-zinc-800">
                    <span className={cn('h-2 w-2 rounded-full', colMeta.dot)} />
                    {colMeta.label}
                  </span>
                  <span className="rounded bg-zinc-200/70 px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 tabular-nums">
                    {colTasks.length}
                  </span>
                </div>
                <div className="flex-1 space-y-2 overflow-y-auto p-2">
                  {colTasks.length === 0 ? (
                    <div className="rounded-md border border-dashed border-zinc-300/80 px-3 py-6 text-center text-[12px] text-zinc-400">
                      Empty
                    </div>
                  ) : (
                    colTasks.map((task) => {
                      const overdue = isTaskOverdue(task.deadline, task.status);
                      const assignee =
                        typeof task.assignedTo === 'object' ? task.assignedTo?.name : '';
                      return (
                        <Link
                          key={task.id}
                          to={`/tasks/${task.id}`}
                          className="block rounded-md border border-zinc-200 bg-white p-3 shadow-xs transition-colors hover:border-zinc-300"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] text-zinc-400">
                              {task.taskCode}
                            </span>
                            <PriorityBadge priority={task.priority} />
                          </div>
                          <p className="mt-1.5 text-[13px] font-medium leading-snug text-zinc-900 line-clamp-2">
                            {task.title}
                          </p>
                          <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <Avatar name={assignee} size="xs" />
                              <span className="truncate text-[11px] text-zinc-500">
                                {assignee}
                              </span>
                            </div>
                            <span
                              className={cn(
                                'text-[11px] tabular-nums whitespace-nowrap',
                                overdue ? 'font-medium text-red-600' : 'text-zinc-400'
                              )}
                            >
                              {formatDate(task.deadline, 'MMM d')}
                            </span>
                          </div>
                        </Link>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Task Dialog */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New task"
        description="Save as a draft or attach a workflow to submit directly for approval."
        size="lg"
      >
        <form onSubmit={form.handleSubmit((v) => createMutation.mutate(v))} className="space-y-4">
          <div>
            <label className="tf-label" htmlFor="task-title">
              Title <span className="text-red-500">*</span>
            </label>
            <input
              id="task-title"
              placeholder="e.g., Annual security vendor renewal"
              className="tf-input"
              {...form.register('title')}
            />
            {form.formState.errors.title && (
              <p className="mt-1 text-[12px] text-red-600">
                {form.formState.errors.title.message}
              </p>
            )}
          </div>

          <div>
            <label className="tf-label" htmlFor="task-desc">
              Description <span className="text-red-500">*</span>
            </label>
            <textarea
              id="task-desc"
              rows={4}
              placeholder="Provide context, scope, and notes for reviewers..."
              className="tf-input"
              {...form.register('description')}
            />
            {form.formState.errors.description && (
              <p className="mt-1 text-[12px] text-red-600">
                {form.formState.errors.description.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="tf-label" htmlFor="task-priority">
                Priority
              </label>
              <select id="task-priority" className="tf-select" {...form.register('priority')}>
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="CRITICAL">Critical</option>
              </select>
            </div>
            <div>
              <label className="tf-label" htmlFor="task-deadline">
                Deadline <span className="text-red-500">*</span>
              </label>
              <input
                id="task-deadline"
                type="date"
                className="tf-input"
                {...form.register('deadline')}
              />
              {form.formState.errors.deadline && (
                <p className="mt-1 text-[12px] text-red-600">
                  {form.formState.errors.deadline.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="tf-label" htmlFor="task-assignee">
                Assignee
              </label>
              <select id="task-assignee" className="tf-select" {...form.register('assignedTo')}>
                {usersList.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.role})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="tf-label" htmlFor="task-workflow">
                Approval workflow
              </label>
              <select id="task-workflow" className="tf-select" {...form.register('workflowId')}>
                <option value="">No workflow (draft only)</option>
                {workflowsList.map((wf) => (
                  <option key={wf.id} value={wf.id}>
                    {wf.name} ({wf.stages.length} stage{wf.stages.length === 1 ? '' : 's'})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="tf-label" htmlFor="task-tags">
              Tags (comma separated)
            </label>
            <input
              id="task-tags"
              placeholder="finance, q1, compliance"
              className="tf-input"
              {...form.register('tags')}
            />
          </div>

          {selectedWf && (
            <label className="flex cursor-pointer items-center gap-2 rounded-md border border-blue-200 bg-blue-50/70 px-3 py-2 text-[12px] font-medium text-blue-900">
              <input
                type="checkbox"
                className="rounded border-blue-300 text-blue-600 focus:ring-blue-600/20"
                {...form.register('submitImmediately')}
              />
              Submit immediately to stage 1 reviewer upon creation
            </label>
          )}

          <div className="flex justify-end gap-2 border-t border-zinc-200 pt-3.5">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="tf-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="tf-btn-primary"
            >
              {createMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Create task
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
