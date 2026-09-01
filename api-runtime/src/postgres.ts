import { Pool, type PoolClient, type QueryResult } from "pg";
import { sqliteSqlToPostgres } from "@dbcreate/runtime-core";

export type RuntimeDb = {
  dialect: "sqlite" | "postgres";
  get<T>(sql: string, ...params: unknown[]): Promise<T | undefined>;
  all<T>(sql: string, ...params: unknown[]): Promise<T>;
  run(sql: string, ...params: unknown[]): Promise<{ changes?: number }>;
  exec(sql: string): Promise<unknown>;
};

let pool: Pool | null = null;
let client: RuntimeDb | null = null;

const run = async (target: Pool | PoolClient, sql: string, params: unknown[] = []): Promise<QueryResult> => {
  const rewritten = sqliteSqlToPostgres(sql);
  const values = rewritten.pragmaTableInfo ? [rewritten.pragmaTableInfo] : params;
  return target.query(rewritten.sql, values);
};

const wrap = (target: Pool | PoolClient): RuntimeDb => ({
  dialect: "postgres",
  get: async <T>(sql: string, ...params: unknown[]): Promise<T | undefined> => {
    const result = await run(target, sql, params);
    return result.rows[0] as T | undefined;
  },
  all: async <T>(sql: string, ...params: unknown[]): Promise<T> => {
    const result = await run(target, sql, params);
    return result.rows as T;
  },
  run: async (sql: string, ...params: unknown[]): Promise<{ changes?: number }> => {
    const result = await run(target, sql, params);
    return { changes: result.rowCount ?? 0 };
  },
  exec: async (sql: string): Promise<void> => {
    const parts = sql
      .split(/;\s*(?=(?:[^']*'[^']*')*[^']*$)/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length <= 1) {
      await run(target, sql);
      return;
    }
    if ("connect" in target) {
      const c = await (target as Pool).connect();
      try {
        for (const part of parts) await run(c, part);
      } finally {
        c.release();
      }
      return;
    }
    for (const part of parts) await run(target, part);
  },
});

export const runPgMigrationFile = async (
  sql: string,
  record: { name: string; appliedAt: string },
): Promise<void> => {
  if (!pool) throw new Error("Postgres pool is not open");
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const rewritten = sqliteSqlToPostgres(sql);
    await c.query(rewritten.sql);
    await c.query("INSERT INTO schema_migrations (name, applied_at) VALUES ($1, $2)", [
      record.name,
      record.appliedAt,
    ]);
    await c.query("COMMIT");
  } catch (error) {
    try {
      await c.query("ROLLBACK");
    } catch {
      /* ignore */
    }
    throw error;
  } finally {
    c.release();
  }
};

export const openPostgres = async (connectionString: string): Promise<RuntimeDb> => {
  if (client) return client;
  pool = new Pool({ connectionString, max: 8 });
  await pool.query("SELECT 1");
  client = wrap(pool);
  return client;
};
