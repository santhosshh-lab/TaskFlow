import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Save } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { PageHeader } from '@/components/ui/PageHeader';
import { Avatar } from '@/components/ui/Avatar';
import { RoleBadge } from '@/components/ui/Badge';
import { PageLoader } from '@/components/ui/EmptyState';
import { extractErrorMessage } from '@/utils/format';
import type { AppSettings } from '@/types';

export function SettingsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const queryClient = useQueryClient();

  const { data: settings, isLoading } = useQuery({
    queryKey: ['app-settings'],
    queryFn: async () => {
      const res = await api.get('/settings');
      return res.data.data as AppSettings;
    },
  });

  const [form, setForm] = useState<AppSettings>({
    organizationName: 'TaskFlow Enterprise',
    supportEmail: 'ops@taskflow.demo',
    deadlineWarningHours: 48,
    allowPublicRegistration: false,
    defaultSlaHours: 48,
  });

  useEffect(() => {
    if (settings) {
      setForm({
        organizationName: settings.organizationName,
        supportEmail: settings.supportEmail,
        deadlineWarningHours: settings.deadlineWarningHours,
        allowPublicRegistration: settings.allowPublicRegistration,
        defaultSlaHours: settings.defaultSlaHours,
      });
    }
  }, [settings]);

  const saveMutation = useMutation({
    mutationFn: async () => api.patch('/settings', form),
    onSuccess: () => {
      toast.success('Settings saved');
      queryClient.invalidateQueries({ queryKey: ['app-settings'] });
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  if (isLoading) return <PageLoader label="Loading settings..." />;

  return (
    <div className="max-w-4xl space-y-8">
      <PageHeader
        title="Settings"
        description="Manage your account profile and workspace-wide approval defaults."
      />

      {/* Profile section — horizontal two-column Linear/Kissflow layout */}
      <section className="grid grid-cols-1 gap-6 border-t border-zinc-200 pt-6 md:grid-cols-[240px_1fr]">
        <div>
          <h3 className="text-[13px] font-semibold text-zinc-900">Profile</h3>
          <p className="mt-1 text-[12px] leading-relaxed text-zinc-500">
            Your signed-in account details and assigned workspace role.
          </p>
        </div>
        <div className="tf-card p-5">
          <div className="flex items-center gap-3 border-b border-zinc-100 pb-4">
            <Avatar name={user?.name} size="md" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[14px] font-semibold text-zinc-900">{user?.name}</p>
                {user && <RoleBadge role={user.role} />}
              </div>
              <p className="text-[12px] text-zinc-500">{user?.email}</p>
            </div>
          </div>
          <dl className="mt-4 grid grid-cols-1 gap-4 text-[13px] sm:grid-cols-2">
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">
                Department
              </dt>
              <dd className="mt-0.5 font-medium text-zinc-900">{user?.department}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">
                Job title
              </dt>
              <dd className="mt-0.5 font-medium text-zinc-900">{user?.jobTitle}</dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Organization policy section */}
      <section className="grid grid-cols-1 gap-6 border-t border-zinc-200 pt-6 md:grid-cols-[240px_1fr]">
        <div>
          <h3 className="text-[13px] font-semibold text-zinc-900">Organization policy</h3>
          <p className="mt-1 text-[12px] leading-relaxed text-zinc-500">
            Defaults applied to approval SLAs, deadline notifications, and registration.
          </p>
          {!isAdmin && (
            <p className="mt-2 rounded border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] text-zinc-500">
              Read-only — admin role required to edit.
            </p>
          )}
        </div>

        <form
          className="tf-card space-y-4 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="tf-label">Organization name</label>
              <input
                className="tf-input"
                disabled={!isAdmin}
                value={form.organizationName}
                onChange={(e) => setForm({ ...form, organizationName: e.target.value })}
              />
            </div>
            <div>
              <label className="tf-label">Support email</label>
              <input
                type="email"
                className="tf-input"
                disabled={!isAdmin}
                value={form.supportEmail}
                onChange={(e) => setForm({ ...form, supportEmail: e.target.value })}
              />
            </div>
            <div>
              <label className="tf-label">Deadline warning window (hours)</label>
              <input
                type="number"
                min={1}
                max={336}
                className="tf-input tabular-nums"
                disabled={!isAdmin}
                value={form.deadlineWarningHours}
                onChange={(e) =>
                  setForm({ ...form, deadlineWarningHours: Number(e.target.value) })
                }
              />
            </div>
            <div>
              <label className="tf-label">Default stage SLA (hours)</label>
              <input
                type="number"
                min={1}
                max={720}
                className="tf-input tabular-nums"
                disabled={!isAdmin}
                value={form.defaultSlaHours}
                onChange={(e) => setForm({ ...form, defaultSlaHours: Number(e.target.value) })}
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-zinc-200 bg-zinc-50/70 p-3 text-[12px] text-zinc-600">
            <input
              type="checkbox"
              disabled={!isAdmin}
              checked={form.allowPublicRegistration}
              onChange={(e) =>
                setForm({ ...form, allowPublicRegistration: e.target.checked })
              }
              className="mt-0.5 rounded border-zinc-300 text-blue-600 focus:ring-blue-600/20"
            />
            <span>
              <strong className="font-medium text-zinc-900">
                Allow public employee registration
              </strong>
              <br />
              Disabled by default. Self-registered users are strictly assigned the EMPLOYEE role.
            </span>
          </label>

          {isAdmin && (
            <div className="flex justify-end border-t border-zinc-100 pt-3">
              <button
                type="submit"
                disabled={saveMutation.isPending}
                className="tf-btn-primary"
              >
                {saveMutation.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                Save changes
              </button>
            </div>
          )}
        </form>
      </section>
    </div>
  );
}
