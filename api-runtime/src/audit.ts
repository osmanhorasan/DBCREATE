import { randomUUID } from "node:crypto";
import { getDb } from "./db";

export type AuditInput = {
  apiProjectId: string;
  actorKind: "user" | "client" | "anonymous";
  actorId?: string | null;
  actorLabel?: string | null;
  method: string;
  path: string;
  tableName?: string | null;
  action?: string | null;
  statusCode: number;
  ip?: string | null;
  userAgent?: string | null;
  durationMs?: number | null;
};

export const writeAudit = async (entry: AuditInput) => {
  const db = await getDb();
  await db.run(
    `INSERT INTO api_audit_logs (id, api_project_id, actor_kind, actor_id, actor_label, method, path, table_name, action, status_code, ip, user_agent, duration_ms, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    randomUUID(),
    entry.apiProjectId,
    entry.actorKind,
    entry.actorId ?? null,
    entry.actorLabel ?? null,
    entry.method,
    entry.path,
    entry.tableName ?? null,
    entry.action ?? null,
    entry.statusCode,
    entry.ip ?? null,
    entry.userAgent ?? null,
    entry.durationMs ?? null,
    new Date().toISOString(),
  );
};
