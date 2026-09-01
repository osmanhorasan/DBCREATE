import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile } from "node:fs/promises";
import path, { basename, join } from "node:path";
import sqlite3 from "sqlite3";
import { Database, open } from "sqlite";
import { env } from "../config/env";
import { logger } from "../shared/logger";
import { dbQueryDuration, dbQueriesTotal } from "../modules/metrics/metrics.service";
import type { SqlDb } from "./types";
import { openPostgres, runPgMigrationFile } from "./postgres";

let db: SqlDb | null = null;

const compiledMigrations = path.join(__dirname, "migrations");
const sourceMigrations = path.join(__dirname, "..", "..", "src", "db", "migrations");
const MIGRATIONS_DIR = existsSync(compiledMigrations) ? compiledMigrations : sourceMigrations;

const instrumentDb = (database: Database): Database => {
  const measure = <A extends unknown[], R>(operation: string, fn: (...args: A) => R): ((...args: A) => R) => {
    return (...args: A): R => {
      const start = Date.now();
      try {
        const result = fn(...args);
        if (result instanceof Promise) {
          return result.finally(() => {
            dbQueryDuration.observe({ operation }, (Date.now() - start) / 1000);
            dbQueriesTotal.inc({ operation });
          }) as R;
        }
        dbQueryDuration.observe({ operation }, (Date.now() - start) / 1000);
        dbQueriesTotal.inc({ operation });
        return result;
      } catch (err) {
        dbQueryDuration.observe({ operation }, (Date.now() - start) / 1000);
        dbQueriesTotal.inc({ operation });
        throw err;
      }
    };
  };

  database.get = measure("get", database.get.bind(database));
  database.all = measure("all", database.all.bind(database)) as typeof database.all;
  database.run = measure("run", database.run.bind(database));
  database.exec = measure("exec", database.exec.bind(database));
  return database;
};

const checksum = (content: string): string => {
  return createHash("sha256").update(content, "utf8").digest("hex");
};

const ensureChecksumColumns = async (database: Database) => {
  const cols = await database.all<{ name: string }[]>(
    "PRAGMA table_info(schema_migrations)",
  );
  const names = cols.map((c) => c.name);
  if (!names.includes("checksum")) {
    await database.exec("ALTER TABLE schema_migrations ADD COLUMN checksum TEXT");
  }
  if (!names.includes("duration_ms")) {
    await database.exec("ALTER TABLE schema_migrations ADD COLUMN duration_ms INTEGER");
  }
};

const backfillChecksums = async (database: Database) => {
  const rows = await database.all<{ name: string; checksum: string | null }[]>(
    "SELECT name, checksum FROM schema_migrations WHERE checksum IS NULL",
  );
  for (const row of rows) {
    try {
      const content = await readFile(join(MIGRATIONS_DIR, row.name), "utf8");
      const chk = checksum(content);
      await database.run(
        "UPDATE schema_migrations SET checksum = ? WHERE name = ?",
        chk,
        row.name,
      );
    } catch {
      // migration dosyasi silinmis olabilir; checksum bos kalir
    }
  }
};

const verifyChecksums = async (database: Database) => {
  const rows = await database.all<{ name: string; checksum: string | null }[]>(
    "SELECT name, checksum FROM schema_migrations WHERE checksum IS NOT NULL",
  );
  for (const row of rows) {
    let content: string;
    try {
      content = await readFile(join(MIGRATIONS_DIR, row.name), "utf8");
    } catch {
      continue;
    }
    const chk = checksum(content);
    if (chk !== row.checksum) {
      const msg = "Migration dosyasi degismis! Checksum uyusmazligi.";
      if (env.nodeEnv === "production") {
        throw new Error(`${msg} (${row.name})`);
      }
      logger.warn({ migration: row.name }, msg);
    }
  }
};

