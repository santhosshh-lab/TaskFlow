import type { Response } from 'express';
import { Task, User, Workflow } from '../models';
import { AppError, asyncHandler, isValidObjectId, sendSuccess } from '../utils/errors';
import { recordAudit } from '../services/audit.service';
import type { AuthenticatedRequest } from '../types';

async function validateAndNormalizeStages(
  stages: Array<{
    order: number;
    name: string;
    description?: string;
    approverId: string;
    slaHours: number;
  }>
) {
  const sorted = [...stages].sort((a, b) => a.order - b.order);
  const normalized = sorted.map((s, idx) => ({
    order: idx + 1,
    name: s.name.trim(),
    description: (s.description ?? '').trim(),
    approverId: s.approverId,
    slaHours: s.slaHours,
  }));

  const approverIds = normalized.map((s) => s.approverId);
  const approvers = await User.find({ _id: { $in: approverIds } }).select('_id name isActive').lean();
  const approverMap = new Map(approvers.map((u) => [String(u._id), u]));

  for (const stage of normalized) {
    const approver = approverMap.get(stage.approverId);
    if (!approver) {
      throw new AppError(
        400,
        `Approver for stage "${stage.name}" does not exist`,
        'APPROVER_NOT_FOUND'
      );
    }
    if (!approver.isActive) {
      throw new AppError(
        400,
        `Approver "${approver.name}" for stage "${stage.name}" is inactive`,
        'APPROVER_INACTIVE'
      );
    }
  }

  return normalized;
}

export const listWorkflows = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { activeOnly } = req.query as { activeOnly?: string };
  const filter: Record<string, unknown> = {};
  if (activeOnly === 'true' || req.user!.role !== 'ADMIN') {
    filter.isActive = true;
  }

  const workflows = await Workflow.find(filter)
    .populate('stages.approverId', 'name email role department jobTitle isActive')
    .populate('createdBy', 'name email')
    .sort({ createdAt: -1 })
    .lean();

  const data = workflows.map((wf) => ({
    ...wf,
    id: String(wf._id),
    _id: undefined,
    __v: undefined,
    stages: wf.stages.map((s: Record<string, unknown>) => ({
      ...s,
      approver:
        s.approverId && typeof s.approverId === 'object'
          ? {
              id: String((s.approverId as { _id: unknown })._id),
              name: (s.approverId as { name: string }).name,
              email: (s.approverId as { email: string }).email,
              role: (s.approverId as { role: string }).role,
              department: (s.approverId as { department: string }).department,
            }
          : null,
      approverId:
        s.approverId && typeof s.approverId === 'object'
          ? String((s.approverId as { _id: unknown })._id)
          : String(s.approverId),
    })),
  }));

  return sendSuccess(res, data);
});

export const getWorkflowById = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, 'Invalid workflow ID', 'INVALID_ID');

  const wf = await Workflow.findById(id)
    .populate('stages.approverId', 'name email role department jobTitle isActive')
    .populate('createdBy', 'name email')
    .lean();

  if (!wf) throw new AppError(404, 'Workflow not found', 'WORKFLOW_NOT_FOUND');

  const taskCount = await Task.countDocuments({ workflowId: id });
  return sendSuccess(res, {
    ...wf,
    id: String(wf._id),
    _id: undefined,
    __v: undefined,
    taskCount,
    stages: wf.stages.map((s: Record<string, unknown>) => ({
      ...s,
      approver:
        s.approverId && typeof s.approverId === 'object'
          ? {
              id: String((s.approverId as { _id: unknown })._id),
              name: (s.approverId as { name: string }).name,
              email: (s.approverId as { email: string }).email,
              role: (s.approverId as { role: string }).role,
              department: (s.approverId as { department: string }).department,
            }
          : null,
      approverId:
        s.approverId && typeof s.approverId === 'object'
          ? String((s.approverId as { _id: unknown })._id)
          : String(s.approverId),
    })),
  });
});

export const createWorkflow = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { name, description, category, isActive, allowSelfApproval, stages } = req.body;
  const normalizedStages = await validateAndNormalizeStages(stages);

  const wf = await Workflow.create({
    name,
    description,
    category,
    isActive,
    allowSelfApproval,
    stages: normalizedStages,
    createdBy: req.user!.id,
    updatedBy: req.user!.id,
    version: 1,
  });

  await recordAudit({
    actor: req.user!,
    action: 'WORKFLOW_CREATED',
    entityType: 'WORKFLOW',
    entityId: String(wf._id),
    summary: `${req.user!.name} created workflow "${wf.name}" with ${wf.stages.length} stage(s)`,
    metadata: { stageCount: wf.stages.length, category: wf.category },
  });

  return sendSuccess(res, wf.toJSON(), 201);
});

export const updateWorkflow = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, 'Invalid workflow ID', 'INVALID_ID');

  const wf = await Workflow.findById(id);
  if (!wf) throw new AppError(404, 'Workflow not found', 'WORKFLOW_NOT_FOUND');

  const { name, description, category, isActive, allowSelfApproval, stages } = req.body;
  if (name !== undefined) wf.name = name;
  if (description !== undefined) wf.description = description;
  if (category !== undefined) wf.category = category;
  if (isActive !== undefined) wf.isActive = isActive;
  if (allowSelfApproval !== undefined) wf.allowSelfApproval = allowSelfApproval;
  if (stages !== undefined) {
    wf.stages = (await validateAndNormalizeStages(stages)) as unknown as typeof wf.stages;
    wf.version += 1;
  }
  wf.updatedBy = req.user!.id as unknown as typeof wf.updatedBy;
  await wf.save();

  await recordAudit({
    actor: req.user!,
    action: 'WORKFLOW_UPDATED',
    entityType: 'WORKFLOW',
    entityId: String(wf._id),
    summary: `${req.user!.name} updated workflow "${wf.name}" (v${wf.version})`,
    metadata: { version: wf.version, isActive: wf.isActive },
  });

  return sendSuccess(res, wf.toJSON());
});

export const deleteWorkflow = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, 'Invalid workflow ID', 'INVALID_ID');

  const wf = await Workflow.findById(id);
  if (!wf) throw new AppError(404, 'Workflow not found', 'WORKFLOW_NOT_FOUND');

  const linkedTasks = await Task.countDocuments({ workflowId: id });
  if (linkedTasks > 0) {
    throw new AppError(
      409,
      `Cannot delete workflow because ${linkedTasks} task(s) reference it. Deactivate it instead.`,
      'WORKFLOW_IN_USE'
    );
  }

  await Workflow.deleteOne({ _id: id });

  await recordAudit({
    actor: req.user!,
    action: 'WORKFLOW_DELETED',
    entityType: 'WORKFLOW',
    entityId: id,
    summary: `${req.user!.name} deleted workflow "${wf.name}"`,
  });

  return sendSuccess(res, { message: 'Workflow deleted successfully' });
});
