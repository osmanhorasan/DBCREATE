import { randomUUID } from "node:crypto";
import { auditRepo, AuditFilter, AuditLogRow } from "./audit.repo";

export type AuditEvent = {
  userId: string | null;
  projectId: string | null;
  action: string;
  resource: string;
  resourceId?: string | null;
  metadata?: Record<string, unknown>;
  ip?: string | null;
};

const mapRow = (row: AuditLogRow) => ({
  id: row.id,
  userId: row.user_id,
  projectId: row.project_id,
  action: row.action,
  resource: row.resource,
  resourceId: row.resource_id,
  metadata: row.metadata_json ? JSON.parse(row.metadata_json) : null,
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
