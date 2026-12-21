import mongoose, { type ClientSession, type Types } from 'mongoose';
import {
  Approval,
  Task,
  User,
  Workflow,
  type ITask,
  type ITaskWorkflowSnapshot,
} from '../models';
import type { AuthUser } from '../types';
import { AppError } from '../utils/errors';
import { withOptionalTransaction } from '../utils/transaction';
import { recordAudit } from './audit.service';
import { createNotification } from './notification.service';

async function buildWorkflowSnapshot(
  workflowId: Types.ObjectId | string,
  session: ClientSession | null
): Promise<ITaskWorkflowSnapshot> {
  const wfQuery = Workflow.findById(workflowId);
  if (session) wfQuery.session(session);
  const workflow = await wfQuery;

  if (!workflow) {
    throw new AppError(404, 'Selected workflow was not found', 'WORKFLOW_NOT_FOUND');
  }
  if (!workflow.isActive) {
    throw new AppError(400, 'Selected workflow is inactive', 'WORKFLOW_INACTIVE');
  }
  if (!workflow.stages || workflow.stages.length === 0) {
    throw new AppError(400, 'Workflow has no approval stages configured', 'WORKFLOW_EMPTY');
  }

  const approverIds = workflow.stages.map((s) => s.approverId);
  const userQuery = User.find({ _id: { $in: approverIds } }).select('_id name email isActive');
  if (session) userQuery.session(session);
  const approvers = await userQuery.lean();
  const approverMap = new Map(approvers.map((u) => [String(u._id), u]));

  const sortedStages = [...workflow.stages].sort((a, b) => a.order - b.order);

  const snapshotStages = sortedStages.map((stage) => {
    const approver = approverMap.get(String(stage.approverId));
    if (!approver) {
      throw new AppError(
        400,
        `Approver for stage "${stage.name}" no longer exists`,
        'APPROVER_NOT_FOUND'
      );
    }
    if (!approver.isActive) {
      throw new AppError(
        400,
        `Approver ${approver.name} for stage "${stage.name}" is inactive`,
        'APPROVER_INACTIVE'
      );
    }
    return {
      order: stage.order,
      name: stage.name,
      description: stage.description ?? '',
      approverId: stage.approverId,
      approverName: approver.name,
      approverEmail: approver.email,
      slaHours: stage.slaHours,
    };
  });

  return {
    workflowId: workflow._id as Types.ObjectId,
    workflowName: workflow.name,
    workflowVersion: workflow.version,
    allowSelfApproval: Boolean(workflow.allowSelfApproval),
    capturedAt: new Date(),
    stages: snapshotStages,
  };
}

