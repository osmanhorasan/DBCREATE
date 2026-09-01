import type { ColumnSchema, RelationSchema, TableSchema } from "./types";
import { SQLITE_SQL_TYPES, sqliteSqlType } from "./sqliteTypes";
import { PG_SQL_TYPES, pgSqlType, normalizePgType } from "./postgresTypes";
import type { SqlDialect } from "./sqlDialect";

export { SQLITE_SQL_TYPES, sqliteSqlType };
export { PG_SQL_TYPES, pgSqlType, normalizePgType };
export type { SqlDialect } from "./sqlDialect";

export const canonicalSqlType = (canonical: string, dialect: SqlDialect = "sqlite"): string =>
  dialect === "postgres" ? pgSqlType(canonical) : sqliteSqlType(canonical);

export type DdlIndex = {
  name: string;
  columnNames: string[];
  unique: boolean;
};

export type TableDdlInput = TableSchema & {
  indexes?: DdlIndex[];
};

const SYSTEM_COLS = new Set(["id", "createdAt", "updatedAt", "created_at", "updated_at"]);

export const sanitizeIdent = (raw: string): string => {
  const s = raw.replace(/[^a-zA-Z0-9_]+/g, "_").replace(/^(\d)/, "_$1");
  return (s.slice(0, 64) || "t").replace(/_+/g, "_");
};

export const physicalTableName = (slug: string, tableName: string): string =>
  `pub_${sanitizeIdent(slug)}__${sanitizeIdent(tableName)}`;

export const quoteIdent = (name: string): string => `"${name.replace(/"/g, '""')}"`;

export const isSystemColumnName = (name: string): boolean => SYSTEM_COLS.has(name);

export const userColumns = (table: TableSchema): ColumnSchema[] =>
  table.columns.filter((c) => !isSystemColumnName(c.name));

export type SqlitePragmaColumn = {
  name: string;
  type: string;
  notnull: number;
};

const sqlDefault = (column: ColumnSchema, dialect: SqlDialect = "sqlite"): string => {
  if (column.defaultValue === null) return "";
  const raw = column.defaultValue;
  switch (column.type) {
    case "int":
    case "bigint":
    case "decimal": {
      const n = Number(raw);
      return Number.isFinite(n) ? ` DEFAULT ${n}` : "";
    }
    case "bool":
      if (dialect === "postgres") {
        return ` DEFAULT ${raw === "true" || raw === "1" ? "TRUE" : "FALSE"}`;
      }
      return ` DEFAULT ${raw === "true" || raw === "1" ? 1 : 0}`;
    default:
      return ` DEFAULT ${JSON.stringify(raw)}`;
  }
};

/** SQLite cannot ALTER COLUMN; warn when live DDL drifted from the Studio schema. */
export const sqliteColumnDriftWarnings = (
  table: TableSchema,
  pragmaCols: SqlitePragmaColumn[],
): string[] => {
  const live = new Map(pragmaCols.map((c) => [c.name, c]));
  const warnings: string[] = [];
  for (const col of userColumns(table)) {
    const have = live.get(col.name);
    if (!have) continue;
    const wantType = sqliteSqlType(col.type);
    const haveType = (have.type ?? "").trim().toUpperCase();
    if (haveType && haveType !== wantType) {
      warnings.push(
        `${table.name}.${col.name}: canli kolon ${haveType}, sema ${col.type} (${wantType}). SQLite ALTER COLUMN desteklemez; tabloyu recreate etmek gerekir.`,
      );
    }
    const wantNotNull = col.nullable ? 0 : 1;
    if (Number(have.notnull) !== wantNotNull) {
      warnings.push(
        `${table.name}.${col.name}: NULL kisiti degisti. SQLite ALTER COLUMN desteklemez; tabloyu recreate etmek gerekir.`,
      );
    }
  }
  return warnings;
};

export const pgColumnDrift = (
  table: TableSchema,
  cols: SqlitePragmaColumn[],
): Array<{ column: ColumnSchema; kind: "type" | "null"; have: string; want: string }> => {
  const live = new Map(cols.map((c) => [c.name, c]));
  const out: Array<{ column: ColumnSchema; kind: "type" | "null"; have: string; want: string }> = [];
  for (const col of userColumns(table)) {
    const have = live.get(col.name);
    if (!have) continue;
    const wantType = normalizePgType(pgSqlType(col.type));
    const haveType = normalizePgType(have.type);
    if (haveType && wantType && haveType !== wantType) {
      out.push({ column: col, kind: "type", have: haveType, want: wantType });
    }
    const wantNotNull = col.nullable ? 0 : 1;
    if (Number(have.notnull) !== wantNotNull) {
      out.push({ column: col, kind: "null", have: String(have.notnull), want: String(wantNotNull) });
    }
  }
  return out;
};

