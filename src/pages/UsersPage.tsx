import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit3, Loader2, Plus, Search, Shield, UserCheck, UserX } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { RoleBadge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { PageLoader } from '@/components/ui/EmptyState';
import { cn, extractErrorMessage, formatDate, getInitials } from '@/utils/format';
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
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-zinc-100">User Management</h2>
          <p className="text-sm text-zinc-400">
            Provision accounts, assign roles, and manage active organization access.
          </p>
        </div>
        <button type="button" onClick={openCreate} className="tf-btn-primary">
          <Plus className="h-4 w-4" />
          Add User
        </button>
      </div>

      <div className="tf-card p-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            placeholder="Search by name, email, department..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="tf-input pl-9"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="tf-input sm:w-48"
        >
          <option value="">All Roles</option>
          <option value="ADMIN">Admin</option>
          <option value="REVIEWER">Reviewer</option>
          <option value="EMPLOYEE">Employee</option>
        </select>
      </div>

      {isLoading ? (
        <PageLoader label="Loading users..." />
      ) : (
        <div className="tf-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="border-b border-zinc-800 bg-zinc-900/70 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Last Login</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-zinc-900/60">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-xs font-semibold text-zinc-100 uppercase">
                          {getInitials(u.name)}
                        </div>
                        <div>
                          <p className="font-medium text-zinc-100">{u.name}</p>
                          <p className="text-xs text-zinc-400">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <RoleBadge role={u.role} />
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-zinc-200">{u.department}</p>
                      <p className="text-xs text-zinc-500">{u.jobTitle}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium',
                          u.isActive
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                            : 'border-red-500/30 bg-red-500/10 text-red-300'
                        )}
                      >
                        <span
                          className={cn(
                            'h-1.5 w-1.5 rounded-full',
                            u.isActive ? 'bg-emerald-500' : 'bg-red-500'
                          )}
                        />
                        {u.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-zinc-400">
                      {u.lastLoginAt ? formatDate(u.lastLoginAt) : 'Never'}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(u)}
                          className="rounded-lg border border-zinc-800 p-1.5 text-zinc-400 hover:bg-zinc-800/80"
                          title="Edit user"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={u.id === currentUser?.id}
                          onClick={() => statusMutation.mutate(u)}
                          className={cn(
                            'rounded-lg border p-1.5 disabled:opacity-30',
                            u.isActive
                              ? 'border-red-500/30 text-red-400 hover:bg-red-500/10'
                              : 'border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10'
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
        title={editing ? `Edit User — ${editing.name}` : 'Create New User'}
        description="Role assignments are audited and enforced on the backend API."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="tf-label">Full Name *</label>
            <input
              className="tf-input"
              value={formState.name}
              onChange={(e) => setFormState({ ...formState, name: e.target.value })}
              required
            />
          </div>
          {!editing && (
            <div>
              <label className="tf-label">Email *</label>
              <input
                type="email"
                className="tf-input"
                value={formState.email}
                onChange={(e) => setFormState({ ...formState, email: e.target.value })}
                required
              />
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="tf-label">
                <Shield className="mr-1 inline h-3 w-3" />
                Role *
              </label>
              <select
                className="tf-input"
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
                {editing ? 'Reset Password (optional)' : 'Initial Password *'}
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
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="tf-label">Department</label>
              <input
                className="tf-input"
                value={formState.department}
                onChange={(e) => setFormState({ ...formState, department: e.target.value })}
              />
            </div>
            <div>
              <label className="tf-label">Job Title</label>
              <input
                className="tf-input"
                value={formState.jobTitle}
                onChange={(e) => setFormState({ ...formState, jobTitle: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-zinc-800/70 pt-4">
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
              {saveMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              {editing ? 'Save Changes' : 'Create User'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
