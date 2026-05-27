import type { BackupPayload } from "../backup/backup.service";
import {
  Dialect,
  mapType,
  quoteIdentifier,
} from "../export/generators/sql.generator";

export type ColumnSnapshot = BackupPayload["tables"][number]["columns"][number];
export type IndexSnapshot = BackupPayload["tables"][number]["indexes"][number];
export type TableSnapshot = BackupPayload["tables"][number];
export type RelationSnapshot = BackupPayload["relations"][number];

export type ColumnChange = {
  field: keyof Pick<
    ColumnSnapshot,
    "type" | "nullable" | "isPrimary" | "isUnique" | "defaultValue"
  >;
  before: unknown;
  after: unknown;
};

export type ColumnDiff =
  | { kind: "added"; column: ColumnSnapshot }
  | { kind: "removed"; column: ColumnSnapshot }
  | {
      kind: "changed";
      column: ColumnSnapshot;
      previous: ColumnSnapshot;
      changes: ColumnChange[];
    };

export type IndexDiff =
  | { kind: "added"; index: IndexSnapshot; columnNames: string[] }
  | { kind: "removed"; index: IndexSnapshot; columnNames: string[] }
  | {
      kind: "changed";
      index: IndexSnapshot;
      previous: IndexSnapshot;
      columnNames: string[];
      previousColumnNames: string[];
    };

export type TableDiff =
  | { kind: "added"; table: TableSnapshot }
  | { kind: "removed"; table: TableSnapshot }
  | {
      kind: "changed";
      table: TableSnapshot;
      previous: TableSnapshot;
      columns: ColumnDiff[];
      indexes: IndexDiff[];
    };

export type RelationDiff =
  | {
      kind: "added";
      relation: ResolvedRelation;
    }
  | {
      kind: "removed";
      relation: ResolvedRelation;
    };

export type ResolvedRelation = {
  sourceTable: string;
  sourceColumn: string;
  targetTable: string;
  targetColumn: string;
  onDeleteAction: string;
  onUpdateAction: string;
};

export type SchemaDiff = {
  tables: TableDiff[];
  relations: RelationDiff[];
  warnings: string[];
};

const COLUMN_FIELDS: ColumnChange["field"][] = [
  "type",
  "nullable",
  "isPrimary",
  "isUnique",
  "defaultValue",
];

const indexSignature = (idx: IndexSnapshot, names: string[]) =>
  `${idx.isUnique ? "U" : "N"}|${names.join(",")}`;

const buildColumnNameMap = (table: TableSnapshot) => {
  const idToName = new Map<string, string>();
  for (const column of table.columns) idToName.set(column.id, column.name);
  return idToName;
};

const resolveIndexColumnNames = (
  index: IndexSnapshot,
  table: TableSnapshot,
): string[] => {
  const idToName = buildColumnNameMap(table);
  return index.columnIds
    .map((id) => idToName.get(id))
    .filter((name): name is string => Boolean(name));
};

const resolveRelations = (payload: BackupPayload): ResolvedRelation[] => {
  const tableById = new Map(payload.tables.map((t) => [t.id, t]));
  const out: ResolvedRelation[] = [];
  for (const relation of payload.relations) {
    const sourceTable = tableById.get(relation.sourceTableId);
    const targetTable = tableById.get(relation.targetTableId);
    if (!sourceTable || !targetTable) continue;
    const sourceColumn = sourceTable.columns.find(
      (c) => c.id === relation.sourceColumnId,
    );
    const targetColumn = targetTable.columns.find(
      (c) => c.id === relation.targetColumnId,
    );
    if (!sourceColumn || !targetColumn) continue;
    out.push({
      sourceTable: sourceTable.name,
      sourceColumn: sourceColumn.name,
      targetTable: targetTable.name,
      targetColumn: targetColumn.name,
      onDeleteAction: relation.onDeleteAction,
      onUpdateAction: relation.onUpdateAction,
    });
  }
  return out;
};

