import type { Response } from 'express';
import mongoose from 'mongoose';
import { Approval, AuditLog, Notification, Task, User } from '../models';
import { asyncHandler, sendSuccess } from '../utils/errors';
import type { AuthenticatedRequest } from '../types';

export const getDashboardStats = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    const now = new Date();
    const soon = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const uid = new mongoose.Types.ObjectId(user.id);

    if (user.role === 'ADMIN') {
      const [
        totalUsers,
        activeUsers,
        totalTasks,
        pendingApprovals,
        completedTasks,
        rejectedTasks,
        overdueTasks,
        statusAgg,
        priorityAgg,
        recentActivity,
        upcomingDeadlines,
      ] = await Promise.all([
        User.countDocuments(),
        User.countDocuments({ isActive: true }),
        Task.countDocuments(),
        Approval.countDocuments({ status: 'PENDING' }),
        Task.countDocuments({ status: { $in: ['APPROVED', 'COMPLETED'] } }),
        Task.countDocuments({ status: 'REJECTED' }),
        Task.countDocuments({
          deadline: { $lt: now },
          status: { $in: ['DRAFT', 'PENDING_APPROVAL', 'IN_REVIEW', 'CHANGES_REQUESTED'] },
        }),
        Task.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
        Task.aggregate([{ $group: { _id: '$priority', count: { $sum: 1 } } }]),
        AuditLog.find().sort({ createdAt: -1 }).limit(10).lean(),
        Task.find({
          status: { $in: ['DRAFT', 'PENDING_APPROVAL', 'IN_REVIEW', 'CHANGES_REQUESTED'] },
          deadline: { $gte: now, $lte: soon },
        })
          .select('title taskCode status priority deadline assignedTo')
          .populate('assignedTo', 'name')
          .sort({ deadline: 1 })
          .limit(6)
          .lean(),
      ]);

      return sendSuccess(res, {
        role: 'ADMIN',
        metrics: {
          totalUsers,
          activeUsers,
          totalTasks,
          pendingApprovals,
          completedTasks,
          rejectedTasks,
          overdueTasks,
        },
        statusDistribution: statusAgg.map((s) => ({ status: s._id, count: s.count })),
        priorityDistribution: priorityAgg.map((p) => ({ priority: p._id, count: p.count })),
        recentActivity: recentActivity.map((a) => ({
          ...a,
          id: String(a._id),
          _id: undefined,
        })),
        upcomingDeadlines: upcomingDeadlines.map((t) => ({
          ...t,
          id: String(t._id),
          _id: undefined,
        })),
      });
    }

    if (user.role === 'REVIEWER') {
      const [
        pendingApprovals,
        approvedRequests,
        rejectedRequests,
        changesRequested,
        upcomingDeadlines,
        recentActivity,
        priorityAgg,
      ] = await Promise.all([
        Approval.countDocuments({ reviewerId: uid, status: 'PENDING' }),
        Approval.countDocuments({ reviewerId: uid, status: 'APPROVED' }),
        Approval.countDocuments({ reviewerId: uid, status: 'REJECTED' }),
        Approval.countDocuments({ reviewerId: uid, status: 'CHANGES_REQUESTED' }),
        Approval.find({ reviewerId: uid, status: 'PENDING' })
          .populate('taskId', 'title taskCode priority deadline status')
          .sort({ dueAt: 1 })
          .limit(6)
          .lean(),
        Approval.find({ reviewerId: uid, status: { $ne: 'PENDING' } })
          .populate('taskId', 'title taskCode status priority')
          .sort({ decidedAt: -1 })
          .limit(8)
          .lean(),
        Task.aggregate([
          { $match: { currentReviewerId: uid, status: { $in: ['PENDING_APPROVAL', 'IN_REVIEW'] } } },
          { $group: { _id: '$priority', count: { $sum: 1 } } },
        ]),
      ]);

      return sendSuccess(res, {
        role: 'REVIEWER',
        metrics: {
          pendingApprovals,
          approvedRequests,
          rejectedRequests,
          changesRequested,
        },
        statusDistribution: [
          { status: 'PENDING', count: pendingApprovals },
          { status: 'APPROVED', count: approvedRequests },
          { status: 'CHANGES_REQUESTED', count: changesRequested },
          { status: 'REJECTED', count: rejectedRequests },
        ],
        priorityDistribution: priorityAgg.map((p) => ({ priority: p._id, count: p.count })),
        upcomingDeadlines: upcomingDeadlines
          .filter((a) => Boolean(a.taskId))
          .map((a) => ({
            id: String(a._id),
            stageName: a.stageName,
            dueAt: a.dueAt,
            task: a.taskId,
          })),
        recentActivity: recentActivity
          .filter((a) => Boolean(a.taskId))
          .map((a) => ({
            id: String(a._id),
            status: a.status,
            stageName: a.stageName,
            comment: a.comment,
            decidedAt: a.decidedAt,
            task: a.taskId,
          })),
      });
    }

    // EMPLOYEE dashboard
    const myFilter = { $or: [{ createdBy: uid }, { assignedTo: uid }] };
    const [
      myTasks,
      pendingTasks,
      completedTasks,
      overdueTasks,
      changesRequested,
      statusAgg,
      priorityAgg,
      approvalProgress,
      recentNotifications,
    ] = await Promise.all([
      Task.countDocuments(myFilter),
      Task.countDocuments({
        ...myFilter,
        status: { $in: ['PENDING_APPROVAL', 'IN_REVIEW'] },
      }),
      Task.countDocuments({
        ...myFilter,
        status: { $in: ['APPROVED', 'COMPLETED'] },
      }),
      Task.countDocuments({
        ...myFilter,
        deadline: { $lt: now },
        status: { $in: ['DRAFT', 'PENDING_APPROVAL', 'IN_REVIEW', 'CHANGES_REQUESTED'] },
      }),
      Task.countDocuments({ ...myFilter, status: 'CHANGES_REQUESTED' }),
      Task.aggregate([
        { $match: myFilter },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Task.aggregate([
        { $match: myFilter },
        { $group: { _id: '$priority', count: { $sum: 1 } } },
      ]),
      Task.find({
        ...myFilter,
        status: { $in: ['PENDING_APPROVAL', 'IN_REVIEW', 'CHANGES_REQUESTED'] },
      })
        .select('title taskCode status currentStageOrder workflowSnapshot deadline priority')
        .populate('currentReviewerId', 'name')
        .sort({ updatedAt: -1 })
        .limit(6)
        .lean(),
      Notification.find({ userId: uid }).sort({ createdAt: -1 }).limit(6).lean(),
    ]);

    return sendSuccess(res, {
      role: 'EMPLOYEE',
      metrics: {
        myTasks,
        pendingTasks,
        completedTasks,
        overdueTasks,
        changesRequested,
      },
      statusDistribution: statusAgg.map((s) => ({ status: s._id, count: s.count })),
      priorityDistribution: priorityAgg.map((p) => ({ priority: p._id, count: p.count })),
      approvalProgress: approvalProgress.map((t) => ({
        id: String(t._id),
        title: t.title,
        taskCode: t.taskCode,
        status: t.status,
        priority: t.priority,
        deadline: t.deadline,
        currentStageOrder: t.currentStageOrder,
        totalStages: t.workflowSnapshot?.stages?.length ?? 0,
        workflowName: t.workflowSnapshot?.workflowName ?? '',
        currentReviewer: t.currentReviewerId,
      })),
      recentNotifications: recentNotifications.map((n) => ({
        ...n,
        id: String(n._id),
        _id: undefined,
      })),
    });
  }
);
