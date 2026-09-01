import type { ColumnSchema, TableSchema } from "./types";
import type { ParsedFilter, ParsedSort } from "./query";
import { physicalTableName, quoteIdent, userColumns } from "./sqliteDdl";

export type MiniDb = {
  dialect?: "sqlite" | "postgres";
  exec: (sql: string) => Promise<unknown>;
  run: (sql: string, ...params: unknown[]) => Promise<unknown>;
  get: <T>(sql: string, ...params: unknown[]) => Promise<T | undefined>;
  all: <T>(sql: string, ...params: unknown[]) => Promise<T>;
};

export type SqlRowRecord = {
  id: string;
  data: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};

const sqlCol = (field: string): string | null => {
  if (field === "id") return "id";
  if (field === "createdAt" || field === "created_at") return "createdAt";
  if (field === "updatedAt" || field === "updated_at") return "updatedAt";
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(field)) return null;
  return field;
};

export const encodeCell = (
  column: ColumnSchema | { type: string },
  value: unknown,
  dialect: "sqlite" | "postgres" = "sqlite",
): unknown => {
  if (value === undefined) return undefined;
  if (value === null) return null;
  switch (column.type) {
    case "bool": {
      const b = value === true || value === 1 || value === "1" || value === "true";
      return dialect === "postgres" ? b : b ? 1 : 0;
    }
    case "int":
    case "bigint":
    case "decimal": {
      const n = typeof value === "number" ? value : Number(value);
      return Number.isFinite(n) ? n : null;
    }
    case "json":
      return typeof value === "string" ? value : JSON.stringify(value);
    default:
      return value;
  }
};

export const decodeCell = (column: ColumnSchema, value: unknown): unknown => {
  if (value === null || value === undefined) return value;
  switch (column.type) {
    case "bool":
      return value === 1 || value === "1" || value === true;
    case "int":
    case "bigint":
      return typeof value === "string" ? Number(value) : value;
    case "decimal":
      return typeof value === "string" ? Number(value) : value;
    case "json":
      if (typeof value === "string") {
        try {
          return JSON.parse(value);
        } catch {
          return value;
        }
      }
      return value;
    default:
      return value;
  }
};

export const decodePhysicalRow = (
  table: TableSchema,
  raw: Record<string, unknown>,
): SqlRowRecord => {
  const data: Record<string, unknown> = {};
  for (const col of userColumns(table)) {
    if (col.name in raw) data[col.name] = decodeCell(col, raw[col.name]);
  }
  return {
    id: String(raw.id ?? ""),
    data,
    createdAt: String(raw.createdAt ?? ""),
    updatedAt: String(raw.updatedAt ?? ""),
  };
};

const opSql = (
  col: string,
  op: ParsedFilter["op"],
  value: unknown,
): { sql: string; params: unknown[] } | null => {
  const q = quoteIdent(col);
  switch (op) {
    case "eq":
      return { sql: `${q} = ?`, params: [value] };
    case "ne":
      return { sql: `${q} != ?`, params: [value] };
    case "gt":
      return { sql: `${q} > ?`, params: [value] };
    case "gte":
      return { sql: `${q} >= ?`, params: [value] };
    case "lt":
      return { sql: `${q} < ?`, params: [value] };
    case "lte":
      return { sql: `${q} <= ?`, params: [value] };
    case "contains":
      return { sql: `${q} LIKE ?`, params: [`%${String(value ?? "")}%`] };
    case "startsWith":
      return { sql: `${q} LIKE ?`, params: [`${String(value ?? "")}%`] };
    case "endsWith":
      return { sql: `${q} LIKE ?`, params: [`%${String(value ?? "")}`] };
    case "isNull":
      return { sql: `${q} IS NULL`, params: [] };
    case "isNotNull":
      return { sql: `${q} IS NOT NULL`, params: [] };
    case "in": {
      const arr = Array.isArray(value) ? value : [];
      if (arr.length === 0) return { sql: "0", params: [] };
      return { sql: `${q} IN (${arr.map(() => "?").join(",")})`, params: arr };
    }
    default:
      return null;
  }
};

export const filtersToSql = (
  filters: ParsedFilter[],
): { sql: string; params: unknown[] } => {
  const parts: string[] = [];
  const params: unknown[] = [];
  for (const f of filters) {
    const col = sqlCol(f.field);
    if (!col) continue;
    const built = opSql(col, f.op, f.value);
    if (!built) continue;
    parts.push(built.sql);
    params.push(...built.params);
  }
  if (parts.length === 0) return { sql: "", params: [] };
  return { sql: `WHERE ${parts.join(" AND ")}`, params };
};

export type FilterGroupLike = {
  logic: "and" | "or";
  conditions: Array<{ field: string; op: ParsedFilter["op"]; value?: unknown } | FilterGroupLike>;
};

