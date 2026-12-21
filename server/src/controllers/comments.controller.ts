import type { Response } from 'express';
import { Approval, Comment, Task } from '../models';
import { AppError, asyncHandler, isValidObjectId, sendSuccess } from '../utils/errors';
import { createNotification } from '../services/notification.service';
import type { AuthenticatedRequest } from '../types';

async function ensureTaskAccess(taskId: string, user: AuthenticatedRequest['user']) {
  const task = await Task.findById(taskId).lean();
  if (!task) throw new AppError(404, 'Task not found', 'TASK_NOT_FOUND');
  if (user!.role === 'ADMIN') return task;

  const uid = user!.id;
  const isParticipant =
    String(task.createdBy) === uid ||
    String(task.assignedTo) === uid ||
    String(task.currentReviewerId ?? '') === uid ||
    Boolean(task.workflowSnapshot?.stages?.some((s) => String(s.approverId) === uid));

  if (!isParticipant) {
    const hasApproval = await Approval.exists({ taskId, reviewerId: uid });
    if (!hasApproval) {
      throw new AppError(403, 'You do not have access to this task discussion', 'FORBIDDEN');
    }
  }
  return task;
}

export const listComments = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, 'Invalid task ID', 'INVALID_ID');
  await ensureTaskAccess(id, req.user);

  const comments = await Comment.find({ taskId: id })
    .populate('authorId', 'name email role department jobTitle')
    .sort({ createdAt: 1 })
    .lean();

  const data = comments.map((c) => {
    const author = c.authorId as unknown as {
      _id: unknown;
      name: string;
      email: string;
      role: string;
      department: string;
    } | null;
    return {
      id: String(c._id),
      taskId: String(c.taskId),
      content: c.content,
      editedAt: c.editedAt,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
      author:
        author && typeof author === 'object' && '_id' in author
          ? {
              id: String(author._id),
              name: author.name,
              email: author.email,
              role: author.role,
              department: author.department,
            }
          : null,
    };
  });

  return sendSuccess(res, data);
});

export const addComment = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, 'Invalid task ID', 'INVALID_ID');
  const task = await ensureTaskAccess(id, req.user);
  const { content } = req.body as { content: string };

  const comment = await Comment.create({
    taskId: id,
    authorId: req.user!.id,
    content,
  });

  // Notify stakeholders except the comment author
  const recipients = new Set<string>([
    String(task.createdBy),
    String(task.assignedTo),
    ...(task.currentReviewerId ? [String(task.currentReviewerId)] : []),
  ]);
  recipients.delete(req.user!.id);

  await Promise.all(
    Array.from(recipients).map((uid) =>
      createNotification({
        userId: uid,
        type: 'COMMENT_ADDED',
        title: `New comment on ${task.taskCode}`,
        message: `${req.user!.name}: ${content.slice(0, 120)}`,
        entityType: 'TASK',
        entityId: task._id,
        link: `/tasks/${String(task._id)}`,
      })
    )
  );

  const hydrated = await Comment.findById(comment._id)
    .populate('authorId', 'name email role department jobTitle')
    .lean();

  const createdAuthor = hydrated!.authorId as unknown as {
    _id: unknown;
    name: string;
    email: string;
    role: string;
    department: string;
  } | null;
  return sendSuccess(
    res,
    {
      id: String(hydrated!._id),
      taskId: String(hydrated!.taskId),
      content: hydrated!.content,
      editedAt: hydrated!.editedAt,
      createdAt: hydrated!.createdAt,
      updatedAt: hydrated!.updatedAt,
      author:
        createdAuthor && typeof createdAuthor === 'object' && '_id' in createdAuthor
          ? {
              id: String(createdAuthor._id),
              name: createdAuthor.name,
              email: createdAuthor.email,
              role: createdAuthor.role,
              department: createdAuthor.department,
            }
          : null,
    },
    201
  );
});

export const updateComment = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { id, commentId } = req.params;
  if (!isValidObjectId(id) || !isValidObjectId(commentId)) {
    throw new AppError(400, 'Invalid ID', 'INVALID_ID');
  }
  const comment = await Comment.findOne({ _id: commentId, taskId: id });
  if (!comment) throw new AppError(404, 'Comment not found', 'COMMENT_NOT_FOUND');

  if (String(comment.authorId) !== req.user!.id && req.user!.role !== 'ADMIN') {
    throw new AppError(403, 'You can only edit your own comments', 'FORBIDDEN');
  }

  comment.content = (req.body as { content: string }).content;
  comment.editedAt = new Date();
  await comment.save();

  return sendSuccess(res, comment.toJSON());
});

export const deleteComment = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { id, commentId } = req.params;
  if (!isValidObjectId(id) || !isValidObjectId(commentId)) {
    throw new AppError(400, 'Invalid ID', 'INVALID_ID');
  }
  const comment = await Comment.findOne({ _id: commentId, taskId: id });
  if (!comment) throw new AppError(404, 'Comment not found', 'COMMENT_NOT_FOUND');

  if (String(comment.authorId) !== req.user!.id && req.user!.role !== 'ADMIN') {
    throw new AppError(403, 'You can only delete your own comments', 'FORBIDDEN');
  }

  await Comment.deleteOne({ _id: commentId });
  return sendSuccess(res, { message: 'Comment deleted' });
});