const relationKey = (rel: ResolvedRelation) =>
  `${rel.sourceTable}.${rel.sourceColumn}->${rel.targetTable}.${rel.targetColumn}`;

export const buildSchemaDiff = (
  fromPayload: BackupPayload,
  toPayload: BackupPayload,
): SchemaDiff => {
  const fromByName = new Map(fromPayload.tables.map((t) => [t.name, t]));
  const toByName = new Map(toPayload.tables.map((t) => [t.name, t]));
  const tableDiffs: TableDiff[] = [];

  for (const table of toPayload.tables) {
    if (!fromByName.has(table.name)) {
      tableDiffs.push({ kind: "added", table });
    }
  }
  for (const table of fromPayload.tables) {
    if (!toByName.has(table.name)) {
      tableDiffs.push({ kind: "removed", table });
    }
  }

  for (const toTable of toPayload.tables) {
    const fromTable = fromByName.get(toTable.name);
    if (!fromTable) continue;

    const columnDiffs = diffColumns(fromTable, toTable);
    const indexDiffs = diffIndexes(fromTable, toTable);
    if (columnDiffs.length > 0 || indexDiffs.length > 0) {
      tableDiffs.push({
        kind: "changed",
        table: toTable,
        previous: fromTable,
        columns: columnDiffs,
        indexes: indexDiffs,
      });
    }
  }

  const relationDiffs = diffRelations(fromPayload, toPayload);

  return {
    tables: tableDiffs,
    relations: relationDiffs,
    warnings: [],
  };
};

const diffColumns = (
  fromTable: TableSnapshot,
  toTable: TableSnapshot,
): ColumnDiff[] => {
  const out: ColumnDiff[] = [];
  const fromByName = new Map(fromTable.columns.map((c) => [c.name, c]));
  const toByName = new Map(toTable.columns.map((c) => [c.name, c]));

  for (const toCol of toTable.columns) {
    if (!fromByName.has(toCol.name)) out.push({ kind: "added", column: toCol });
  }
  for (const fromCol of fromTable.columns) {
    if (!toByName.has(fromCol.name)) {
      out.push({ kind: "removed", column: fromCol });
    }
  }
  for (const toCol of toTable.columns) {
    const fromCol = fromByName.get(toCol.name);
    if (!fromCol) continue;
    const changes: ColumnChange[] = [];
    for (const field of COLUMN_FIELDS) {
      if (fromCol[field] !== toCol[field]) {
        changes.push({ field, before: fromCol[field], after: toCol[field] });
      }
    }
    if (changes.length > 0) {
      out.push({ kind: "changed", column: toCol, previous: fromCol, changes });
    }
  }
  return out;
};

const diffIndexes = (
  fromTable: TableSnapshot,
  toTable: TableSnapshot,
): IndexDiff[] => {
  const out: IndexDiff[] = [];
  const fromByName = new Map(fromTable.indexes.map((i) => [i.name, i]));
  const toByName = new Map(toTable.indexes.map((i) => [i.name, i]));

  for (const toIdx of toTable.indexes) {
    const fromIdx = fromByName.get(toIdx.name);
    const toNames = resolveIndexColumnNames(toIdx, toTable);
    if (!fromIdx) {
      out.push({ kind: "added", index: toIdx, columnNames: toNames });
      continue;
    }
    const fromNames = resolveIndexColumnNames(fromIdx, fromTable);
    if (indexSignature(fromIdx, fromNames) !== indexSignature(toIdx, toNames)) {
      out.push({
        kind: "changed",
        index: toIdx,
        previous: fromIdx,
        columnNames: toNames,
        previousColumnNames: fromNames,
      });
    }
  }
  for (const fromIdx of fromTable.indexes) {
    if (!toByName.has(fromIdx.name)) {
      out.push({
        kind: "removed",
        index: fromIdx,
        columnNames: resolveIndexColumnNames(fromIdx, fromTable),
      });
    }
  }
  return out;
};

