import { getDb } from "../../db/sqlite";

export type AuditLogRow = {
  id: string;
  user_id: string | null;
  project_id: string | null;
  action: string;
  resource: string;
  resource_id: string | null;
  metadata_json: string | null;
  ip: string | null;
  created_at: string;
};

export type AuditFilter = {
  userId?: string | null;
  projectId?: string | null;
  resource?: string;
  action?: string;
  limit: number;
  offset: number;
};

export const auditRepo = {
  async insert(row: AuditLogRow): Promise<void> {
    const db = await getDb();
    await db.run(
      `INSERT INTO audit_logs
        (id, user_id, project_id, action, resource, resource_id, metadata_json, ip, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      row.id,
      row.user_id,
      row.project_id,
      row.action,
      row.resource,
      row.resource_id,
      row.metadata_json,
      row.ip,
      row.created_at,
    );
  },
  async list(filter: AuditFilter): Promise<{ rows: AuditLogRow[]; total: number }> {
    const db = await getDb();
    const where: string[] = [];
    const args: unknown[] = [];
    if (filter.userId !== undefined) {
      if (filter.userId === null) {
        where.push("user_id IS NULL");
      } else {
        where.push("user_id = ?");
        args.push(filter.userId);
      }
    }
    if (filter.projectId) {
      where.push("project_id = ?");
      args.push(filter.projectId);
    }
    if (filter.resource) {
      where.push("resource = ?");
      args.push(filter.resource);
    }
    if (filter.action) {
      where.push("action = ?");
      args.push(filter.action);
    }
    const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
    const totalRow = await db.get<{ total: number }>(
      `SELECT COUNT(*) AS total FROM audit_logs ${whereSql}`,
      ...args,
    );
    const rows = await db.all<AuditLogRow[]>(
      `SELECT * FROM audit_logs ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      ...args,
      filter.limit,
      filter.offset,
    );
    return { rows, total: totalRow?.total ?? 0 };
  },
};
