import type { Response } from 'express';
import { Notification } from '../models';
import { AppError, asyncHandler, isValidObjectId, sendSuccess } from '../utils/errors';
import { syncDeadlineNotificationsForUser } from '../services/notification.service';
import type { AuthenticatedRequest } from '../types';

export const listNotifications = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.id;
    const { unreadOnly, sync } = req.query as { unreadOnly?: string; sync?: string };

    // Lazily evaluate approaching/overdue deadlines (deduped daily)
    if (sync !== 'false') {
      await syncDeadlineNotificationsForUser(userId);
    }

    const filter: Record<string, unknown> = { userId };
    if (unreadOnly === 'true') filter.isRead = false;

    const [notifications, unreadCount] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1 }).limit(50).lean(),
      Notification.countDocuments({ userId, isRead: false }),
    ]);

    const data = notifications.map((n) => ({
      ...n,
      id: String(n._id),
      _id: undefined,
      __v: undefined,
    }));

    return sendSuccess(res, { notifications: data, unreadCount });
  }
);

export const markAsRead = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, 'Invalid notification ID', 'INVALID_ID');

  const notification = await Notification.findOneAndUpdate(
    { _id: id, userId: req.user!.id },
    { $set: { isRead: true, readAt: new Date() } },
    { new: true }
  );

  if (!notification) {
    throw new AppError(404, 'Notification not found', 'NOTIFICATION_NOT_FOUND');
  }

  return sendSuccess(res, notification.toJSON());
});

export const markAllAsRead = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  await Notification.updateMany(
    { userId: req.user!.id, isRead: false },
    { $set: { isRead: true, readAt: new Date() } }
  );
  return sendSuccess(res, { message: 'All notifications marked as read' });
});
