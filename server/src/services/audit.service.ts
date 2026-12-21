import type { ClientSession } from 'mongoose';
import { AuditLog } from '../models';
import type { AuthUser } from '../types';

export interface LogAuditInput {
  actor: Pick<AuthUser, 'id' | 'name' | 'email' | 'role'>;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  metadata?: Record<string, unknown>;
  session?: ClientSession | null;
}

export async function recordAudit(input: LogAuditInput) {
  const doc = {
    actorId: input.actor.id,
    actorName: input.actor.name,
    actorEmail: input.actor.email,
    actorRole: input.actor.role,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    summary: input.summary,
    metadata: input.metadata ?? {},
  };

  if (input.session) {
    const [created] = await AuditLog.create([doc], { session: input.session });
    return created;
  }
  return AuditLog.create(doc);
}
