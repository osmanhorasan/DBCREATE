import { Pool, type PoolClient, type QueryResult } from "pg";
import { sqliteSqlToPostgres, type SqlDialect } from "@dbcreate/runtime-core";
import type { SqlDb, SqlRunResult } from "./types";

let pool: Pool | null = null;
let client: SqlDb | null = null;

const requirePool = (): Pool => {
  if (!pool) throw new Error("Postgres pool is not open");
  return pool;
};

const asRows = (result: QueryResult): unknown[] => result.rows;

const run = async (target: Pool | PoolClient, sql: string, params: unknown[] = []): Promise<QueryResult> => {
  const rewritten = sqliteSqlToPostgres(sql);
  const values = rewritten.pragmaTableInfo ? [rewritten.pragmaTableInfo] : params;
  return target.query(rewritten.sql, values);
};

const wrapTarget = (target: Pool | PoolClient, dialect: SqlDialect = "postgres"): SqlDb => ({
  dialect,
  get: async <T>(sql: string, ...params: unknown[]): Promise<T | undefined> => {
    const result = await run(target, sql, params);
    return asRows(result)[0] as T | undefined;
  },
  all: async <T>(sql: string, ...params: unknown[]): Promise<T> => {
    const result = await run(target, sql, params);
    return asRows(result) as T;
  },
  run: async (sql: string, ...params: unknown[]): Promise<SqlRunResult> => {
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
    if ("connect" in target && typeof (target as Pool).connect === "function") {
      const pool = target as Pool;
      const c = await pool.connect();
      try {
        for (const part of parts) {
          await run(c, part);
        }
      } finally {
        c.release();
      }
      return;
    }
    for (const part of parts) {
      await run(target, part);
    }
  },
});

export const runPgMigrationFile = async (
  sql: string,
  record: { name: string; checksum: string; durationMs: number },
): Promise<void> => {
  const p = requirePool();
  const c = await p.connect();
  try {
    await c.query("BEGIN");
    const rewritten = sqliteSqlToPostgres(sql);
    if (!/^SELECT 1 WHERE false$/i.test(rewritten.sql.trim())) {
      await c.query(rewritten.sql);
    }
    await c.query(
      `INSERT INTO schema_migrations (name, applied_at, checksum, duration_ms) VALUES ($1, $2, $3, $4)`,
      [record.name, new Date().toISOString(), record.checksum, record.durationMs],
    );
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

export const openPostgres = async (connectionString: string): Promise<SqlDb> => {
  if (client) return client;
  pool = new Pool({ connectionString, max: 8 });
  await pool.query("SELECT 1");
  client = wrapTarget(pool);
  return client;
};
