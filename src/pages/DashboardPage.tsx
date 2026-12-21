import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ArrowUpRight, Bell } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { PageHeader } from '@/components/ui/PageHeader';
import {
  ApprovalStatusBadge,
  PriorityBadge,
  StatusBadge,
} from '@/components/ui/Badge';
import { StatCardSkeleton } from '@/components/ui/EmptyState';
import {
  cn,
  formatDate,
  formatRelative,
  PRIORITY_META,
  STATUS_META,
} from '@/utils/format';
import type { ApprovalStatus, TaskPriority, TaskStatus } from '@/types';

interface MetricItem {
  label: string;
  value: number;
  sublabel: string;
  to: string;
  emphasis?: 'default' | 'warning' | 'danger' | 'success';
}

function MetricStrip({ items }: { items: MetricItem[] }) {
  const valueTone = {
    default: 'text-zinc-900',
    warning: 'text-amber-700',
    danger: 'text-red-700',
    success: 'text-emerald-700',
  };

  return (
    <div
      className={cn(
        'grid overflow-hidden rounded-lg border border-zinc-200 bg-white divide-y divide-zinc-200 sm:divide-y-0',
        items.length === 6
          ? 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 sm:divide-x'
          : 'grid-cols-2 sm:grid-cols-4 sm:divide-x'
      )}
    >
      {items.map((item) => (
        <Link
          key={item.label}
          to={item.to}
          className="group flex flex-col justify-between p-4 transition-colors duration-100 hover:bg-zinc-50/90 focus:bg-zinc-50 focus:outline-none"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[12px] font-medium text-zinc-500 group-hover:text-zinc-800">
              {item.label}
            </span>
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-zinc-300 transition-colors group-hover:text-zinc-700" />
          </div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <span
              className={cn(
                'text-[22px] font-semibold tracking-tight tabular-nums leading-none',
                valueTone[item.emphasis ?? 'default']
              )}
            >
              {item.value}
            </span>
          </div>
          <span className="mt-1.5 truncate text-[11px] text-zinc-400">
            {item.sublabel}
          </span>
        </Link>
      ))}
    </div>
  );
}

const TOOLTIP_STYLE = {
  backgroundColor: '#ffffff',
  border: '1px solid #e4e4e7',
  borderRadius: '6px',
  boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
  fontSize: '12px',
  color: '#18181b',
};

const BAR_COLORS: Record<string, string> = {
  DRAFT: '#a1a1aa',
  PENDING_APPROVAL: '#d97706',
  PENDING: '#d97706',
  IN_REVIEW: '#2563eb',
  CHANGES_REQUESTED: '#ea580c',
  APPROVED: '#059669',
  REJECTED: '#dc2626',
  COMPLETED: '#3f3f46',
};

