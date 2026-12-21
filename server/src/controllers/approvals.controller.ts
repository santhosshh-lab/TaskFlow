import type { Response } from 'express';
import { Approval } from '../models';
import { AppError, asyncHandler, isValidObjectId, sendSuccess } from '../utils/errors';
import {
  approveStage,
  rejectStage,
  requestChangesOnStage,
  resubmitFromApproval,
} from '../services/approval.service';
import type { AuthenticatedRequest } from '../types';

export const getApprovalInbox = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { status = 'PENDING', scope = 'mine' } = req.query as {
    status?: string;
    scope?: string;
  };

  const filter: Record<string, unknown> = {};
  if (scope === 'all' && req.user!.role === 'ADMIN') {
    // Admin can inspect all organization approvals
  } else {
    filter.reviewerId = req.user!.id;
  }

  if (status && status !== 'ALL') {
    filter.status = status;
  }

  const approvals = await Approval.find(filter)
    .populate({
      path: 'taskId',
      select: 'title taskCode status priority deadline description createdBy assignedTo currentStageOrder workflowSnapshot submissionRound',
      populate: [
        { path: 'createdBy', select: 'name email department' },
        { path: 'assignedTo', select: 'name email department' },
      ],
    })
    .populate('reviewerId', 'name email role department')
    .populate('decidedBy', 'name email role')
    .sort({ status: 1, dueAt: 1, createdAt: -1 })
    .lean();

  const data = approvals
    .filter((a) => Boolean(a.taskId))
    .map((a) => {
      const task = a.taskId as unknown as Record<string, unknown>;
      const rev = a.reviewerId as unknown as { _id: unknown; name: string; email: string; role: string } | null;
      const dec = a.decidedBy as unknown as { _id: unknown; name: string; email: string } | null;
      return {
        id: String(a._id),
        stageOrder: a.stageOrder,
        stageName: a.stageName,
        submissionRound: a.submissionRound,
        status: a.status,
        comment: a.comment,
        dueAt: a.dueAt,
        decidedAt: a.decidedAt,
        createdAt: a.createdAt,
        reviewer:
          rev && typeof rev === 'object' && '_id' in rev
            ? {
                id: String(rev._id),
                name: rev.name,
                email: rev.email,
                role: rev.role,
              }
            : null,
        decidedByUser:
          dec && typeof dec === 'object' && '_id' in dec
            ? {
                id: String(dec._id),
                name: dec.name,
                email: dec.email,
              }
            : null,
        task: {
          id: String(task._id),
          title: task.title,
          taskCode: task.taskCode,
          status: task.status,
          priority: task.priority,
          deadline: task.deadline,
          description: task.description,
          currentStageOrder: task.currentStageOrder,
          totalStages:
            (task.workflowSnapshot as { stages?: unknown[] } | undefined)?.stages?.length ?? 0,
          workflowName:
            (task.workflowSnapshot as { workflowName?: string } | undefined)?.workflowName ?? '',
          createdBy:
            task.createdBy && typeof task.createdBy === 'object'
              ? {
                  id: String((task.createdBy as { _id: unknown })._id),
                  name: (task.createdBy as { name: string }).name,
                  email: (task.createdBy as { email: string }).email,
                  department: (task.createdBy as { department: string }).department,
                }
              : null,
          assignedTo:
            task.assignedTo && typeof task.assignedTo === 'object'
              ? {
                  id: String((task.assignedTo as { _id: unknown })._id),
                  name: (task.assignedTo as { name: string }).name,
                }
              : null,
        },
      };
    });

  return sendSuccess(res, data);
});

export const approve = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, 'Invalid approval ID', 'INVALID_ID');
  const { comment } = req.body as { comment?: string };
  const result = await approveStage(id, req.user!, comment ?? '');
  return sendSuccess(res, result);
});

export const reject = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, 'Invalid approval ID', 'INVALID_ID');
  const { reason } = req.body as { reason: string };
  const result = await rejectStage(id, req.user!, reason);
  return sendSuccess(res, result);
});

export const requestChanges = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, 'Invalid approval ID', 'INVALID_ID');
  const { comment } = req.body as { comment: string };
  const result = await requestChangesOnStage(id, req.user!, comment);
  return sendSuccess(res, result);
});

export const resubmit = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, 'Invalid approval ID', 'INVALID_ID');
  const { note } = req.body as { note?: string };
  const result = await resubmitFromApproval(id, req.user!, note ?? '');
  return sendSuccess(res, result);
});
