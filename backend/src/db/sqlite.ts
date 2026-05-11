import { mkdir, readdir, readFile } from "node:fs/promises";
import path, { basename } from "node:path";
import sqlite3 from "sqlite3";
import { Database, open } from "sqlite";
import { env } from "../config/env";

let db: Database | null = null;

const MIGRATIONS_DIR = path.join(__dirname, "migrations");

const runMigrations = async (database: Database) => {
  await database.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      applied_at TEXT NOT NULL
    );
  `);

  const files = (await readdir(MIGRATIONS_DIR))
    .filter((file) => file.endsWith(".sql"))
    .sort();

  for (const file of files) {
    const exists = await database.get<{ name: string }>(
      "SELECT name FROM schema_migrations WHERE name = ?",
      file,
    );
    if (exists) {
      continue;
    }

    const sql = await readFile(path.join(MIGRATIONS_DIR, file), "utf8");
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
      throw new Error(`Migration failed (${basename(file)}): ${(error as Error).message}`);
    }
  }
};

export const getDb = async (): Promise<Database> => {
  if (db) {
    return db;
  }

  const filename = path.resolve(process.cwd(), env.sqlitePath);
  await mkdir(path.dirname(filename), { recursive: true });

  db = await open({
    filename,
    driver: sqlite3.Database,
  });

  await db.exec("PRAGMA foreign_keys = ON;");

  await runMigrations(db);

  return db;
};
