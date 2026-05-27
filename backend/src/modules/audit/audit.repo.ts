import { getDb } from "../../db/sqlite";

export type AuditLogRow = {
  id: string;
  user_id: string | null;
  project_id: string | null;
  action: string;
  resource: string;
  resource_id: string | null;
  metadata_json: string | null;
  changes_json: string | null;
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

export type AuditStatsScope = {
  userId: string | null;
  sinceIso: string;
  topN: number;
  bucketHours: number;
  bucketCount: number;
};

export type AuditStatsRaw = {
  total24h: number;
  totalToday: number;
  totalSince: number;
  byAction: Array<{ key: string; count: number }>;
  byResource: Array<{ key: string; count: number }>;
  buckets: Array<{ bucketStart: string; count: number }>;
};

export const auditRepo = {
  async insert(row: AuditLogRow): Promise<void> {
    const db = await getDb();
    await db.run(
      `INSERT INTO audit_logs
        (id, user_id, project_id, action, resource, resource_id, metadata_json, changes_json, ip, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      row.id,
      row.user_id,
      row.project_id,
      row.action,
      row.resource,
      row.resource_id,
      row.metadata_json,
      row.changes_json,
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

  async stats(scope: AuditStatsScope): Promise<AuditStatsRaw> {
    const db = await getDb();
    const where: string[] = [];
    const args: unknown[] = [];
    if (scope.userId === null) {
      where.push("user_id IS NULL");
    } else {
      where.push("user_id = ?");
      args.push(scope.userId);
    }
    where.push("created_at >= ?");
    args.push(scope.sinceIso);
    const whereSql = `WHERE ${where.join(" AND ")}`;

    const totalSinceRow = await db.get<{ total: number }>(
      `SELECT COUNT(*) AS total FROM audit_logs ${whereSql}`,
      ...args,
    );

    const total24hRow = await db.get<{ total: number }>(
      `SELECT COUNT(*) AS total FROM audit_logs
        WHERE ${scope.userId === null ? "user_id IS NULL" : "user_id = ?"}
          AND created_at >= ?`,
      ...(scope.userId === null ? [] : [scope.userId]),
      new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
    );

    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);
    const totalTodayRow = await db.get<{ total: number }>(
      `SELECT COUNT(*) AS total FROM audit_logs
        WHERE ${scope.userId === null ? "user_id IS NULL" : "user_id = ?"}
          AND created_at >= ?`,
      ...(scope.userId === null ? [] : [scope.userId]),
      startOfToday.toISOString(),
    );

    const byAction = await db.all<Array<{ key: string; count: number }>>(
      `SELECT action AS key, COUNT(*) AS count FROM audit_logs ${whereSql}
        GROUP BY action ORDER BY count DESC LIMIT ?`,
      ...args,
      scope.topN,
    );

    const byResource = await db.all<Array<{ key: string; count: number }>>(
      `SELECT resource AS key, COUNT(*) AS count FROM audit_logs ${whereSql}
        GROUP BY resource ORDER BY count DESC LIMIT ?`,
      ...args,
      scope.topN,
    );

    const bucketMs = scope.bucketHours * 60 * 60 * 1000;
    const now = Date.now();
    const earliest = now - scope.bucketCount * bucketMs;
    const baseRows = await db.all<Array<{ created_at: string }>>(
      `SELECT created_at FROM audit_logs
        WHERE ${scope.userId === null ? "user_id IS NULL" : "user_id = ?"}
          AND created_at >= ?`,
      ...(scope.userId === null ? [] : [scope.userId]),
      new Date(earliest).toISOString(),
    );

    const counts = new Array<number>(scope.bucketCount).fill(0);
    for (const row of baseRows) {
      const t = Date.parse(row.created_at);
      if (Number.isNaN(t)) continue;
      const idx = Math.floor((t - earliest) / bucketMs);
      if (idx >= 0 && idx < scope.bucketCount) counts[idx] = (counts[idx] ?? 0) + 1;
    }

    const buckets = counts.map((count, i) => ({
      bucketStart: new Date(earliest + i * bucketMs).toISOString(),
      count,
    }));

    return {
      total24h: total24hRow?.total ?? 0,
      totalToday: totalTodayRow?.total ?? 0,
      totalSince: totalSinceRow?.total ?? 0,
      byAction,
      byResource,
      buckets,
    };
  },
};
