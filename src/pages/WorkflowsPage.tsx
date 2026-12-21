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
        name: 'Manager Approval',
        description: '',
        approverId: usersList.find((u) => u.role === 'REVIEWER')?.id ?? usersList[0]?.id ?? '',
        slaHours: 24,
      },
      {
        name: 'Final Approval',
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
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-zinc-100">Workflows</h2>
          <p className="text-sm text-zinc-400">
            Configure sequential multi-stage approval pipelines with per-stage SLA deadlines.
          </p>
        </div>
        {isAdmin && (
          <button type="button" onClick={openCreate} className="tf-btn-primary">
            <Plus className="h-4 w-4" />
            Create Workflow
          </button>
        )}
      </div>

      {isLoading ? (
        <PageLoader label="Loading workflows..." />
      ) : workflows.length === 0 ? (
        <EmptyState
          icon={GitBranch}
          title="No workflows configured"
          description="Admins can create configurable multi-stage approval pipelines for tasks."
          action={
            isAdmin ? (
              <button type="button" onClick={openCreate} className="tf-btn-primary">
                <Plus className="h-4 w-4" />
                Create First Workflow
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          {workflows.map((wf) => (
            <div key={wf.id} className="tf-card-interactive p-5 flex flex-col justify-between gap-4 animate-fade-up">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-zinc-100">{wf.name}</h3>
                      <span
                        className={cn(
                          'rounded-full border px-2 py-0.5 text-[11px] font-medium',
                          wf.isActive
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                            : 'border-zinc-800 bg-zinc-800/80 text-zinc-400'
                        )}
                      >
                        {wf.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-zinc-400">
                      {wf.category} · Version {wf.version} · {wf.stages.length} stage
                      {wf.stages.length === 1 ? '' : 's'}
                    </p>
                  </div>
                  {isAdmin && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(wf)}
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800/80 hover:text-zinc-100"
                        title="Edit workflow"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleActiveMutation.mutate(wf)}
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800/80 hover:text-zinc-100"
                        title={wf.isActive ? 'Deactivate' : 'Activate'}
                      >
                        <Power className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`Delete workflow "${wf.name}"?`)) {
                            deleteMutation.mutate(wf.id);
                          }
                        }}
                        className="rounded-lg p-1.5 text-zinc-500 hover:bg-red-500/10 hover:text-red-400"
                        title="Delete workflow"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
                {wf.description && (
                  <p className="mt-2 text-sm text-zinc-400">{wf.description}</p>
                )}
              </div>

              {/* Visual Stage Pipeline */}
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900/60 p-3">
                {[...wf.stages]
                  .sort((a, b) => a.order - b.order)
                  .map((stage, idx, arr) => (
                    <div key={stage.order} className="flex items-center gap-2">
                      <div className="rounded-lg border border-zinc-800 bg-[#111114] px-3 py-2 shadow-sm">
                        <p className="text-[10px] font-semibold uppercase text-emerald-400">
                          Stage {stage.order} · {stage.slaHours}h SLA
                        </p>
                        <p className="text-xs font-semibold text-zinc-100">{stage.name}</p>
                        <p className="text-[11px] text-zinc-400">
                          {stage.approver?.name ?? 'Assigned reviewer'}
                        </p>
                      </div>
                      {idx < arr.length - 1 && (
                        <ArrowRight className="h-4 w-4 shrink-0 text-zinc-500" />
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
        title={editingWorkflow ? 'Edit Workflow' : 'Create Approval Workflow'}
        description="Existing submitted tasks retain their original workflow snapshot."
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
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="tf-label">Workflow Name *</label>
              <input
                className="tf-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Vendor Contract Review"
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
              placeholder="When should employees use this workflow?"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={allowSelfApproval}
              onChange={(e) => setAllowSelfApproval(e.target.checked)}
              className="rounded border-zinc-700 text-emerald-400 focus:ring-emerald-500/30"
            />
            Allow requesters to approve their own submissions (disabled by default for compliance)
          </label>

          {/* Dynamic Stages */}
          <div className="space-y-3 border-t border-zinc-800 pt-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-zinc-100">
                Sequential Approval Stages ({stages.length})
              </h4>
              <button
                type="button"
                onClick={() =>
                  setStages([
                    ...stages,
                    {
                      name: `Stage ${stages.length + 1} Approval`,
                      description: '',
                      approverId: usersList[0]?.id ?? '',
                      slaHours: 24,
                    },
                  ])
                }
                className="tf-btn-secondary py-1 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Stage
              </button>
            </div>

            {stages.map((stage, idx) => (
              <div
                key={idx}
                className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-emerald-300">
                    Stage {idx + 1}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveStage(idx, -1)}
                      className="rounded p-1 text-zinc-400 hover:bg-zinc-700 disabled:opacity-30"
                      title="Move up"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === stages.length - 1}
                      onClick={() => moveStage(idx, 1)}
                      className="rounded p-1 text-zinc-400 hover:bg-zinc-700 disabled:opacity-30"
                      title="Move down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={stages.length <= 1}
                      onClick={() => setStages(stages.filter((_, i) => i !== idx))}
                      className="rounded p-1 text-red-400 hover:bg-red-500/20 disabled:opacity-30"
                      title="Remove stage"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="tf-label">Stage Name *</label>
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
                      className="tf-input"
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
                    <label className="tf-label">SLA Deadline (hours)</label>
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
              {editingWorkflow ? 'Save Workflow' : 'Create Workflow'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
