import type { SqlDialect } from "@dbcreate/runtime-core";

export type SqlRunResult = { changes?: number; lastID?: number };

export type SqlDb = {
  dialect: SqlDialect;
  get: <T>(sql: string, ...params: unknown[]) => Promise<T | undefined>;
  all: <T>(sql: string, ...params: unknown[]) => Promise<T>;
  run: (sql: string, ...params: unknown[]) => Promise<SqlRunResult>;
  exec: (sql: string) => Promise<unknown>;
};
