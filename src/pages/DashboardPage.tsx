import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  Users,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { ApprovalStatusBadge, PriorityBadge, StatusBadge } from '@/components/ui/Badge';
import { StatCardSkeleton } from '@/components/ui/EmptyState';
import { formatDate, formatRelative, PRIORITY_META, STATUS_META } from '@/utils/format';
import type { ApprovalStatus, TaskPriority, TaskStatus } from '@/types';

interface StatTileProps {
  label: string;
  value: number | string;
  sublabel?: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: 'navy' | 'blue' | 'amber' | 'emerald' | 'red';
}

const TONE_MAP = {
  navy: 'bg-navy-50 text-navy-900',
  blue: 'bg-blue-50 text-blue-700',
  amber: 'bg-amber-50 text-amber-700',
  emerald: 'bg-emerald-50 text-emerald-700',
  red: 'bg-red-50 text-red-700',
};

function StatTile({ label, value, sublabel, icon: Icon, tone = 'blue' }: StatTileProps) {
  return (
    <div className="tf-card p-5 transition hover:shadow-elevated">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-navy-900 tabular-nums">
            {value}
          </p>
          {sublabel && <p className="mt-1 text-xs text-slate-500">{sublabel}</p>}
        </div>
        <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${TONE_MAP[tone]}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}

const STATUS_COLORS: Record<string, string> = {
  DRAFT: '#94a3b8',
  PENDING_APPROVAL: '#f59e0b',
  PENDING: '#f59e0b',
  IN_REVIEW: '#2563eb',
  CHANGES_REQUESTED: '#f97316',
  APPROVED: '#10b981',
  REJECTED: '#ef4444',
  COMPLETED: '#102a43',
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
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
      key: s.status,
      count: s.count,
      fill: STATUS_COLORS[s.status] ?? '#3b82f6',
    })
  );
  const priorityChart = (data?.priorityDistribution ?? []).map(
    (p: { priority: string; count: number }) => ({
      name: PRIORITY_META[p.priority as TaskPriority]?.label ?? p.priority,
      count: p.count,
      fill: PRIORITY_META[p.priority as TaskPriority]?.bar ?? '#64748b',
    })
  );

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-navy-900">
            Welcome back, {user?.name?.split(' ')[0]}
          </h2>
          <p className="text-sm text-slate-500">
            {role === 'ADMIN'
              ? 'Organization-wide overview of tasks, approval velocity, and activity.'
              : role === 'REVIEWER'
                ? 'Your pending approval queue, deadlines, and recent review decisions.'
                : 'Track your submitted tasks, approval progress, and notifications.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {role === 'REVIEWER' && (
            <Link to="/approvals" className="tf-btn-primary">
              <ClipboardCheck className="h-4 w-4" />
              Open Approval Inbox
            </Link>
          )}
          <Link to="/tasks" className={role === 'REVIEWER' ? 'tf-btn-secondary' : 'tf-btn-primary'}>
            View Tasks
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* Role-Specific KPI Tiles */}
      {role === 'ADMIN' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <StatTile
            label="Total Users"
            value={metrics.totalUsers ?? 0}
            sublabel={`${metrics.activeUsers ?? 0} active accounts`}
            icon={Users}
            tone="navy"
          />
          <StatTile
            label="Total Tasks"
            value={metrics.totalTasks ?? 0}
            sublabel="Across all workflows"
            icon={FileText}
            tone="blue"
          />
          <StatTile
            label="Pending Approvals"
            value={metrics.pendingApprovals ?? 0}
            sublabel="Awaiting reviewer decision"
            icon={Clock}
            tone="amber"
          />
          <StatTile
            label="Completed / Approved"
            value={metrics.completedTasks ?? 0}
            sublabel="Cleared all stages"
            icon={CheckCircle2}
            tone="emerald"
          />
          <StatTile
            label="Rejected Tasks"
            value={metrics.rejectedTasks ?? 0}
            sublabel="Closed with reason"
            icon={XCircle}
            tone="red"
          />
          <StatTile
            label="Overdue Tasks"
            value={metrics.overdueTasks ?? 0}
            sublabel="Past target deadline"
            icon={AlertTriangle}
            tone="red"
          />
        </div>
      )}

      {role === 'REVIEWER' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatTile
            label="Pending Approvals"
            value={metrics.pendingApprovals ?? 0}
            sublabel="In your review inbox"
            icon={Clock}
            tone="amber"
          />
          <StatTile
            label="Approved Requests"
            value={metrics.approvedRequests ?? 0}
            sublabel="Signed off by you"
            icon={CheckCircle2}
            tone="emerald"
          />
          <StatTile
            label="Changes Requested"
            value={metrics.changesRequested ?? 0}
            sublabel="Returned for revision"
            icon={FileText}
            tone="blue"
          />
          <StatTile
            label="Rejected Requests"
            value={metrics.rejectedRequests ?? 0}
            sublabel="Declined with reason"
            icon={XCircle}
            tone="red"
          />
        </div>
      )}

      {role === 'EMPLOYEE' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatTile
            label="My Tasks"
            value={metrics.myTasks ?? 0}
            sublabel="Created or assigned to you"
            icon={FileText}
            tone="navy"
          />
          <StatTile
            label="Pending Approval"
            value={metrics.pendingTasks ?? 0}
            sublabel="Currently in review"
            icon={Clock}
            tone="amber"
          />
          <StatTile
            label="Completed"
            value={metrics.completedTasks ?? 0}
            sublabel="Approved or closed"
            icon={CheckCircle2}
            tone="emerald"
          />
          <StatTile
            label="Overdue"
            value={metrics.overdueTasks ?? 0}
            sublabel={`${metrics.changesRequested ?? 0} awaiting revisions`}
            icon={AlertTriangle}
            tone="red"
          />
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <div className="tf-card p-5 lg:col-span-3">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-navy-900">
                {role === 'REVIEWER' ? 'Approval Decision Breakdown' : 'Tasks by Status'}
              </h3>
              <p className="text-xs text-slate-500">Live MongoDB aggregation</p>
            </div>
          </div>
          {statusChart.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-sm text-slate-400">
              No task data recorded yet.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={statusChart} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: '#475569' }}
                    axisLine={{ stroke: '#e2e8f0' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#475569' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 4px 12px rgba(16,42,67,0.08)',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={48}>
                    {statusChart.map((entry: { fill: string }, idx: number) => (
                      <Cell key={idx} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="tf-card p-5 lg:col-span-2">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-navy-900">Distribution by Priority</h3>
            <p className="text-xs text-slate-500">Current workload severity</p>
          </div>
          {priorityChart.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-sm text-slate-400">
              No priority data available.
            </div>
          ) : (
            <div className="flex h-64 flex-col items-center justify-center">
              <ResponsiveContainer width="100%" height="80%">
                <PieChart>
                  <Pie
                    data={priorityChart}
                    dataKey="count"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={80}
                    paddingAngle={3}
                  >
                    {priorityChart.map((entry: { fill: string }, idx: number) => (
                      <Cell key={idx} fill={entry.fill} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs">
                {priorityChart.map((p: { name: string; count: number; fill: string }) => (
                  <span key={p.name} className="flex items-center gap-1.5 text-slate-600">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: p.fill }} />
                    {p.name} ({p.count})
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Panels */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {role === 'ADMIN' && (
          <>
            <div className="tf-card p-5">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-navy-900">Recent Activity</h3>
                <Link to="/audit-logs" className="text-xs font-medium text-brand-600 hover:underline">
                  View audit log
                </Link>
              </div>
              <div className="divide-y divide-slate-100">
                {(data?.recentActivity ?? []).length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-400">No recent activity.</p>
                ) : (
                  (data.recentActivity as Array<{ id: string; summary: string; action: string; createdAt: string }>).map((a) => (
                    <div key={a.id} className="py-3">
                      <p className="text-sm text-slate-800">{a.summary}</p>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {a.action.replace(/_/g, ' ')} · {formatRelative(a.createdAt)}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="tf-card p-5">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-navy-900">Upcoming Deadlines</h3>
                <Link to="/tasks" className="text-xs font-medium text-brand-600 hover:underline">
                  All tasks
                </Link>
              </div>
              <div className="divide-y divide-slate-100">
                {(data?.upcomingDeadlines ?? []).length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-400">
                    No tasks due in the next 7 days.
                  </p>
                ) : (
                  (data.upcomingDeadlines as Array<{
                    id: string;
                    taskCode: string;
                    title: string;
                    priority: TaskPriority;
                    status: TaskStatus;
                    deadline: string;
                  }>).map((t) => (
                    <Link
                      key={t.id}
                      to={`/tasks/${t.id}`}
                      className="flex items-center justify-between gap-3 py-3 hover:bg-slate-50 -mx-2 px-2 rounded-lg transition"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-navy-900">{t.title}</p>
                        <p className="text-xs text-slate-500">
                          {t.taskCode} · Due {formatDate(t.deadline)}
                        </p>
                      </div>
                      <PriorityBadge priority={t.priority} />
                    </Link>
                  ))
                )}
              </div>
            </div>
          </>
        )}

        {role === 'REVIEWER' && (
          <>
            <div className="tf-card p-5">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-navy-900">Upcoming Review Deadlines</h3>
                <Link to="/approvals" className="text-xs font-medium text-brand-600 hover:underline">
                  Go to inbox
                </Link>
              </div>
              <div className="divide-y divide-slate-100">
                {(data?.upcomingDeadlines ?? []).length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-400">No pending reviews.</p>
                ) : (
                  (data.upcomingDeadlines as Array<{
                    id: string;
                    stageName: string;
                    dueAt: string;
                    task: { _id: string; taskCode: string; title: string; priority: TaskPriority };
                  }>).map((a) => (
                    <Link
                      key={a.id}
                      to={`/tasks/${a.task._id}`}
                      className="flex items-center justify-between gap-3 py-3 hover:bg-slate-50 -mx-2 px-2 rounded-lg transition"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-navy-900">{a.task.title}</p>
                        <p className="text-xs text-slate-500">
                          {a.stageName} · SLA {formatDate(a.dueAt)}
                        </p>
                      </div>
                      <PriorityBadge priority={a.task.priority} />
                    </Link>
                  ))
                )}
              </div>
            </div>

            <div className="tf-card p-5">
              <h3 className="mb-4 text-sm font-semibold text-navy-900">Recent Review Activity</h3>
              <div className="divide-y divide-slate-100">
                {(data?.recentActivity ?? []).length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-400">No past decisions yet.</p>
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
                      className="flex items-center justify-between gap-3 py-3 hover:bg-slate-50 -mx-2 px-2 rounded-lg transition"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-navy-900">{a.task.title}</p>
                        <p className="text-xs text-slate-500">
                          {a.stageName} · {formatRelative(a.decidedAt)}
                        </p>
                      </div>
                      <ApprovalStatusBadge status={a.status} />
                    </Link>
                  ))
                )}
              </div>
            </div>
          </>
        )}

        {role === 'EMPLOYEE' && (
          <>
            <div className="tf-card p-5">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-navy-900">Active Approval Progress</h3>
                <Link to="/tasks" className="text-xs font-medium text-brand-600 hover:underline">
                  Manage tasks
                </Link>
              </div>
              <div className="space-y-3">
                {(data?.approvalProgress ?? []).length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-400">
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
                        className="block rounded-lg border border-slate-200 p-3 hover:border-brand-300 transition"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-navy-900">{t.title}</p>
                            <p className="text-xs text-slate-500">
                              {t.taskCode} · {t.workflowName}
                            </p>
                          </div>
                          <StatusBadge status={t.status} />
                        </div>
                        <div className="mt-2.5 flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-brand-600"
                              style={{ width: `${Math.min(pct, 100)}%` }}
                            />
                          </div>
                          <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                            Stage {t.currentStageOrder}/{t.totalStages}
                          </span>
                        </div>
                      </Link>
                    );
                  })
                )}
              </div>
            </div>

            <div className="tf-card p-5">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-navy-900">Recent Notifications</h3>
                <Link
                  to="/notifications"
                  className="text-xs font-medium text-brand-600 hover:underline"
                >
                  View all
                </Link>
              </div>
              <div className="divide-y divide-slate-100">
                {(data?.recentNotifications ?? []).length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-400">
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
                      className="flex items-start gap-3 py-3 hover:bg-slate-50 -mx-2 px-2 rounded-lg transition"
                    >
                      <Bell
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          n.isRead ? 'text-slate-300' : 'text-brand-600'
                        }`}
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-navy-900">{n.title}</p>
                        <p className="text-xs text-slate-500 line-clamp-1">{n.message}</p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {formatRelative(n.createdAt)}
                        </p>
                      </div>
                    </Link>
                  ))
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
