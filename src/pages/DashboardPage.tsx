import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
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
  to: string;
  tone?: 'zinc' | 'emerald' | 'amber' | 'sky' | 'red';
  delay?: number;
}

const TONE_MAP = {
  zinc: 'border-zinc-700/80 bg-zinc-800/70 text-zinc-200',
  emerald: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-400',
  amber: 'border-amber-500/25 bg-amber-500/10 text-amber-400',
  sky: 'border-sky-500/25 bg-sky-500/10 text-sky-400',
  red: 'border-red-500/25 bg-red-500/10 text-red-400',
};

function StatTile({ label, value, sublabel, icon: Icon, to, tone = 'emerald', delay = 0 }: StatTileProps) {
  return (
    <Link
      to={to}
      className="group tf-card-interactive block p-5 animate-fade-up focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-start justify-between">
        <div>
          <p className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wider text-zinc-500 transition-colors group-hover:text-zinc-300">
            {label}
            <ArrowUpRight className="h-3 w-3 opacity-0 transition-all duration-150 -translate-x-0.5 translate-y-0.5 group-hover:opacity-100 group-hover:translate-x-0 group-hover:translate-y-0 text-emerald-400" />
          </p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-zinc-50 tabular-nums">
            {value}
          </p>
          {sublabel && <p className="mt-1 text-xs text-zinc-500">{sublabel}</p>}
        </div>
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-lg border transition-transform duration-200 group-hover:scale-105 ${TONE_MAP[tone]}`}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </Link>
  );
}

const STATUS_COLORS: Record<string, string> = {
  DRAFT: '#52525b',
  PENDING_APPROVAL: '#f59e0b',
  PENDING: '#f59e0b',
  IN_REVIEW: '#38bdf8',
  CHANGES_REQUESTED: '#fb923c',
  APPROVED: '#10b981',
  REJECTED: '#f87171',
  COMPLETED: '#d4d4d8',
};

const TOOLTIP_STYLE = {
  backgroundColor: '#111114',
  border: '1px solid #27272a',
  borderRadius: '8px',
  boxShadow: '0 12px 32px rgba(0,0,0,0.6)',
  fontSize: '12px',
  color: '#f4f4f5',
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
      fill: STATUS_COLORS[s.status] ?? '#10b981',
    })
  );
  const priorityChart = (data?.priorityDistribution ?? []).map(
    (p: { priority: string; count: number }) => ({
      name: PRIORITY_META[p.priority as TaskPriority]?.label ?? p.priority,
      count: p.count,
      fill: PRIORITY_META[p.priority as TaskPriority]?.bar ?? '#71717a',
    })
  );

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-zinc-50">
            Welcome back, {user?.name?.split(' ')[0]}
          </h2>
          <p className="text-sm text-zinc-400">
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

      {/* Role-Specific KPI Tiles (staggered fade-up) */}
      {role === 'ADMIN' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <StatTile to="/users" label="Total Users" value={metrics.totalUsers ?? 0} sublabel={`${metrics.activeUsers ?? 0} active accounts`} icon={Users} tone="zinc" delay={0} />
          <StatTile to="/tasks" label="Total Tasks" value={metrics.totalTasks ?? 0} sublabel="Across all workflows" icon={FileText} tone="sky" delay={45} />
          <StatTile to="/approvals?status=PENDING&scope=all" label="Pending Approvals" value={metrics.pendingApprovals ?? 0} sublabel="Awaiting reviewer decision" icon={Clock} tone="amber" delay={90} />
          <StatTile to="/tasks?status=APPROVED,COMPLETED" label="Completed / Approved" value={metrics.completedTasks ?? 0} sublabel="Cleared all stages" icon={CheckCircle2} tone="emerald" delay={135} />
          <StatTile to="/tasks?status=REJECTED" label="Rejected Tasks" value={metrics.rejectedTasks ?? 0} sublabel="Closed with reason" icon={XCircle} tone="red" delay={180} />
          <StatTile to="/tasks?overdueOnly=true" label="Overdue Tasks" value={metrics.overdueTasks ?? 0} sublabel="Past target deadline" icon={AlertTriangle} tone="red" delay={225} />
        </div>
      )}

      {role === 'REVIEWER' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatTile to="/approvals?status=PENDING" label="Pending Approvals" value={metrics.pendingApprovals ?? 0} sublabel="In your review inbox" icon={Clock} tone="amber" delay={0} />
          <StatTile to="/approvals?status=APPROVED" label="Approved Requests" value={metrics.approvedRequests ?? 0} sublabel="Signed off by you" icon={CheckCircle2} tone="emerald" delay={50} />
          <StatTile to="/approvals?status=CHANGES_REQUESTED" label="Changes Requested" value={metrics.changesRequested ?? 0} sublabel="Returned for revision" icon={FileText} tone="sky" delay={100} />
          <StatTile to="/approvals?status=REJECTED" label="Rejected Requests" value={metrics.rejectedRequests ?? 0} sublabel="Declined with reason" icon={XCircle} tone="red" delay={150} />
        </div>
      )}

      {role === 'EMPLOYEE' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatTile to="/tasks" label="My Tasks" value={metrics.myTasks ?? 0} sublabel="Created or assigned to you" icon={FileText} tone="zinc" delay={0} />
          <StatTile to="/tasks?status=PENDING_APPROVAL,IN_REVIEW" label="Pending Approval" value={metrics.pendingTasks ?? 0} sublabel="Currently in review" icon={Clock} tone="amber" delay={50} />
          <StatTile to="/tasks?status=APPROVED,COMPLETED" label="Completed" value={metrics.completedTasks ?? 0} sublabel="Approved or closed" icon={CheckCircle2} tone="emerald" delay={100} />
          <StatTile to="/tasks?overdueOnly=true" label="Overdue" value={metrics.overdueTasks ?? 0} sublabel={`${metrics.changesRequested ?? 0} awaiting revisions`} icon={AlertTriangle} tone="red" delay={150} />
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <div className="tf-card p-5 lg:col-span-3">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-zinc-100">
              {role === 'REVIEWER' ? 'Approval Decision Breakdown' : 'Tasks by Status'}
            </h3>
            <p className="text-xs text-zinc-500">Live MongoDB aggregation</p>
          </div>
          {statusChart.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-sm text-zinc-500">
              No task data recorded yet.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={statusChart} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: '#a1a1aa' }}
                    axisLine={{ stroke: '#27272a' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#a1a1aa' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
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
            <h3 className="text-sm font-semibold text-zinc-100">Distribution by Priority</h3>
            <p className="text-xs text-zinc-500">Current workload severity</p>
          </div>
          {priorityChart.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-sm text-zinc-500">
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
                    paddingAngle={4}
                    stroke="#111114"
                    strokeWidth={2}
                  >
                    {priorityChart.map((entry: { fill: string }, idx: number) => (
                      <Cell key={idx} fill={entry.fill} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs">
                {priorityChart.map((p: { name: string; count: number; fill: string }) => (
                  <span key={p.name} className="flex items-center gap-1.5 text-zinc-400">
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
                <h3 className="text-sm font-semibold text-zinc-100">Recent Activity</h3>
                <Link to="/audit-logs" className="text-xs font-medium text-emerald-400 hover:underline">
                  View audit log
                </Link>
              </div>
              <div className="divide-y divide-zinc-800/70">
                {(data?.recentActivity ?? []).length === 0 ? (
                  <p className="py-6 text-center text-sm text-zinc-500">No recent activity.</p>
                ) : (
                  (data.recentActivity as Array<{ id: string; summary: string; action: string; createdAt: string }>).map((a) => (
                    <div key={a.id} className="py-3">
                      <p className="text-sm text-zinc-200">{a.summary}</p>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        <span className="font-mono text-[11px] text-zinc-400">{a.action}</span> · {formatRelative(a.createdAt)}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="tf-card p-5">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-zinc-100">Upcoming Deadlines</h3>
                <Link to="/tasks" className="text-xs font-medium text-emerald-400 hover:underline">
                  All tasks
                </Link>
              </div>
              <div className="divide-y divide-zinc-800/70">
                {(data?.upcomingDeadlines ?? []).length === 0 ? (
                  <p className="py-6 text-center text-sm text-zinc-500">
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
                      className="-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-3 transition hover:bg-zinc-900"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-zinc-100">{t.title}</p>
                        <p className="text-xs text-zinc-500">
                          <span className="font-mono">{t.taskCode}</span> · Due {formatDate(t.deadline)}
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
                <h3 className="text-sm font-semibold text-zinc-100">Upcoming Review Deadlines</h3>
                <Link to="/approvals" className="text-xs font-medium text-emerald-400 hover:underline">
                  Go to inbox
                </Link>
              </div>
              <div className="divide-y divide-zinc-800/70">
                {(data?.upcomingDeadlines ?? []).length === 0 ? (
                  <p className="py-6 text-center text-sm text-zinc-500">No pending reviews.</p>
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
                      className="-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-3 transition hover:bg-zinc-900"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-zinc-100">{a.task.title}</p>
                        <p className="text-xs text-zinc-500">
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
              <h3 className="mb-4 text-sm font-semibold text-zinc-100">Recent Review Activity</h3>
              <div className="divide-y divide-zinc-800/70">
                {(data?.recentActivity ?? []).length === 0 ? (
                  <p className="py-6 text-center text-sm text-zinc-500">No past decisions yet.</p>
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
                      className="-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-3 transition hover:bg-zinc-900"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-zinc-100">{a.task.title}</p>
                        <p className="text-xs text-zinc-500">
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
                <h3 className="text-sm font-semibold text-zinc-100">Active Approval Progress</h3>
                <Link to="/tasks" className="text-xs font-medium text-emerald-400 hover:underline">
                  Manage tasks
                </Link>
              </div>
              <div className="space-y-3">
                {(data?.approvalProgress ?? []).length === 0 ? (
                  <p className="py-6 text-center text-sm text-zinc-500">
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
                        className="block rounded-lg border border-zinc-800 bg-zinc-900/50 p-3 transition hover:border-emerald-500/40 hover:bg-zinc-900"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-zinc-100">{t.title}</p>
                            <p className="text-xs text-zinc-500">
                              <span className="font-mono">{t.taskCode}</span> · {t.workflowName}
                            </p>
                          </div>
                          <StatusBadge status={t.status} />
                        </div>
                        <div className="mt-2.5 flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-800">
                            <div
                              className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                              style={{ width: `${Math.min(pct, 100)}%` }}
                            />
                          </div>
                          <span className="text-[11px] font-medium text-zinc-400 tabular-nums">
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
                <h3 className="text-sm font-semibold text-zinc-100">Recent Notifications</h3>
                <Link
                  to="/notifications"
                  className="text-xs font-medium text-emerald-400 hover:underline"
                >
                  View all
                </Link>
              </div>
              <div className="divide-y divide-zinc-800/70">
                {(data?.recentNotifications ?? []).length === 0 ? (
                  <p className="py-6 text-center text-sm text-zinc-500">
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
                      className="-mx-2 flex items-start gap-3 rounded-lg px-2 py-3 transition hover:bg-zinc-900"
                    >
                      <Bell
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          n.isRead ? 'text-zinc-600' : 'text-emerald-400'
                        }`}
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-zinc-100">{n.title}</p>
                        <p className="line-clamp-1 text-xs text-zinc-400">{n.message}</p>
                        <p className="mt-0.5 text-[11px] text-zinc-500">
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
