import { mkdir, readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import sqlite3 from "sqlite3";
import { Database, open } from "sqlite";
import { env } from "./config";

let db: Database | null = null;

const dirExists = async (dir: string): Promise<boolean> => {
  try {
    const s = await stat(dir);
    return s.isDirectory();
  } catch {
    return false;
  }
};

const resolveMigrationsDir = async (): Promise<string | null> => {
  if (env.migrationsDir) {
    const abs = path.resolve(process.cwd(), env.migrationsDir);
    if (await dirExists(abs)) return abs;
    return null;
  }
  const candidates = [
    path.resolve(process.cwd(), "../backend/src/db/migrations"),
    path.resolve(process.cwd(), "../backend/dist/db/migrations"),
    path.resolve(__dirname, "../../backend/src/db/migrations"),
    path.resolve(__dirname, "../../../backend/src/db/migrations"),
  ];
  for (const candidate of candidates) {
    if (await dirExists(candidate)) return candidate;
  }
  return null;
};

const runMigrations = async (database: Database): Promise<void> => {
  const dir = await resolveMigrationsDir();
  if (!dir) {
    return;
  }

  await database.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      applied_at TEXT NOT NULL
    );
  `);

  const files = (await readdir(dir))
    .filter((file) => file.endsWith(".sql"))
    .sort();

  for (const file of files) {
    const exists = await database.get<{ name: string }>(
      "SELECT name FROM schema_migrations WHERE name = ?",
      file,
    );
    if (exists) continue;

    const sql = await readFile(path.join(dir, file), "utf8");
    await database.exec("BEGIN TRANSACTION;");
    try {
      await database.exec(sql);
      await database.run(
        "INSERT INTO schema_migrations (name, applied_at) VALUES (?, ?)",
        file,
        new Date().toISOString(),
      );
      await database.exec("COMMIT;");
    } catch (error) {
      await database.exec("ROLLBACK;");
      throw new Error(
        `Migration failed (${file}): ${(error as Error).message}`,
      );
    }
  }
};

export const getDb = async (): Promise<Database> => {
  if (db) return db;
  const filename = path.resolve(process.cwd(), env.sqlitePath);
  await mkdir(path.dirname(filename), { recursive: true });
  db = await open({ filename, driver: sqlite3.Database });
  await db.exec("PRAGMA foreign_keys = ON;");
  await db.exec("PRAGMA journal_mode = WAL;");
  await db.exec("PRAGMA cache_size = -8000;");
  await db.exec("PRAGMA busy_timeout = 5000;");
  await runMigrations(db);
  return db;
};