export async function submitTaskForApproval(taskId: string, actor: AuthUser) {
  return withOptionalTransaction(async (session) => {
    const taskQuery = Task.findById(taskId);
    if (session) taskQuery.session(session);
    const task = await taskQuery;
    if (!task) throw new AppError(404, 'Task not found', 'TASK_NOT_FOUND');

    const isOwner = String(task.createdBy) === actor.id || String(task.assignedTo) === actor.id;
    if (actor.role !== 'ADMIN' && !isOwner) {
      throw new AppError(403, 'Only the task owner or an admin can submit this task', 'FORBIDDEN');
    }

    if (!['DRAFT', 'CHANGES_REQUESTED'].includes(task.status)) {
      throw new AppError(
        409,
        `Task cannot be submitted while in "${task.status}" status`,
        'INVALID_TRANSITION'
      );
    }

    if (!task.workflowId) {
      throw new AppError(
        400,
        'Assign a workflow to this task before submitting for approval',
        'WORKFLOW_REQUIRED'
      );
    }

    // Preserve workflow snapshot on first submission or refresh only if draft without snapshot
    const snapshot =
      task.status === 'CHANGES_REQUESTED' && task.workflowSnapshot
        ? task.workflowSnapshot
        : await buildWorkflowSnapshot(task.workflowId, session);

    const firstStage = snapshot.stages[0];
    const nextRound = (task.submissionRound ?? 0) + 1;
    const now = new Date();
    const dueAt = new Date(now.getTime() + firstStage.slaHours * 60 * 60 * 1000);

    // Atomic conditional transition guards against concurrent double-submit
    const updatedTask = await Task.findOneAndUpdate(
      {
        _id: task._id,
        status: task.status,
        submissionRound: task.submissionRound,
      },
      {
        $set: {
          status: 'PENDING_APPROVAL',
          workflowSnapshot: snapshot,
          currentStageOrder: firstStage.order,
          currentReviewerId: firstStage.approverId,
          submissionRound: nextRound,
          submittedAt: now,
          rejectionReason: null,
          changesRequestedNote: null,
        },
        $inc: { version: 1 },
      },
      { new: true, ...(session ? { session } : {}) }
    );

    if (!updatedTask) {
      throw new AppError(
        409,
        'Task was modified concurrently. Please refresh and try again.',
        'CONCURRENT_CONFLICT'
      );
    }

    const approvalDoc = {
      taskId: updatedTask._id,
      workflowId: snapshot.workflowId,
      stageOrder: firstStage.order,
      stageName: firstStage.name,
      submissionRound: nextRound,
      reviewerId: firstStage.approverId,
      status: 'PENDING',
      comment: '',
      dueAt,
    };

    const [approval] = session
      ? await Approval.create([approvalDoc], { session })
      : [await Approval.create(approvalDoc)];

    const isResubmission = task.status === 'CHANGES_REQUESTED';

    await recordAudit({
      actor,
      action: isResubmission ? 'TASK_RESUBMITTED' : 'TASK_SUBMITTED',
      entityType: 'TASK',
      entityId: String(updatedTask._id),
      summary: `${actor.name} ${isResubmission ? 'resubmitted' : 'submitted'} "${updatedTask.title}" (${updatedTask.taskCode}) to stage "${firstStage.name}" (round ${nextRound})`,
      metadata: {
        stageOrder: firstStage.order,
        stageName: firstStage.name,
        reviewerId: String(firstStage.approverId),
        submissionRound: nextRound,
      },
      session,
    });

    await createNotification({
      userId: firstStage.approverId,
      type: isResubmission ? 'TASK_RESUBMITTED' : 'APPROVAL_PENDING',
      title: isResubmission
        ? `Resubmitted for review: ${updatedTask.taskCode}`
        : `Approval required: ${updatedTask.taskCode}`,
      message: `${actor.name} submitted "${updatedTask.title}" for stage "${firstStage.name}".`,
      entityType: 'TASK',
      entityId: updatedTask._id as Types.ObjectId,
      link: `/tasks/${String(updatedTask._id)}`,
      session,
    });

    return { task: updatedTask, approval };
  });
}

function assertReviewerAuthorized(
  approvalReviewerId: Types.ObjectId,
  task: ITask,
  actor: AuthUser
) {
  const isAssignedReviewer = String(approvalReviewerId) === actor.id;
  if (!isAssignedReviewer && actor.role !== 'ADMIN') {
    throw new AppError(
      403,
      'Only the assigned reviewer can act on this approval stage',
      'NOT_ASSIGNED_REVIEWER'
    );
  }

  // Note: strict business rule — employees/owners cannot approve their own requests unless workflow explicitly enables allowSelfApproval
  const isRequester =
    String(task.createdBy) === actor.id || String(task.assignedTo) === actor.id;
  if (isRequester && !task.workflowSnapshot?.allowSelfApproval && actor.role !== 'ADMIN') {
    throw new AppError(
      403,
      'Self-approval is disabled for this workflow',
      'SELF_APPROVAL_FORBIDDEN'
    );
  }
}

