import { randomUUID } from "node:crypto";
import { getDb } from "../../db/sqlite";

export type UserTemplateColumn = {
  name: string;
  type: string;
  nullable?: boolean | undefined;
  isPrimary?: boolean | undefined;
  isUnique?: boolean | undefined;
  defaultValue?: string | null | undefined;
  sortOrder?: number | undefined;
};

export type UserTemplateIndex = {
  name: string;
  columnNames: string[];
  isUnique?: boolean | undefined;
};

export type UserTemplateSchema = {
  columns: UserTemplateColumn[];
  indexes: UserTemplateIndex[];
};

export type UserTemplate = {
  id: string;
  userId: string | null;
  name: string;
  description: string | null;
  schema: UserTemplateSchema;
  createdAt: string;
  updatedAt: string;
};

type Row = {
  id: string;
  user_id: string | null;
  name: string;
  description: string | null;
  schema_json: string;
  created_at: string;
  updated_at: string;
};

const mapRow = (row: Row): UserTemplate => ({
  id: row.id,
  userId: row.user_id,
  name: row.name,
  description: row.description,
  schema: JSON.parse(row.schema_json) as UserTemplateSchema,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const scopeWhere = (scope: string | null) =>
  scope === null ? "user_id IS NULL" : "user_id = ?";

export const listUserTemplates = async (
  scope: string | null,
): Promise<UserTemplate[]> => {
  const db = await getDb();
  const rows =
    scope === null
      ? await db.all<Row[]>(
          `SELECT * FROM user_table_templates WHERE user_id IS NULL ORDER BY created_at DESC`,
        )
      : await db.all<Row[]>(
          `SELECT * FROM user_table_templates WHERE user_id = ? ORDER BY created_at DESC`,
          scope,
        );
  return rows.map(mapRow);
};

export const getUserTemplate = async (
  scope: string | null,
  templateId: string,
): Promise<UserTemplate | null> => {
  const db = await getDb();
  const row =
    scope === null
      ? await db.get<Row>(
          `SELECT * FROM user_table_templates WHERE id = ? AND user_id IS NULL`,
          templateId,
        )
      : await db.get<Row>(
          `SELECT * FROM user_table_templates WHERE id = ? AND user_id = ?`,
          templateId,
          scope,
        );
  return row ? mapRow(row) : null;
};

export const createUserTemplate = async (
  scope: string | null,
  input: {
    name: string;
    description?: string | null;
    schema: UserTemplateSchema;
  },
): Promise<{ ok: true; data: UserTemplate } | { ok: false; reason: "duplicate" }> => {
  const db = await getDb();
  const existing = await db.get<{ id: string }>(
    `SELECT id FROM user_table_templates WHERE ${scopeWhere(scope)} AND name = ?`,
    ...(scope === null ? [input.name] : [scope, input.name]),
  );
  if (existing) return { ok: false as const, reason: "duplicate" as const };

  const id = randomUUID();
  const now = new Date().toISOString();
  const description = input.description ?? null;
  await db.run(
    `INSERT INTO user_table_templates (id, user_id, name, description, schema_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    id,
    scope,
    input.name,
    description,
    JSON.stringify(input.schema),
    now,
    now,
  );
  return {
    ok: true as const,
    data: {
      id,
      userId: scope,
      name: input.name,
      description,
      schema: input.schema,
      createdAt: now,
      updatedAt: now,
    },
  };
};

export const deleteUserTemplate = async (
  scope: string | null,
  templateId: string,
): Promise<boolean> => {
  const db = await getDb();
  const result =
    scope === null
      ? await db.run(
          `DELETE FROM user_table_templates WHERE id = ? AND user_id IS NULL`,
          templateId,
        )
      : await db.run(
          `DELETE FROM user_table_templates WHERE id = ? AND user_id = ?`,
          templateId,
          scope,
        );
  return (result.changes ?? 0) > 0;
};

export const captureSchemaFromTable = async (
  projectId: string,
  tableId: string,
): Promise<UserTemplateSchema | null> => {
  const db = await getDb();
  const table = await db.get<{ id: string }>(
    `SELECT id FROM tables_meta WHERE id = ? AND project_id = ?`,
    tableId,
    projectId,
  );
  if (!table) return null;

  const columns = await db.all<
    {
      id: string;
      name: string;
      type: string;
      nullable: number;
      is_primary: number;
      is_unique: number;
      default_value: string | null;
      sort_order: number;
    }[]
  >(
    `SELECT id, name, type, nullable, is_primary, is_unique, default_value, sort_order
       FROM columns_meta WHERE project_id = ? AND table_id = ?
       ORDER BY sort_order ASC, created_at ASC`,
    projectId,
    tableId,
  );

  const indexes = await db.all<
    { id: string; name: string; column_ids_json: string; is_unique: number }[]
  >(
    `SELECT id, name, column_ids_json, is_unique FROM indexes_meta
       WHERE project_id = ? AND table_id = ?`,
    projectId,
    tableId,
  );

  const idToName = new Map(columns.map((c) => [c.id, c.name]));

  return {
    columns: columns.map((c) => ({
      name: c.name,
      type: c.type,
      nullable: Boolean(c.nullable),
      isPrimary: Boolean(c.is_primary),
      isUnique: Boolean(c.is_unique),
      defaultValue: c.default_value,
      sortOrder: c.sort_order,
    })),
    indexes: indexes
      .map((idx) => ({
        name: idx.name,
        columnNames: (JSON.parse(idx.column_ids_json) as string[])
          .map((id) => idToName.get(id))
          .filter((v): v is string => Boolean(v)),
        isUnique: Boolean(idx.is_unique),
      }))
      .filter((idx) => idx.columnNames.length > 0),
  };
};

export const applyUserTemplateToProject = async (
  scope: string | null,
  projectId: string,
  templateId: string,
  newTableName: string,
): Promise<
  | { ok: true; data: { tableId: string; name: string } }
  | { ok: false; reason: "project_not_found" | "template_not_found" | "name_conflict" }
> => {
  const db = await getDb();

  const project = await db.get<{ id: string }>(
    `SELECT id FROM projects WHERE id = ?`,
    projectId,
  );
  if (!project) {
    return { ok: false as const, reason: "project_not_found" as const };
  }

  const template = await getUserTemplate(scope, templateId);
  if (!template) {
    return { ok: false as const, reason: "template_not_found" as const };
  }

  const conflict = await db.get<{ id: string }>(
    `SELECT id FROM tables_meta WHERE project_id = ? AND name = ?`,
    projectId,
    newTableName,
  );
  if (conflict) {
    return { ok: false as const, reason: "name_conflict" as const };
  }

  const tableId = randomUUID();
  const now = new Date().toISOString();

  await db.exec("BEGIN TRANSACTION;");
  try {
    await db.run(
      `INSERT INTO tables_meta (id, project_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`,
      tableId,
      projectId,
      newTableName,
      now,
      now,
    );

    const columnIdByName = new Map<string, string>();
    let sortOrder = 0;
    for (const column of template.schema.columns) {
      const columnId = randomUUID();
      columnIdByName.set(column.name, columnId);
      await db.run(
        `INSERT INTO columns_meta
          (id, project_id, table_id, name, type, nullable, is_primary, is_unique, default_value, sort_order, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        columnId,
        projectId,
        tableId,
        column.name,
        column.type,
        column.nullable === false ? 0 : 1,
        column.isPrimary ? 1 : 0,
        column.isUnique ? 1 : 0,
        column.defaultValue ?? null,
        column.sortOrder ?? sortOrder,
        now,
        now,
      );
      sortOrder += 1;
    }

    for (const index of template.schema.indexes ?? []) {
      const remappedIds = index.columnNames
        .map((name) => columnIdByName.get(name))
        .filter((v): v is string => Boolean(v));
      if (remappedIds.length === 0) continue;
      await db.run(
        `INSERT INTO indexes_meta
          (id, project_id, table_id, name, column_ids_json, is_unique, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        randomUUID(),
        projectId,
        tableId,
        index.name,
        JSON.stringify(remappedIds),
        index.isUnique ? 1 : 0,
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
    data: { tableId, name: newTableName },
  };
};
