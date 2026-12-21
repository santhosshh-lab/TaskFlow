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
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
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
  TaskPriority,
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
      toast.success('Task created successfully');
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

  // Ensure assignedTo stays populated when modal opens or user loads
  useEffect(() => {
    if (createOpen && !form.getValues('assignedTo') && user?.id) {
      form.setValue('assignedTo', user.id);
    }
  }, [createOpen, user?.id, form]);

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
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-zinc-100">Tasks</h2>
          <p className="text-sm text-zinc-400">
            Create, track, filter, and route tasks through approval workflows.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-zinc-800 bg-[#111114] p-0.5">
            <button
              type="button"
              onClick={() => {
                setView('table');
                setPage(1);
              }}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition',
                view === 'table'
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-100'
              )}
            >
              <List className="h-3.5 w-3.5" />
              Table
            </button>
            <button
              type="button"
              onClick={() => {
                setView('kanban');
                setPage(1);
              }}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition',
                view === 'kanban'
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-100'
              )}
            >
              <Kanban className="h-3.5 w-3.5" />
              Kanban
            </button>
          </div>
          <button type="button" onClick={() => setCreateOpen(true)} className="tf-btn-primary">
            <Plus className="h-4 w-4" />
            New Task
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="tf-card p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-6">
          <div className="relative xl:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              placeholder="Search title, code, description..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="tf-input pl-9"
            />
          </div>
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="tf-input"
          >
            <option value="">All Statuses</option>
            <option value="PENDING_APPROVAL,IN_REVIEW">Pending &amp; In Review</option>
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
            className="tf-input"
          >
            <option value="">All Priorities</option>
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
            className="tf-input"
          >
            <option value="">All Workflows</option>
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
            className="tf-input"
          >
            <option value="createdAt:desc">Newest first</option>
            <option value="createdAt:asc">Oldest first</option>
            <option value="deadline:asc">Deadline soonest</option>
            <option value="priority:desc">Highest priority</option>
            <option value="title:asc">Title A–Z</option>
          </select>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <label className="inline-flex cursor-pointer items-center gap-2 text-zinc-400">
            <input
              type="checkbox"
              checked={overdueOnly}
              onChange={(e) => {
                setOverdueOnly(e.target.checked);
                setPage(1);
              }}
              className="rounded border-zinc-700 text-emerald-400 focus:ring-emerald-500/30"
            />
            Show overdue tasks only
          </label>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1 font-medium text-zinc-400 hover:text-zinc-100"
          >
            <SlidersHorizontal className="h-3 w-3" />
            Reset filters
          </button>
        </div>
      </div>

      {/* Content */}
      {isLoading ? (
        <PageLoader label="Loading tasks..." />
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No tasks match your filters"
          description="Create a new task or adjust your search and filter criteria."
          action={
            <button type="button" onClick={() => setCreateOpen(true)} className="tf-btn-primary">
              <Plus className="h-4 w-4" />
              Create Task
            </button>
          }
        />
      ) : view === 'table' ? (
        <div className="tf-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="border-b border-zinc-800 bg-zinc-900/70 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                <tr>
                  <th className="px-4 py-3">Task</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Assignee</th>
                  <th className="px-4 py-3">Workflow</th>
                  <th className="px-4 py-3">Deadline</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {tasks.map((task) => {
                  const overdue = isTaskOverdue(task.deadline, task.status);
                  const assignee =
                    typeof task.assignedTo === 'object' ? task.assignedTo?.name : '—';
                  const wfName =
                    task.workflowSnapshot?.workflowName ||
                    (typeof task.workflowId === 'object' && task.workflowId?.name) ||
                    'None';
                  return (
                    <tr key={task.id} className="transition hover:bg-zinc-900/60">
                      <td className="px-4 py-3.5">
                        <Link
                          to={`/tasks/${task.id}`}
                          className="group block max-w-xs sm:max-w-sm"
                        >
                          <p className="font-medium text-zinc-100 group-hover:text-emerald-400 truncate">
                            {task.title}
                          </p>
                          <p className="text-xs font-mono text-zinc-500">{task.taskCode}</p>
                        </Link>
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={task.status} />
                      </td>
                      <td className="px-4 py-3.5">
                        <PriorityBadge priority={task.priority} />
                      </td>
                      <td className="px-4 py-3.5 text-zinc-300">{assignee}</td>
                      <td className="px-4 py-3.5">
                        <span className="text-xs text-zinc-400">{wfName}</span>
                        {task.workflowSnapshot && task.currentStageOrder > 0 && (
                          <span className="block text-[11px] text-zinc-500">
                            Stage {task.currentStageOrder}/{task.workflowSnapshot.stages.length}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1.5 text-xs font-medium',
                            overdue ? 'text-red-400' : 'text-zinc-400'
                          )}
                        >
                          {overdue ? (
                            <AlertCircle className="h-3.5 w-3.5" />
                          ) : (
                            <Calendar className="h-3.5 w-3.5 text-zinc-500" />
                          )}
                          {formatDate(task.deadline)}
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
        <div className="flex gap-4 overflow-x-auto pb-4">
          {KANBAN_COLUMNS.map((colStatus) => {
            const colTasks = tasks.filter((t) => t.status === colStatus);
            const colMeta = STATUS_META[colStatus];
            return (
              <div
                key={colStatus}
                className={cn(
                  'w-72 shrink-0 rounded-xl border border-t-4 border-zinc-800 bg-[#0e0e11] flex flex-col max-h-[70vh]',
                  colMeta.columnAccent
                )}
              >
                <div className="flex items-center justify-between px-3.5 py-3">
                  <span className="text-xs font-semibold text-zinc-100">{colMeta.label}</span>
                  <span className="rounded-full bg-[#111114] px-2 py-0.5 text-[11px] font-semibold text-zinc-400 border border-zinc-800 tabular-nums">
                    {colTasks.length}
                  </span>
                </div>
                <div className="flex-1 space-y-2.5 overflow-y-auto px-2.5 pb-3">
                  {colTasks.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-zinc-700 px-3 py-6 text-center text-xs text-zinc-500">
                      No tasks
                    </div>
                  ) : (
                    colTasks.map((task) => {
                      const overdue = isTaskOverdue(task.deadline, task.status);
                      return (
                        <Link
                          key={task.id}
                          to={`/tasks/${task.id}`}
                          className="block rounded-lg border border-zinc-800 bg-[#111114] p-3 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-500/50 hover:bg-[#141418] hover:shadow-glow"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[10px] text-zinc-500">
                              {task.taskCode}
                            </span>
                            <PriorityBadge priority={task.priority} />
                          </div>
                          <p className="mt-1.5 text-sm font-medium text-zinc-100 line-clamp-2">
                            {task.title}
                          </p>
                          <div className="mt-3 flex items-center justify-between text-[11px]">
                            <span className="truncate text-zinc-400">
                              {typeof task.assignedTo === 'object' ? task.assignedTo?.name : ''}
                            </span>
                            <span
                              className={cn(
                                'font-medium whitespace-nowrap',
                                overdue ? 'text-red-400' : 'text-zinc-500'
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

      {/* Create Task Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create New Task"
        description="Save as a draft or attach a workflow to submit directly for approval."
        size="lg"
      >
        <form onSubmit={form.handleSubmit((v) => createMutation.mutate(v))} className="space-y-4">
          <div>
            <label className="tf-label" htmlFor="task-title">
              Title *
            </label>
            <input
              id="task-title"
              placeholder="e.g., Annual Security Vendor Renewal"
              className="tf-input"
              {...form.register('title')}
            />
            {form.formState.errors.title && (
              <p className="mt-1 text-xs text-red-400">{form.formState.errors.title.message}</p>
            )}
          </div>

          <div>
            <label className="tf-label" htmlFor="task-desc">
              Description *
            </label>
            <textarea
              id="task-desc"
              rows={4}
              placeholder="Provide business context, deliverables, and approval notes..."
              className="tf-input"
              {...form.register('description')}
            />
            {form.formState.errors.description && (
              <p className="mt-1 text-xs text-red-400">
                {form.formState.errors.description.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="tf-label" htmlFor="task-priority">
                Priority
              </label>
              <select id="task-priority" className="tf-input" {...form.register('priority')}>
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="CRITICAL">Critical</option>
              </select>
            </div>
            <div>
              <label className="tf-label" htmlFor="task-deadline">
                Deadline *
              </label>
              <input
                id="task-deadline"
                type="date"
                className="tf-input"
                {...form.register('deadline')}
              />
              {form.formState.errors.deadline && (
                <p className="mt-1 text-xs text-red-400">
                  {form.formState.errors.deadline.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="tf-label" htmlFor="task-assignee">
                Assign To
              </label>
              <select id="task-assignee" className="tf-input" {...form.register('assignedTo')}>
                {usersList.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.role})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="tf-label" htmlFor="task-workflow">
                Approval Workflow
              </label>
              <select id="task-workflow" className="tf-input" {...form.register('workflowId')}>
                <option value="">No workflow (Draft only)</option>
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
              placeholder="e.g., finance, q1, compliance"
              className="tf-input"
              {...form.register('tags')}
            />
          </div>

          {selectedWf && (
            <label className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-xs font-medium text-emerald-200">
              <input
                type="checkbox"
                className="rounded border-emerald-500/40 text-emerald-400 focus:ring-emerald-500/30"
                {...form.register('submitImmediately')}
              />
              Submit immediately to stage 1 reviewer after creating
            </label>
          )}

          <div className="flex justify-end gap-2 border-t border-zinc-800/70 pt-4">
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
              {createMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Create Task
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
