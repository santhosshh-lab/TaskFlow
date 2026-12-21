import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/services/api';
import { PageHeader } from '@/components/ui/PageHeader';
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
    <div className="space-y-4">
      <PageHeader
        title="Notifications"
        description="Task assignments, approval transitions, and deadline alerts."
        actions={
          <>
            <button
              type="button"
              onClick={() => refetch()}
              className="tf-btn-secondary"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')} />
              Refresh
            </button>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => markAllMutation.mutate()}
                className="tf-btn-primary"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read ({unreadCount})
              </button>
            )}
          </>
        }
      />

      <div className="flex gap-1 border-b border-zinc-200">
        <button
          type="button"
          onClick={() => setUnreadOnly(false)}
          className={cn(
            'border-b-2 px-3 py-2 text-[13px] font-medium transition-colors',
            !unreadOnly
              ? 'border-zinc-900 text-zinc-900'
              : 'border-transparent text-zinc-500 hover:text-zinc-800'
          )}
        >
          All
        </button>
        <button
          type="button"
          onClick={() => setUnreadOnly(true)}
          className={cn(
            'border-b-2 px-3 py-2 text-[13px] font-medium transition-colors',
            unreadOnly
              ? 'border-zinc-900 text-zinc-900'
              : 'border-transparent text-zinc-500 hover:text-zinc-800'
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
          description="You'll be notified when tasks are assigned, reviewed, or approaching deadlines."
        />
      ) : (
        <div className="tf-card divide-y divide-zinc-100 overflow-hidden">
          {notifications.map((n) => (
            <div
              key={n.id}
              onClick={() => {
                if (!n.isRead) markReadMutation.mutate(n.id);
                if (n.link) navigate(n.link);
              }}
              className={cn(
                'flex cursor-pointer items-start justify-between gap-4 px-4 py-3 transition-colors hover:bg-zinc-50',
                !n.isRead && 'bg-blue-50/35'
              )}
            >
              <div className="flex items-start gap-3 min-w-0">
                <span
                  className={cn(
                    'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                    n.isRead ? 'bg-zinc-300' : 'bg-blue-600'
                  )}
                />
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-zinc-900">{n.title}</p>
                  <p className="mt-0.5 text-[13px] text-zinc-600">{n.message}</p>
                  <p className="mt-1 text-[11px] text-zinc-400 tabular-nums">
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
                  className="tf-btn-secondary shrink-0 py-1 text-[12px]"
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