export const buildAlterColumnSql = (
  slug: string,
  table: TableSchema,
  column: ColumnSchema,
  kind: "type" | "null",
  options: { physicalNames?: boolean } = {},
): string => {
  const physical = options.physicalNames !== false;
  const name = tableSqlName(slug, table, physical);
  const qCol = quoteIdent(column.name);
  const type = pgSqlType(column.type);
  if (kind === "type") {
    return `ALTER TABLE ${quoteIdent(name)} ALTER COLUMN ${qCol} TYPE ${type} USING ${qCol}::${type}`;
  }
  if (column.nullable) {
    return `ALTER TABLE ${quoteIdent(name)} ALTER COLUMN ${qCol} DROP NOT NULL`;
  }
  return `ALTER TABLE ${quoteIdent(name)} ALTER COLUMN ${qCol} SET NOT NULL`;
};

export const columnInnerDdl = (column: ColumnSchema, dialect: SqlDialect = "sqlite"): string => {
  const type = canonicalSqlType(column.type, dialect);
  const nullable = column.nullable ? "" : " NOT NULL";
  const unique = column.isUnique ? " UNIQUE" : "";
  return `${quoteIdent(column.name)} ${type}${nullable}${unique}${sqlDefault(column, dialect)}`;
};

/** Column list shared by live publish tables and codegen ZIP (id / createdAt / updatedAt + user cols). */
export const buildTableColumnsSql = (table: TableSchema, dialect: SqlDialect = "sqlite"): string => {
  const cols = [
    "id TEXT PRIMARY KEY",
    "createdAt TEXT NOT NULL",
    "updatedAt TEXT NOT NULL",
  ];
  for (const c of userColumns(table)) {
    cols.push(columnInnerDdl(c, dialect));
  }
  return cols.join(", ");
};

const fkActionSql = (action: string): string => {
  const a = action.trim().toUpperCase();
  if (a === "CASCADE" || a === "SET NULL" || a === "SET DEFAULT" || a === "RESTRICT") {
    return a;
  }
  return "NO ACTION";
};

export type BuildDdlOptions = {
  /** Live shared DB: prefix table names. Codegen dedicated DB: use schema table names. */
  physicalNames?: boolean;
  slug: string;
  dialect?: SqlDialect;
};

export const tableSqlName = (
  slug: string,
  table: TableSchema,
  physical: boolean,
): string => (physical ? physicalTableName(slug, table.name) : table.name);

export const buildCreateTableSql = (
  slug: string,
  table: TableSchema,
  options: { physicalNames?: boolean; dialect?: SqlDialect } = {},
): string => {
  const physical = options.physicalNames !== false;
  const dialect = options.dialect ?? "sqlite";
  const name = tableSqlName(slug, table, physical);
  return `CREATE TABLE IF NOT EXISTS ${quoteIdent(name)} (${buildTableColumnsSql(table, dialect)})`;
};

export const buildIndexSql = (
  slug: string,
  table: TableSchema,
  index: DdlIndex,
  options: { physicalNames?: boolean } = {},
): string => {
  const physical = options.physicalNames !== false;
  const tableName = tableSqlName(slug, table, physical);
  const cols = index.columnNames
    .filter((n) => !isSystemColumnName(n))
    .map((n) => quoteIdent(n));
  if (cols.length === 0) return "";
  const idxName = sanitizeIdent(`${tableName}_${index.name}`);
  const uniq = index.unique ? "UNIQUE " : "";
  return `CREATE ${uniq}INDEX IF NOT EXISTS ${quoteIdent(idxName)} ON ${quoteIdent(tableName)} (${cols.join(", ")})`;
};

export const buildFkSql = (
  slug: string,
  source: TableSchema,
  sourceColumn: ColumnSchema,
  target: TableSchema,
  targetColumn: ColumnSchema,
  onDelete: string,
  onUpdate: string,
  options: { physicalNames?: boolean } = {},
): string => {
  const physical = options.physicalNames !== false;
  const src = tableSqlName(slug, source, physical);
  const tgt = tableSqlName(slug, target, physical);
  const srcCol = isSystemColumnName(sourceColumn.name) ? "id" : sourceColumn.name;
  const tgtCol = isSystemColumnName(targetColumn.name) ? "id" : targetColumn.name;
  return (
    `ALTER TABLE ${quoteIdent(src)} ADD CONSTRAINT ${quoteIdent(`fk_${sanitizeIdent(src)}_${sanitizeIdent(srcCol)}`)} ` +
    `FOREIGN KEY (${quoteIdent(srcCol)}) REFERENCES ${quoteIdent(tgt)} (${quoteIdent(tgtCol)}) ` +
    `ON DELETE ${fkActionSql(onDelete)} ON UPDATE ${fkActionSql(onUpdate)}`
  );
};

/**
 * SQLite cannot ADD CONSTRAINT. Inline FKs in CREATE TABLE instead, after
 * topological order. Returns CREATE TABLE statements (with inline FKs when possible)
 * plus CREATE INDEX statements.
 */
