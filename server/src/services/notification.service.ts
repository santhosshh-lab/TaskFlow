import type { ClientSession, Types } from 'mongoose';
import { AppSettings, Notification, Task } from '../models';
import type { NotificationType } from '../types';

export interface NotifyInput {
  userId: string | Types.ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  entityType?: string;
  entityId?: string | Types.ObjectId | null;
  link?: string;
  dedupeKey?: string;
  session?: ClientSession | null;
}

export async function createNotification(input: NotifyInput) {
  const payload = {
    userId: input.userId,
    type: input.type,
    title: input.title,
    message: input.message,
    entityType: input.entityType ?? 'TASK',
    entityId: input.entityId ?? null,
    link: input.link ?? '',
    dedupeKey: input.dedupeKey ?? null,
  };

  try {
    if (input.session) {
      const [created] = await Notification.create([payload], { session: input.session });
      return created;
    }
    return await Notification.create(payload);
  } catch (err: unknown) {
    // Ignore duplicate dedupeKey notifications silently
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code?: number }).code === 11000
    ) {
      return null;
    }
    throw err;
  }
}

/**
 * Lazily checks tasks assigned to or awaiting review by the given user for
 * approaching deadlines and overdue status. Uses dedupeKey so alerts are only
 * generated once per task per day/state — ideal for serverless deployments without cron daemons.
 */
export async function syncDeadlineNotificationsForUser(userId: string) {
  const settings = await AppSettings.findOne({ key: 'global' }).lean();
  const warningHours = settings?.deadlineWarningHours ?? 48;
  const now = new Date();
  const soon = new Date(now.getTime() + warningHours * 60 * 60 * 1000);
  const dateBucket = now.toISOString().slice(0, 10);

  const activeTasks = await Task.find({
    status: { $in: ['DRAFT', 'PENDING_APPROVAL', 'IN_REVIEW', 'CHANGES_REQUESTED'] },
    $or: [{ assignedTo: userId }, { currentReviewerId: userId }],
    deadline: { $lte: soon },
  })
    .select('_id taskCode title deadline status assignedTo currentReviewerId')
    .limit(25)
    .lean();

  for (const task of activeTasks) {
    const isOverdue = new Date(task.deadline).getTime() < now.getTime();
    const type: NotificationType = isOverdue ? 'TASK_OVERDUE' : 'DEADLINE_APPROACHING';
    const title = isOverdue
      ? `Overdue: ${task.taskCode}`
      : `Deadline approaching: ${task.taskCode}`;
    const message = isOverdue
      ? `"${task.title}" passed its deadline.`
      : `"${task.title}" is due within ${warningHours} hours.`;

    await createNotification({
      userId,
      type,
      title,
      message,
      entityType: 'TASK',
      entityId: task._id as Types.ObjectId,
      link: `/tasks/${String(task._id)}`,
      dedupeKey: `${type}:${String(task._id)}:${dateBucket}`,
    });
  }
}
