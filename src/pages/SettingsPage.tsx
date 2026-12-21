import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Save, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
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
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-navy-900">Settings</h2>
        <p className="text-sm text-slate-500">
          Your profile details and organization-level approval configuration.
        </p>
      </div>

      {/* Profile Summary */}
      <div className="tf-card p-6">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-navy-900">My Account</h3>
          {user && <RoleBadge role={user.role} />}
        </div>
        <dl className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-slate-500">Full Name</dt>
            <dd className="mt-0.5 font-medium text-navy-900">{user?.name}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Email</dt>
            <dd className="mt-0.5 font-medium text-navy-900">{user?.email}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Department</dt>
            <dd className="mt-0.5 font-medium text-navy-900">{user?.department}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Job Title</dt>
            <dd className="mt-0.5 font-medium text-navy-900">{user?.jobTitle}</dd>
          </div>
        </dl>
      </div>

      {/* Org Settings */}
      <form
        className="tf-card p-6 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          saveMutation.mutate();
        }}
      >
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-brand-600" />
          <h3 className="text-sm font-semibold text-navy-900">Organization Policy</h3>
          {!isAdmin && (
            <span className="ml-auto text-xs text-slate-400">Read-only (Admin required)</span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="tf-label">Organization Name</label>
            <input
              className="tf-input"
              disabled={!isAdmin}
              value={form.organizationName}
              onChange={(e) => setForm({ ...form, organizationName: e.target.value })}
            />
          </div>
          <div>
            <label className="tf-label">Support Email</label>
            <input
              type="email"
              className="tf-input"
              disabled={!isAdmin}
              value={form.supportEmail}
              onChange={(e) => setForm({ ...form, supportEmail: e.target.value })}
            />
          </div>
          <div>
            <label className="tf-label">Deadline Alert Window (hours)</label>
            <input
              type="number"
              min={1}
              max={336}
              className="tf-input"
              disabled={!isAdmin}
              value={form.deadlineWarningHours}
              onChange={(e) =>
                setForm({ ...form, deadlineWarningHours: Number(e.target.value) })
              }
            />
          </div>
          <div>
            <label className="tf-label">Default Stage SLA (hours)</label>
            <input
              type="number"
              min={1}
              max={720}
              className="tf-input"
              disabled={!isAdmin}
              value={form.defaultSlaHours}
              onChange={(e) => setForm({ ...form, defaultSlaHours: Number(e.target.value) })}
            />
          </div>
        </div>

        <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
          <input
            type="checkbox"
            disabled={!isAdmin}
            checked={form.allowPublicRegistration}
            onChange={(e) =>
              setForm({ ...form, allowPublicRegistration: e.target.checked })
            }
            className="mt-0.5 rounded border-slate-300 text-brand-600 focus:ring-brand-600"
          />
          <span>
            <strong className="text-navy-900">Allow public employee registration</strong>
            <br />
            Disabled by default for security. Even when enabled, self-registered accounts are
            strictly limited to the EMPLOYEE role.
          </span>
        </label>

        {isAdmin && (
          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="tf-btn-primary"
            >
              {saveMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Save Settings
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