export const filterGroupToSql = (
  group: FilterGroupLike,
): { sql: string; params: unknown[] } => {
  const walk = (g: FilterGroupLike): { sql: string; params: unknown[] } => {
    const parts: string[] = [];
    const params: unknown[] = [];
    for (const c of g.conditions) {
      if ("logic" in c && Array.isArray((c as FilterGroupLike).conditions)) {
        const inner = walk(c as FilterGroupLike);
        if (inner.sql) {
          parts.push(`(${inner.sql})`);
          params.push(...inner.params);
        }
        continue;
      }
      const cond = c as { field: string; op: ParsedFilter["op"]; value?: unknown };
      const col = sqlCol(cond.field);
      if (!col) continue;
      const built = opSql(col, cond.op, cond.value);
      if (!built) continue;
      parts.push(built.sql);
      params.push(...built.params);
    }
    if (parts.length === 0) return { sql: "", params: [] };
    const join = g.logic === "or" ? " OR " : " AND ";
    return { sql: parts.join(join), params };
  };
  const inner = walk(group);
  if (!inner.sql) return { sql: "", params: [] };
  return { sql: `WHERE ${inner.sql}`, params: inner.params };
};

export const sortToSql = (sort: ParsedSort[]): string => {
  const parts: string[] = [];
  for (const s of sort) {
    const col = sqlCol(s.field);
    if (!col) continue;
    parts.push(`${quoteIdent(col)} ${s.dir === "desc" ? "DESC" : "ASC"}`);
  }
  if (parts.length === 0) return "ORDER BY createdAt ASC, id ASC";
  return `ORDER BY ${parts.join(", ")}`;
};

export const listPhysicalRows = async (
  db: MiniDb,
  slug: string,
  table: TableSchema,
  opts: {
    limit: number;
    offset: number;
    filters?: ParsedFilter[];
    filterGroup?: FilterGroupLike | null;
    sort?: ParsedSort[];
  },
): Promise<{ rows: SqlRowRecord[]; total: number }> => {
  const name = quoteIdent(physicalTableName(slug, table.name));
  const filter = opts.filterGroup
    ? filterGroupToSql(opts.filterGroup)
    : filtersToSql(opts.filters ?? []);
  const order = sortToSql(opts.sort ?? []);
  const countRow = await db.get<{ n: number }>(
    `SELECT COUNT(*) AS n FROM ${name} ${filter.sql}`,
    ...filter.params,
  );
  const total = countRow?.n ?? 0;
  const raw = await db.all<Record<string, unknown>[]>(
    `SELECT * FROM ${name} ${filter.sql} ${order} LIMIT ? OFFSET ?`,
    ...filter.params,
    opts.limit,
    opts.offset,
  );
  return { rows: raw.map((r) => decodePhysicalRow(table, r)), total };
};

export const getPhysicalRow = async (
  db: MiniDb,
  slug: string,
  table: TableSchema,
  rowId: string,
): Promise<SqlRowRecord | null> => {
  const name = quoteIdent(physicalTableName(slug, table.name));
  const raw = await db.get<Record<string, unknown>>(
    `SELECT * FROM ${name} WHERE id = ?`,
    rowId,
  );
  return raw ? decodePhysicalRow(table, raw) : null;
};

export const insertPhysicalRow = async (
  db: MiniDb,
  slug: string,
  table: TableSchema,
  row: { id: string; data: Record<string, unknown>; createdAt: string; updatedAt: string },
): Promise<void> => {
  const cols = userColumns(table);
  const names = ["id", "createdAt", "updatedAt", ...cols.map((c) => c.name)];
  const values: unknown[] = [row.id, row.createdAt, row.updatedAt];
  for (const c of cols) {
    const v = row.data[c.name];
    values.push(v === undefined ? null : encodeCell(c, v, db.dialect ?? "sqlite"));
  }
  const name = quoteIdent(physicalTableName(slug, table.name));
  const placeholders = names.map(() => "?").join(", ");
  await db.run(
    `INSERT INTO ${name} (${names.map(quoteIdent).join(", ")}) VALUES (${placeholders})`,
    ...values,
  );
};

export const updatePhysicalRow = async (
  db: MiniDb,
  slug: string,
  table: TableSchema,
  rowId: string,
  data: Record<string, unknown>,
  updatedAt: string,
): Promise<boolean> => {
  const cols = userColumns(table);
  const sets: string[] = [`${quoteIdent("updatedAt")} = ?`];
  const values: unknown[] = [updatedAt];
  for (const c of cols) {
    if (!(c.name in data)) continue;
    sets.push(`${quoteIdent(c.name)} = ?`);
    values.push(encodeCell(c, data[c.name], db.dialect ?? "sqlite"));
  }
  values.push(rowId);
  const name = quoteIdent(physicalTableName(slug, table.name));
  await db.run(`UPDATE ${name} SET ${sets.join(", ")} WHERE id = ?`, ...values);
  const exists = await db.get<{ id: string }>(`SELECT id FROM ${name} WHERE id = ?`, rowId);
  return Boolean(exists);
};

export const deletePhysicalRow = async (
  db: MiniDb,
  slug: string,
  table: TableSchema,
  rowId: string,
): Promise<boolean> => {
  const name = quoteIdent(physicalTableName(slug, table.name));
  const existing = await db.get<{ id: string }>(`SELECT id FROM ${name} WHERE id = ?`, rowId);
  if (!existing) return false;
  await db.run(`DELETE FROM ${name} WHERE id = ?`, rowId);
  return true;
};

export const listAllPhysicalRows = async (
  db: MiniDb,
  slug: string,
  table: TableSchema,
): Promise<SqlRowRecord[]> => {
  const name = quoteIdent(physicalTableName(slug, table.name));
  const raw = await db.all<Record<string, unknown>[]>(
    `SELECT * FROM ${name} ORDER BY createdAt ASC, id ASC`,
  );
  return raw.map((r) => decodePhysicalRow(table, r));
};
