import { createHash } from "node:crypto";
import { getDb } from "../../db/sqlite";
import { Dialect, TYPE_MAPS, quoteIdentifier, mapType, CanonicalType } from "./generators/sql.generator";

type TableMeta = {
  id: string;
  name: string;
};

type ColumnMeta = {
  name: string;
  type: string;
  nullable: number;
  is_primary: number;
  is_unique: number;
  default_value: string | null;
  sort_order: number;
};

type RowMeta = {
  data_json: string;
};

type RelationMeta = {
  source_table_id: string;
  source_column_id: string;
  target_table_id: string;
  target_column_id: string;
  on_delete_action: string;
  on_update_action: string;
};

type IndexMeta = {
  name: string;
  column_ids_json: string;
  is_unique: number;
};

const buildConstraintName = (
  sourceTable: string,
  sourceColumn: string,
  targetTable: string,
  targetColumn: string,
) => {
  const readable = `fk_${sourceTable}_${sourceColumn}_${targetTable}_${targetColumn}`
    .replace(/[^a-zA-Z0-9_]/g, "_")
    .replace(/_+/g, "_");
  const hash = createHash("sha1")
    .update(`${sourceTable}.${sourceColumn}->${targetTable}.${targetColumn}`)
    .digest("hex")
    .slice(0, 8);
  return `${readable.slice(0, 48)}_${hash}`;
};

export const listSupportedTypes = (dialect: Dialect) => {
  return Object.entries(TYPE_MAPS[dialect]).map(([canonical, sqlType]) => ({
    canonical,
    sqlType,
  }));
};

