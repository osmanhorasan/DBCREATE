import { randomUUID } from "node:crypto";
import { getDb } from "../../db/sqlite";
import type { ViewRow, ViewOutput } from "./views.schema";
import { mapView } from "./views.schema";
import { searchRows } from "../data/data.service";

export const listViews = async (projectId: string): Promise<ViewOutput[]> => {
  const db = await getDb();
  const rows: ViewRow[] = await db.all(
    "SELECT * FROM views WHERE project_id = ? ORDER BY name ASC",
    projectId,
  );
  return rows.map(mapView);
};

export const getView = async (projectId: string, viewId: string): Promise<ViewOutput | null> => {
  const db = await getDb();
  const row: ViewRow | undefined = await db.get(
    "SELECT * FROM views WHERE id = ? AND project_id = ?",
    viewId,
    projectId,
  );
  return row ? mapView(row) : null;
};

export const createView = async (
  projectId: string,
  input: { name: string; tableId?: string | null | undefined; filter?: unknown; sort?: unknown },
): Promise<ViewOutput> => {
  const db = await getDb();
  const id = randomUUID();
  const now = new Date().toISOString();
  const filterJson = input.filter ? JSON.stringify(input.filter) : null;
  const sortJson = input.sort ? JSON.stringify(input.sort) : null;
  await db.run(
    "INSERT INTO views (id, project_id, name, table_id, filter_json, sort_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    id,
    projectId,
    input.name,
    input.tableId ?? null,
    filterJson,
    sortJson,
    now,
    now,
  );
  return (await getView(projectId, id))!;
};

export const updateView = async (
  projectId: string,
  viewId: string,
  input: { name?: string | undefined; tableId?: string | null | undefined; filter?: unknown; sort?: unknown },
): Promise<ViewOutput | null> => {
  const db = await getDb();
  const existing = await getView(projectId, viewId);
  if (!existing) return null;

  const now = new Date().toISOString();
  const name = input.name ?? existing.name;
  const tableId = input.tableId !== undefined ? input.tableId : existing.tableId;
  const filterJson = input.filter !== undefined
    ? (input.filter ? JSON.stringify(input.filter) : null)
    : (existing.filter ? JSON.stringify(existing.filter) : null);
  const sortJson = input.sort !== undefined
    ? (input.sort ? JSON.stringify(input.sort) : null)
    : (existing.sort ? JSON.stringify(existing.sort) : null);

  await db.run(
    "UPDATE views SET name = ?, table_id = ?, filter_json = ?, sort_json = ?, updated_at = ? WHERE id = ? AND project_id = ?",
    name,
    tableId,
    filterJson,
    sortJson,
    now,
    viewId,
    projectId,
  );
  return getView(projectId, viewId);
};

export const deleteView = async (projectId: string, viewId: string): Promise<boolean> => {
  const db = await getDb();
  const result = await db.run(
    "DELETE FROM views WHERE id = ? AND project_id = ?",
    viewId,
    projectId,
  );
  return (result.changes ?? 0) > 0;
};

export const executeView = async (
  projectId: string,
  viewId: string,
  limit: number,
  offset: number,
) => {
  const view = await getView(projectId, viewId);
  if (!view) return null;
  if (!view.tableId) {
    return {
      ok: true as const,
      data: [],
      meta: { total: 0, limit, offset, hasNext: false, nextCursor: null, sort: [], filter: null },
    };
  }

  return searchRows(projectId, view.tableId, {
    limit,
    offset,
    filter: view.filter ?? undefined,
    sort: view.sort ?? undefined,
  });
};