export async function approveStage(approvalId: string, actor: AuthUser, comment = '') {
  return withOptionalTransaction(async (session) => {
    const approvalQuery = Approval.findById(approvalId);
    if (session) approvalQuery.session(session);
    const existing = await approvalQuery;

    if (!existing) {
      throw new AppError(404, 'Approval record not found', 'APPROVAL_NOT_FOUND');
    }

    const taskQuery = Task.findById(existing.taskId);
    if (session) taskQuery.session(session);
    const task = await taskQuery;
    if (!task) throw new AppError(404, 'Task not found', 'TASK_NOT_FOUND');

    assertReviewerAuthorized(existing.reviewerId, task, actor);

    if (existing.status !== 'PENDING') {
      throw new AppError(
        409,
        `This stage has already been processed (${existing.status})`,
        'STAGE_ALREADY_DECIDED'
      );
    }

    if (
      task.currentStageOrder !== existing.stageOrder ||
      task.submissionRound !== existing.submissionRound
    ) {
      throw new AppError(
        409,
        'Sequential stage check failed: this is not the active approval stage',
        'OUT_OF_SEQUENCE'
      );
    }

    const now = new Date();

    // Atomic conditional update ensures concurrent double-approvals can NEVER both succeed
    const updatedApproval = await Approval.findOneAndUpdate(
      { _id: existing._id, status: 'PENDING' },
      {
        $set: {
          status: 'APPROVED',
          comment: comment.trim(),
          decidedAt: now,
          decidedBy: actor.id,
        },
      },
      { new: true, ...(session ? { session } : {}) }
    );

    if (!updatedApproval) {
      throw new AppError(
        409,
        'Duplicate approval prevented: this stage was already approved',
        'CONCURRENT_APPROVAL'
      );
    }

    const stages = [...(task.workflowSnapshot?.stages ?? [])].sort((a, b) => a.order - b.order);
    const nextStage = stages.find((s) => s.order === existing.stageOrder + 1);

    if (nextStage) {
      const updatedTask = await Task.findOneAndUpdate(
        {
          _id: task._id,
          status: { $in: ['PENDING_APPROVAL', 'IN_REVIEW'] },
          currentStageOrder: existing.stageOrder,
          submissionRound: existing.submissionRound,
        },
        {
          $set: {
            status: 'IN_REVIEW',
            currentStageOrder: nextStage.order,
            currentReviewerId: nextStage.approverId,
          },
          $inc: { version: 1 },
        },
        { new: true, ...(session ? { session } : {}) }
      );

      if (!updatedTask) {
        throw new AppError(
          409,
          'Task state changed concurrently. Approval aborted.',
          'CONCURRENT_CONFLICT'
        );
      }

      const nextApprovalDoc = {
        taskId: updatedTask._id,
        workflowId: task.workflowSnapshot!.workflowId,
        stageOrder: nextStage.order,
        stageName: nextStage.name,
        submissionRound: existing.submissionRound,
        reviewerId: nextStage.approverId,
        status: 'PENDING',
        comment: '',
        dueAt: new Date(now.getTime() + nextStage.slaHours * 60 * 60 * 1000),
      };

      const [nextApproval] = session
        ? await Approval.create([nextApprovalDoc], { session })
        : [await Approval.create(nextApprovalDoc)];

      await recordAudit({
        actor,
        action: 'APPROVAL_APPROVED',
        entityType: 'APPROVAL',
        entityId: String(updatedApproval._id),
        summary: `${actor.name} approved stage "${existing.stageName}" for "${updatedTask.title}" (${updatedTask.taskCode}); moved to "${nextStage.name}"`,
        metadata: {
          taskId: String(updatedTask._id),
          stageOrder: existing.stageOrder,
          nextStageOrder: nextStage.order,
          comment,
        },
        session,
      });

      await createNotification({
        userId: nextStage.approverId,
        type: 'APPROVAL_PENDING',
        title: `Approval required: ${updatedTask.taskCode}`,
        message: `Stage "${existing.stageName}" was approved. "${updatedTask.title}" is now awaiting your review at "${nextStage.name}".`,
        entityType: 'TASK',
        entityId: updatedTask._id as Types.ObjectId,
        link: `/tasks/${String(updatedTask._id)}`,
        session,
      });

      await createNotification({
        userId: updatedTask.createdBy,
        type: 'APPROVAL_APPROVED',
        title: `Stage approved: ${updatedTask.taskCode}`,
        message: `${actor.name} approved stage "${existing.stageName}". Moving to "${nextStage.name}".`,
        entityType: 'TASK',
        entityId: updatedTask._id as Types.ObjectId,
        link: `/tasks/${String(updatedTask._id)}`,
        session,
      });

      return { task: updatedTask, approval: updatedApproval, nextApproval };
    }

    // Final stage approved -> complete workflow
    const updatedTask = await Task.findOneAndUpdate(
      {
        _id: task._id,
        status: { $in: ['PENDING_APPROVAL', 'IN_REVIEW'] },
        currentStageOrder: existing.stageOrder,
        submissionRound: existing.submissionRound,
      },
      {
        $set: {
          status: 'APPROVED',
          currentReviewerId: null,
          completedAt: now,
        },
        $inc: { version: 1 },
      },
      { new: true, ...(session ? { session } : {}) }
    );

    if (!updatedTask) {
      throw new AppError(
        409,
        'Task state changed concurrently. Approval aborted.',
        'CONCURRENT_CONFLICT'
      );
    }

    await recordAudit({
      actor,
      action: 'APPROVAL_FINAL_APPROVED',
      entityType: 'APPROVAL',
      entityId: String(updatedApproval._id),
      summary: `${actor.name} completed final approval stage "${existing.stageName}" for "${updatedTask.title}" (${updatedTask.taskCode})`,
      metadata: {
        taskId: String(updatedTask._id),
        stageOrder: existing.stageOrder,
        comment,
      },
      session,
    });

    await createNotification({
      userId: updatedTask.createdBy,
      type: 'APPROVAL_APPROVED',
      title: `Approved: ${updatedTask.taskCode}`,
      message: `All workflow stages for "${updatedTask.title}" have been approved.`,
      entityType: 'TASK',
      entityId: updatedTask._id as Types.ObjectId,
      link: `/tasks/${String(updatedTask._id)}`,
      session,
    });

    if (String(updatedTask.assignedTo) !== String(updatedTask.createdBy)) {
      await createNotification({
        userId: updatedTask.assignedTo,
        type: 'APPROVAL_APPROVED',
        title: `Approved: ${updatedTask.taskCode}`,
        message: `All workflow stages for "${updatedTask.title}" have been approved.`,
        entityType: 'TASK',
        entityId: updatedTask._id as Types.ObjectId,
        link: `/tasks/${String(updatedTask._id)}`,
        session,
      });
    }

    return { task: updatedTask, approval: updatedApproval, nextApproval: null };
  });
}

