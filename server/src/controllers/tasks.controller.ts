import type { Response } from 'express';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Approval, AuditLog, Comment, Task, User, Workflow } from '../models';
import { AppError, asyncHandler, isValidObjectId, parsePagination, sendSuccess } from '../utils/errors';
import { recordAudit } from '../services/audit.service';
import { createNotification } from '../services/notification.service';
import { submitTaskForApproval } from '../services/approval.service';
import type { AuthenticatedRequest, TaskStatus } from '../types';

function serializeRef(ref: unknown) {
  if (!ref) return null;
  if (typeof ref === 'object' && '_id' in ref) {
    const r = ref as Record<string, unknown>;
    return {
      id: String(r._id),
      ...(r.name ? { name: r.name } : {}),
      ...(r.email ? { email: r.email } : {}),
      ...(r.role ? { role: r.role } : {}),
      ...(r.department ? { department: r.department } : {}),
      ...(r.jobTitle ? { jobTitle: r.jobTitle } : {}),
    };
  }
  return String(ref);
}

function serializeTask(t: Record<string, unknown>) {
  return {
    ...t,
    id: String(t._id),
    _id: undefined,
    __v: undefined,
    createdBy: serializeRef(t.createdBy),
    assignedTo: serializeRef(t.assignedTo),
    currentReviewerId: serializeRef(t.currentReviewerId),
    workflowId: serializeRef(t.workflowId),
  };
}

function canViewTask(
  task: {
    createdBy: unknown;
    assignedTo: unknown;
    currentReviewerId?: unknown;
    workflowSnapshot?: { stages?: Array<{ approverId: unknown }> } | null;
  },
  user: AuthenticatedRequest['user']
): boolean {
  if (!user) return false;
  if (user.role === 'ADMIN') return true;
  const uid = user.id;
  if (String(task.createdBy) === uid || String(task.assignedTo) === uid) return true;
  if (task.currentReviewerId && String(task.currentReviewerId) === uid) return true;
  if (task.workflowSnapshot?.stages?.some((s) => String(s.approverId) === uid)) return true;
  return false;
}

const PRIORITY_RANK_MAP = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };

async function generateTaskCode(): Promise<string> {
  const count = await Task.estimatedDocumentCount();
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `TF-${String(count + 101).padStart(3, '0')}-${suffix}`;
}