const diffRelations = (
  from: BackupPayload,
  to: BackupPayload,
): RelationDiff[] => {
  const fromList = resolveRelations(from);
  const toList = resolveRelations(to);
  const fromByKey = new Map(fromList.map((r) => [relationKey(r), r]));
  const toByKey = new Map(toList.map((r) => [relationKey(r), r]));
  const out: RelationDiff[] = [];
  for (const rel of toList) {
    if (!fromByKey.has(relationKey(rel))) {
      out.push({ kind: "added", relation: rel });
    }
  }
  for (const rel of fromList) {
    if (!toByKey.has(relationKey(rel))) {
      out.push({ kind: "removed", relation: rel });
    }
  }
  return out;
};

const escapeDefault = (value: string) => value.replace(/'/g, "''");

const buildColumnDef = (
  dialect: Dialect,
  column: ColumnSnapshot,
  forCreate: boolean,
): string => {
  const parts: string[] = [];
  parts.push(`${quoteIdentifier(dialect, column.name)} ${mapType(dialect, column.type)}`);
  if (!column.nullable) parts.push("NOT NULL");
  if (column.defaultValue !== null && column.defaultValue !== undefined) {
    parts.push(`DEFAULT '${escapeDefault(column.defaultValue)}'`);
  }
  if (forCreate && column.isUnique && !column.isPrimary) parts.push("UNIQUE");
  return parts.join(" ");
};

const buildCreateTableStatement = (
  dialect: Dialect,
  table: TableSnapshot,
): string => {
  const tableName = quoteIdentifier(dialect, table.name);
  const columnDefs = table.columns.map((c) => buildColumnDef(dialect, c, true));
  const primary = table.columns.filter((c) => c.isPrimary).map((c) => c.name);
  if (primary.length > 0) {
    columnDefs.push(
      `PRIMARY KEY (${primary
        .map((n) => quoteIdentifier(dialect, n))
        .join(", ")})`,
    );
  }
  return `CREATE TABLE ${tableName} (\n  ${columnDefs.join(",\n  ")}\n);`;
};

const buildCreateIndexStatement = (
  dialect: Dialect,
  tableName: string,
  index: IndexSnapshot,
  columnNames: string[],
): string => {
  const unique = index.isUnique ? "UNIQUE " : "";
  return `CREATE ${unique}INDEX ${quoteIdentifier(dialect, index.name)} ON ${quoteIdentifier(dialect, tableName)} (${columnNames.map((n) => quoteIdentifier(dialect, n)).join(", ")});`;
};

const buildAlterAddForeignKey = (
  dialect: Dialect,
  rel: ResolvedRelation,
): string => {
  if (dialect === "sqlite") {
    return [
      `-- WARNING (sqlite): ${rel.sourceTable}.${rel.sourceColumn} -> ${rel.targetTable}.${rel.targetColumn}`,
      "-- SQLite cannot ALTER TABLE to add a FOREIGN KEY; recreate the table to apply this constraint.",
    ].join("\n");
  }
  const constraintName = `fk_${rel.sourceTable}_${rel.sourceColumn}_${rel.targetTable}_${rel.targetColumn}`
    .replace(/[^a-zA-Z0-9_]/g, "_")
    .slice(0, 63);
  return `ALTER TABLE ${quoteIdentifier(dialect, rel.sourceTable)} ADD CONSTRAINT ${quoteIdentifier(dialect, constraintName)} FOREIGN KEY (${quoteIdentifier(dialect, rel.sourceColumn)}) REFERENCES ${quoteIdentifier(dialect, rel.targetTable)} (${quoteIdentifier(dialect, rel.targetColumn)}) ON DELETE ${rel.onDeleteAction} ON UPDATE ${rel.onUpdateAction};`;
};

const buildDropForeignKey = (
  dialect: Dialect,
  rel: ResolvedRelation,
): string => {
  if (dialect === "sqlite") {
    return `-- WARNING (sqlite): cannot DROP FOREIGN KEY ${rel.sourceTable}.${rel.sourceColumn} -> ${rel.targetTable}.${rel.targetColumn}; recreate the table.`;
  }
  const constraintName = `fk_${rel.sourceTable}_${rel.sourceColumn}_${rel.targetTable}_${rel.targetColumn}`
    .replace(/[^a-zA-Z0-9_]/g, "_")
    .slice(0, 63);
  if (dialect === "mysql") {
    return `ALTER TABLE ${quoteIdentifier(dialect, rel.sourceTable)} DROP FOREIGN KEY ${quoteIdentifier(dialect, constraintName)};`;
  }
  return `ALTER TABLE ${quoteIdentifier(dialect, rel.sourceTable)} DROP CONSTRAINT ${quoteIdentifier(dialect, constraintName)};`;
};

export const buildMigrationSql = (
  diff: SchemaDiff,
  dialect: Dialect,
): { sql: string; warnings: string[] } => {
  const lines: string[] = [];
  const warnings: string[] = [...diff.warnings];

  lines.push(`-- Migration generated at ${new Date().toISOString()}`);
  lines.push(`-- Dialect: ${dialect}`);
  lines.push("");

  for (const tableDiff of diff.tables) {
    if (tableDiff.kind === "added") {
      lines.push(`-- + table ${tableDiff.table.name}`);
      lines.push(buildCreateTableStatement(dialect, tableDiff.table));
      for (const idx of tableDiff.table.indexes) {
        const names = resolveIndexColumnNames(idx, tableDiff.table);
        if (names.length > 0) {
          lines.push(
            buildCreateIndexStatement(dialect, tableDiff.table.name, idx, names),
          );
        }
      }
      lines.push("");
    } else if (tableDiff.kind === "removed") {
      lines.push(`-- - table ${tableDiff.table.name}`);
      lines.push(
        `DROP TABLE IF EXISTS ${quoteIdentifier(dialect, tableDiff.table.name)};`,
      );
      lines.push("");
    } else {
      const tableName = tableDiff.table.name;
      lines.push(`-- ~ table ${tableName}`);
      const columnRecreate = needsTableRecreate(tableDiff, dialect);
      if (columnRecreate) {
        warnings.push(
          `Table "${tableName}" has column changes that ${dialect.toUpperCase()} cannot apply via ALTER. Migration uses comments instead; recreate the table manually.`,
        );
      }
      for (const colDiff of tableDiff.columns) {
        emitColumnDiff(dialect, tableName, colDiff, lines, warnings);
      }
      for (const idxDiff of tableDiff.indexes) {
        emitIndexDiff(dialect, tableName, idxDiff, tableDiff, lines);
      }
      lines.push("");
    }
  }

  for (const relDiff of diff.relations) {
    if (relDiff.kind === "added") {
      lines.push(buildAlterAddForeignKey(dialect, relDiff.relation));
    } else {
      lines.push(buildDropForeignKey(dialect, relDiff.relation));
    }
  }

  return { sql: lines.join("\n").trimEnd() + "\n", warnings };
};

const needsTableRecreate = (
  tableDiff: Extract<TableDiff, { kind: "changed" }>,
  dialect: Dialect,
): boolean => {
  if (dialect !== "sqlite") return false;
  return tableDiff.columns.some((c) => c.kind === "changed");
};

const emitColumnDiff = (
  dialect: Dialect,
  tableName: string,
  diff: ColumnDiff,
  lines: string[],
  warnings: string[],
) => {
  const qTable = quoteIdentifier(dialect, tableName);
  if (diff.kind === "added") {
    lines.push(
      `ALTER TABLE ${qTable} ADD COLUMN ${buildColumnDef(dialect, diff.column, false)};`,
    );
    return;
  }
  if (diff.kind === "removed") {
    lines.push(
      `ALTER TABLE ${qTable} DROP COLUMN ${quoteIdentifier(dialect, diff.column.name)};`,
    );
    return;
  }
  const qCol = quoteIdentifier(dialect, diff.column.name);
  if (dialect === "sqlite") {
    lines.push(
      `-- ~ column ${tableName}.${diff.column.name}: ${describeChanges(diff.changes)} (sqlite cannot ALTER COLUMN; recreate the table)`,
    );
    return;
  }
  for (const change of diff.changes) {
    if (change.field === "type") {
      if (dialect === "postgres") {
        lines.push(
          `ALTER TABLE ${qTable} ALTER COLUMN ${qCol} TYPE ${mapType(dialect, diff.column.type)};`,
        );
      } else {
        lines.push(
          `ALTER TABLE ${qTable} MODIFY ${qCol} ${mapType(dialect, diff.column.type)}${diff.column.nullable ? "" : " NOT NULL"};`,
        );
      }
    } else if (change.field === "nullable") {
      if (dialect === "postgres") {
        lines.push(
          diff.column.nullable
            ? `ALTER TABLE ${qTable} ALTER COLUMN ${qCol} DROP NOT NULL;`
            : `ALTER TABLE ${qTable} ALTER COLUMN ${qCol} SET NOT NULL;`,
        );
      } else {
        lines.push(
          `ALTER TABLE ${qTable} MODIFY ${qCol} ${mapType(dialect, diff.column.type)}${diff.column.nullable ? "" : " NOT NULL"};`,
        );
      }
    } else if (change.field === "defaultValue") {
      if (dialect === "postgres") {
        if (diff.column.defaultValue === null || diff.column.defaultValue === undefined) {
          lines.push(`ALTER TABLE ${qTable} ALTER COLUMN ${qCol} DROP DEFAULT;`);
        } else {
          lines.push(
            `ALTER TABLE ${qTable} ALTER COLUMN ${qCol} SET DEFAULT '${escapeDefault(diff.column.defaultValue)}';`,
          );
        }
      } else {
        if (diff.column.defaultValue === null || diff.column.defaultValue === undefined) {
          lines.push(`ALTER TABLE ${qTable} ALTER ${qCol} DROP DEFAULT;`);
        } else {
          lines.push(
            `ALTER TABLE ${qTable} ALTER ${qCol} SET DEFAULT '${escapeDefault(diff.column.defaultValue)}';`,
          );
        }
      }
    } else if (change.field === "isPrimary" || change.field === "isUnique") {
      warnings.push(
        `Column "${tableName}.${diff.column.name}" ${change.field} change cannot be safely auto-migrated; review manually.`,
      );
      lines.push(
        `-- ~ column ${tableName}.${diff.column.name}: ${change.field} ${String(change.before)} -> ${String(change.after)}`,
      );
    }
  }
};

const describeChanges = (changes: ColumnChange[]) =>
  changes
    .map((c) => `${c.field} ${formatChangeValue(c.before)} -> ${formatChangeValue(c.after)}`)
    .join(", ");

const formatChangeValue = (value: unknown): string => {
  if (value === null) return "NULL";
  if (value === undefined) return "undefined";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "object") return JSON.stringify(value);

  return `${value}`;
};

const emitIndexDiff = (
  dialect: Dialect,
  tableName: string,
  diff: IndexDiff,
  tableDiff: Extract<TableDiff, { kind: "changed" }>,
  lines: string[],
) => {
  if (diff.kind === "added") {
    if (diff.columnNames.length > 0) {
      lines.push(
        buildCreateIndexStatement(dialect, tableName, diff.index, diff.columnNames),
      );
    }
    return;
  }
  if (diff.kind === "removed") {
    lines.push(`DROP INDEX ${quoteIdentifier(dialect, diff.index.name)};`);
    return;
  }
  lines.push(`DROP INDEX ${quoteIdentifier(dialect, diff.previous.name)};`);
  if (diff.columnNames.length > 0) {
    lines.push(
      buildCreateIndexStatement(dialect, tableName, diff.index, diff.columnNames),
    );
  }
  void tableDiff;
};