export async function rejectStage(approvalId: string, actor: AuthUser, reason: string) {
  return withOptionalTransaction(async (session) => {
    const approvalQuery = Approval.findById(approvalId);
    if (session) approvalQuery.session(session);
    const existing = await approvalQuery;

    if (!existing) {
      throw new AppError(404, 'Approval record not found', 'APPROVAL_NOT_FOUND');
    }

    const taskQuery = Task.findById(existing.taskId);
    if (session) taskQuery.session(session);
    const task = await taskQuery;
    if (!task) throw new AppError(404, 'Task not found', 'TASK_NOT_FOUND');

    assertReviewerAuthorized(existing.reviewerId, task, actor);

    if (existing.status !== 'PENDING') {
      throw new AppError(
        409,
        `This stage has already been processed (${existing.status})`,
        'STAGE_ALREADY_DECIDED'
      );
    }

    const now = new Date();
    const updatedApproval = await Approval.findOneAndUpdate(
      { _id: existing._id, status: 'PENDING' },
      {
        $set: {
          status: 'REJECTED',
          comment: reason.trim(),
          decidedAt: now,
          decidedBy: actor.id,
        },
      },
      { new: true, ...(session ? { session } : {}) }
    );

    if (!updatedApproval) {
      throw new AppError(
        409,
        'This approval stage was already processed concurrently',
        'CONCURRENT_APPROVAL'
      );
    }

    const updatedTask = await Task.findOneAndUpdate(
      {
        _id: task._id,
        status: { $in: ['PENDING_APPROVAL', 'IN_REVIEW'] },
        currentStageOrder: existing.stageOrder,
        submissionRound: existing.submissionRound,
      },
      {
        $set: {
          status: 'REJECTED',
          currentReviewerId: null,
          rejectionReason: reason.trim(),
        },
        $inc: { version: 1 },
      },
      { new: true, ...(session ? { session } : {}) }
    );

    if (!updatedTask) {
      throw new AppError(409, 'Task state changed concurrently', 'CONCURRENT_CONFLICT');
    }

    await recordAudit({
      actor,
      action: 'APPROVAL_REJECTED',
      entityType: 'APPROVAL',
      entityId: String(updatedApproval._id),
      summary: `${actor.name} rejected "${updatedTask.title}" (${updatedTask.taskCode}) at stage "${existing.stageName}"`,
      metadata: { taskId: String(updatedTask._id), stageOrder: existing.stageOrder, reason },
      session,
    });

    await createNotification({
      userId: updatedTask.createdBy,
      type: 'APPROVAL_REJECTED',
      title: `Rejected: ${updatedTask.taskCode}`,
      message: `${actor.name} rejected "${updatedTask.title}": ${reason.trim()}`,
      entityType: 'TASK',
      entityId: updatedTask._id as Types.ObjectId,
      link: `/tasks/${String(updatedTask._id)}`,
      session,
    });

    return { task: updatedTask, approval: updatedApproval };
  });
}

