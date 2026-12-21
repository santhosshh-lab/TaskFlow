import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/services/api';
import { EmptyState, PageLoader } from '@/components/ui/EmptyState';
import { cn, formatDateTime, formatRelative } from '@/utils/format';
import type { NotificationItem } from '@/types';

export function NotificationsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [unreadOnly, setUnreadOnly] = useState(false);

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['notifications-page', unreadOnly],
    queryFn: async () => {
      const res = await api.get('/notifications', {
        params: unreadOnly ? { unreadOnly: 'true' } : undefined,
      });
      return res.data.data as { notifications: NotificationItem[]; unreadCount: number };
    },
  });

  const markReadMutation = useMutation({
    mutationFn: async (id: string) => api.patch(`/notifications/${id}/read`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-page'] });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: async () => api.patch('/notifications/read-all'),
    onSuccess: () => {
      toast.success('All notifications marked as read');
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-page'] });
    },
  });

  const notifications = data?.notifications ?? [];
  const unreadCount = data?.unreadCount ?? 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-zinc-100">Notifications</h2>
          <p className="text-sm text-zinc-400">
            Task assignments, approval transitions, and automated deadline alerts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => refetch()}
            className="tf-btn-secondary py-1.5 text-xs"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')} />
            Refresh
          </button>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => markAllMutation.mutate()}
              className="tf-btn-navy py-1.5 text-xs"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read ({unreadCount})
            </button>
          )}
        </div>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setUnreadOnly(false)}
          className={cn(
            'rounded-lg px-3.5 py-1.5 text-xs font-medium transition',
            !unreadOnly
              ? 'bg-zinc-100 text-zinc-950'
              : 'border border-zinc-800 bg-[#111114] text-zinc-400'
          )}
        >
          All Notifications
        </button>
        <button
          type="button"
          onClick={() => setUnreadOnly(true)}
          className={cn(
            'rounded-lg px-3.5 py-1.5 text-xs font-medium transition',
            unreadOnly
              ? 'bg-zinc-100 text-zinc-950'
              : 'border border-zinc-800 bg-[#111114] text-zinc-400'
          )}
        >
          Unread ({unreadCount})
        </button>
      </div>

      {isLoading ? (
        <PageLoader label="Loading notifications..." />
      ) : notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={unreadOnly ? 'No unread notifications' : 'No notifications yet'}
          description="You will be alerted here when tasks are assigned, reviewed, or approaching deadlines."
        />
      ) : (
        <div className="tf-card divide-y divide-zinc-800/70 overflow-hidden">
          {notifications.map((n) => (
            <div
              key={n.id}
              onClick={() => {
                if (!n.isRead) markReadMutation.mutate(n.id);
                if (n.link) navigate(n.link);
              }}
              className={cn(
                'flex cursor-pointer items-start justify-between gap-4 px-5 py-4 transition hover:bg-zinc-900/60',
                !n.isRead && 'bg-emerald-500/[0.06]'
              )}
            >
              <div className="flex items-start gap-3">
                <span
                  className={cn(
                    'mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full',
                    n.isRead ? 'bg-zinc-700' : 'bg-emerald-400 animate-subtle-pulse'
                  )}
                />
                <div>
                  <p className="text-sm font-semibold text-zinc-100">{n.title}</p>
                  <p className="mt-0.5 text-sm text-zinc-400">{n.message}</p>
                  <p className="mt-1 text-xs text-zinc-500">
                    {formatRelative(n.createdAt)} · {formatDateTime(n.createdAt)}
                  </p>
                </div>
              </div>
              {!n.isRead && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    markReadMutation.mutate(n.id);
                  }}
                  className="shrink-0 rounded-md border border-zinc-800 bg-[#111114] px-2.5 py-1 text-xs font-medium text-zinc-400 hover:bg-zinc-800/80"
                >
                  Mark read
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