export function DashboardPage() {
  const { user } = useAuth();

  const { data, isLoading } = useQuery({
    queryKey: ['dashboard-stats', user?.role],
    queryFn: async () => {
      const res = await api.get('/dashboard/stats');
      return res.data.data;
    },
    staleTime: 20000,
  });

  if (isLoading) {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <StatCardSkeleton key={i} />
          ))}
        </div>
      </div>
    );
  }

  const role = data?.role ?? user?.role;
  const metrics = data?.metrics ?? {};

  const statusChart = (data?.statusDistribution ?? []).map(
    (s: { status: string; count: number }) => ({
      name:
        STATUS_META[s.status as TaskStatus]?.label ??
        s.status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      count: s.count,
      fill: BAR_COLORS[s.status] ?? '#2563eb',
    })
  );

  const priorityRows = (['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as TaskPriority[]).map((p) => {
    const found = (data?.priorityDistribution ?? []).find(
      (x: { priority: string; count: number }) => x.priority === p
    );
    return {
      priority: p,
      label: PRIORITY_META[p].label,
      count: found?.count ?? 0,
      color: PRIORITY_META[p].bar,
    };
  });
  const totalPriority = priorityRows.reduce((sum, r) => sum + r.count, 0);

  const metricItems: MetricItem[] =
    role === 'ADMIN'
      ? [
          {
            label: 'Total users',
            value: metrics.totalUsers ?? 0,
            sublabel: `${metrics.activeUsers ?? 0} active`,
            to: '/users',
          },
          {
            label: 'Total tasks',
            value: metrics.totalTasks ?? 0,
            sublabel: 'All workflows',
            to: '/tasks',
          },
          {
            label: 'Pending approvals',
            value: metrics.pendingApprovals ?? 0,
            sublabel: 'Awaiting review',
            to: '/approvals?status=PENDING&scope=all',
            emphasis: (metrics.pendingApprovals ?? 0) > 0 ? 'warning' : 'default',
          },
          {
            label: 'Approved / Done',
            value: metrics.completedTasks ?? 0,
            sublabel: 'Completed stages',
            to: '/tasks?status=APPROVED,COMPLETED',
            emphasis: 'success',
          },
          {
            label: 'Rejected',
            value: metrics.rejectedTasks ?? 0,
            sublabel: 'Closed with reason',
            to: '/tasks?status=REJECTED',
          },
          {
            label: 'Overdue',
            value: metrics.overdueTasks ?? 0,
            sublabel: 'Past deadline',
            to: '/tasks?overdueOnly=true',
            emphasis: (metrics.overdueTasks ?? 0) > 0 ? 'danger' : 'default',
          },
        ]
      : role === 'REVIEWER'
        ? [
            {
              label: 'Pending review',
              value: metrics.pendingApprovals ?? 0,
              sublabel: 'In your inbox',
              to: '/approvals?status=PENDING',
              emphasis: (metrics.pendingApprovals ?? 0) > 0 ? 'warning' : 'default',
            },
            {
              label: 'Approved',
              value: metrics.approvedRequests ?? 0,
              sublabel: 'Signed off',
              to: '/approvals?status=APPROVED',
              emphasis: 'success',
            },
            {
              label: 'Changes requested',
              value: metrics.changesRequested ?? 0,
              sublabel: 'Returned',
              to: '/approvals?status=CHANGES_REQUESTED',
            },
            {
              label: 'Rejected',
              value: metrics.rejectedRequests ?? 0,
              sublabel: 'Declined',
              to: '/approvals?status=REJECTED',
              emphasis: (metrics.rejectedRequests ?? 0) > 0 ? 'danger' : 'default',
            },
          ]
        : [
            {
              label: 'My tasks',
              value: metrics.myTasks ?? 0,
              sublabel: 'Created or assigned',
              to: '/tasks',
            },
            {
              label: 'Pending approval',
              value: metrics.pendingTasks ?? 0,
              sublabel: 'Currently in review',
              to: '/tasks?status=PENDING_APPROVAL,IN_REVIEW',
              emphasis: (metrics.pendingTasks ?? 0) > 0 ? 'warning' : 'default',
            },
            {
              label: 'Completed',
              value: metrics.completedTasks ?? 0,
              sublabel: 'Approved or closed',
              to: '/tasks?status=APPROVED,COMPLETED',
              emphasis: 'success',
            },
            {
              label: 'Overdue',
              value: metrics.overdueTasks ?? 0,
              sublabel: `${metrics.changesRequested ?? 0} need revision`,
              to: '/tasks?overdueOnly=true',
              emphasis: (metrics.overdueTasks ?? 0) > 0 ? 'danger' : 'default',
            },
          ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Overview`}
        description={
          role === 'ADMIN'
            ? 'Organization summary across users, tasks, and active approval pipelines.'
            : role === 'REVIEWER'
              ? 'Your review queue, upcoming SLAs, and recent approval decisions.'
              : 'Your submitted requests, workflow progress, and notifications.'
        }
        actions={
          <>
            {role === 'REVIEWER' && (
              <Link to="/approvals" className="tf-btn-primary">
                Review queue
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
            <Link
              to="/tasks"
              className={role === 'REVIEWER' ? 'tf-btn-secondary' : 'tf-btn-primary'}
            >
              View tasks
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </>
        }
      />

      {/* Clickable Metric Strip */}
      <MetricStrip items={metricItems} />

      {/* Analytics Row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="tf-card p-5 lg:col-span-8">
          <div className="mb-4 flex items-baseline justify-between">
            <div>
              <h3 className="text-[13px] font-semibold text-zinc-900">
                {role === 'REVIEWER' ? 'Approval decisions' : 'Tasks by status'}
              </h3>
              <p className="text-[12px] text-zinc-500">Live counts from MongoDB</p>
            </div>
          </div>
          {statusChart.length === 0 ? (
            <div className="flex h-56 items-center justify-center text-[13px] text-zinc-400">
              No records available yet.
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={statusChart}
                  margin={{ top: 6, right: 8, left: -24, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="2 3" stroke="#ececee" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: '#71717a' }}
                    axisLine={{ stroke: '#e4e4e7' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#71717a' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    cursor={{ fill: 'rgba(24,24,27,0.03)' }}
                  />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={38}>
                    {statusChart.map((entry: { fill: string }, idx: number) => (
                      <Cell key={idx} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Clean horizontal breakdown — far more readable than a generic donut */}
        <div className="tf-card p-5 lg:col-span-4">
          <div className="mb-4">
            <h3 className="text-[13px] font-semibold text-zinc-900">Priority breakdown</h3>
            <p className="text-[12px] text-zinc-500">
              {totalPriority} active item{totalPriority === 1 ? '' : 's'}
            </p>
          </div>
          <div className="space-y-4">
            {priorityRows.map((row) => {
              const pct = totalPriority > 0 ? Math.round((row.count / totalPriority) * 100) : 0;
              return (
                <div key={row.priority} className="space-y-1.5">
                  <div className="flex items-center justify-between text-[12px]">
                    <PriorityBadge priority={row.priority} />
                    <span className="font-medium text-zinc-700 tabular-nums">
                      {row.count}{' '}
                      <span className="font-normal text-zinc-400">({pct}%)</span>
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${pct}%`, backgroundColor: row.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Operational Lists Row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {role === 'ADMIN' && (
          <>
            <section className="tf-card overflow-hidden">
              <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
                <h3 className="text-[13px] font-semibold text-zinc-900">Recent activity</h3>
                <Link
                  to="/audit-logs"
                  className="text-[12px] font-medium text-blue-600 hover:text-blue-700"
                >
                  View audit log
                </Link>
              </div>
              <div className="divide-y divide-zinc-100">
                {(data?.recentActivity ?? []).length === 0 ? (
                  <p className="px-4 py-8 text-center text-[13px] text-zinc-400">
                    No recent activity recorded.
                  </p>
                ) : (
                  (data.recentActivity as Array<{
                    id: string;
                    summary: string;
                    action: string;
                    createdAt: string;
                  }>).slice(0, 6).map((a) => (
                    <div key={a.id} className="px-4 py-2.5">
                      <p className="text-[13px] text-zinc-800">{a.summary}</p>
                      <p className="mt-0.5 flex items-center gap-2 text-[11px] text-zinc-400">
                        <span className="font-mono text-zinc-500">{a.action}</span>
                        <span>·</span>
                        <span>{formatRelative(a.createdAt)}</span>
                      </p>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="tf-card overflow-hidden">
              <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
                <h3 className="text-[13px] font-semibold text-zinc-900">Upcoming deadlines</h3>
                <Link
                  to="/tasks"
                  className="text-[12px] font-medium text-blue-600 hover:text-blue-700"
                >
                  All tasks
                </Link>
              </div>
              <div className="divide-y divide-zinc-100">
                {(data?.upcomingDeadlines ?? []).length === 0 ? (
                  <p className="px-4 py-8 text-center text-[13px] text-zinc-400">
                    No tasks due in the next 7 days.
                  </p>
                ) : (
                  (data.upcomingDeadlines as Array<{
                    id: string;
                    taskCode: string;
                    title: string;
                    priority: TaskPriority;
                    deadline: string;
                  }>).map((t) => (
                    <Link
                      key={t.id}
                      to={`/tasks/${t.id}`}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-zinc-50"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-zinc-900">
                          {t.title}
                        </p>
                        <p className="text-[11px] text-zinc-500">
                          <span className="font-mono">{t.taskCode}</span> · Due{' '}
                          {formatDate(t.deadline)}
                        </p>
                      </div>
                      <PriorityBadge priority={t.priority} />
                    </Link>
                  ))
                )}
              </div>
            </section>
          </>
        )}

        {role === 'REVIEWER' && (
          <>
            <section className="tf-card overflow-hidden">
              <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
                <h3 className="text-[13px] font-semibold text-zinc-900">
                  Upcoming review SLAs
                </h3>
                <Link
                  to="/approvals"
                  className="text-[12px] font-medium text-blue-600 hover:text-blue-700"
                >
                  Open inbox
                </Link>
              </div>
              <div className="divide-y divide-zinc-100">
                {(data?.upcomingDeadlines ?? []).length === 0 ? (
                  <p className="px-4 py-8 text-center text-[13px] text-zinc-400">
                    No pending reviews.
                  </p>
                ) : (
                  (data.upcomingDeadlines as Array<{
                    id: string;
                    stageName: string;
                    dueAt: string;
                    task: {
                      _id: string;
                      taskCode: string;
                      title: string;
                      priority: TaskPriority;
                    };
                  }>).map((a) => (
                    <Link
                      key={a.id}
                      to={`/tasks/${a.task._id}`}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-zinc-50"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-zinc-900">
                          {a.task.title}
                        </p>
                        <p className="text-[11px] text-zinc-500">
                          {a.stageName} · SLA {formatDate(a.dueAt)}
                        </p>
                      </div>
                      <PriorityBadge priority={a.task.priority} />
                    </Link>
                  ))
                )}
              </div>
            </section>

            <section className="tf-card overflow-hidden">
              <div className="border-b border-zinc-200 px-4 py-3">
                <h3 className="text-[13px] font-semibold text-zinc-900">Recent decisions</h3>
              </div>
              <div className="divide-y divide-zinc-100">
                {(data?.recentActivity ?? []).length === 0 ? (
                  <p className="px-4 py-8 text-center text-[13px] text-zinc-400">
                    No past decisions yet.
                  </p>
                ) : (
                  (data.recentActivity as Array<{
                    id: string;
                    status: ApprovalStatus;
                    stageName: string;
                    decidedAt: string;
                    task: { _id: string; taskCode: string; title: string };
                  }>).map((a) => (
                    <Link
                      key={a.id}
                      to={`/tasks/${a.task._id}`}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-zinc-50"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-zinc-900">
                          {a.task.title}
                        </p>
                        <p className="text-[11px] text-zinc-500">
                          {a.stageName} · {formatRelative(a.decidedAt)}
                        </p>
                      </div>
                      <ApprovalStatusBadge status={a.status} />
                    </Link>
                  ))
                )}
              </div>
            </section>
          </>
        )}

        {role === 'EMPLOYEE' && (
          <>
            <section className="tf-card overflow-hidden">
              <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
                <h3 className="text-[13px] font-semibold text-zinc-900">
                  Active approval progress
                </h3>
                <Link
                  to="/tasks"
                  className="text-[12px] font-medium text-blue-600 hover:text-blue-700"
                >
                  Manage tasks
                </Link>
              </div>
              <div className="divide-y divide-zinc-100">
                {(data?.approvalProgress ?? []).length === 0 ? (
                  <p className="px-4 py-8 text-center text-[13px] text-zinc-400">
                    No tasks currently in review.
                  </p>
                ) : (
                  (data.approvalProgress as Array<{
                    id: string;
                    taskCode: string;
                    title: string;
                    status: TaskStatus;
                    currentStageOrder: number;
                    totalStages: number;
                    workflowName: string;
                  }>).map((t) => {
                    const pct =
                      t.totalStages > 0
                        ? Math.round((t.currentStageOrder / t.totalStages) * 100)
                        : 0;
                    return (
                      <Link
                        key={t.id}
                        to={`/tasks/${t.id}`}
                        className="block px-4 py-3 transition-colors hover:bg-zinc-50"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-medium text-zinc-900">
                              {t.title}
                            </p>
                            <p className="text-[11px] text-zinc-500">
                              <span className="font-mono">{t.taskCode}</span> ·{' '}
                              {t.workflowName}
                            </p>
                          </div>
                          <StatusBadge status={t.status} />
                        </div>
                        <div className="mt-2 flex items-center gap-2.5">
                          <div className="h-1 flex-1 overflow-hidden rounded-full bg-zinc-200">
                            <div
                              className="h-full rounded-full bg-blue-600"
                              style={{ width: `${Math.min(pct, 100)}%` }}
                            />
                          </div>
                          <span className="text-[11px] font-medium text-zinc-500 tabular-nums">
                            Stage {t.currentStageOrder}/{t.totalStages}
                          </span>
                        </div>
                      </Link>
                    );
                  })
                )}
              </div>
            </section>

            <section className="tf-card overflow-hidden">
              <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
                <h3 className="text-[13px] font-semibold text-zinc-900">
                  Recent notifications
                </h3>
                <Link
                  to="/notifications"
                  className="text-[12px] font-medium text-blue-600 hover:text-blue-700"
                >
                  View all
                </Link>
              </div>
              <div className="divide-y divide-zinc-100">
                {(data?.recentNotifications ?? []).length === 0 ? (
                  <p className="px-4 py-8 text-center text-[13px] text-zinc-400">
                    No notifications yet.
                  </p>
                ) : (
                  (data.recentNotifications as Array<{
                    id: string;
                    title: string;
                    message: string;
                    createdAt: string;
                    isRead: boolean;
                    link?: string;
                  }>).map((n) => (
                    <Link
                      key={n.id}
                      to={n.link || '/notifications'}
                      className="flex items-start gap-2.5 px-4 py-2.5 transition-colors hover:bg-zinc-50"
                    >
                      <Bell
                        className={cn(
                          'mt-0.5 h-3.5 w-3.5 shrink-0',
                          n.isRead ? 'text-zinc-300' : 'text-blue-600'
                        )}
                      />
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium text-zinc-900">{n.title}</p>
                        <p className="line-clamp-1 text-[12px] text-zinc-500">
                          {n.message}
                        </p>
                        <p className="mt-0.5 text-[11px] text-zinc-400">
                          {formatRelative(n.createdAt)}
                        </p>
                      </div>
                    </Link>
                  ))
                )}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