export const listTasks = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const {
    search,
    status,
    priority,
    assignedTo,
    workflowId,
    deadlineFrom,
    deadlineTo,
    overdueOnly,
    sortBy = 'createdAt',
    sortOrder = 'desc',
  } = req.query as Record<string, string | undefined>;

  const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>, 20, 100);
  const filter: Record<string, unknown> = {};

  // Role-based scoping (cast to ObjectId so both find() and aggregate() match accurately)
  const uid = new mongoose.Types.ObjectId(req.user!.id);
  if (req.user!.role === 'EMPLOYEE') {
    filter.$or = [{ createdBy: uid }, { assignedTo: uid }];
  } else if (req.user!.role === 'REVIEWER') {
    filter.$or = [
      { createdBy: uid },
      { assignedTo: uid },
      { currentReviewerId: uid },
      { 'workflowSnapshot.stages.approverId': uid },
    ];
  }

  if (status) {
    const statuses = status
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    filter.status = statuses.length === 1 ? statuses[0] : { $in: statuses };
  }
  if (priority) filter.priority = priority;
  if (assignedTo) filter.assignedTo = new mongoose.Types.ObjectId(assignedTo);
  if (workflowId) filter.workflowId = new mongoose.Types.ObjectId(workflowId);

  if (deadlineFrom || deadlineTo || overdueOnly === 'true') {
    const deadlineFilter: Record<string, Date> = {};
    if (deadlineFrom) deadlineFilter.$gte = new Date(deadlineFrom);
    if (deadlineTo) deadlineFilter.$lte = new Date(deadlineTo);
    if (overdueOnly === 'true') {
      deadlineFilter.$lt = new Date();
      if (!status) {
        filter.status = { $in: ['DRAFT', 'PENDING_APPROVAL', 'IN_REVIEW', 'CHANGES_REQUESTED'] };
      }
    }
    filter.deadline = deadlineFilter;
  }

  if (search && search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const searchClause = { $or: [{ title: regex }, { taskCode: regex }, { description: regex }] };
    if (filter.$or) {
      filter.$and = [{ $or: filter.$or }, searchClause];
      delete filter.$or;
    } else {
      filter.$or = searchClause.$or;
    }
  }

  const direction = sortOrder === 'asc' ? 1 : -1;

  let tasks: Record<string, unknown>[];
  let total: number;

  if (sortBy === 'priority') {
    // Use aggregation for semantic priority ordering (LOW < MEDIUM < HIGH < CRITICAL)
    const pipeline: mongoose.PipelineStage[] = [
      { $match: filter },
      {
        $addFields: {
          priorityRank: {
            $switch: {
              branches: [
                { case: { $eq: ['$priority', 'CRITICAL'] }, then: 4 },
                { case: { $eq: ['$priority', 'HIGH'] }, then: 3 },
                { case: { $eq: ['$priority', 'MEDIUM'] }, then: 2 },
              ],
              default: 1,
            },
          },
        },
      },
      { $sort: { priorityRank: direction, createdAt: -1 } },
      { $skip: skip },
      { $limit: limit },
    ];
    const [rawTasks, count] = await Promise.all([
      Task.aggregate(pipeline),
      Task.countDocuments(filter),
    ]);
    const populated = await Task.populate(rawTasks, [
      { path: 'createdBy', select: 'name email role department' },
      { path: 'assignedTo', select: 'name email role department' },
      { path: 'currentReviewerId', select: 'name email role department' },
      { path: 'workflowId', select: 'name category isActive' },
    ]);
    tasks = populated as unknown as Record<string, unknown>[];
    total = count;
  } else {
    const sortField = ['createdAt', 'deadline', 'updatedAt', 'title'].includes(sortBy)
      ? sortBy
      : 'createdAt';
    const [rawTasks, count] = await Promise.all([
      Task.find(filter)
        .populate('createdBy', 'name email role department')
        .populate('assignedTo', 'name email role department')
        .populate('currentReviewerId', 'name email role department')
        .populate('workflowId', 'name category isActive')
        .sort({ [sortField]: direction })
        .skip(skip)
        .limit(limit)
        .lean(),
      Task.countDocuments(filter),
    ]);
    tasks = rawTasks as unknown as Record<string, unknown>[];
    total = count;
  }

  return sendSuccess(res, tasks.map(serializeTask), 200, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1,
    priorityRanks: PRIORITY_RANK_MAP,
  });
});

export const createTask = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const {
    title,
    description,
    priority,
    deadline,
    assignedTo,
    workflowId,
    tags,
    submitImmediately,
  } = req.body as {
    title: string;
    description: string;
    priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    deadline: Date;
    assignedTo?: string;
    workflowId?: string | null;
    tags?: string[];
    submitImmediately?: boolean;
  };

  const assigneeId = assignedTo || req.user!.id;
  const assignee = await User.findById(assigneeId).select('_id name isActive').lean();
  if (!assignee || !assignee.isActive) {
    throw new AppError(400, 'Assigned user not found or inactive', 'INVALID_ASSIGNEE');
  }

  if (workflowId) {
    const wf = await Workflow.findById(workflowId).select('_id isActive').lean();
    if (!wf || !wf.isActive) {
      throw new AppError(400, 'Selected workflow not found or inactive', 'INVALID_WORKFLOW');
    }
  }

  const taskCode = await generateTaskCode();
  const task = await Task.create({
    title,
    description,
    taskCode,
    priority,
    deadline,
    status: 'DRAFT',
    createdBy: req.user!.id,
    assignedTo: assigneeId,
    workflowId: workflowId || null,
    tags: tags ?? [],
  });

  await recordAudit({
    actor: req.user!,
    action: 'TASK_CREATED',
    entityType: 'TASK',
    entityId: String(task._id),
    summary: `${req.user!.name} created task "${task.title}" (${task.taskCode})`,
    metadata: { priority: task.priority, assignedTo: assigneeId, workflowId: workflowId ?? null },
  });

  if (assigneeId !== req.user!.id) {
    await createNotification({
      userId: assigneeId,
      type: 'TASK_ASSIGNED',
      title: `Task assigned: ${task.taskCode}`,
      message: `${req.user!.name} assigned you "${task.title}".`,
      entityType: 'TASK',
      entityId: task._id,
      link: `/tasks/${String(task._id)}`,
    });
  }

  if (submitImmediately && workflowId) {
    await submitTaskForApproval(String(task._id), req.user!);
  }

  const hydrated = await Task.findById(task._id)
    .populate('createdBy', 'name email role department')
    .populate('assignedTo', 'name email role department')
    .populate('currentReviewerId', 'name email role department')
    .populate('workflowId', 'name category isActive')
    .lean();

  return sendSuccess(res, serializeTask(hydrated as unknown as Record<string, unknown>), 201);
});

