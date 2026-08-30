#!/usr/bin/env node
/**
 * Consistent SQLite backup via `sqlite3 .backup` when the CLI exists,
 * otherwise a WAL-aware file copy of SQLITE_PATH.
 *
 * Usage:
 *   SQLITE_PATH=./backend/data/nocode.db node scripts/backup-sqlite.mjs
 *   node scripts/backup-sqlite.mjs --src ./backend/data/nocode.db --dest ./backups
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync, unlinkSync } from "node:fs";
import path from "node:path";

const arg = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  if (i >= 0 && process.argv[i + 1]) return process.argv[i + 1];
  return fallback;
};

const src = path.resolve(
  arg("--src", process.env.SQLITE_PATH || "./backend/data/nocode.db"),
);
const destDir = path.resolve(arg("--dest", process.env.BACKUP_DIR || "./backups"));
const keepDays = Number(process.env.BACKUP_KEEP_DAYS || "14");

if (!existsSync(src)) {
  console.error(`Source database not found: ${src}`);
  process.exit(1);
}

mkdirSync(destDir, { recursive: true });
const ts = new Date().toISOString().replace(/[:.]/g, "-");
const out = path.join(destDir, `nocode-${ts}.db`);

const cli = spawnSync("sqlite3", [src, `.backup '${out.replace(/'/g, "''")}'`], {
  encoding: "utf8",
});

if (cli.error || cli.status !== 0) {
  copyFileSync(src, out);
  const wal = `${src}-wal`;
  const shm = `${src}-shm`;
  if (existsSync(wal)) copyFileSync(wal, `${out}-wal`);
  if (existsSync(shm)) copyFileSync(shm, `${out}-shm`);
  console.warn("sqlite3 CLI missing or failed; used file copy (stop writers for a crash-safe backup).");
} else {
  console.log(`Backup written: ${out}`);
}

if (Number.isFinite(keepDays) && keepDays > 0) {
  const cutoff = Date.now() - keepDays * 24 * 60 * 60 * 1000;
  for (const name of readdirSync(destDir)) {
    if (!name.startsWith("nocode-") || !name.endsWith(".db")) continue;
    const p = path.join(destDir, name);
    if (statSync(p).mtimeMs < cutoff) unlinkSync(p);
  }
}
