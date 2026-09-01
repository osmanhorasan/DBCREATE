import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  isAllowedUploadMime,
  publishedMediaStillReferenced,
  resolveMaxUploadBytes,
  toMediaHref,
  unpublishedMediaStillReferenced,
} from "@dbcreate/runtime-core";
import { getDb } from "../../db/sqlite";
import { env } from "../../config/env";
import { getRuntimeSchemaForProject } from "../apiRuntime/apiRuntime.schemaResolver";
import { liveSlugForProject } from "../publish/publish.service";

export type FileRecord = {
  id: string;
  projectId: string;
  originalName: string;
  mime: string;
  size: number;
  createdAt: string;
  url: string;
};

type FileRow = {
  id: string;
  project_id: string;
  original_name: string;
  mime: string;
  size: number;
  created_at: string;
};

const mapFile = (row: FileRow): FileRecord => ({
  id: row.id,
  projectId: row.project_id,
  originalName: row.original_name,
  mime: row.mime,
  size: row.size,
  createdAt: row.created_at,
  url: toMediaHref(row.id),
});

export const sqliteDataDir = (): string =>
  path.dirname(path.resolve(process.cwd(), env.sqlitePath));

export const fileAbsolutePath = (projectId: string, fileId: string): string =>
  path.join(sqliteDataDir(), "uploads", projectId, fileId);

const sanitizeName = (name: string): string => {
  const base = name.replace(/[/\\]/g, "_").replace(/\0/g, "").trim() || "file";
  return base.slice(0, 255);
};

export type SaveFileResult =
  | { ok: true; file: FileRecord }
  | { ok: false; status: 400; error: string };

export const saveUploadedFile = async (
  projectId: string,
  input: { buffer: Buffer; originalName: string; mime: string },
): Promise<SaveFileResult> => {
  const mime = (input.mime || "application/octet-stream").toLowerCase().trim();
  if (!isAllowedUploadMime(mime)) {
    return { ok: false, status: 400, error: "Bu dosya turu kabul edilmiyor." };
  }
  const maxBytes = resolveMaxUploadBytes(process.env.MAX_UPLOAD_BYTES);
  if (input.buffer.length > maxBytes) {
    return {
      ok: false,
      status: 400,
      error: `Dosya ${Math.floor(maxBytes / (1024 * 1024))} MB sinirini asiyor.`,
    };
  }
  if (input.buffer.length === 0) {
    return { ok: false, status: 400, error: "Bos dosya yuklenemez." };
  }

  const id = randomUUID();
  const originalName = sanitizeName(input.originalName);
  const createdAt = new Date().toISOString();
  const abs = fileAbsolutePath(projectId, id);
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, input.buffer);

  const db = await getDb();
  await db.run(
    `INSERT INTO files_meta (id, project_id, original_name, mime, size, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    id,
    projectId,
    originalName,
    mime,
    input.buffer.length,
    createdAt,
  );

  return {
    ok: true,
    file: {
      id,
      projectId,
      originalName,
      mime,
      size: input.buffer.length,
      createdAt,
      url: toMediaHref(id),
    },
  };
};

export const getStoredFile = async (
  projectId: string,
  fileId: string,
): Promise<{ file: FileRecord; bytes: Buffer } | null> => {
  const db = await getDb();
  const row = await db.get<FileRow>(
    `SELECT id, project_id, original_name, mime, size, created_at
       FROM files_meta WHERE id = ? AND project_id = ?`,
    fileId,
    projectId,
  );
  if (!row) return null;
  try {
    const bytes = await readFile(fileAbsolutePath(projectId, fileId));
    return { file: mapFile(row), bytes };
  } catch {
    return null;
  }
};

export const deleteStoredFile = async (projectId: string, fileId: string): Promise<void> => {
  const db = await getDb();
  await db.run(`DELETE FROM files_meta WHERE id = ? AND project_id = ?`, fileId, projectId);
  try {
    await unlink(fileAbsolutePath(projectId, fileId));
  } catch {
    // Missing or locked file must not undo a successful row delete.
  }
};

export const purgeUnreferencedMediaFiles = async (
  projectId: string,
  fileIds: string[],
): Promise<void> => {
  const unique = [...new Set(fileIds.filter((id) => id.length > 0))];
  if (unique.length === 0) return;
  const db = await getDb();
  const slug = await liveSlugForProject(projectId);
  const schema = slug ? await getRuntimeSchemaForProject(projectId) : null;
  for (const fileId of unique) {
    const still = slug
      ? schema
        ? await publishedMediaStillReferenced(db, slug, schema.tables, fileId)
        : true
      : await unpublishedMediaStillReferenced(db, projectId, fileId);
    if (still) continue;
    await deleteStoredFile(projectId, fileId);
  }
};