const sqlValue = (value: unknown, type: string, dialect: Dialect): string => {
  if (value === null || value === undefined) {
    return "NULL";
  }

  if (type === "bool") {
    if (dialect === "postgres") {
      return value ? "TRUE" : "FALSE";
    }
    return value ? "1" : "0";
  }

  if (type === "int" || type === "bigint" || type === "decimal") {
    return String(value);
  }

  if (type === "json") {
    const jsonString = JSON.stringify(value).replace(/'/g, "''");
    if (dialect === "postgres") {
      return `'${jsonString}'::jsonb`;
    }
    return `'${jsonString}'`;
  }

  return `'${String(value).replace(/'/g, "''")}'`;
};

const ensureProjectExists = async (projectId: string): Promise<boolean> => {
  const db = await getDb();
  const project = await db.get<{ id: string }>("SELECT id FROM projects WHERE id = ?", projectId);
  return Boolean(project);
};

const generateCreateTableSql = (dialect: Dialect, tableName: string, columns: ColumnMeta[]) => {
  const table = quoteIdentifier(dialect, tableName);
  const columnDefs: string[] = [];

  for (const column of columns) {
    const parts: string[] = [];
    parts.push(`${quoteIdentifier(dialect, column.name)} ${mapType(dialect, column.type)}`);
    if (!column.nullable) {
      parts.push("NOT NULL");
    }
    if (column.default_value !== null) {
      parts.push(`DEFAULT '${column.default_value.replace(/'/g, "''")}'`);
    }
    if (column.is_unique && !column.is_primary) {
      parts.push("UNIQUE");
    }
    columnDefs.push(parts.join(" "));
  }

  const primaryColumns = columns.filter((column) => column.is_primary).map((column) => column.name);
  if (primaryColumns.length > 0) {
    columnDefs.push(
      `PRIMARY KEY (${primaryColumns.map((name) => quoteIdentifier(dialect, name)).join(", ")})`,
    );
  }

  return `CREATE TABLE ${table} (\n  ${columnDefs.join(",\n  ")}\n);`;
};

const generateDropTableSql = (dialect: Dialect, tableName: string) => {
  const table = quoteIdentifier(dialect, tableName);
  return `DROP TABLE IF EXISTS ${table};`;
};

const generateInsertSql = (dialect: Dialect, tableName: string, columns: ColumnMeta[], rowData: Record<string, unknown>) => {
  const table = quoteIdentifier(dialect, tableName);
  const orderedColumns = columns.filter((column) => Object.prototype.hasOwnProperty.call(rowData, column.name));
  if (orderedColumns.length === 0) {
    return null;
  }

  const names = orderedColumns.map((column) => quoteIdentifier(dialect, column.name)).join(", ");
  const values = orderedColumns
    .map((column) => sqlValue(rowData[column.name], column.type, dialect))
    .join(", ");

  return `INSERT INTO ${table} (${names}) VALUES (${values});`;
};

const generateCreateIndexSql = (
  dialect: Dialect,
  tableName: string,
  indexName: string,
  columnNames: string[],
  isUnique: boolean,
) => {
  const unique = isUnique ? "UNIQUE " : "";
  const index = quoteIdentifier(dialect, indexName);
  const table = quoteIdentifier(dialect, tableName);
  const columns = columnNames.map((name) => quoteIdentifier(dialect, name)).join(", ");
  return `CREATE ${unique}INDEX ${index} ON ${table} (${columns});`;
};

export const exportAsJson = async (projectId: string) => {
  if (!(await ensureProjectExists(projectId))) {
    return { ok: false as const, reason: "project_not_found" as const };
  }

  const db = await getDb();
  const tables = await db.all<TableMeta[]>(
    "SELECT id, name FROM tables_meta WHERE project_id = ? ORDER BY created_at ASC",
    projectId,
  );

  const payload = [];
  for (const table of tables) {
    const columns = await db.all<ColumnMeta[]>(
      `SELECT name, type, nullable, is_primary, is_unique, default_value, sort_order
       FROM columns_meta WHERE project_id = ? AND table_id = ? ORDER BY sort_order ASC, created_at ASC`,
      projectId,
      table.id,
    );
    const rows = await db.all<RowMeta[]>(
      "SELECT data_json FROM rows_meta WHERE project_id = ? AND table_id = ? ORDER BY created_at ASC",
      projectId,
      table.id,
    );
    const indexes = await db.all<IndexMeta[]>(
      "SELECT name, column_ids_json, is_unique FROM indexes_meta WHERE project_id = ? AND table_id = ? ORDER BY created_at ASC",
      projectId,
      table.id,
    );

    payload.push({
      table: table.name,
      columns: columns.map((c) => ({
        name: c.name,
        type: c.type,
        nullable: Boolean(c.nullable),
        isPrimary: Boolean(c.is_primary),
        isUnique: Boolean(c.is_unique),
        defaultValue: c.default_value,
        sortOrder: c.sort_order,
      })),
      rows: rows.map((r) => JSON.parse(r.data_json) as Record<string, unknown>),
      indexes: indexes.map((idx) => ({
        name: idx.name,
        columnIds: JSON.parse(idx.column_ids_json) as string[],
        isUnique: Boolean(idx.is_unique),
      })),
    });
  }

  return { ok: true as const, data: { projectId, tables: payload } };
};

export const exportAsSql = async (
  projectId: string,
  dialect: Dialect,
  withData: boolean,
  dropIfExists: boolean,
) => {
  if (!(await ensureProjectExists(projectId))) {
    return { ok: false as const, reason: "project_not_found" as const };
  }

  const db = await getDb();
  const tables = await db.all<TableMeta[]>(
    "SELECT id, name FROM tables_meta WHERE project_id = ? ORDER BY created_at ASC",
    projectId,
  );
  const tableNameById = new Map(tables.map((table) => [table.id, table.name]));

  const statements: string[] = [];
  if (dropIfExists) {
    for (const table of [...tables].reverse()) {
      statements.push(generateDropTableSql(dialect, table.name));
    }
  }

  for (const table of tables) {
    const columns = await db.all<ColumnMeta[]>(
      `SELECT name, type, nullable, is_primary, is_unique, default_value, sort_order
       FROM columns_meta WHERE project_id = ? AND table_id = ? ORDER BY sort_order ASC, created_at ASC`,
      projectId,
      table.id,
    );
    if (columns.length === 0) {
      continue;
    }

    const createSql = generateCreateTableSql(dialect, table.name, columns);
    statements.push(createSql);

    const indexRows = await db.all<IndexMeta[]>(
      "SELECT name, column_ids_json, is_unique FROM indexes_meta WHERE project_id = ? AND table_id = ? ORDER BY created_at ASC",
      projectId,
      table.id,
    );
    for (const indexRow of indexRows) {
      const columnIds = JSON.parse(indexRow.column_ids_json) as string[];
      const names: string[] = [];
      for (const columnId of columnIds) {
        const column = await db.get<{ name: string }>("SELECT name FROM columns_meta WHERE id = ?", columnId);
        if (column) {
          names.push(column.name);
        }
      }
      if (names.length > 0) {
        statements.push(
          generateCreateIndexSql(
            dialect,
            table.name,
            indexRow.name,
            names,
            Boolean(indexRow.is_unique),
          ),
        );
      }
    }
  }

  const relations = await db.all<RelationMeta[]>(
    `SELECT source_table_id, source_column_id, target_table_id, target_column_id, on_delete_action, on_update_action
     FROM relations_meta WHERE project_id = ? ORDER BY created_at ASC`,
    projectId,
  );

  for (const relation of relations) {
    const sourceTableName = tableNameById.get(relation.source_table_id);
    const targetTableName = tableNameById.get(relation.target_table_id);
    if (!sourceTableName || !targetTableName) {
      continue;
    }
    const sourceColumn = await db.get<{ name: string }>("SELECT name FROM columns_meta WHERE id = ?", relation.source_column_id);
    const targetColumn = await db.get<{ name: string }>("SELECT name FROM columns_meta WHERE id = ?", relation.target_column_id);
    if (!sourceColumn || !targetColumn) {
      continue;
    }

    const sourceTable = quoteIdentifier(dialect, sourceTableName);
    const sourceColumnName = quoteIdentifier(dialect, sourceColumn.name);
    const targetTable = quoteIdentifier(dialect, targetTableName);
    const targetColumnName = quoteIdentifier(dialect, targetColumn.name);
    const constraintName = buildConstraintName(
      sourceTableName,
      sourceColumn.name,
      targetTableName,
      targetColumn.name,
    );
    statements.push(
      `ALTER TABLE ${sourceTable} ADD CONSTRAINT ${quoteIdentifier(dialect, constraintName)} ` +
        `FOREIGN KEY (${sourceColumnName}) REFERENCES ${targetTable} (${targetColumnName}) ` +
        `ON DELETE ${relation.on_delete_action} ON UPDATE ${relation.on_update_action};`,
    );
  }

  if (withData) {
    for (const table of tables) {
      const columns = await db.all<ColumnMeta[]>(
        `SELECT name, type, nullable, is_primary, is_unique, default_value, sort_order
         FROM columns_meta WHERE project_id = ? AND table_id = ? ORDER BY sort_order ASC, created_at ASC`,
        projectId,
        table.id,
      );
      const rows = await db.all<RowMeta[]>(
        "SELECT data_json FROM rows_meta WHERE project_id = ? AND table_id = ? ORDER BY created_at ASC",
        projectId,
        table.id,
      );
      for (const row of rows) {
        const data = JSON.parse(row.data_json) as Record<string, unknown>;
        const insertSql = generateInsertSql(dialect, table.name, columns, data);
        if (insertSql) {
          statements.push(insertSql);
        }
      }
    }
  }

  return {
    ok: true as const,
    data: {
      projectId,
      dialect,
      withData,
      dropIfExists,
      sql: statements.join("\n\n"),
    },
  };
};

export async function* streamSqlExport(
  projectId: string,
  dialect: Dialect,
  withData: boolean,
  dropIfExists: boolean,
): AsyncGenerator<string, void, void> {
  if (!(await ensureProjectExists(projectId))) {
    throw new Error("project_not_found");
  }

  const db = await getDb();
  const tables = await db.all<TableMeta[]>(
    "SELECT id, name FROM tables_meta WHERE project_id = ? ORDER BY created_at ASC",
    projectId,
  );
  const tableNameById = new Map(tables.map((table) => [table.id, table.name]));

  yield `-- Project: ${projectId}\n-- Dialect: ${dialect}\n-- Generated: ${new Date().toISOString()}\n\n`;

  if (dropIfExists) {
    for (const table of [...tables].reverse()) {
      yield `${generateDropTableSql(dialect, table.name)}\n`;
    }
    yield "\n";
  }

  for (const table of tables) {
    const columns = await db.all<ColumnMeta[]>(
      `SELECT name, type, nullable, is_primary, is_unique, default_value, sort_order
       FROM columns_meta WHERE project_id = ? AND table_id = ? ORDER BY sort_order ASC, created_at ASC`,
      projectId,
      table.id,
    );
    if (columns.length === 0) continue;

    yield `${generateCreateTableSql(dialect, table.name, columns)}\n\n`;

    const indexRows = await db.all<IndexMeta[]>(
      "SELECT name, column_ids_json, is_unique FROM indexes_meta WHERE project_id = ? AND table_id = ? ORDER BY created_at ASC",
      projectId,
      table.id,
    );
    for (const indexRow of indexRows) {
      const columnIds = JSON.parse(indexRow.column_ids_json) as string[];
      const names: string[] = [];
      for (const columnId of columnIds) {
        const column = await db.get<{ name: string }>("SELECT name FROM columns_meta WHERE id = ?", columnId);
        if (column) names.push(column.name);
      }
      if (names.length > 0) {
        yield `${generateCreateIndexSql(dialect, table.name, indexRow.name, names, Boolean(indexRow.is_unique))}\n`;
      }
    }
    if (indexRows.length > 0) yield "\n";
  }

  const relations = await db.all<RelationMeta[]>(
    `SELECT source_table_id, source_column_id, target_table_id, target_column_id, on_delete_action, on_update_action
     FROM relations_meta WHERE project_id = ? ORDER BY created_at ASC`,
    projectId,
  );

  for (const relation of relations) {
    const sourceTableName = tableNameById.get(relation.source_table_id);
    const targetTableName = tableNameById.get(relation.target_table_id);
    if (!sourceTableName || !targetTableName) continue;
    const sourceColumn = await db.get<{ name: string }>(
      "SELECT name FROM columns_meta WHERE id = ?",
      relation.source_column_id,
    );
    const targetColumn = await db.get<{ name: string }>(
      "SELECT name FROM columns_meta WHERE id = ?",
      relation.target_column_id,
    );
    if (!sourceColumn || !targetColumn) continue;

    const sourceTable = quoteIdentifier(dialect, sourceTableName);
    const sourceColumnName = quoteIdentifier(dialect, sourceColumn.name);
    const targetTable = quoteIdentifier(dialect, targetTableName);
    const targetColumnName = quoteIdentifier(dialect, targetColumn.name);
    const constraintName = buildConstraintName(
      sourceTableName,
      sourceColumn.name,
      targetTableName,
      targetColumn.name,
    );
    yield `ALTER TABLE ${sourceTable} ADD CONSTRAINT ${quoteIdentifier(dialect, constraintName)} ` +
      `FOREIGN KEY (${sourceColumnName}) REFERENCES ${targetTable} (${targetColumnName}) ` +
      `ON DELETE ${relation.on_delete_action} ON UPDATE ${relation.on_update_action};\n`;
  }

  if (withData) {
    const batchSize = 200;
    for (const table of tables) {
      const columns = await db.all<ColumnMeta[]>(
        `SELECT name, type, nullable, is_primary, is_unique, default_value, sort_order
         FROM columns_meta WHERE project_id = ? AND table_id = ? ORDER BY sort_order ASC, created_at ASC`,
        projectId,
        table.id,
      );
      let offset = 0;
      while (true) {
        const batch = await db.all<RowMeta[]>(
          "SELECT data_json FROM rows_meta WHERE project_id = ? AND table_id = ? ORDER BY created_at ASC LIMIT ? OFFSET ?",
          projectId,
          table.id,
          batchSize,
          offset,
        );
        if (batch.length === 0) break;
        for (const row of batch) {
          const data = JSON.parse(row.data_json) as Record<string, unknown>;
          const insertSql = generateInsertSql(dialect, table.name, columns, data);
          if (insertSql) yield `${insertSql}\n`;
        }
        if (batch.length < batchSize) break;
        offset += batchSize;
      }
      yield "\n";
    }
  }
}

const csvEscape = (value: unknown): string => {
  if (value === undefined || value === null) return "";
  const str = typeof value === "string" ? value : JSON.stringify(value);
  return `"${str.replace(/"/g, '""')}"`;
};

export async function* streamCsvExport(
  projectId: string,
  tableId?: string,
): AsyncGenerator<string, void, void> {
  if (!(await ensureProjectExists(projectId))) {
    throw new Error("project_not_found");
  }

  const db = await getDb();
  const tables = tableId
    ? await db.all<TableMeta[]>(
        "SELECT id, name FROM tables_meta WHERE project_id = ? AND id = ?",
        projectId,
        tableId,
      )
    : await db.all<TableMeta[]>(
        "SELECT id, name FROM tables_meta WHERE project_id = ? ORDER BY created_at ASC",
        projectId,
      );

  for (let i = 0; i < tables.length; i++) {
    const table = tables[i]!;
    if (!tableId) {
      if (i > 0) yield "\n";
      yield `--- TABLE: ${table.name} ---\n`;
    }

    const columns = await db.all<ColumnMeta[]>(
      `SELECT name, type, nullable, is_primary, is_unique, default_value, sort_order
       FROM columns_meta WHERE project_id = ? AND table_id = ? ORDER BY sort_order ASC, created_at ASC`,
      projectId,
      table.id,
    );
    const headers = columns.map((c) => c.name);
    yield `${headers.join(",")}\n`;

    const batchSize = 500;
    let offset = 0;
    while (true) {
      const batch = await db.all<RowMeta[]>(
        "SELECT data_json FROM rows_meta WHERE project_id = ? AND table_id = ? ORDER BY created_at ASC LIMIT ? OFFSET ?",
        projectId,
        table.id,
        batchSize,
        offset,
      );
      if (batch.length === 0) break;
      for (const row of batch) {
        const data = JSON.parse(row.data_json) as Record<string, unknown>;
        yield `${headers.map((header) => csvEscape(data[header])).join(",")}\n`;
      }
      if (batch.length < batchSize) break;
      offset += batchSize;
    }
  }
}

export const exportAsCsv = async (projectId: string) => {
  if (!(await ensureProjectExists(projectId))) {
    return { ok: false as const, reason: "project_not_found" as const };
  }

  const db = await getDb();
  const tables = await db.all<TableMeta[]>(
    "SELECT id, name FROM tables_meta WHERE project_id = ? ORDER BY created_at ASC",
    projectId,
  );

  const outputs: Array<{ table: string; csv: string }> = [];
  for (const table of tables) {
    const columns = await db.all<ColumnMeta[]>(
      `SELECT name, type, nullable, is_primary, is_unique, default_value, sort_order
       FROM columns_meta WHERE project_id = ? AND table_id = ? ORDER BY sort_order ASC, created_at ASC`,
      projectId,
      table.id,
    );
    const rows = await db.all<RowMeta[]>(
      "SELECT data_json FROM rows_meta WHERE project_id = ? AND table_id = ? ORDER BY created_at ASC",
      projectId,
      table.id,
    );

    const headers = columns.map((c) => c.name);
    const lines = [headers.join(",")];
    for (const row of rows) {
      const data = JSON.parse(row.data_json) as Record<string, unknown>;
      const line = headers
        .map((header) => {
          const value = data[header];
          if (value === undefined || value === null) return "";
          const str = typeof value === "string" ? value : JSON.stringify(value);
          const escaped = str.replace(/"/g, "\"\"");
          return `"${escaped}"`;
        })
        .join(",");
      lines.push(line);
    }

    outputs.push({ table: table.name, csv: lines.join("\n") });
  }

  return { ok: true as const, data: { projectId, files: outputs } };
};
