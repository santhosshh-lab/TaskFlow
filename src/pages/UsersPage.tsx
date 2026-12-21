import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit3, Loader2, Plus, Search, UserCheck, UserX } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { PageHeader } from '@/components/ui/PageHeader';
import { Avatar } from '@/components/ui/Avatar';
import { RoleBadge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { PageLoader } from '@/components/ui/EmptyState';
import { cn, extractErrorMessage, formatDate } from '@/utils/format';
import type { Role, User } from '@/types';

export function UsersPage() {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [formState, setFormState] = useState({
    name: '',
    email: '',
    password: '',
    role: 'EMPLOYEE' as Role,
    department: 'General',
    jobTitle: 'Team Member',
  });

  const { data: users = [], isLoading } = useQuery({
    queryKey: ['admin-users', search, roleFilter],
    queryFn: async () => {
      const params: Record<string, string> = { limit: '100' };
      if (search.trim()) params.search = search.trim();
      if (roleFilter) params.role = roleFilter;
      const res = await api.get('/users', { params });
      return res.data.data as User[];
    },
  });

  const openCreate = () => {
    setEditing(null);
    setFormState({
      name: '',
      email: '',
      password: '',
      role: 'EMPLOYEE',
      department: 'Product',
      jobTitle: 'Team Member',
    });
    setModalOpen(true);
  };

  const openEdit = (u: User) => {
    setEditing(u);
    setFormState({
      name: u.name,
      email: u.email,
      password: '',
      role: u.role,
      department: u.department,
      jobTitle: u.jobTitle,
    });
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editing) {
        const payload: Record<string, unknown> = {
          name: formState.name,
          role: formState.role,
          department: formState.department,
          jobTitle: formState.jobTitle,
        };
        if (formState.password.trim()) payload.password = formState.password.trim();
        return api.patch(`/users/${editing.id}`, payload);
      }
      return api.post('/users', formState);
    },
    onSuccess: () => {
      toast.success(editing ? 'User updated' : 'User created');
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['users-picker'] });
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const statusMutation = useMutation({
    mutationFn: async (u: User) =>
      api.patch(`/users/${u.id}/status`, { isActive: !u.isActive }),
    onSuccess: (_res, u) => {
      toast.success(`${u.name} ${u.isActive ? 'deactivated' : 'activated'}`);
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['users-picker'] });
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Users & roles"
        description="Provision accounts, assign RBAC roles, and manage organization access."
        meta={
          <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 tabular-nums">
            {users.length}
          </span>
        }
        actions={
          <button type="button" onClick={openCreate} className="tf-btn-primary">
            <Plus className="h-3.5 w-3.5" />
            Add user
          </button>
        }
      />

      <div className="flex flex-col gap-2 rounded-lg border border-zinc-200 bg-zinc-50/60 p-2.5 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            placeholder="Search by name, email, or department..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="tf-input pl-8"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="tf-select sm:w-44"
        >
          <option value="">All roles</option>
          <option value="ADMIN">Admin</option>
          <option value="REVIEWER">Reviewer</option>
          <option value="EMPLOYEE">Employee</option>
        </select>
      </div>

      {isLoading ? (
        <PageLoader label="Loading directory..." />
      ) : (
        <div className="tf-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse">
              <thead>
                <tr>
                  <th className="tf-table-th">Member</th>
                  <th className="tf-table-th w-[120px]">Role</th>
                  <th className="tf-table-th w-[190px]">Department / Title</th>
                  <th className="tf-table-th w-[110px]">Status</th>
                  <th className="tf-table-th w-[130px]">Last sign-in</th>
                  <th className="tf-table-th w-[100px] text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {users.map((u) => (
                  <tr key={u.id} className="transition-colors hover:bg-zinc-50/90">
                    <td className="tf-table-td">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={u.name} size="md" />
                        <div className="min-w-0 leading-tight">
                          <p className="truncate font-medium text-zinc-900">{u.name}</p>
                          <p className="truncate text-[12px] text-zinc-500">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="tf-table-td">
                      <RoleBadge role={u.role} />
                    </td>
                    <td className="tf-table-td leading-tight">
                      <p className="text-zinc-800">{u.department}</p>
                      <p className="text-[11px] text-zinc-400">{u.jobTitle}</p>
                    </td>
                    <td className="tf-table-td">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium',
                          u.isActive
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-zinc-200 bg-zinc-100 text-zinc-600'
                        )}
                      >
                        <span
                          className={cn(
                            'h-1.5 w-1.5 rounded-full',
                            u.isActive ? 'bg-emerald-500' : 'bg-zinc-400'
                          )}
                        />
                        {u.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="tf-table-td text-[12px] text-zinc-500 tabular-nums">
                      {u.lastLoginAt ? formatDate(u.lastLoginAt) : 'Never'}
                    </td>
                    <td className="tf-table-td">
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(u)}
                          className="tf-btn-ghost p-1.5"
                          title="Edit user"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={u.id === currentUser?.id}
                          onClick={() => statusMutation.mutate(u)}
                          className={cn(
                            'rounded-md p-1.5 transition-colors disabled:opacity-30',
                            u.isActive
                              ? 'text-zinc-500 hover:bg-red-50 hover:text-red-600'
                              : 'text-emerald-600 hover:bg-emerald-50'
                          )}
                          title={u.isActive ? 'Deactivate user' : 'Activate user'}
                        >
                          {u.isActive ? (
                            <UserX className="h-3.5 w-3.5" />
                          ) : (
                            <UserCheck className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit user — ${editing.name}` : 'Add user'}
        description="Role assignments are logged in the audit trail and enforced on the API."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="tf-label">Full name *</label>
            <input
              className="tf-input"
              value={formState.name}
              onChange={(e) => setFormState({ ...formState, name: e.target.value })}
              required
            />
          </div>
          {!editing && (
            <div>
              <label className="tf-label">Email address *</label>
              <input
                type="email"
                className="tf-input"
                value={formState.email}
                onChange={(e) => setFormState({ ...formState, email: e.target.value })}
                required
              />
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="tf-label">Role *</label>
              <select
                className="tf-select"
                value={formState.role}
                onChange={(e) => setFormState({ ...formState, role: e.target.value as Role })}
              >
                <option value="EMPLOYEE">Employee</option>
                <option value="REVIEWER">Reviewer</option>
                <option value="ADMIN">Admin</option>
              </select>
            </div>
            <div>
              <label className="tf-label">
                {editing ? 'Reset password (optional)' : 'Initial password *'}
              </label>
              <input
                type="password"
                className="tf-input"
                minLength={editing ? undefined : 8}
                placeholder={editing ? 'Leave blank to keep' : 'Minimum 8 characters'}
                value={formState.password}
                onChange={(e) => setFormState({ ...formState, password: e.target.value })}
                required={!editing}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="tf-label">Department</label>
              <input
                className="tf-input"
                value={formState.department}
                onChange={(e) => setFormState({ ...formState, department: e.target.value })}
              />
            </div>
            <div>
              <label className="tf-label">Job title</label>
              <input
                className="tf-input"
                value={formState.jobTitle}
                onChange={(e) => setFormState({ ...formState, jobTitle: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-zinc-200 pt-3.5">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="tf-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="tf-btn-primary"
            >
              {saveMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {editing ? 'Save changes' : 'Create user'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