const runMigrations = async (database: Database) => {
  await database.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      applied_at TEXT NOT NULL
    );
  `);

  await ensureChecksumColumns(database);
  await backfillChecksums(database);
  await verifyChecksums(database);

  const files = (await readdir(MIGRATIONS_DIR))
    .filter((file) => file.endsWith(".sql") && !file.endsWith(".down.sql") && !file.startsWith("999_"))
    .sort();

  for (const file of files) {
    const exists = await database.get<{ name: string }>(
      "SELECT name FROM schema_migrations WHERE name = ?",
      file,
    );
    if (exists) {
      continue;
    }

    let sql: string;
    try {
      sql = await readFile(path.join(MIGRATIONS_DIR, file), "utf8");
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") continue;
      throw err;
    }
    const chk = checksum(sql);
    const start = Date.now();

    await database.exec("BEGIN TRANSACTION;");
    try {
      await database.exec(sql);
      const duration = Date.now() - start;
      await database.run(
        "INSERT INTO schema_migrations (name, applied_at, checksum, duration_ms) VALUES (?, ?, ?, ?)",
        file,
        new Date().toISOString(),
        chk,
        duration,
      );
      await database.exec("COMMIT;");
      logger.info({ migration: file, duration_ms: duration }, "Migration uygulandi");
    } catch (error) {
      await database.exec("ROLLBACK;");
      throw new Error(`Migration failed (${basename(file)}): ${(error as Error).message}`);
    }
  }
};

const runPgMigrations = async (database: SqlDb) => {
  await database.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      applied_at TEXT NOT NULL
    );
  `);
  const cols = await database.all<{ name: string }[]>(
    `SELECT column_name AS name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'schema_migrations'`,
  );
  const names = new Set(cols.map((c) => c.name));
  if (!names.has("checksum")) {
    await database.exec("ALTER TABLE schema_migrations ADD COLUMN checksum TEXT");
  }
  if (!names.has("duration_ms")) {
    await database.exec("ALTER TABLE schema_migrations ADD COLUMN duration_ms INTEGER");
  }

  const files = (await readdir(MIGRATIONS_DIR))
    .filter((file) => file.endsWith(".sql") && !file.endsWith(".down.sql") && !file.startsWith("999_"))
    .sort();

  for (const file of files) {
    const exists = await database.get<{ name: string }>(
      "SELECT name FROM schema_migrations WHERE name = ?",
      file,
    );
    if (exists) continue;
    let sql: string;
    try {
      sql = await readFile(path.join(MIGRATIONS_DIR, file), "utf8");
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") continue;
      throw err;
    }
    const chk = checksum(sql);
    const start = Date.now();
    try {
      await runPgMigrationFile(sql, { name: file, checksum: chk, durationMs: Date.now() - start });
      logger.info({ migration: file, dialect: "postgres" }, "Migration uygulandi");
    } catch (error) {
      throw new Error(`Migration failed (${basename(file)}): ${(error as Error).message}`);
    }
  }
};

export const rollbackMigration = async (name: string) => {
  const database = await getDb();
  const row = await database.get<{ name: string }>(
    "SELECT name FROM schema_migrations WHERE name = ?",
    name,
  );
  if (!row) {
    throw new Error(`Migration '${name}' bulunamadi veya henuz uygulanmamis.`);
  }

  const downFile = name.replace(/\.sql$/i, ".down.sql");
  const downPath = join(MIGRATIONS_DIR, downFile);
  try {
    const sql = await readFile(downPath, "utf8");
    await database.exec("BEGIN TRANSACTION;");
    try {
      await database.exec(sql);
      await database.run("DELETE FROM schema_migrations WHERE name = ?", name);
      await database.exec("COMMIT;");
      logger.info({ migration: name }, "Migration geri alindi");
    } catch (error) {
      await database.exec("ROLLBACK;");
      throw new Error(`Rollback failed (${downFile}): ${(error as Error).message}`);
    }
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      throw new Error(`Rollback dosyasi bulunamadi: ${downFile}`);
    }
    throw err;
  }
};

const attachSqlite = (database: Database): SqlDb => {
  const app = database as unknown as SqlDb;
  app.dialect = "sqlite";
  return app;
};

export const getDb = async (): Promise<SqlDb> => {
  if (db) {
    return db;
  }

  if (env.databaseUrl) {
    db = await openPostgres(env.databaseUrl);
    await runPgMigrations(db);
    logger.info({ dialect: "postgres" }, "Postgres runtime acildi");
    return db;
  }

  const filename = path.resolve(process.cwd(), env.sqlitePath);
  await mkdir(path.dirname(filename), { recursive: true });

  const sqlite = await open({
    filename,
    driver: sqlite3.Database,
  });

  await sqlite.exec("PRAGMA foreign_keys = ON;");
  await sqlite.exec("PRAGMA journal_mode = WAL;");
  await sqlite.exec("PRAGMA cache_size = -8000;");
  await sqlite.exec("PRAGMA busy_timeout = 5000;");

  await runMigrations(sqlite);
  instrumentDb(sqlite);
  db = attachSqlite(sqlite);
  return db;
};

export const getDbDialect = async (): Promise<"sqlite" | "postgres"> => {
  const database = await getDb();
  return database.dialect;
};

