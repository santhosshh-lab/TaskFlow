import type { Response } from 'express';
import { AppSettings } from '../models';
import { asyncHandler, sendSuccess } from '../utils/errors';
import { recordAudit } from '../services/audit.service';
import type { AuthenticatedRequest } from '../types';

export const getSettings = asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
  let settings = await AppSettings.findOne({ key: 'global' });
  if (!settings) {
    settings = await AppSettings.create({ key: 'global' });
  }
  return sendSuccess(res, settings.toJSON());
});

export const updateSettings = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const settings = await AppSettings.findOneAndUpdate(
    { key: 'global' },
    { $set: req.body },
    { new: true, upsert: true, runValidators: true }
  );

  await recordAudit({
    actor: req.user!,
    action: 'SETTINGS_UPDATED',
    entityType: 'SETTINGS',
    entityId: 'global',
    summary: `${req.user!.name} updated application settings`,
    metadata: req.body,
  });

  return sendSuccess(res, settings.toJSON());
});
