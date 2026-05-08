import { randomUUID } from "node:crypto";
import { getDb } from "../../db/sqlite";
import { buildBackup, restoreBackup, BackupPayload } from "../backup/backup.service";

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
