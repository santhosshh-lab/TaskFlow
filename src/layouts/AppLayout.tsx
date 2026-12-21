import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  CheckCheck,
  CheckSquare,
  ChevronRight,
  ChevronsUpDown,
  ClipboardCheck,
  GitBranch,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/services/api';
import { Logo } from '@/components/Logo';
import { Avatar } from '@/components/ui/Avatar';
import { RoleBadge } from '@/components/ui/Badge';
import { cn, formatRelative } from '@/utils/format';
import type { NotificationItem, Role } from '@/types';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles?: Role[];
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Overview',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/notifications', label: 'Notifications', icon: Bell },
    ],
  },
  {
    title: 'Operations',
    items: [
      { to: '/tasks', label: 'Tasks', icon: CheckSquare },
      {
        to: '/approvals',
        label: 'Approval Inbox',
        icon: ClipboardCheck,
        roles: ['ADMIN', 'REVIEWER'],
      },
      { to: '/workflows', label: 'Workflows', icon: GitBranch },
    ],
  },
  {
    title: 'Administration',
    items: [
      { to: '/users', label: 'Users & Roles', icon: Users, roles: ['ADMIN'] },
      { to: '/audit-logs', label: 'Audit Logs', icon: History, roles: ['ADMIN'] },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

const ALL_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const { data: notifData, refetch: refetchNotifs, isFetching: notifsFetching } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      const res = await api.get('/notifications');
      return res.data.data as { notifications: NotificationItem[]; unreadCount: number };
    },
    refetchInterval: 30000,
    staleTime: 15000,
  });

  const markReadMutation = useMutation({
    mutationFn: async (id: string) => api.patch(`/notifications/${id}/read`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: async () => api.patch('/notifications/read-all'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      toast.success('All notifications marked as read');
    },
  });

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const unreadCount = notifData?.unreadCount ?? 0;
  const recentNotifs = (notifData?.notifications ?? []).slice(0, 6);

  const isTaskDetail = /^\/tasks\/[^/]+$/.test(location.pathname);
  const currentItem = ALL_ITEMS.find((n) => location.pathname.startsWith(n.to));

  const renderSidebar = () => (
    <div className="flex h-full flex-col border-r border-zinc-200 bg-[#f7f7f8] text-zinc-700">
      {/* Brand header */}
      <div className="flex h-[52px] shrink-0 items-center justify-between border-b border-zinc-200/80 px-4">
        <Link to="/dashboard" className="focus:outline-none">
          <Logo />
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-md p-1 text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Grouped nav */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-2.5 py-4" aria-label="Primary">
        {NAV_GROUPS.map((group) => {
          const items = group.items.filter(
            (item) => !item.roles || (user && item.roles.includes(user.role))
          );
          if (items.length === 0) return null;
          return (
            <div key={group.title}>
              <p className="mb-1 px-2.5 text-[11px] font-medium text-zinc-500">
                {group.title}
              </p>
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center justify-between rounded-md px-2.5 py-1.5 text-[13px] transition-colors duration-100',
                          isActive
                            ? 'bg-zinc-200/75 font-medium text-zinc-900'
                            : 'font-normal text-zinc-600 hover:bg-zinc-200/45 hover:text-zinc-900'
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <span className="flex items-center gap-2.5 min-w-0">
                            <Icon
                              className={cn(
                                'h-4 w-4 shrink-0',
                                isActive ? 'text-zinc-900' : 'text-zinc-500'
                              )}
                            />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {item.to === '/notifications' && unreadCount > 0 && (
                            <span className="ml-2 rounded bg-zinc-900 px-1.5 py-px text-[10px] font-semibold text-white tabular-nums">
                              {unreadCount > 99 ? '99+' : unreadCount}
                            </span>
                          )}
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Bottom account card */}
      <div className="border-t border-zinc-200/80 p-2.5">
        <button
          type="button"
          onClick={() => navigate('/settings')}
          className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left transition-colors hover:bg-zinc-200/50"
        >
          <Avatar name={user?.name} size="md" />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-[13px] font-medium text-zinc-900">{user?.name}</p>
            <p className="truncate text-[11px] text-zinc-500">
              {user?.jobTitle || user?.department || user?.role}
            </p>
          </div>
          <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-white text-zinc-900">
      {/* Desktop Sidebar */}
      <aside className="hidden w-[232px] shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen">
        {renderSidebar()}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-zinc-900/35"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 z-10 w-[256px] shadow-popover">
            {renderSidebar()}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact Topbar */}
        <header className="sticky top-0 z-30 flex h-[52px] shrink-0 items-center justify-between border-b border-zinc-200 bg-white/95 px-4 backdrop-blur-sm sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <nav className="flex items-center gap-1.5 text-[13px] min-w-0" aria-label="Breadcrumb">
              <span className="hidden text-zinc-400 sm:inline">Workspace</span>
              <ChevronRight className="hidden h-3.5 w-3.5 text-zinc-300 sm:inline" />
              {isTaskDetail ? (
                <>
                  <Link
                    to="/tasks"
                    className="text-zinc-500 hover:text-zinc-900 transition-colors"
                  >
                    Tasks
                  </Link>
                  <ChevronRight className="h-3.5 w-3.5 text-zinc-300" />
                  <span className="truncate font-medium text-zinc-900">Task details</span>
                </>
              ) : (
                <span className="truncate font-medium text-zinc-900">
                  {currentItem?.label ?? 'Dashboard'}
                </span>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {user && <RoleBadge role={user.role} className="hidden sm:inline-flex" />}

            {/* Notification Bell */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
                className="relative rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute right-0.5 top-0.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-blue-600 px-1 text-[9px] font-semibold text-white tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-1.5 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-popover sm:w-96">
                  <div className="flex items-center justify-between border-b border-zinc-200 px-3.5 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-semibold text-zinc-900">
                        Notifications
                      </span>
                      {unreadCount > 0 && (
                        <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                          {unreadCount} unread
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => refetchNotifs()}
                        className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                        title="Refresh"
                      >
                        <RefreshCw
                          className={cn('h-3.5 w-3.5', notifsFetching && 'animate-spin')}
                        />
                      </button>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={() => markAllMutation.mutate()}
                          className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-blue-600 hover:bg-blue-50"
                        >
                          <CheckCheck className="h-3.5 w-3.5" />
                          Mark all read
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="max-h-80 divide-y divide-zinc-100 overflow-y-auto">
                    {recentNotifs.length === 0 ? (
                      <div className="px-4 py-8 text-center text-[13px] text-zinc-500">
                        No notifications right now.
                      </div>
                    ) : (
                      recentNotifs.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            if (!n.isRead) markReadMutation.mutate(n.id);
                            setNotifOpen(false);
                            if (n.link) navigate(n.link);
                          }}
                          className={cn(
                            'flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-zinc-50',
                            !n.isRead && 'bg-blue-50/40'
                          )}
                        >
                          <span
                            className={cn(
                              'mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full',
                              n.isRead ? 'bg-zinc-300' : 'bg-blue-600'
                            )}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-[12px] font-medium text-zinc-900">{n.title}</p>
                            <p className="mt-0.5 line-clamp-2 text-[12px] text-zinc-500">
                              {n.message}
                            </p>
                            <p className="mt-1 text-[11px] text-zinc-400">
                              {formatRelative(n.createdAt)}
                            </p>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                  <div className="border-t border-zinc-200 bg-zinc-50/60 p-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        navigate('/notifications');
                      }}
                      className="w-full rounded-md py-1.5 text-center text-[12px] font-medium text-zinc-700 hover:bg-zinc-200/60"
                    >
                      View all notifications
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Account dropdown */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 rounded-md border border-transparent p-1 pr-2 text-[13px] transition-colors hover:bg-zinc-100"
              >
                <Avatar name={user?.name} size="sm" />
                <span className="hidden max-w-[120px] truncate font-medium text-zinc-800 md:inline">
                  {user?.name}
                </span>
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-1.5 w-56 rounded-lg border border-zinc-200 bg-white py-1 shadow-popover">
                  <div className="border-b border-zinc-100 px-3 py-2">
                    <p className="truncate text-[13px] font-medium text-zinc-900">
                      {user?.name}
                    </p>
                    <p className="truncate text-[12px] text-zinc-500">{user?.email}</p>
                    <div className="mt-1.5">{user && <RoleBadge role={user.role} />}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('/settings');
                    }}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-[13px] text-zinc-700 hover:bg-zinc-100"
                  >
                    <Settings className="h-3.5 w-3.5 text-zinc-500" />
                    Settings &amp; Profile
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-[13px] text-red-700 hover:bg-red-50"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content — no transform wrapper so fixed overlays remain viewport-anchored */}
        <main className="mx-auto w-full max-w-[1380px] flex-1 px-4 py-6 sm:px-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