export const buildProjectDdl = (
  slug: string,
  tables: TableSchema[],
  relations: RelationSchema[],
  tableIndexes: Map<string, DdlIndex[]>,
  options: { physicalNames?: boolean; dialect?: SqlDialect } = {},
): { statements: string[]; warnings: string[] } => {
  const physical = options.physicalNames !== false;
  const dialect = options.dialect ?? "sqlite";
  const warnings: string[] = [];
  const byId = new Map(tables.map((t) => [t.id, t]));
  const colById = new Map<string, { table: TableSchema; column: ColumnSchema }>();
  for (const t of tables) {
    for (const c of t.columns) colById.set(c.id, { table: t, column: c });
  }

  const incoming = new Map<string, number>();
  for (const t of tables) incoming.set(t.id, 0);
  for (const rel of relations) {
    if (!byId.has(rel.sourceTableId) || !byId.has(rel.targetTableId)) continue;
    if (rel.sourceTableId === rel.targetTableId) continue;
    incoming.set(rel.sourceTableId, (incoming.get(rel.sourceTableId) ?? 0) + 1);
  }
  const queue = tables.filter((t) => (incoming.get(t.id) ?? 0) === 0).map((t) => t.id);
  const ordered: TableSchema[] = [];
  const remaining = new Set(tables.map((t) => t.id));
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (!remaining.has(id)) continue;
    remaining.delete(id);
    const table = byId.get(id);
    if (table) ordered.push(table);
    for (const rel of relations) {
      if (rel.targetTableId !== id) continue;
      const next = (incoming.get(rel.sourceTableId) ?? 1) - 1;
      incoming.set(rel.sourceTableId, next);
      if (next <= 0) queue.push(rel.sourceTableId);
    }
  }
  for (const id of remaining) {
    const t = byId.get(id);
    if (t) {
      ordered.push(t);
      warnings.push(`Dongusel iliski: tablo '${t.name}' FK'siz olusturuldu.`);
    }
  }
  const created = new Set(ordered.map((t) => t.id));

  const statements: string[] = [];
  for (const table of ordered) {
    const fks: string[] = [];
    for (const rel of relations) {
      if (rel.sourceTableId !== table.id) continue;
      if (!created.has(rel.targetTableId) && rel.targetTableId !== table.id) continue;
      const src = colById.get(rel.sourceColumnId);
      const tgt = colById.get(rel.targetColumnId);
      if (!src || !tgt) continue;
      const targetName = tableSqlName(slug, tgt.table, physical);
      const srcCol = isSystemColumnName(src.column.name) ? "id" : src.column.name;
      const tgtCol = isSystemColumnName(tgt.column.name) ? "id" : tgt.column.name;
      if (ordered.findIndex((t) => t.id === rel.targetTableId) > ordered.findIndex((t) => t.id === table.id)) {
        warnings.push(`FK atlandi: ${table.name}.${srcCol} → ${tgt.table.name} (sira).`);
        continue;
      }
      fks.push(
        `FOREIGN KEY (${quoteIdent(srcCol)}) REFERENCES ${quoteIdent(targetName)} (${quoteIdent(tgtCol)}) ` +
          `ON DELETE ${fkActionSql(rel.onDeleteAction)} ON UPDATE ${fkActionSql(rel.onUpdateAction)}`,
      );
    }
    const cols = buildTableColumnsSql(table, dialect);
    const extra = fks.length > 0 ? `, ${fks.join(", ")}` : "";
    const name = tableSqlName(slug, table, physical);
    statements.push(`CREATE TABLE IF NOT EXISTS ${quoteIdent(name)} (${cols}${extra})`);

    for (const idx of tableIndexes.get(table.id) ?? []) {
      const sql = buildIndexSql(slug, table, idx, { physicalNames: physical });
      if (sql) statements.push(sql);
    }
  }

  return { statements, warnings };
};

export const buildAddColumnSql = (
  slug: string,
  table: TableSchema,
  column: ColumnSchema,
  options: { physicalNames?: boolean; dialect?: SqlDialect } = {},
): string => {
  const physical = options.physicalNames !== false;
  const dialect = options.dialect ?? "sqlite";
  const name = tableSqlName(slug, table, physical);
  const type = canonicalSqlType(column.type, dialect);
  let extra = sqlDefault(column, dialect);
  if (!column.nullable && extra === "") {
    if (column.type === "int" || column.type === "bigint") extra = " DEFAULT 0";
    else if (column.type === "bool") extra = dialect === "postgres" ? " DEFAULT FALSE" : " DEFAULT 0";
    else if (column.type === "decimal") extra = " DEFAULT 0";
    else extra = " DEFAULT ''";
  }
  return `ALTER TABLE ${quoteIdent(name)} ADD COLUMN ${quoteIdent(column.name)} ${type}${extra}`;
};
