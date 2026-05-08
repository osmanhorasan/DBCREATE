import { randomUUID } from "node:crypto";
import { getDb } from "../../db/sqlite";

type BackupTable = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  columns: Array<{
    id: string;
    name: string;
    type: string;
    nullable: boolean;
    isPrimary: boolean;
    isUnique: boolean;
    defaultValue: string | null;
    sortOrder: number;
  }>;
  indexes: Array<{
    id: string;
    name: string;
    columnIds: string[];
    isUnique: boolean;
  }>;
  rows: Array<Record<string, unknown>>;
};

export type BackupPayload = {
  version: 1;
  exportedAt: string;
  project: { id: string; name: string };
  tables: BackupTable[];
  relations: Array<{
    sourceTableId: string;
    sourceColumnId: string;
    targetTableId: string;
    targetColumnId: string;
    onDeleteAction: string;
    onUpdateAction: string;
  }>;
};

const ensureProjectExists = async (projectId: string, scope: string | null): Promise<{ id: string; name: string } | null> => {
  const db = await getDb();
  const project = scope === null
    ? await db.get<{ id: string; name: string }>("SELECT id, name FROM projects WHERE id = ? AND user_id IS NULL", projectId)
    : await db.get<{ id: string; name: string }>("SELECT id, name FROM projects WHERE id = ? AND user_id = ?", projectId, scope);
  return project ?? null;
};

export const buildBackup = async (projectId: string, scope: string | null): Promise<BackupPayload | null> => {
  const project = await ensureProjectExists(projectId, scope);
  if (!project) return null;

  const db = await getDb();
  const tables = await db.all<{ id: string; name: string; created_at: string; updated_at: string }[]>(
    "SELECT id, name, created_at, updated_at FROM tables_meta WHERE project_id = ? ORDER BY created_at ASC",
    projectId,
  );

  const out: BackupTable[] = [];
  for (const table of tables) {
    const columns = await db.all<{
      id: string;
      name: string;
      type: string;
      nullable: number;
      is_primary: number;
      is_unique: number;
      default_value: string | null;
      sort_order: number;
    }[]>(
      `SELECT id, name, type, nullable, is_primary, is_unique, default_value, sort_order
       FROM columns_meta WHERE project_id = ? AND table_id = ? ORDER BY sort_order ASC, created_at ASC`,
      projectId,
      table.id,
    );
    const indexes = await db.all<{ id: string; name: string; column_ids_json: string; is_unique: number }[]>(
      "SELECT id, name, column_ids_json, is_unique FROM indexes_meta WHERE project_id = ? AND table_id = ?",
      projectId,
      table.id,
    );
    const rows = await db.all<{ data_json: string }[]>(
      "SELECT data_json FROM rows_meta WHERE project_id = ? AND table_id = ? ORDER BY created_at ASC",
      projectId,
      table.id,
    );

    out.push({
      id: table.id,
      name: table.name,
      createdAt: table.created_at,
      updatedAt: table.updated_at,
      columns: columns.map((c) => ({
        id: c.id,
        name: c.name,
        type: c.type,
        nullable: Boolean(c.nullable),
        isPrimary: Boolean(c.is_primary),
        isUnique: Boolean(c.is_unique),
        defaultValue: c.default_value,
        sortOrder: c.sort_order,
      })),
      indexes: indexes.map((idx) => ({
        id: idx.id,
        name: idx.name,
        columnIds: JSON.parse(idx.column_ids_json) as string[],
        isUnique: Boolean(idx.is_unique),
      })),
      rows: rows.map((r) => JSON.parse(r.data_json) as Record<string, unknown>),
    });
  }

  const relations = await db.all<{
    source_table_id: string;
    source_column_id: string;
    target_table_id: string;
    target_column_id: string;
    on_delete_action: string;
    on_update_action: string;
  }[]>(
    `SELECT source_table_id, source_column_id, target_table_id, target_column_id, on_delete_action, on_update_action
     FROM relations_meta WHERE project_id = ?`,
    projectId,
  );

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    project: { id: project.id, name: project.name },
    tables: out,
    relations: relations.map((r) => ({
      sourceTableId: r.source_table_id,
      sourceColumnId: r.source_column_id,
      targetTableId: r.target_table_id,
      targetColumnId: r.target_column_id,
      onDeleteAction: r.on_delete_action,
      onUpdateAction: r.on_update_action,
    })),
  };
};