export async function requestChangesOnStage(
  approvalId: string,
  actor: AuthUser,
  comment: string
) {
  return withOptionalTransaction(async (session) => {
    const approvalQuery = Approval.findById(approvalId);
    if (session) approvalQuery.session(session);
    const existing = await approvalQuery;

    if (!existing) {
      throw new AppError(404, 'Approval record not found', 'APPROVAL_NOT_FOUND');
    }

    const taskQuery = Task.findById(existing.taskId);
    if (session) taskQuery.session(session);
    const task = await taskQuery;
    if (!task) throw new AppError(404, 'Task not found', 'TASK_NOT_FOUND');

    assertReviewerAuthorized(existing.reviewerId, task, actor);

    if (existing.status !== 'PENDING') {
      throw new AppError(
        409,
        `This stage has already been processed (${existing.status})`,
        'STAGE_ALREADY_DECIDED'
      );
    }

    const now = new Date();
    const updatedApproval = await Approval.findOneAndUpdate(
      { _id: existing._id, status: 'PENDING' },
      {
        $set: {
          status: 'CHANGES_REQUESTED',
          comment: comment.trim(),
          decidedAt: now,
          decidedBy: actor.id,
        },
      },
      { new: true, ...(session ? { session } : {}) }
    );

    if (!updatedApproval) {
      throw new AppError(
        409,
        'This approval stage was already processed concurrently',
        'CONCURRENT_APPROVAL'
      );
    }

    const updatedTask = await Task.findOneAndUpdate(
      {
        _id: task._id,
        status: { $in: ['PENDING_APPROVAL', 'IN_REVIEW'] },
        currentStageOrder: existing.stageOrder,
        submissionRound: existing.submissionRound,
      },
      {
        $set: {
          status: 'CHANGES_REQUESTED',
          currentReviewerId: null,
          changesRequestedNote: comment.trim(),
        },
        $inc: { version: 1 },
      },
      { new: true, ...(session ? { session } : {}) }
    );

    if (!updatedTask) {
      throw new AppError(409, 'Task state changed concurrently', 'CONCURRENT_CONFLICT');
    }

    await recordAudit({
      actor,
      action: 'CHANGES_REQUESTED',
      entityType: 'APPROVAL',
      entityId: String(updatedApproval._id),
      summary: `${actor.name} requested changes on "${updatedTask.title}" (${updatedTask.taskCode}) at stage "${existing.stageName}"`,
      metadata: { taskId: String(updatedTask._id), stageOrder: existing.stageOrder, comment },
      session,
    });

    await createNotification({
      userId: updatedTask.createdBy,
      type: 'CHANGES_REQUESTED',
      title: `Changes requested: ${updatedTask.taskCode}`,
      message: `${actor.name} requested changes on "${updatedTask.title}": ${comment.trim()}`,
      entityType: 'TASK',
      entityId: updatedTask._id as Types.ObjectId,
      link: `/tasks/${String(updatedTask._id)}`,
      session,
    });

    return { task: updatedTask, approval: updatedApproval };
  });
}

export async function resubmitFromApproval(approvalId: string, actor: AuthUser, note = '') {
  const approval = await Approval.findById(approvalId).lean();
  if (!approval) {
    throw new AppError(404, 'Approval record not found', 'APPROVAL_NOT_FOUND');
  }
  const result = await submitTaskForApproval(String(approval.taskId), actor);
  if (note.trim()) {
    await mongoose.model('Comment').create({
      taskId: approval.taskId,
      authorId: actor.id,
      content: `Resubmission note: ${note.trim()}`,
    });
  }
  return result;
}
