import { randomUUID } from "node:crypto";
import { auditRepo, AuditFilter, AuditLogRow } from "./audit.repo";

export type AuditStatsInput = {
  userId: string | null;
  windowDays?: number;
  topN?: number;
};

export type AuditEvent = {
  userId: string | null;
  projectId: string | null;
  action: string;
  resource: string;
  resourceId?: string | null;
  metadata?: Record<string, unknown>;
  changes?: Array<{ field: string; from: unknown; to: unknown }> | undefined;
  ip?: string | null;
};

const mapRow = (row: AuditLogRow) => ({
  id: row.id,
  userId: row.user_id,
  projectId: row.project_id,
  action: row.action,
  resource: row.resource,
  resourceId: row.resource_id,
  metadata: row.metadata_json ? (JSON.parse(row.metadata_json) as Record<string, unknown>) : null,
  changes: row.changes_json ? (JSON.parse(row.changes_json) as Array<{ field: string; from: unknown; to: unknown }>) : null,
  ip: row.ip,
  createdAt: row.created_at,
});

export const recordAudit = async (event: AuditEvent): Promise<void> => {
  try {
    await auditRepo.insert({
      id: randomUUID(),
      user_id: event.userId,
      project_id: event.projectId,
      action: event.action,
      resource: event.resource,
      resource_id: event.resourceId ?? null,
      metadata_json: event.metadata ? JSON.stringify(event.metadata) : null,
      changes_json: event.changes ? JSON.stringify(event.changes) : null,
      ip: event.ip ?? null,
      created_at: new Date().toISOString(),
    });
  } catch {
    // audit log hatalari ana akisi bozmasin
  }
};

export const listAudit = async (filter: AuditFilter) => {
  const result = await auditRepo.list(filter);
  return {
    data: result.rows.map(mapRow),
    meta: {
      total: result.total,
      limit: filter.limit,
      offset: filter.offset,
      hasNext: filter.offset + filter.limit < result.total,
    },
  };
};

export const getAuditStats = async (input: AuditStatsInput) => {
  const windowDays = Math.max(1, Math.min(input.windowDays ?? 7, 90));
  const topN = Math.max(1, Math.min(input.topN ?? 5, 20));
  const since = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000);
  const stats = await auditRepo.stats({
    userId: input.userId,
    sinceIso: since.toISOString(),
    topN,
    bucketHours: 24,
    bucketCount: windowDays,
  });
  return {
    windowDays,
    sinceIso: since.toISOString(),
    ...stats,
  };
};
