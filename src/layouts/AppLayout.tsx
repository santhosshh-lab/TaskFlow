import React, { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  CheckCheck,
  CheckSquare,
  ChevronDown,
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
import { RoleBadge } from '@/components/ui/Badge';
import { cn, formatRelative, getInitials } from '@/utils/format';
import type { NotificationItem, Role } from '@/types';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles?: Role[];
}

const NAV_ITEMS: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/tasks', label: 'Tasks', icon: CheckSquare },
  { to: '/approvals', label: 'Approvals', icon: ClipboardCheck, roles: ['ADMIN', 'REVIEWER'] },
  { to: '/workflows', label: 'Workflows', icon: GitBranch },
  { to: '/users', label: 'Users', icon: Users, roles: ['ADMIN'] },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/audit-logs', label: 'Audit Logs', icon: History, roles: ['ADMIN'] },
  { to: '/settings', label: 'Settings', icon: Settings },
];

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

  const visibleNav = NAV_ITEMS.filter(
    (item) => !item.roles || (user && item.roles.includes(user.role))
  );

  const unreadCount = notifData?.unreadCount ?? 0;
  const recentNotifs = (notifData?.notifications ?? []).slice(0, 6);

  const currentPageLabel =
    NAV_ITEMS.find((n) => location.pathname.startsWith(n.to))?.label ??
    (location.pathname.startsWith('/tasks/') ? 'Task Details' : 'Workspace');

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col border-r border-zinc-800/80 bg-[#0d0d10] text-zinc-200">
      <div className="flex h-16 items-center justify-between border-b border-zinc-800/70 px-5">
        <Logo />
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-200 lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-widest text-zinc-600">
          Workspace
        </p>
        {visibleNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  'group relative flex items-center justify-between rounded-lg border px-3 py-2 text-sm font-medium transition-all duration-150',
                  isActive
                    ? 'border-zinc-700/80 bg-zinc-900 text-white shadow-sm'
                    : 'border-transparent text-zinc-400 hover:bg-zinc-900/60 hover:text-zinc-100'
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full bg-emerald-400" />
                  )}
                  <span className="flex items-center gap-3">
                    <Icon
                      className={cn(
                        'h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-105',
                        isActive ? 'text-emerald-400' : 'text-zinc-500 group-hover:text-zinc-300'
                      )}
                    />
                    {item.label}
                  </span>
                  {item.to === '/notifications' && unreadCount > 0 && (
                    <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300 tabular-nums">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-zinc-800/70 p-3.5">
        <div className="flex items-center gap-3 rounded-lg border border-zinc-800/80 bg-zinc-900/60 p-2.5 transition hover:border-zinc-700">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/15 text-xs font-semibold text-emerald-300 uppercase">
            {getInitials(user?.name)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-zinc-100">{user?.name}</p>
            <p className="truncate text-xs text-zinc-500">{user?.jobTitle || user?.department}</p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#09090b] text-zinc-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block lg:sticky lg:top-0 lg:h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-[2px] animate-fade-in"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 z-10 w-64 shadow-2xl animate-slide-in-left">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-zinc-800/80 bg-[#09090b]/85 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-100 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-sm font-semibold tracking-tight text-zinc-100 sm:text-base">
                {currentPageLabel}
              </h1>
              <p className="hidden text-xs text-zinc-500 sm:block">
                <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-emerald-400 animate-subtle-pulse" />
                TaskFlow Workspace
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {user && <RoleBadge role={user.role} className="hidden sm:inline-flex" />}

            {/* Notification Bell */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
                className="relative rounded-lg border border-transparent p-2 text-zinc-400 transition hover:border-zinc-800 hover:bg-zinc-900 hover:text-zinc-100"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4 sm:h-5 sm:w-5" />
                {unreadCount > 0 && (
                  <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-bold text-zinc-950 tabular-nums shadow-glow">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-zinc-800 bg-[#111114] shadow-elevated animate-popover-in sm:w-96">
                  <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-zinc-100">Notifications</span>
                      {unreadCount > 0 && (
                        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                          {unreadCount} new
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => refetchNotifs()}
                        className="rounded-md p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-200"
                        title="Refresh notifications"
                      >
                        <RefreshCw
                          className={cn('h-3.5 w-3.5', notifsFetching && 'animate-spin')}
                        />
                      </button>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={() => markAllMutation.mutate()}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-emerald-400 hover:bg-emerald-500/10"
                        >
                          <CheckCheck className="h-3.5 w-3.5" />
                          Mark all
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="max-h-80 divide-y divide-zinc-800/70 overflow-y-auto">
                    {recentNotifs.length === 0 ? (
                      <div className="px-4 py-8 text-center text-sm text-zinc-500">
                        You are all caught up.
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
                            'flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-zinc-900',
                            !n.isRead && 'bg-emerald-500/[0.04]'
                          )}
                        >
                          <span
                            className={cn(
                              'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                              n.isRead ? 'bg-zinc-700' : 'bg-emerald-400'
                            )}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-zinc-100">{n.title}</p>
                            <p className="mt-0.5 line-clamp-2 text-xs text-zinc-400">
                              {n.message}
                            </p>
                            <p className="mt-1 text-[11px] text-zinc-500">
                              {formatRelative(n.createdAt)}
                            </p>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                  <div className="border-t border-zinc-800 p-2">
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        navigate('/notifications');
                      }}
                      className="w-full rounded-lg py-1.5 text-center text-xs font-medium text-emerald-400 transition hover:bg-emerald-500/10"
                    >
                      View all notifications
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900/80 py-1.5 pl-1.5 pr-2.5 text-sm transition hover:border-zinc-700 hover:bg-zinc-900"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/15 text-xs font-semibold text-emerald-300 uppercase">
                  {getInitials(user?.name)}
                </span>
                <span className="hidden max-w-[120px] truncate font-medium text-zinc-200 md:inline">
                  {user?.name}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-zinc-500" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl border border-zinc-800 bg-[#111114] py-1.5 shadow-elevated animate-popover-in">
                  <div className="border-b border-zinc-800 px-3.5 py-2.5">
                    <p className="truncate text-sm font-semibold text-zinc-100">{user?.name}</p>
                    <p className="truncate text-xs text-zinc-400">{user?.email}</p>
                    <div className="mt-2">
                      {user && <RoleBadge role={user.role} />}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('/settings');
                    }}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-sm text-zinc-300 transition hover:bg-zinc-800/80 hover:text-white"
                  >
                    <Settings className="h-4 w-4 text-zinc-500" />
                    Settings
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-sm text-red-400 transition hover:bg-red-500/10"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content (keyed by pathname for smooth subtle route transitions) */}
        <main
          key={location.pathname}
          className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6 animate-fade-up"
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
}
