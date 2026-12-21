import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Edit3,
  GitBranch,
  Loader2,
  Plus,
  Power,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { PageHeader } from '@/components/ui/PageHeader';
import { Avatar } from '@/components/ui/Avatar';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, PageLoader } from '@/components/ui/EmptyState';
import { cn, extractErrorMessage } from '@/utils/format';
import type { UserSummary, Workflow } from '@/types';

interface StageDraft {
  name: string;
  description: string;
  approverId: string;
  slaHours: number;
}

export function WorkflowsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const queryClient = useQueryClient();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingWorkflow, setEditingWorkflow] = useState<Workflow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Workflow | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('General');
  const [allowSelfApproval, setAllowSelfApproval] = useState(false);
  const [stages, setStages] = useState<StageDraft[]>([]);

  const { data: workflows = [], isLoading } = useQuery({
    queryKey: ['workflows-list'],
    queryFn: async () => {
      const res = await api.get('/workflows');
      return res.data.data as Workflow[];
    },
  });

  const { data: usersList = [] } = useQuery({
    queryKey: ['users-picker'],
    queryFn: async () => {
      const res = await api.get('/users', { params: { limit: 100, isActive: 'true' } });
      return res.data.data as UserSummary[];
    },
    enabled: isAdmin,
  });

  const openCreate = () => {
    setEditingWorkflow(null);
    setName('');
    setDescription('');
    setCategory('Operations');
    setAllowSelfApproval(false);
    setStages([
      {
        name: 'Manager approval',
        description: '',
        approverId: usersList.find((u) => u.role === 'REVIEWER')?.id ?? usersList[0]?.id ?? '',
        slaHours: 24,
      },
      {
        name: 'Final approval',
        description: '',
        approverId: usersList.find((u) => u.role === 'ADMIN')?.id ?? usersList[0]?.id ?? '',
        slaHours: 24,
      },
    ]);
    setModalOpen(true);
  };

  const openEdit = (wf: Workflow) => {
    setEditingWorkflow(wf);
    setName(wf.name);
    setDescription(wf.description);
    setCategory(wf.category);
    setAllowSelfApproval(wf.allowSelfApproval);
    setStages(
      [...wf.stages]
        .sort((a, b) => a.order - b.order)
        .map((s) => ({
          name: s.name,
          description: s.description ?? '',
          approverId: s.approverId,
          slaHours: s.slaHours,
        }))
    );
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        category: category.trim() || 'General',
        allowSelfApproval,
        stages: stages.map((s, idx) => ({
          order: idx + 1,
          name: s.name.trim(),
          description: s.description.trim(),
          approverId: s.approverId,
          slaHours: Number(s.slaHours) || 24,
        })),
      };
      if (editingWorkflow) {
        return api.patch(`/workflows/${editingWorkflow.id}`, payload);
      }
      return api.post('/workflows', payload);
    },
    onSuccess: () => {
      toast.success(editingWorkflow ? 'Workflow updated' : 'Workflow created');
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['workflows-list'] });
      queryClient.invalidateQueries({ queryKey: ['workflows-active'] });
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const toggleActiveMutation = useMutation({
    mutationFn: async (wf: Workflow) =>
      api.patch(`/workflows/${wf.id}`, { isActive: !wf.isActive }),
    onSuccess: () => {
      toast.success('Workflow status updated');
      queryClient.invalidateQueries({ queryKey: ['workflows-list'] });
      queryClient.invalidateQueries({ queryKey: ['workflows-active'] });
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/workflows/${id}`),
    onSuccess: () => {
      toast.success('Workflow deleted');
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['workflows-list'] });
      queryClient.invalidateQueries({ queryKey: ['workflows-active'] });
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  const moveStage = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= stages.length) return;
    const next = [...stages];
    [next[index], next[target]] = [next[target], next[index]];
    setStages(next);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Workflows"
        description="Configure sequential multi-stage approval processes with per-stage SLA targets."
        meta={
          <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 tabular-nums">
            {workflows.length}
          </span>
        }
        actions={
          isAdmin ? (
            <button type="button" onClick={openCreate} className="tf-btn-primary">
              <Plus className="h-3.5 w-3.5" />
              New workflow
            </button>
          ) : undefined
        }
      />

      {isLoading ? (
        <PageLoader label="Loading workflows..." />
      ) : workflows.length === 0 ? (
        <EmptyState
          icon={GitBranch}
          title="No workflows configured"
          description="Administrators can create multi-stage approval pipelines for tasks."
          action={
            isAdmin ? (
              <button type="button" onClick={openCreate} className="tf-btn-primary">
                <Plus className="h-3.5 w-3.5" />
                Create workflow
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          {workflows.map((wf) => (
            <div key={wf.id} className="tf-card overflow-hidden">
              <div className="flex flex-col gap-3 border-b border-zinc-100 px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[14px] font-semibold text-zinc-900">{wf.name}</h3>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium',
                        wf.isActive
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-zinc-200 bg-zinc-100 text-zinc-600'
                      )}
                    >
                      <span
                        className={cn(
                          'h-1.5 w-1.5 rounded-full',
                          wf.isActive ? 'bg-emerald-500' : 'bg-zinc-400'
                        )}
                      />
                      {wf.isActive ? 'Active' : 'Inactive'}
                    </span>
                    <span className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600">
                      {wf.category}
                    </span>
                    <span className="font-mono text-[11px] text-zinc-400">v{wf.version}</span>
                  </div>
                  {wf.description && (
                    <p className="mt-1 text-[13px] text-zinc-500">{wf.description}</p>
                  )}
                </div>

                {isAdmin && (
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(wf)}
                      className="tf-btn-ghost p-1.5"
                      title="Edit workflow"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleActiveMutation.mutate(wf)}
                      className="tf-btn-ghost p-1.5"
                      title={wf.isActive ? 'Deactivate' : 'Activate'}
                    >
                      <Power className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(wf)}
                      className="rounded-md p-1.5 text-zinc-400 transition-colors hover:bg-red-50 hover:text-red-600"
                      title="Delete workflow"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Pipefy-style horizontal stage chain */}
              <div className="flex flex-wrap items-center gap-2 bg-zinc-50/60 px-4 py-3">
                {[...wf.stages]
                  .sort((a, b) => a.order - b.order)
                  .map((stage, idx, arr) => (
                    <div key={stage.order} className="flex items-center gap-2">
                      <div className="rounded-md border border-zinc-200 bg-white px-3 py-2 shadow-xs">
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                            Stage {stage.order}
                          </span>
                          <span className="font-mono text-[10px] text-zinc-400">
                            {stage.slaHours}h
                          </span>
                        </div>
                        <p className="mt-0.5 text-[12px] font-medium text-zinc-900">
                          {stage.name}
                        </p>
                        <div className="mt-1.5 flex items-center gap-1.5">
                          <Avatar name={stage.approver?.name} size="xs" />
                          <span className="text-[11px] text-zinc-500">
                            {stage.approver?.name ?? 'Assigned reviewer'}
                          </span>
                        </div>
                      </div>
                      {idx < arr.length - 1 && (
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                      )}
                    </div>
                  ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Workflow Builder Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingWorkflow ? 'Edit workflow' : 'New workflow'}
        description="Already-submitted tasks retain their original workflow snapshot."
        size="lg"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (stages.length === 0) {
              toast.error('Add at least one approval stage.');
              return;
            }
            if (stages.some((s) => !s.name.trim() || !s.approverId)) {
              toast.error('Every stage needs a name and an assigned approver.');
              return;
            }
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="tf-label">Workflow name *</label>
              <input
                className="tf-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Vendor contract review"
                required
              />
            </div>
            <div>
              <label className="tf-label">Category</label>
              <input
                className="tf-input"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Finance"
              />
            </div>
          </div>

          <div>
            <label className="tf-label">Description</label>
            <textarea
              rows={2}
              className="tf-input"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="When should teams use this workflow?"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-[12px] text-zinc-600">
            <input
              type="checkbox"
              checked={allowSelfApproval}
              onChange={(e) => setAllowSelfApproval(e.target.checked)}
              className="rounded border-zinc-300 text-blue-600 focus:ring-blue-600/20"
            />
            Allow requesters to approve their own submissions (disabled by default)
          </label>

          <div className="space-y-2.5 border-t border-zinc-200 pt-3.5">
            <div className="flex items-center justify-between">
              <h4 className="text-[13px] font-semibold text-zinc-900">
                Sequential stages ({stages.length})
              </h4>
              <button
                type="button"
                onClick={() =>
                  setStages([
                    ...stages,
                    {
                      name: `Stage ${stages.length + 1} approval`,
                      description: '',
                      approverId: usersList[0]?.id ?? '',
                      slaHours: 24,
                    },
                  ])
                }
                className="tf-btn-secondary py-1 text-[12px]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add stage
              </button>
            </div>

            {stages.map((stage, idx) => (
              <div
                key={idx}
                className="space-y-2.5 rounded-md border border-zinc-200 bg-zinc-50/70 p-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-zinc-600">
                    Stage {idx + 1}
                  </span>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveStage(idx, -1)}
                      className="rounded p-1 text-zinc-500 hover:bg-zinc-200/70 disabled:opacity-30"
                      title="Move up"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === stages.length - 1}
                      onClick={() => moveStage(idx, 1)}
                      className="rounded p-1 text-zinc-500 hover:bg-zinc-200/70 disabled:opacity-30"
                      title="Move down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={stages.length <= 1}
                      onClick={() => setStages(stages.filter((_, i) => i !== idx))}
                      className="rounded p-1 text-red-600 hover:bg-red-50 disabled:opacity-30"
                      title="Remove stage"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div>
                    <label className="tf-label">Stage name *</label>
                    <input
                      className="tf-input"
                      value={stage.name}
                      onChange={(e) => {
                        const next = [...stages];
                        next[idx] = { ...next[idx], name: e.target.value };
                        setStages(next);
                      }}
                      required
                    />
                  </div>
                  <div>
                    <label className="tf-label">Approver *</label>
                    <select
                      className="tf-select"
                      value={stage.approverId}
                      onChange={(e) => {
                        const next = [...stages];
                        next[idx] = { ...next[idx], approverId: e.target.value };
                        setStages(next);
                      }}
                      required
                    >
                      <option value="">Select user</option>
                      {usersList.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name} ({u.role})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="tf-label">SLA (hours)</label>
                    <input
                      type="number"
                      min={1}
                      max={720}
                      className="tf-input"
                      value={stage.slaHours}
                      onChange={(e) => {
                        const next = [...stages];
                        next[idx] = { ...next[idx], slaHours: Number(e.target.value) };
                        setStages(next);
                      }}
                      required
                    />
                  </div>
                </div>
              </div>
            ))}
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
              {editingWorkflow ? 'Save changes' : 'Create workflow'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        title="Delete workflow"
        description={`Delete "${deleteTarget?.name}"? Workflows currently referenced by tasks cannot be deleted — deactivate them instead.`}
        confirmLabel="Delete workflow"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}