export const restoreBackup = async (
  payload: BackupPayload,
  scope: string | null,
  newName?: string,
) => {
  if (payload.version !== 1) {
    return { ok: false as const, reason: "unsupported_version" as const };
  }

  const db = await getDb();
  const now = new Date().toISOString();
  const newProjectId = randomUUID();
  const projectName = newName ?? `${payload.project.name} (restore ${now.slice(0, 10)})`;

  const tableIdMap = new Map<string, string>();
  const columnIdMap = new Map<string, string>();

  await db.exec("BEGIN TRANSACTION;");
  try {
    await db.run(
      "INSERT INTO projects (id, name, created_at, updated_at, user_id) VALUES (?, ?, ?, ?, ?)",
      newProjectId,
      projectName,
      now,
      now,
      scope,
    );

    for (const table of payload.tables) {
      const newTableId = randomUUID();
      tableIdMap.set(table.id, newTableId);
      await db.run(
        "INSERT INTO tables_meta (id, project_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
        newTableId,
        newProjectId,
        table.name,
        now,
        now,
      );

      for (const column of table.columns) {
        const newColumnId = randomUUID();
        columnIdMap.set(column.id, newColumnId);
        await db.run(
          `INSERT INTO columns_meta
            (id, project_id, table_id, name, type, nullable, is_primary, is_unique, default_value, sort_order, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          newColumnId,
          newProjectId,
          newTableId,
          column.name,
          column.type,
          column.nullable ? 1 : 0,
          column.isPrimary ? 1 : 0,
          column.isUnique ? 1 : 0,
          column.defaultValue,
          column.sortOrder,
          now,
          now,
        );
      }

      for (const idx of table.indexes) {
        const remappedIds = idx.columnIds.map((id) => columnIdMap.get(id)).filter((v): v is string => Boolean(v));
        if (remappedIds.length === 0) continue;
        await db.run(
          `INSERT INTO indexes_meta
            (id, project_id, table_id, name, column_ids_json, is_unique, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          randomUUID(),
          newProjectId,
          newTableId,
          idx.name,
          JSON.stringify(remappedIds),
          idx.isUnique ? 1 : 0,
          now,
          now,
        );
      }

      for (const row of table.rows) {
        await db.run(
          "INSERT INTO rows_meta (id, project_id, table_id, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
          randomUUID(),
          newProjectId,
          newTableId,
          JSON.stringify(row),
          now,
          now,
        );
      }
    }

    for (const rel of payload.relations) {
      const srcTable = tableIdMap.get(rel.sourceTableId);
      const tgtTable = tableIdMap.get(rel.targetTableId);
      const srcCol = columnIdMap.get(rel.sourceColumnId);
      const tgtCol = columnIdMap.get(rel.targetColumnId);
      if (!srcTable || !tgtTable || !srcCol || !tgtCol) continue;
      await db.run(
        `INSERT INTO relations_meta
          (id, project_id, source_table_id, source_column_id, target_table_id, target_column_id, on_delete_action, on_update_action, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        randomUUID(),
        newProjectId,
        srcTable,
        srcCol,
        tgtTable,
        tgtCol,
        rel.onDeleteAction,
        rel.onUpdateAction,
        now,
        now,
      );
    }

    await db.exec("COMMIT;");
  } catch (error) {
    await db.exec("ROLLBACK;");
    throw error;
  }

  return {
    ok: true as const,
    data: { projectId: newProjectId, name: projectName, tableCount: payload.tables.length },
  };
};
