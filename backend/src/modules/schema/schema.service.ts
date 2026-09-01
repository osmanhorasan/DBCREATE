import { randomUUID } from "node:crypto";
import { getDb } from "../../db/sqlite";
import { invalidateGraphQlCache } from "../graphql/graphql.cache";

type TableRow = {
  id: string;
  project_id: string;
  name: string;
  created_at: string;
  updated_at: string;
};

type ColumnRow = {
  id: string;
  project_id: string;
  table_id: string;
  name: string;
  type: string;
  nullable: number;
  is_primary: number;
  is_unique: number;
  default_value: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

type RelationRow = {
  id: string;
  project_id: string;
  source_table_id: string;
  source_column_id: string;
  target_table_id: string;
  target_column_id: string;
  on_delete_action: string;
  on_update_action: string;
  created_at: string;
  updated_at: string;
};

type IndexRow = {
  id: string;
  project_id: string;
  table_id: string;
  name: string;
  column_ids_json: string;
  is_unique: number;
  created_at: string;
  updated_at: string;
};

type ColumnInput = {
  name: string;
  type: string;
  nullable?: boolean | undefined;
  isPrimary?: boolean | undefined;
  isUnique?: boolean | undefined;
  defaultValue?: string | null | undefined;
  sortOrder?: number | undefined;
};

type UpdateColumnInput = {
  name?: string | undefined;
  type?: string | undefined;
  nullable?: boolean | undefined;
  isPrimary?: boolean | undefined;
  isUnique?: boolean | undefined;
  defaultValue?: string | null | undefined;
  sortOrder?: number | undefined;
};

type CreateRelationInput = {
  sourceTableId: string;
  sourceColumnId: string;
  targetTableId: string;
  targetColumnId: string;
  onDeleteAction?: string | undefined;
  onUpdateAction?: string | undefined;
};

type UpdateRelationInput = {
  onDeleteAction?: string | undefined;
  onUpdateAction?: string | undefined;
};

type CreateIndexInput = {
  name: string;
  columnIds: string[];
  isUnique?: boolean | undefined;
};

type UpdateIndexInput = {
  name?: string | undefined;
  columnIds?: string[] | undefined;
  isUnique?: boolean | undefined;
};

const ensureProjectExists = async (projectId: string): Promise<boolean> => {
  const db = await getDb();
  const project = await db.get<{ id: string }>("SELECT id FROM projects WHERE id = ?", projectId);
  return Boolean(project);
};

const ensureTableExists = async (projectId: string, tableId: string): Promise<boolean> => {
  const db = await getDb();
  const tableRow = await db.get<{ id: string }>(
    "SELECT id FROM tables_meta WHERE id = ? AND project_id = ?",
    tableId,
    projectId,
  );
  return Boolean(tableRow);
};

const mapColumn = (row: ColumnRow) => ({
  id: row.id,
  projectId: row.project_id,
  tableId: row.table_id,
  name: row.name,
  type: row.type,
  nullable: Boolean(row.nullable),
  isPrimary: Boolean(row.is_primary),
  isUnique: Boolean(row.is_unique),
  defaultValue: row.default_value,
  sortOrder: row.sort_order,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const mapTable = (row: TableRow) => ({
  id: row.id,
  projectId: row.project_id,
  name: row.name,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const mapRelation = (row: RelationRow) => ({
  id: row.id,
  projectId: row.project_id,
  sourceTableId: row.source_table_id,
  sourceColumnId: row.source_column_id,
  targetTableId: row.target_table_id,
  targetColumnId: row.target_column_id,
  onDeleteAction: row.on_delete_action,
  onUpdateAction: row.on_update_action,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const mapIndex = (row: IndexRow) => ({
  id: row.id,
  projectId: row.project_id,
  tableId: row.table_id,
  name: row.name,
  columnIds: JSON.parse(row.column_ids_json) as string[],
  isUnique: Boolean(row.is_unique),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export const listTables = async (projectId: string) => {
  const db = await getDb();
  const rows = await db.all<TableRow[]>(
    "SELECT * FROM tables_meta WHERE project_id = ? ORDER BY updated_at DESC",
    projectId,
  );
  return rows.map(mapTable);
};

export const getTableById = async (projectId: string, tableId: string) => {
  const db = await getDb();
  const row = await db.get<TableRow>(
    "SELECT * FROM tables_meta WHERE id = ? AND project_id = ?",
    tableId,
    projectId,
  );
  return row ? mapTable(row) : null;
};

export const createTable = async (projectId: string, name: string) => {
  if (!(await ensureProjectExists(projectId))) {
    return { ok: false as const, reason: "project_not_found" as const };
  }

  const db = await getDb();
  const id = randomUUID();
  const now = new Date().toISOString();

  await db.run(
    "INSERT INTO tables_meta (id, project_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
    id,
    projectId,
    name,
    now,
    now,
  );

  invalidateGraphQlCache(projectId);
  return {
    ok: true as const,
    data: { id, projectId, name, createdAt: now, updatedAt: now },
  };
};

export const updateTable = async (projectId: string, tableId: string, name: string) => {
  const db = await getDb();
  const now = new Date().toISOString();
  const result = await db.run(
    "UPDATE tables_meta SET name = ?, updated_at = ? WHERE id = ? AND project_id = ?",
    name,
    now,
    tableId,
    projectId,
  );
  const ok = (result.changes ?? 0) > 0;
  if (ok) invalidateGraphQlCache(projectId);
  return ok;
};

export const deleteTable = async (projectId: string, tableId: string) => {
  const db = await getDb();
  const result = await db.run("DELETE FROM tables_meta WHERE id = ? AND project_id = ?", tableId, projectId);
  const ok = (result.changes ?? 0) > 0;
  if (ok) invalidateGraphQlCache(projectId);
  return ok;
};

export const listColumns = async (projectId: string, tableId: string) => {
  const db = await getDb();
  const rows = await db.all<ColumnRow[]>(
    "SELECT * FROM columns_meta WHERE project_id = ? AND table_id = ? ORDER BY sort_order ASC, created_at ASC",
    projectId,
    tableId,
  );
  return rows.map(mapColumn);
};

export const getColumnById = async (projectId: string, tableId: string, columnId: string) => {
  const db = await getDb();
  const row = await db.get<ColumnRow>(
    "SELECT * FROM columns_meta WHERE id = ? AND project_id = ? AND table_id = ?",
    columnId,
    projectId,
    tableId,
  );
  return row ? mapColumn(row) : null;
};

export const createColumn = async (projectId: string, tableId: string, input: ColumnInput) => {
  if (!(await ensureProjectExists(projectId))) {
    return { ok: false as const, reason: "project_not_found" as const };
  }

  if (!(await ensureTableExists(projectId, tableId))) {
    return { ok: false as const, reason: "table_not_found" as const };
  }

  const db = await getDb();
  const id = randomUUID();
  const now = new Date().toISOString();

  await db.run(
    `INSERT INTO columns_meta
      (id, project_id, table_id, name, type, nullable, is_primary, is_unique, default_value, sort_order, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    projectId,
    tableId,
    input.name,
    input.type,
    input.nullable === false ? 0 : 1,
    input.isPrimary ? 1 : 0,
    input.isUnique ? 1 : 0,
    input.defaultValue ?? null,
    input.sortOrder ?? 0,
    now,
    now,
  );

  const created = await getColumnById(projectId, tableId, id);
  invalidateGraphQlCache(projectId);
  return { ok: true as const, data: created };
};

export const updateColumn = async (
  projectId: string,
  tableId: string,
  columnId: string,
  input: UpdateColumnInput,
) => {
  const current = await getColumnById(projectId, tableId, columnId);
  if (!current) {
    return false;
  }

  const next = {
    name: input.name ?? current.name,
    type: input.type ?? current.type,
    nullable: input.nullable ?? current.nullable,
    isPrimary: input.isPrimary ?? current.isPrimary,
    isUnique: input.isUnique ?? current.isUnique,
    defaultValue: input.defaultValue === undefined ? current.defaultValue : input.defaultValue,
    sortOrder: input.sortOrder ?? current.sortOrder,
  };

  const db = await getDb();
  const now = new Date().toISOString();
  await db.run(
    `UPDATE columns_meta
      SET name = ?, type = ?, nullable = ?, is_primary = ?, is_unique = ?, default_value = ?, sort_order = ?, updated_at = ?
      WHERE id = ? AND project_id = ? AND table_id = ?`,
    next.name,
    next.type,
    next.nullable ? 1 : 0,
    next.isPrimary ? 1 : 0,
    next.isUnique ? 1 : 0,
    next.defaultValue,
    next.sortOrder,
    now,
    columnId,
    projectId,
    tableId,
  );
  invalidateGraphQlCache(projectId);
  return true;
};

export const deleteColumn = async (projectId: string, tableId: string, columnId: string) => {
  const db = await getDb();
  const result = await db.run(
    "DELETE FROM columns_meta WHERE id = ? AND project_id = ? AND table_id = ?",
    columnId,
    projectId,
    tableId,
  );
  const ok = (result.changes ?? 0) > 0;
  if (ok) invalidateGraphQlCache(projectId);
  return ok;
};

export const listRelations = async (projectId: string) => {
  const db = await getDb();
  const rows = await db.all<RelationRow[]>(
    "SELECT * FROM relations_meta WHERE project_id = ? ORDER BY created_at ASC",
    projectId,
  );
  return rows.map(mapRelation);
};

export const getRelationById = async (projectId: string, relationId: string) => {
  const db = await getDb();
  const row = await db.get<RelationRow>(
    "SELECT * FROM relations_meta WHERE id = ? AND project_id = ?",
    relationId,
    projectId,
  );
  return row ? mapRelation(row) : null;
};

const ensureColumnInTable = async (projectId: string, tableId: string, columnId: string): Promise<boolean> => {
  const db = await getDb();
  const row = await db.get<{ id: string }>(
    "SELECT id FROM columns_meta WHERE id = ? AND table_id = ? AND project_id = ?",
    columnId,
    tableId,
    projectId,
  );
  return Boolean(row);
};

const ensureColumnsInTable = async (
  projectId: string,
  tableId: string,
  columnIds: string[],
): Promise<boolean> => {
  const db = await getDb();
  const placeholders = columnIds.map(() => "?").join(", ");
  const row = await db.get<{ total: number }>(
    `SELECT COUNT(*) AS total FROM columns_meta
     WHERE project_id = ? AND table_id = ? AND id IN (${placeholders})`,
    projectId,
    tableId,
    ...columnIds,
  );
  return (row?.total ?? 0) === columnIds.length;
};

export const createRelation = async (projectId: string, input: CreateRelationInput) => {
  if (!(await ensureProjectExists(projectId))) {
    return { ok: false as const, reason: "project_not_found" as const };
  }

  if (!(await ensureTableExists(projectId, input.sourceTableId)) || !(await ensureTableExists(projectId, input.targetTableId))) {
    return { ok: false as const, reason: "table_not_found" as const };
  }

  if (
    !(await ensureColumnInTable(projectId, input.sourceTableId, input.sourceColumnId)) ||
    !(await ensureColumnInTable(projectId, input.targetTableId, input.targetColumnId))
  ) {
    return { ok: false as const, reason: "column_not_found" as const };
  }

  const db = await getDb();
  const id = randomUUID();
  const now = new Date().toISOString();
  await db.run(
    `INSERT INTO relations_meta
      (id, project_id, source_table_id, source_column_id, target_table_id, target_column_id, on_delete_action, on_update_action, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    projectId,
    input.sourceTableId,
    input.sourceColumnId,
    input.targetTableId,
    input.targetColumnId,
    input.onDeleteAction ?? "NO ACTION",
    input.onUpdateAction ?? "NO ACTION",
    now,
    now,
  );

  const created = await getRelationById(projectId, id);
  return { ok: true as const, data: created };
};

export const updateRelation = async (projectId: string, relationId: string, input: UpdateRelationInput) => {
  const current = await getRelationById(projectId, relationId);
  if (!current) {
    return false;
  }

  const nextOnDelete = input.onDeleteAction ?? current.onDeleteAction;
  const nextOnUpdate = input.onUpdateAction ?? current.onUpdateAction;
  const now = new Date().toISOString();
  const db = await getDb();
  await db.run(
    `UPDATE relations_meta
      SET on_delete_action = ?, on_update_action = ?, updated_at = ?
      WHERE id = ? AND project_id = ?`,
    nextOnDelete,
    nextOnUpdate,
    now,
    relationId,
    projectId,
  );
  return true;
};

export const deleteRelation = async (projectId: string, relationId: string) => {
  const db = await getDb();
  const result = await db.run(
    "DELETE FROM relations_meta WHERE id = ? AND project_id = ?",
    relationId,
    projectId,
  );
  return (result.changes ?? 0) > 0;
};

export const listIndexes = async (projectId: string, tableId: string) => {
  const db = await getDb();
  const rows = await db.all<IndexRow[]>(
    "SELECT * FROM indexes_meta WHERE project_id = ? AND table_id = ? ORDER BY created_at ASC",
    projectId,
    tableId,
  );
  return rows.map(mapIndex);
};

export const getIndexById = async (projectId: string, tableId: string, indexId: string) => {
  const db = await getDb();
  const row = await db.get<IndexRow>(
    "SELECT * FROM indexes_meta WHERE id = ? AND project_id = ? AND table_id = ?",
    indexId,
    projectId,
    tableId,
  );
  return row ? mapIndex(row) : null;
};

export const createIndex = async (projectId: string, tableId: string, input: CreateIndexInput) => {
  if (!(await ensureProjectExists(projectId))) {
    return { ok: false as const, reason: "project_not_found" as const };
  }
  if (!(await ensureTableExists(projectId, tableId))) {
    return { ok: false as const, reason: "table_not_found" as const };
  }
  if (!(await ensureColumnsInTable(projectId, tableId, input.columnIds))) {
    return { ok: false as const, reason: "column_not_found" as const };
  }

  const db = await getDb();
  const id = randomUUID();
  const now = new Date().toISOString();
  await db.run(
    `INSERT INTO indexes_meta
      (id, project_id, table_id, name, column_ids_json, is_unique, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    projectId,
    tableId,
    input.name,
    JSON.stringify(input.columnIds),
    input.isUnique ? 1 : 0,
    now,
    now,
  );
  const created = await getIndexById(projectId, tableId, id);
  return { ok: true as const, data: created };
};

export const updateIndex = async (
  projectId: string,
  tableId: string,
  indexId: string,
  input: UpdateIndexInput,
) => {
  const current = await getIndexById(projectId, tableId, indexId);
  if (!current) {
    return { ok: false as const, reason: "index_not_found" as const };
  }

  const next = {
    name: input.name ?? current.name,
    columnIds: input.columnIds ?? current.columnIds,
    isUnique: input.isUnique ?? current.isUnique,
  };

  if (!(await ensureColumnsInTable(projectId, tableId, next.columnIds))) {
    return { ok: false as const, reason: "column_not_found" as const };
  }

  const db = await getDb();
  const now = new Date().toISOString();
  await db.run(
    `UPDATE indexes_meta
      SET name = ?, column_ids_json = ?, is_unique = ?, updated_at = ?
      WHERE id = ? AND project_id = ? AND table_id = ?`,
    next.name,
    JSON.stringify(next.columnIds),
    next.isUnique ? 1 : 0,
    now,
    indexId,
    projectId,
    tableId,
  );

  const updated = await getIndexById(projectId, tableId, indexId);
  return { ok: true as const, data: updated };
};

export const deleteIndex = async (projectId: string, tableId: string, indexId: string) => {
  const db = await getDb();
  const result = await db.run(
    "DELETE FROM indexes_meta WHERE id = ? AND project_id = ? AND table_id = ?",
    indexId,
    projectId,
    tableId,
  );
  return (result.changes ?? 0) > 0;
};
