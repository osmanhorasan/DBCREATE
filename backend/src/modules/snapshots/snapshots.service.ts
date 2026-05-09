import { randomUUID } from "node:crypto";
import { getDb } from "../../db/sqlite";
import { buildBackup, restoreBackup, BackupPayload } from "../backup/backup.service";
import { buildSchemaDiff, buildMigrationSql, type SchemaDiff } from "./diff.service";
import type { Dialect } from "../export/generators/sql.generator";

type SnapshotRow = {
  id: string;
  project_id: string;
  name: string;
  payload_json: string;
  created_at: string;
};

const mapRow = (row: SnapshotRow) => ({
  id: row.id,
  projectId: row.project_id,
  name: row.name,
  createdAt: row.created_at,
});

export const createSnapshot = async (projectId: string, scope: string | null, name: string) => {
  const backup = await buildBackup(projectId, scope);
  if (!backup) return { ok: false as const, reason: "project_not_found" as const };

  const db = await getDb();
  const id = randomUUID();
  const now = new Date().toISOString();
  await db.run(
    "INSERT INTO schema_snapshots (id, project_id, name, payload_json, created_at) VALUES (?, ?, ?, ?, ?)",
    id,
    projectId,
    name,
    JSON.stringify(backup),
    now,
  );

  return { ok: true as const, data: { id, projectId, name, createdAt: now } };
};

export const listSnapshots = async (projectId: string) => {
  const db = await getDb();
  const rows = await db.all<SnapshotRow[]>(
    "SELECT id, project_id, name, payload_json, created_at FROM schema_snapshots WHERE project_id = ? ORDER BY created_at DESC",
    projectId,
  );
  return rows.map(mapRow);
};

export const getSnapshot = async (projectId: string, snapshotId: string) => {
  const db = await getDb();
  const row = await db.get<SnapshotRow>(
    "SELECT * FROM schema_snapshots WHERE id = ? AND project_id = ?",
    snapshotId,
    projectId,
  );
  if (!row) return null;
  return {
    id: row.id,
    projectId: row.project_id,
    name: row.name,
    createdAt: row.created_at,
    payload: JSON.parse(row.payload_json) as BackupPayload,
  };
};

export const deleteSnapshot = async (projectId: string, snapshotId: string) => {
  const db = await getDb();
  const result = await db.run(
    "DELETE FROM schema_snapshots WHERE id = ? AND project_id = ?",
    snapshotId,
    projectId,
  );
  return (result.changes ?? 0) > 0;
};

export const restoreSnapshot = async (
  projectId: string,
  snapshotId: string,
  scope: string | null,
  newName?: string,
) => {
  const snap = await getSnapshot(projectId, snapshotId);
  if (!snap) return { ok: false as const, reason: "snapshot_not_found" as const };
  return restoreBackup(snap.payload, scope, newName ?? `${snap.name} (restore)`);
};

export type DiffSource =
  | { kind: "snapshot"; id: string; name: string; createdAt: string }
  | { kind: "current"; name: string };

export type SnapshotDiffResult = {
  from: DiffSource;
  to: DiffSource;
  diff: SchemaDiff;
  migration: { dialect: Dialect; sql: string; warnings: string[] };
};

const loadPayload = async (
  projectId: string,
  scope: string | null,
  ref: "current" | string,
): Promise<
  | { ok: true; source: DiffSource; payload: BackupPayload }
  | { ok: false; reason: "snapshot_not_found" | "project_not_found" }
> => {
  if (ref === "current") {
    const payload = await buildBackup(projectId, scope);
    if (!payload) return { ok: false, reason: "project_not_found" };
    return {
      ok: true,
      source: { kind: "current", name: payload.project.name },
      payload,
    };
  }
  const snap = await getSnapshot(projectId, ref);
  if (!snap) return { ok: false, reason: "snapshot_not_found" };
  return {
    ok: true,
    source: {
      kind: "snapshot",
      id: snap.id,
      name: snap.name,
      createdAt: snap.createdAt,
    },
    payload: snap.payload,
  };
};

export const diffSnapshots = async (
  projectId: string,
  scope: string | null,
  fromRef: "current" | string,
  toRef: "current" | string,
  dialect: Dialect,
) => {
  const from = await loadPayload(projectId, scope, fromRef);
  if (!from.ok) return { ok: false as const, reason: from.reason };
  const to = await loadPayload(projectId, scope, toRef);
  if (!to.ok) return { ok: false as const, reason: to.reason };

  const diff = buildSchemaDiff(from.payload, to.payload);
  const migration = buildMigrationSql(diff, dialect);

  const result: SnapshotDiffResult = {
    from: from.source,
    to: to.source,
    diff,
    migration: { dialect, sql: migration.sql, warnings: migration.warnings },
  };
  return { ok: true as const, data: result };
};
