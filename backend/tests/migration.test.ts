import { describe, it, expect, afterAll } from "vitest";
import { getDb, rollbackMigration } from "../src/db/sqlite";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import { join } from "node:path";

const MIGRATIONS_DIR = join(__dirname, "..", "src", "db", "migrations");
const TEST_MIGRATION = "999_test_migration.sql";
const TEST_MIGRATION_DOWN = "999_test_migration.down.sql";
const TEST_TABLE = "_test_migrate_check";

afterAll(async () => {
  try { await unlink(join(MIGRATIONS_DIR, TEST_MIGRATION)); } catch { /* ok */ }
  try { await unlink(join(MIGRATIONS_DIR, TEST_MIGRATION_DOWN)); } catch { /* ok */ }
});

describe("Migration system", () => {
  it("has checksum + duration_ms columns", async () => {
    const db = await getDb();
    const cols = await db.all<{ name: string }[]>(
      "PRAGMA table_info(schema_migrations)",
    );
    const names = cols.map((c) => c.name);
    expect(names).toContain("checksum");
    expect(names).toContain("duration_ms");
  });

  it("existing migrations have checksums (backfilled on startup)", async () => {
    const db = await getDb();
    const rows = await db.all<{ name: string; checksum: string | null }[]>(
      "SELECT name, checksum FROM schema_migrations WHERE checksum IS NOT NULL",
    );
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.checksum).toHaveLength(64);
    }
  });

  it("rollbackMigration rejects missing rollback file", async () => {
    await expect(rollbackMigration("001_init.sql")).rejects.toThrow("Rollback dosyasi");
  });

  it("rollbackMigration rejects unapplied migration", async () => {
    await expect(rollbackMigration("nonexistent.sql")).rejects.toThrow("bulunamadi");
  });

  it("rollbackMigration applies rollback and removes record", async () => {
    const sql = "CREATE TABLE IF NOT EXISTS _test_migrate_rb (id INTEGER);";
    await writeFile(join(MIGRATIONS_DIR, TEST_MIGRATION), sql);
    const downSql = "DROP TABLE IF EXISTS _test_migrate_rb;";
    await writeFile(join(MIGRATIONS_DIR, TEST_MIGRATION_DOWN), downSql);

    const db = await getDb();

    // Manually insert a migration record to simulate applied migration
    // (the file may or may not have been picked up by the runner)
    const existing = await db.get<{ name: string }>(
      "SELECT name FROM schema_migrations WHERE name = ?", TEST_MIGRATION,
    );
    if (!existing) {
      await db.run(
        "INSERT INTO schema_migrations (name, applied_at) VALUES (?, ?)",
        TEST_MIGRATION, new Date().toISOString(),
      );
    }

    // Create the table so rollback can drop it
    await db.exec("CREATE TABLE IF NOT EXISTS _test_migrate_rb (id INTEGER)");

    await rollbackMigration(TEST_MIGRATION);

    const row = await db.get<{ name: string }>(
      "SELECT name FROM schema_migrations WHERE name = ?", TEST_MIGRATION,
    );
    expect(row).toBeUndefined();

    // Verify rollback SQL was executed
    const tableCheck = await db.get<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='_test_migrate_rb'",
    );
    expect(tableCheck).toBeUndefined();
  });
});
