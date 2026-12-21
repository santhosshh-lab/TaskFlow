import type { Response } from 'express';
import { AuditLog } from '../models';
import { asyncHandler, parsePagination, sendSuccess } from '../utils/errors';
import type { AuthenticatedRequest } from '../types';

export const listAuditLogs = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { action, entityType, search } = req.query as Record<string, string | undefined>;
  const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>, 30, 100);

  const filter: Record<string, unknown> = {};
  if (action) filter.action = action;
  if (entityType) filter.entityType = entityType;
  if (search && search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ summary: regex }, { actorName: regex }, { actorEmail: regex }, { action: regex }];
  }

  const [logs, total] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    AuditLog.countDocuments(filter),
  ]);

  return sendSuccess(
    res,
    logs.map((l) => ({ ...l, id: String(l._id), _id: undefined, __v: undefined })),
    200,
    {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    }
  );
});