export const getTaskById = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, 'Invalid task ID', 'INVALID_ID');

  const rawTask = await Task.findById(id).lean();
  if (!rawTask) throw new AppError(404, 'Task not found', 'TASK_NOT_FOUND');

  // Check authorization including historical approval records
  const hasApprovalAccess = await Approval.exists({ taskId: id, reviewerId: req.user!.id });
  if (!canViewTask(rawTask, req.user) && !hasApprovalAccess) {
    throw new AppError(403, 'You do not have access to this task', 'FORBIDDEN');
  }

  const [hydrated, approvals, comments, auditHistory] = await Promise.all([
    Task.findById(id)
      .populate('createdBy', 'name email role department jobTitle')
      .populate('assignedTo', 'name email role department jobTitle')
      .populate('currentReviewerId', 'name email role department jobTitle')
      .populate('workflowId', 'name category isActive version')
      .lean(),
    Approval.find({ taskId: id })
      .populate('reviewerId', 'name email role department jobTitle')
      .populate('decidedBy', 'name email role')
      .sort({ submissionRound: -1, stageOrder: 1 })
      .lean(),
    Comment.find({ taskId: id })
      .populate('authorId', 'name email role department jobTitle')
      .sort({ createdAt: 1 })
      .lean(),
    AuditLog.find({
      $or: [
        { entityType: 'TASK', entityId: id },
        { 'metadata.taskId': id },
      ],
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean(),
  ]);

  return sendSuccess(res, {
    task: serializeTask(hydrated as unknown as Record<string, unknown>),
    approvals: approvals.map((a) => ({
      ...a,
      id: String(a._id),
      _id: undefined,
      __v: undefined,
      reviewer: serializeRef(a.reviewerId),
      decidedByUser: serializeRef(a.decidedBy),
      reviewerId:
        a.reviewerId && typeof a.reviewerId === 'object'
          ? String((a.reviewerId as { _id: unknown })._id)
          : String(a.reviewerId),
    })),
    comments: comments.map((c) => ({
      ...c,
      id: String(c._id),
      _id: undefined,
      __v: undefined,
      author: serializeRef(c.authorId),
    })),
    auditHistory: auditHistory.map((log) => ({
      ...log,
      id: String(log._id),
      _id: undefined,
      __v: undefined,
    })),
  });
});

export const updateTask = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, 'Invalid task ID', 'INVALID_ID');

  const task = await Task.findById(id);
  if (!task) throw new AppError(404, 'Task not found', 'TASK_NOT_FOUND');

  const isOwner = String(task.createdBy) === req.user!.id || String(task.assignedTo) === req.user!.id;
  if (req.user!.role !== 'ADMIN' && !isOwner) {
    throw new AppError(403, 'You do not have permission to edit this task', 'FORBIDDEN');
  }

  const { title, description, priority, deadline, assignedTo, workflowId, status, tags } =
    req.body as {
      title?: string;
      description?: string;
      priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
      deadline?: Date;
      assignedTo?: string;
      workflowId?: string | null;
      status?: TaskStatus;
      tags?: string[];
    };

  // Employees can only edit core fields when in DRAFT or CHANGES_REQUESTED
  if (
    req.user!.role !== 'ADMIN' &&
    !['DRAFT', 'CHANGES_REQUESTED'].includes(task.status) &&
    (title !== undefined || description !== undefined || workflowId !== undefined)
  ) {
    throw new AppError(
      409,
      'Task details cannot be edited while it is in review or finalized',
      'TASK_LOCKED'
    );
  }

  const previousAssignee = String(task.assignedTo);
  const changedFields: string[] = [];

  if (title !== undefined && title !== task.title) {
    task.title = title;
    changedFields.push('title');
  }
  if (description !== undefined && description !== task.description) {
    task.description = description;
    changedFields.push('description');
  }
  if (priority !== undefined && priority !== task.priority) {
    task.priority = priority;
    changedFields.push('priority');
  }
  if (deadline !== undefined) {
    task.deadline = deadline;
    changedFields.push('deadline');
  }
  if (tags !== undefined) {
    task.tags = tags;
    changedFields.push('tags');
  }
  if (workflowId !== undefined) {
    if (task.status !== 'DRAFT' && req.user!.role !== 'ADMIN') {
      throw new AppError(400, 'Workflow can only be changed on draft tasks', 'TASK_LOCKED');
    }
    if (workflowId) {
      const wf = await Workflow.findById(workflowId).select('_id isActive').lean();
      if (!wf || !wf.isActive) {
        throw new AppError(400, 'Selected workflow is invalid or inactive', 'INVALID_WORKFLOW');
      }
      task.workflowId = wf._id as typeof task.workflowId;
    } else {
      task.workflowId = null;
    }
    changedFields.push('workflow');
  }

  if (assignedTo !== undefined && assignedTo !== previousAssignee) {
    const newAssignee = await User.findById(assignedTo).select('_id name isActive').lean();
    if (!newAssignee || !newAssignee.isActive) {
      throw new AppError(400, 'Assigned user not found or inactive', 'INVALID_ASSIGNEE');
    }
    task.assignedTo = newAssignee._id as typeof task.assignedTo;
    changedFields.push('assignedTo');
  }

  // Strictly control status transitions through dedicated approval endpoints
  if (status !== undefined && status !== task.status) {
    if (status === 'COMPLETED' && task.status === 'APPROVED') {
      task.status = 'COMPLETED';
      task.completedAt = new Date();
      changedFields.push('status');
    } else if (req.user!.role === 'ADMIN' && status === 'DRAFT' && task.status === 'REJECTED') {
      task.status = 'DRAFT';
      task.currentStageOrder = 0;
      task.currentReviewerId = null;
      task.workflowSnapshot = null;
      changedFields.push('status');
    } else {
      throw new AppError(
        400,
        'Approval status transitions must go through the Approval Engine endpoints',
        'INVALID_STATUS_TRANSITION'
      );
    }
  }

  task.version += 1;
  await task.save();

  const assigneeChanged = assignedTo !== undefined && assignedTo !== previousAssignee;
  await recordAudit({
    actor: req.user!,
    action: assigneeChanged ? 'TASK_ASSIGNED' : 'TASK_UPDATED',
    entityType: 'TASK',
    entityId: String(task._id),
    summary: `${req.user!.name} updated "${task.title}" (${task.taskCode}) [${changedFields.join(', ') || 'no changes'}]`,
    metadata: { changedFields, assignedTo: assigneeChanged ? assignedTo : undefined },
  });

  if (assigneeChanged && assignedTo) {
    await createNotification({
      userId: assignedTo,
      type: 'TASK_ASSIGNED',
      title: `Task assigned: ${task.taskCode}`,
      message: `${req.user!.name} assigned you "${task.title}".`,
      entityType: 'TASK',
      entityId: task._id,
      link: `/tasks/${String(task._id)}`,
    });
  }

  const hydrated = await Task.findById(task._id)
    .populate('createdBy', 'name email role department')
    .populate('assignedTo', 'name email role department')
    .populate('currentReviewerId', 'name email role department')
    .populate('workflowId', 'name category isActive')
    .lean();

  return sendSuccess(res, serializeTask(hydrated as unknown as Record<string, unknown>));
});

export const submitTask = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, 'Invalid task ID', 'INVALID_ID');
  const result = await submitTaskForApproval(id, req.user!);
  return sendSuccess(res, result);
});

export const deleteTask = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, 'Invalid task ID', 'INVALID_ID');

  const task = await Task.findById(id);
  if (!task) throw new AppError(404, 'Task not found', 'TASK_NOT_FOUND');

  const isOwner = String(task.createdBy) === req.user!.id;
  if (req.user!.role !== 'ADMIN') {
    if (!isOwner || task.status !== 'DRAFT') {
      throw new AppError(
        403,
        'Only draft tasks owned by you (or any task by an admin) can be deleted',
        'FORBIDDEN'
      );
    }
  }

  await Promise.all([
    Task.deleteOne({ _id: id }),
    Approval.deleteMany({ taskId: id }),
    Comment.deleteMany({ taskId: id }),
  ]);

  await recordAudit({
    actor: req.user!,
    action: 'TASK_DELETED',
    entityType: 'TASK',
    entityId: id,
    summary: `${req.user!.name} deleted task "${task.title}" (${task.taskCode})`,
  });

  return sendSuccess(res, { message: 'Task deleted successfully' });
});
