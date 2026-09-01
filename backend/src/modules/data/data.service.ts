import { randomUUID } from "node:crypto";
import { getDb } from "../../db/sqlite";
import { getTableById, listColumns, listRelations, listTables } from "../schema/schema.service";
import { executeHookPlugins } from "../plugins/plugins.service";
import { fireWebhooks } from "../webhooks/webhooks.service";
import { broadcastToProject } from "../ws/ws.service";
import { readColumnValidations, validateWithRules } from "../validation/validation.service";
import {
  collectMediaFileIdsFromValue,
  isValidMediaValue,
  planOnDelete,
  relationsToPlanInput,
  type ColumnSchema,
  type DeletePlan,
  type TableSchema,
  deletePhysicalRow,
  getPhysicalRow,
  insertPhysicalRow,
  listAllPhysicalRows,
  listPhysicalRows,
  updatePhysicalRow,
} from "@dbcreate/runtime-core";
import { liveSlugForProject } from "../publish/publish.service";
import { purgeUnreferencedMediaFiles } from "../files/files.service";
import type {
  FilterGroup,
  FilterOp,
  ListMeta,
  RowRecord,
  SortSpec,
  ValidationError,
} from "./data.schema";

type ColumnMeta = Awaited<ReturnType<typeof listColumns>>[number];

const STAMP_NAMES = new Set(["created_at", "updated_at", "createdAt", "updatedAt"]);

const isBlank = (value: unknown): boolean =>
  value === undefined || value === null || value === "";

const fkColumnIdsForTable = async (projectId: string, tableId: string): Promise<Set<string>> => {
  const relations = await listRelations(projectId);
  return new Set(
    relations
      .filter((rel) => rel.sourceTableId === tableId)
      .map((rel) => rel.sourceColumnId),
  );
};

export const applyGeneratedColumnDefaults = (
  data: Record<string, unknown>,
  columns: ColumnMeta[],
  fkColumnIds: Set<string>,
  mode: "create" | "update",
): Record<string, unknown> => {
  const now = new Date().toISOString();
  const out = { ...data };
  for (const col of columns) {
    if (fkColumnIds.has(col.id)) continue;
    const blank = isBlank(out[col.name]);
    if (col.type === "uuid" && blank && mode === "create") {
      if (!col.nullable || col.isPrimary || col.name === "id") {
        out[col.name] = randomUUID();
      }
      continue;
    }
    if (STAMP_NAMES.has(col.name) && (col.type === "datetime" || col.type === "date")) {
      const stamp = col.type === "date" ? now.slice(0, 10) : now;
      if (mode === "create" && blank) {
        out[col.name] = stamp;
      }
      if (mode === "update" && (col.name === "updated_at" || col.name === "updatedAt")) {
        out[col.name] = stamp;
      }
    }
  }
  return out;
};

type StoredRow = {
  id: string;
  project_id: string;
  table_id: string;
  data_json: string;
  created_at: string;
  updated_at: string;
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 1000;
const MAX_IMPORT = 5000;

const mapRow = (row: StoredRow): RowRecord => ({
  id: row.id,
  projectId: row.project_id,
  tableId: row.table_id,
  data: JSON.parse(row.data_json) as Record<string, unknown>,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const clampLimit = (n: number | undefined): number => {
  if (n === undefined || !Number.isFinite(n)) return DEFAULT_LIMIT;
  return Math.min(MAX_LIMIT, Math.max(1, Math.floor(n)));
};

const clampOffset = (n: number | undefined): number => {
  if (n === undefined || !Number.isFinite(n)) return 0;
  return Math.max(0, Math.floor(n));
};

const comparable = (value: unknown): string | number => {
  if (typeof value === "number") return value;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (value.trim() !== "" && Number.isFinite(parsed) && String(parsed) === value.trim()) {
      return parsed;
    }
    return value.toLowerCase();
  }
  if (value === null || value === undefined) return "";
  return String(value).toLowerCase();
};

const isFilterGroup = (value: unknown): value is FilterGroup => {
  if (!value || typeof value !== "object") return false;
  const g = value as FilterGroup;
  return (g.logic === "and" || g.logic === "or") && Array.isArray(g.conditions);
};

const matchOp = (left: unknown, op: FilterOp, right: unknown): boolean => {
  if (op === "isNull") return left === null || left === undefined;
  if (op === "isNotNull") return left !== null && left !== undefined;
  if (left === null || left === undefined) return false;

  if (op === "in") {
    const arr = Array.isArray(right) ? right : String(right ?? "").split(",");
    const target = comparable(left);
    return arr.some((item) => comparable(item) === target);
  }

  if (op === "contains" || op === "startsWith" || op === "endsWith") {
    const src = String(left).toLowerCase();
    const text = String(right ?? "").toLowerCase();
    if (op === "contains") return src.includes(text);
    if (op === "startsWith") return src.startsWith(text);
    return src.endsWith(text);
  }

  const a = comparable(left);
  const b = comparable(right);
  if (op === "eq") return a === b;
  if (op === "ne") return a !== b;
  if (op === "gt") return a > b;
  if (op === "gte") return a >= b;
  if (op === "lt") return a < b;
  if (op === "lte") return a <= b;
  return false;
};

const rowMatchesGroup = (row: RowRecord, group: FilterGroup): boolean => {
  const results = group.conditions.map((c) =>
    isFilterGroup(c) ? rowMatchesGroup(row, c) : matchOp(row.data[c.field], c.op, c.value),
  );
  return group.logic === "or" ? results.some(Boolean) : results.every(Boolean);
};

const sortRows = (rows: RowRecord[], sort: SortSpec): RowRecord[] => {
  const specs =
    sort.length > 0
      ? sort
      : [{ field: "__createdAt", dir: "asc" as const }];

  return [...rows].sort((a, b) => {
    for (const spec of specs) {
      const dir = spec.dir === "desc" ? -1 : 1;
      const av = spec.field === "__createdAt" ? a.createdAt : a.data[spec.field];
      const bv = spec.field === "__createdAt" ? b.createdAt : b.data[spec.field];
      if (av === undefined && bv === undefined) continue;
      if (av === undefined || av === null) return 1;
      if (bv === undefined || bv === null) return -1;
      const ac = comparable(av);
      const bc = comparable(bv);
      if (ac > bc) return dir;
      if (ac < bc) return -dir;
    }
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
};

type CursorPayload = {
  v: 1;
  id: string;
  sort: Array<{ field: string; dir: "asc" | "desc"; value: unknown }>;
};

const encodeCursor = (row: RowRecord, sort: SortSpec): string => {
  const payload: CursorPayload = {
    v: 1,
    id: row.id,
    sort: (sort.length > 0 ? sort : [{ field: "__createdAt", dir: "asc" as const }]).map((s) => ({
      field: s.field,
      dir: s.dir,
      value: s.field === "__createdAt" ? row.createdAt : row.data[s.field],
    })),
  };
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
};

const decodeCursor = (raw: string): CursorPayload | null => {
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as CursorPayload;
    if (parsed?.v !== 1 || typeof parsed.id !== "string" || !Array.isArray(parsed.sort)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
};

const applyCursor = (rows: RowRecord[], cursor: string, sort: SortSpec): RowRecord[] | "invalid" => {
  const payload = decodeCursor(cursor);
  if (!payload) return "invalid";

  const idx = rows.findIndex((r) => r.id === payload.id);
  if (idx >= 0) return rows.slice(idx + 1);

  return rows.filter((row) => {
    for (const spec of payload.sort) {
      const dir = spec.dir === "desc" ? -1 : 1;
      const av = spec.field === "__createdAt" ? row.createdAt : row.data[spec.field];
      const bv = spec.value;
      const ac = comparable(av);
      const bc = comparable(bv);
      if (ac === bc) continue;
      return dir === 1 ? ac > bc : ac < bc;
    }
    return row.id > payload.id;
  });
};

const paginate = (
  rows: RowRecord[],
  limit: number,
  offset: number,
  cursor: string | undefined,
  sort: SortSpec,
): { data: RowRecord[]; meta: ListMeta } => {
  if (cursor) {
    const sliced = applyCursor(rows, cursor, sort);
    if (sliced === "invalid") {
      return {
        data: [],
        meta: { total: null, limit, offset: 0, hasNext: false, nextCursor: null },
      };
    }
    const page = sliced.slice(0, limit);
    const hasNext = sliced.length > limit;
    const last = page[page.length - 1];
    return {
      data: page,
      meta: {
        total: null,
        limit,
        offset: 0,
        hasNext,
        nextCursor: hasNext && last ? encodeCursor(last, sort) : null,
      },
    };
  }

  const total = rows.length;
  const page = rows.slice(offset, offset + limit);
  const hasNext = offset + page.length < total;
  const last = page[page.length - 1];
  return {
    data: page,
    meta: {
      total,
      limit,
      offset,
      hasNext,
      nextCursor: hasNext && last ? encodeCursor(last, sort) : null,
    },
  };
};

const asTableSchema = async (
  projectId: string,
  tableId: string,
): Promise<TableSchema | null> => {
  const table = await getTableById(projectId, tableId);
  if (!table) return null;
  const columns = await listColumns(projectId, tableId);
  return {
    id: table.id,
    projectId,
    name: table.name,
    columns: columns.map((c) => ({
      id: c.id,
      name: c.name,
      type: c.type,
      nullable: c.nullable,
      isPrimary: c.isPrimary,
      isUnique: c.isUnique,
      defaultValue: c.defaultValue,
      sortOrder: c.sortOrder,
    })),
  };
};

const fromSqlRow = (
  projectId: string,
  tableId: string,
  row: { id: string; data: Record<string, unknown>; createdAt: string; updatedAt: string },
): RowRecord => ({
  id: row.id,
  projectId,
  tableId,
  data: row.data,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

const persistInsert = async (
  projectId: string,
  tableId: string,
  id: string,
  payload: Record<string, unknown>,
  now: string,
) => {
  const slug = await liveSlugForProject(projectId);
  const schema = slug ? await asTableSchema(projectId, tableId) : null;
  const db = await getDb();
  if (slug && schema) {
    await insertPhysicalRow(db, slug, schema, {
      id,
      data: payload,
      createdAt: now,
      updatedAt: now,
    });
    return;
  }
  await db.run(
    "INSERT INTO rows_meta (id, project_id, table_id, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
    id,
    projectId,
    tableId,
    JSON.stringify(payload),
    now,
    now,
  );
};

const persistUpdate = async (
  projectId: string,
  tableId: string,
  rowId: string,
  payload: Record<string, unknown>,
  now: string,
) => {
  const slug = await liveSlugForProject(projectId);
  const schema = slug ? await asTableSchema(projectId, tableId) : null;
  const db = await getDb();
  if (slug && schema) {
    await updatePhysicalRow(db, slug, schema, rowId, payload, now);
    return;
  }
  await db.run(
    "UPDATE rows_meta SET data_json = ?, updated_at = ? WHERE id = ? AND project_id = ? AND table_id = ?",
    JSON.stringify(payload),
    now,
    rowId,
    projectId,
    tableId,
  );
};

const persistDelete = async (projectId: string, tableId: string, rowId: string) => {
  const slug = await liveSlugForProject(projectId);
  const schema = slug ? await asTableSchema(projectId, tableId) : null;
  const db = await getDb();
  if (slug && schema) {
    return deletePhysicalRow(db, slug, schema, rowId);
  }
  const result = await db.run(
    "DELETE FROM rows_meta WHERE id = ? AND project_id = ? AND table_id = ?",
    rowId,
    projectId,
    tableId,
  );
  return (result.changes ?? 0) > 0;
};

export const loadAllRows = async (projectId: string, tableId: string): Promise<RowRecord[]> => {
  const slug = await liveSlugForProject(projectId);
  if (slug) {
    const schema = await asTableSchema(projectId, tableId);
    if (!schema) return [];
    const db = await getDb();
    const rows = await listAllPhysicalRows(db, slug, schema);
    return rows.map((r) => fromSqlRow(projectId, tableId, r));
  }
  const db = await getDb();
  const rows = await db.all<StoredRow[]>(
    "SELECT * FROM rows_meta WHERE project_id = ? AND table_id = ? ORDER BY created_at ASC, id ASC",
    projectId,
    tableId,
  );
  return rows.map(mapRow);
};

const coerceValue = (
  raw: unknown,
  type: string,
): { ok: true; value: unknown } | { ok: false } => {
  if (raw === null || raw === undefined) return { ok: true, value: raw };

  switch (type) {
    case "int":
    case "bigint": {
      if (typeof raw === "number" && Number.isFinite(raw) && Number.isInteger(raw)) {
        return { ok: true, value: raw };
      }
      if (typeof raw === "string" && raw.trim() !== "" && /^-?\d+$/.test(raw.trim())) {
        return { ok: true, value: Number(raw.trim()) };
      }
      return { ok: false };
    }
    case "decimal": {
      if (typeof raw === "number" && Number.isFinite(raw)) return { ok: true, value: raw };
      if (typeof raw === "string" && raw.trim() !== "" && Number.isFinite(Number(raw))) {
        return { ok: true, value: Number(raw) };
      }
      return { ok: false };
    }
    case "bool": {
      if (typeof raw === "boolean") return { ok: true, value: raw };
      if (raw === 1 || raw === "1" || raw === "true" || raw === "TRUE") return { ok: true, value: true };
      if (raw === 0 || raw === "0" || raw === "false" || raw === "FALSE") return { ok: true, value: false };
      return { ok: false };
    }
    case "json": {
      if (typeof raw === "object") return { ok: true, value: raw };
      if (typeof raw === "string") {
        try {
          return { ok: true, value: JSON.parse(raw) };
        } catch {
          return { ok: false };
        }
      }
      return { ok: false };
    }
    case "uuid": {
      if (typeof raw === "string" && UUID_RE.test(raw)) return { ok: true, value: raw };
      return { ok: false };
    }
    default: {
      if (typeof raw === "string") return { ok: true, value: raw };
      if (typeof raw === "number" || typeof raw === "boolean") return { ok: true, value: String(raw) };
      return { ok: true, value: raw };
    }
  }
};

const parseDefault = (raw: string | null, type: string): unknown => {
  if (raw === null) return undefined;
  const coerced = coerceValue(raw, type);
  return coerced.ok ? coerced.value : raw;
};

const uniqueKey = (value: unknown): string => JSON.stringify(value);

export const validateRowPayload = async (
  projectId: string,
  tableId: string,
  data: Record<string, unknown>,
  columns: ColumnMeta[],
  options: { existingId?: string; existingRows?: RowRecord[] } = {},
): Promise<ValidationError[]> => {
  const errors: ValidationError[] = [];
  const colByName = new Map(columns.map((c) => [c.name, c]));
  const rulesByColumn = await readColumnValidations(projectId, tableId);

  for (const key of Object.keys(data)) {
    if (!colByName.has(key)) {
      errors.push({
        field: key,
        code: "UNKNOWN_FIELD",
        message: `Bilinmeyen alan: ${key}`,
      });
    }
  }

  const existingRows = options.existingRows ?? (await loadAllRows(projectId, tableId));

  for (const col of columns) {
    const hasKey = Object.prototype.hasOwnProperty.call(data, col.name);
    let value = hasKey ? data[col.name] : undefined;

    if (!hasKey && col.defaultValue !== null) {
      value = parseDefault(col.defaultValue, col.type);
      if (value !== undefined) data[col.name] = value;
    }

    if (!hasKey && (value === undefined || value === null) && !col.nullable && col.defaultValue === null) {
      errors.push({
        field: col.name,
        code: "REQUIRED_FIELD",
        message: `Zorunlu alan: ${col.name}`,
      });
      continue;
    }

    if (hasKey && value === null && !col.nullable) {
      errors.push({
        field: col.name,
        code: "NULL_VALUE",
        message: `${col.name} null olamaz`,
      });
      continue;
    }

    if (value === null || value === undefined) continue;

    const coerced = coerceValue(value, col.type);
    if (!coerced.ok) {
      errors.push({
        field: col.name,
        code: "TYPE_MISMATCH",
        message: `${col.name} tipi gecersiz (${col.type})`,
      });
      continue;
    }
    data[col.name] = coerced.value;

    if (col.type === "media" && typeof coerced.value === "string") {
      if (coerced.value.trim() === "") {
        if (!col.nullable) {
          errors.push({
            field: col.name,
            code: "TYPE_MISMATCH",
            message: `${col.name} tipi gecersiz (media)`,
          });
          continue;
        }
        data[col.name] = null;
      } else if (!isValidMediaValue(coerced.value)) {
        errors.push({
          field: col.name,
          code: "TYPE_MISMATCH",
          message: `${col.name} tipi gecersiz (media)`,
        });
        continue;
      }
    }

    if (col.isUnique || col.isPrimary) {
      const target = uniqueKey(coerced.value);
      const clash = existingRows.some(
        (r) => r.id !== options.existingId && uniqueKey(r.data[col.name]) === target,
      );
      if (clash) {
        errors.push({
          field: col.name,
          code: "DUPLICATE_KEY",
          message: `${col.name} benzersiz olmali`,
        });
      }
    }

    const rules = rulesByColumn.get(col.id);
    if (rules && rules.length > 0) {
      errors.push(...validateWithRules(col.name, coerced.value, rules));
    }
  }

  return errors;
};

const emitSideEffects = (
  projectId: string,
  tableId: string,
  event: "create" | "update" | "delete",
  rowId: string,
  data: Record<string, unknown> | null,
  previousData?: Record<string, unknown>,
) => {
  const payload = {
    event,
    tableId,
    rowId,
    data,
    timestamp: new Date().toISOString(),
    ...(previousData !== undefined ? { previousData } : {}),
  };
  void fireWebhooks(projectId, tableId, event, payload);
  const wsEvent = event === "create" ? "row:create" : event === "update" ? "row:update" : "row:delete";
  broadcastToProject(projectId, wsEvent, { tableId, rowId, data });
};

export type ListRowsOptions = {
  sortBy?: string | undefined;
  sortDir?: "asc" | "desc" | undefined;
  filterField?: string | undefined;
  filterOp?: FilterOp | string | undefined;
  filterValue?: string | undefined;
  cursor?: string | undefined;
};

export const listRows = async (
  projectId: string,
  tableId: string,
  limit = DEFAULT_LIMIT,
  offset = 0,
  options: ListRowsOptions = {},
) => {
  const table = await getTableById(projectId, tableId);
  if (!table) {
    return {
      data: [] as RowRecord[],
      meta: { total: 0, limit, offset, hasNext: false, nextCursor: null } satisfies ListMeta,
    };
  }

  const slug = await liveSlugForProject(projectId);
  const schema = slug ? await asTableSchema(projectId, tableId) : null;
  if (slug && schema && !options.cursor) {
    const sort: SortSpec = options.sortBy
      ? [{ field: options.sortBy, dir: options.sortDir === "desc" ? "desc" : "asc" }]
      : [];
    const filterGroup =
      options.filterField && options.filterOp
        ? {
            logic: "and" as const,
            conditions: [
              {
                field: options.filterField,
                op: options.filterOp as FilterOp,
                value: options.filterValue,
              },
            ],
          }
        : null;
    const db = await getDb();
    const capped = clampLimit(limit);
    const off = clampOffset(offset);
    const { rows, total } = await listPhysicalRows(db, slug, schema, {
      limit: capped,
      offset: off,
      filterGroup,
      sort,
    });
    const mapped = rows.map((r) => fromSqlRow(projectId, tableId, r));
    const transformed: RowRecord[] = [];
    for (const row of mapped) {
      const hook = await executeHookPlugins(projectId, tableId, "afterRead", {
        data: row.data,
        rowId: row.id,
        tableId,
      });
      if (hook.ok && hook.data && typeof hook.data === "object") {
        transformed.push({ ...row, data: hook.data as Record<string, unknown> });
      } else {
        transformed.push(row);
      }
    }
    return {
      data: transformed,
      meta: {
        total,
        limit: capped,
        offset: off,
        hasNext: off + transformed.length < total,
        nextCursor: null,
      } satisfies ListMeta,
    };
  }

  let rows = await loadAllRows(projectId, tableId);
  const sort: SortSpec = options.sortBy
    ? [{ field: options.sortBy, dir: options.sortDir === "desc" ? "desc" : "asc" }]
    : [];

  if (options.filterField && options.filterOp) {
    const group: FilterGroup = {
      logic: "and",
      conditions: [
        {
          field: options.filterField,
          op: options.filterOp as FilterOp,
          value: options.filterValue,
        },
      ],
    };
    rows = rows.filter((r) => rowMatchesGroup(r, group));
  }

  rows = sortRows(rows, sort);
  const page = paginate(rows, clampLimit(limit), clampOffset(offset), options.cursor, sort);

  const transformed: RowRecord[] = [];
  for (const row of page.data) {
    const hook = await executeHookPlugins(projectId, tableId, "afterRead", {
      data: row.data,
      rowId: row.id,
      tableId,
    });
    if (hook.ok && hook.data && typeof hook.data === "object") {
      transformed.push({ ...row, data: hook.data as Record<string, unknown> });
    } else {
      transformed.push(row);
    }
  }

  return { data: transformed, meta: page.meta };
};

export const searchRows = async (
  projectId: string,
  tableId: string,
  input: {
    limit?: number | undefined;
    offset?: number | undefined;
    cursor?: string | undefined;
    sort?: SortSpec | undefined;
    filter?: FilterGroup | unknown;
  },
) => {
  const table = await getTableById(projectId, tableId);
  if (!table) return { ok: false as const, error: "Tablo bulunamadi." };

  const limit = clampLimit(input.limit);
  const offset = clampOffset(input.offset);
  const sort: SortSpec = Array.isArray(input.sort) ? input.sort : [];
  const filter = isFilterGroup(input.filter) ? input.filter : null;

  const slug = await liveSlugForProject(projectId);
  const schema = slug ? await asTableSchema(projectId, tableId) : null;
  if (slug && schema && !input.cursor) {
    const db = await getDb();
    const { rows, total } = await listPhysicalRows(db, slug, schema, {
      limit,
      offset,
      filterGroup: filter,
      sort,
    });
    return {
      ok: true as const,
      data: rows.map((r) => fromSqlRow(projectId, tableId, r)),
      meta: {
        total,
        limit,
        offset,
        hasNext: offset + rows.length < total,
        nextCursor: null,
        sort,
        filter,
      },
    };
  }

  let rows = await loadAllRows(projectId, tableId);
  if (filter) rows = rows.filter((r) => rowMatchesGroup(r, filter));
  rows = sortRows(rows, sort);
  const page = paginate(rows, limit, offset, input.cursor, sort);

  return {
    ok: true as const,
    data: page.data,
    meta: {
      ...page.meta,
      sort,
      filter,
    },
  };
};

const getStoredRow = async (projectId: string, tableId: string, rowId: string) => {
  const slug = await liveSlugForProject(projectId);
  if (slug) {
    const schema = await asTableSchema(projectId, tableId);
    if (!schema) return null;
    const db = await getDb();
    const row = await getPhysicalRow(db, slug, schema, rowId);
    return row ? fromSqlRow(projectId, tableId, row) : null;
  }
  const db = await getDb();
  const row = await db.get<StoredRow>(
    "SELECT * FROM rows_meta WHERE id = ? AND project_id = ? AND table_id = ?",
    rowId,
    projectId,
    tableId,
  );
  return row ? mapRow(row) : null;
};

export const getRowById = async (projectId: string, tableId: string, rowId: string) => {
  const mapped = await getStoredRow(projectId, tableId, rowId);
  if (!mapped) return null;
  const hook = await executeHookPlugins(projectId, tableId, "afterRead", {
    data: mapped.data,
    rowId: mapped.id,
    tableId,
  });
  if (hook.ok && hook.data && typeof hook.data === "object") {
    return { ...mapped, data: hook.data as Record<string, unknown> };
  }
  return mapped;
};

export const createRow = async (
  projectId: string,
  tableId: string,
  data: Record<string, unknown>,
) => {
  const table = await getTableById(projectId, tableId);
  if (!table) return { ok: false as const, error: "Tablo bulunamadi.", notFound: true as const };

  const columns = await listColumns(projectId, tableId);
  const fkColumnIds = await fkColumnIdsForTable(projectId, tableId);
  let payload = applyGeneratedColumnDefaults({ ...data }, columns, fkColumnIds, "create");

  const before = await executeHookPlugins(projectId, tableId, "beforeInsert", {
    data: payload,
    tableId,
  });
  if (!before.ok) return { ok: false as const, error: before.error };
  if (before.data && typeof before.data === "object") {
    payload = before.data as Record<string, unknown>;
  }
  payload = applyGeneratedColumnDefaults(payload, columns, fkColumnIds, "create");

  const validated = await executeHookPlugins(projectId, tableId, "validate", {
    data: payload,
    tableId,
  });
  if (!validated.ok) return { ok: false as const, error: validated.error };

  const errors = await validateRowPayload(projectId, tableId, payload, columns);
  if (errors.length > 0) {
    return { ok: false as const, error: errors[0]!.message, errors };
  }

  const id =
    typeof payload.id === "string" && UUID_RE.test(payload.id) ? payload.id : randomUUID();
  const now = new Date().toISOString();
  await persistInsert(projectId, tableId, id, payload, now);

  const created = await getRowById(projectId, tableId, id);
  await executeHookPlugins(projectId, tableId, "afterInsert", {
    data: payload,
    rowId: id,
    tableId,
  });
  emitSideEffects(projectId, tableId, "create", id, payload);
  return { ok: true as const, data: created! };
};

export const updateRow = async (
  projectId: string,
  tableId: string,
  rowId: string,
  data: Record<string, unknown>,
) => {
  const existing = await getStoredRow(projectId, tableId, rowId);
  if (!existing) return { ok: false as const, error: "Satir bulunamadi.", notFound: true as const };

  const columns = await listColumns(projectId, tableId);
  const fkColumnIds = await fkColumnIdsForTable(projectId, tableId);
  let payload = applyGeneratedColumnDefaults(
    { ...existing.data, ...data },
    columns,
    fkColumnIds,
    "update",
  );

  const before = await executeHookPlugins(projectId, tableId, "beforeUpdate", {
    data: payload,
    previousData: existing.data,
    rowId,
    tableId,
  });
  if (!before.ok) return { ok: false as const, error: before.error };
  if (before.data && typeof before.data === "object") {
    payload = before.data as Record<string, unknown>;
  }
  payload = applyGeneratedColumnDefaults(payload, columns, fkColumnIds, "update");

  const validated = await executeHookPlugins(projectId, tableId, "validate", {
    data: payload,
    rowId,
    tableId,
  });
  if (!validated.ok) return { ok: false as const, error: validated.error };

  const errors = await validateRowPayload(projectId, tableId, payload, columns, { existingId: rowId });
  if (errors.length > 0) {
    return { ok: false as const, error: errors[0]!.message, errors };
  }

  const now = new Date().toISOString();
  await persistUpdate(projectId, tableId, rowId, payload, now);

  const updated = await getRowById(projectId, tableId, rowId);
  await executeHookPlugins(projectId, tableId, "afterUpdate", {
    data: payload,
    previousData: existing.data,
    rowId,
    tableId,
  });
  emitSideEffects(projectId, tableId, "update", rowId, payload, existing.data);
  return { ok: true as const, data: updated! };
};

const loadFkDeleteContext = async (projectId: string) => {
  const tables = await listTables(projectId);
  const relations = await listRelations(projectId);
  const columnsByTable = new Map<string, ColumnSchema[]>();
  const rowsByTable = new Map<string, Array<{ id: string; data: Record<string, unknown> }>>();
  for (const table of tables) {
    const cols = await listColumns(projectId, table.id);
    columnsByTable.set(table.id, cols);
    const rows = await loadAllRows(projectId, table.id);
    rowsByTable.set(
      table.id,
      rows.map((r) => ({ id: r.id, data: r.data })),
    );
  }
  return {
    relations: relationsToPlanInput(
      relations,
      tables.map((t) => ({
        id: t.id,
        name: t.name,
        columns: columnsByTable.get(t.id) ?? [],
      })),
    ),
    columnsByTable,
    rowsByTable,
  };
};

const applyFkDeletePlan = async (
  projectId: string,
  plan: Extract<DeletePlan, { ok: true }>,
  snapshot: Map<string, Record<string, unknown>>,
) => {
  const db = await getDb();
  await db.exec("BEGIN");
  try {
    const now = new Date().toISOString();
    for (const u of plan.updates) {
      const current = await getStoredRow(projectId, u.tableId, u.rowId);
      if (!current) continue;
      await persistUpdate(projectId, u.tableId, u.rowId, { ...current.data, ...u.patch }, now);
    }
    for (const d of plan.deletes) {
      await persistDelete(projectId, d.tableId, d.rowId);
    }
    await db.exec("COMMIT");
  } catch (error) {
    await db.exec("ROLLBACK");
    throw error;
  }

  for (const u of plan.updates) {
    const previous = snapshot.get(`${u.tableId}:${u.rowId}`);
    const next = { ...(previous ?? {}), ...u.patch };
    emitSideEffects(projectId, u.tableId, "update", u.rowId, next, previous);
  }
  for (const d of plan.deletes) {
    const data = snapshot.get(`${d.tableId}:${d.rowId}`) ?? null;
    emitSideEffects(projectId, d.tableId, "delete", d.rowId, data);
  }

  const mediaIds = new Set<string>();
  for (const d of plan.deletes) {
    const data = snapshot.get(`${d.tableId}:${d.rowId}`);
    if (!data) continue;
    for (const id of collectMediaFileIdsFromValue(data)) mediaIds.add(id);
  }
  await purgeUnreferencedMediaFiles(projectId, [...mediaIds]);
};

export const deleteRow = async (projectId: string, tableId: string, rowId: string) => {
  const existing = await getStoredRow(projectId, tableId, rowId);
  if (!existing) return { ok: false as const, error: "Satir bulunamadi.", notFound: true as const };

  const before = await executeHookPlugins(projectId, tableId, "beforeDelete", {
    data: existing.data,
    rowId,
    tableId,
  });
  if (!before.ok) return { ok: false as const, error: before.error };

  const relations = await listRelations(projectId);
  if (relations.length === 0) {
    const deleted = await persistDelete(projectId, tableId, rowId);
    if (deleted) {
      await executeHookPlugins(projectId, tableId, "afterDelete", {
        data: existing.data,
        rowId,
        tableId,
      });
      emitSideEffects(projectId, tableId, "delete", rowId, existing.data);
      await purgeUnreferencedMediaFiles(projectId, collectMediaFileIdsFromValue(existing.data));
    }
    return { ok: true as const, deleted };
  }

  const ctx = await loadFkDeleteContext(projectId);
  const plan = planOnDelete({
    tableId,
    row: { id: existing.id, data: existing.data },
    relations: ctx.relations,
    rowsByTable: ctx.rowsByTable,
    columnsByTable: ctx.columnsByTable,
  });
  if (!plan.ok) return { ok: false as const, error: plan.error, conflict: true as const };

  const snapshot = new Map<string, Record<string, unknown>>();
  for (const [tid, rows] of ctx.rowsByTable) {
    for (const r of rows) snapshot.set(`${tid}:${r.id}`, r.data);
  }

  await applyFkDeletePlan(projectId, plan, snapshot);
  await executeHookPlugins(projectId, tableId, "afterDelete", {
    data: existing.data,
    rowId,
    tableId,
  });
  return { ok: true as const, deleted: true as const };
};

export const bulkInsertRows = async (
  projectId: string,
  tableId: string,
  rows: Array<Record<string, unknown>>,
  continueOnError = false,
) => {
  const table = await getTableById(projectId, tableId);
  if (!table) return { ok: false as const, error: "Tablo bulunamadi." };
  if (rows.length === 0) {
    return { ok: false as const, error: "Import icin en az 1 satir gerekli." };
  }
  if (rows.length > MAX_IMPORT) {
    return { ok: false as const, error: `En fazla ${MAX_IMPORT} satir import edilebilir.` };
  }

  const columns = await listColumns(projectId, tableId);
  const fkColumnIds = await fkColumnIdsForTable(projectId, tableId);
  const existingRows = await loadAllRows(projectId, tableId);
  const inserted: Array<{ index: number; id: string }> = [];
  const failed: Array<{ index: number; error: string; errors: ValidationError[] }> = [];
  const seenUnique = new Map<string, Set<string>>();

  for (let i = 0; i < rows.length; i++) {
    const raw = { ...(rows[i] ?? {}) };
    const before = await executeHookPlugins(projectId, tableId, "beforeInsert", {
      data: raw,
      tableId,
    });
    if (!before.ok) {
      failed.push({
        index: i,
        error: before.error,
        errors: [{ field: "", code: "PLUGIN", message: before.error }],
      });
      if (!continueOnError) break;
      continue;
    }
    let payload = (before.data && typeof before.data === "object"
      ? (before.data as Record<string, unknown>)
      : raw);
    payload = applyGeneratedColumnDefaults(payload, columns, fkColumnIds, "create");

    const validated = await executeHookPlugins(projectId, tableId, "validate", {
      data: payload,
      tableId,
    });
    if (!validated.ok) {
      failed.push({
        index: i,
        error: validated.error,
        errors: [{ field: "", code: "PLUGIN", message: validated.error }],
      });
      if (!continueOnError) break;
      continue;
    }

    const errors = await validateRowPayload(projectId, tableId, payload, columns, {
      existingRows,
    });

    for (const col of columns) {
      if (!(col.isUnique || col.isPrimary)) continue;
      const value = payload[col.name];
      if (value === undefined || value === null) continue;
      const key = `${col.name}:${uniqueKey(value)}`;
      const bucket = seenUnique.get(col.name) ?? new Set<string>();
      if (bucket.has(key)) {
        errors.push({
          field: col.name,
          code: "DUPLICATE_KEY",
          message: `${col.name} benzersiz olmali`,
        });
      }
      bucket.add(key);
      seenUnique.set(col.name, bucket);
    }

    if (errors.length > 0) {
      failed.push({ index: i, error: errors[0]!.message, errors });
      if (!continueOnError) break;
      continue;
    }

    const id =
      typeof payload.id === "string" && UUID_RE.test(payload.id) ? payload.id : randomUUID();
    const now = new Date().toISOString();
    await persistInsert(projectId, tableId, id, payload, now);
    existingRows.push({
      id,
      projectId,
      tableId,
      data: payload,
      createdAt: now,
      updatedAt: now,
    });
    inserted.push({ index: i, id });
    await executeHookPlugins(projectId, tableId, "afterInsert", {
      data: payload,
      rowId: id,
      tableId,
    });
    emitSideEffects(projectId, tableId, "create", id, payload);
  }

  return { ok: true as const, inserted, failed };
};

export const bulkDeleteRows = async (projectId: string, tableId: string, ids: string[]) => {
  let deleted = 0;
  for (const id of ids) {
    const result = await deleteRow(projectId, tableId, id);
    if (result.ok && result.deleted) deleted += 1;
  }
  return { deleted };
};

export const parseCsvRows = (text: string): Array<Record<string, unknown>> => {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.length > 0);
  if (lines.length < 2) return [];
  const headers = (lines[0] ?? "").split(",").map((h) => h.trim());
  const rows: Array<Record<string, unknown>> = [];
  for (let i = 1; i < lines.length; i++) {
    const cells = (lines[i] ?? "").split(",");
    const row: Record<string, unknown> = {};
    for (let c = 0; c < headers.length; c++) {
      const name = headers[c];
      if (!name) continue;
      const raw = (cells[c] ?? "").trim();
      row[name] = raw === "" ? null : raw;
    }
    rows.push(row);
  }
  return rows;
};

export const formatImportCsv = (
  inserted: Array<{ index: number; id: string }>,
  failed: Array<{ index: number; errors: ValidationError[] }>,
): string => {
  const lines = ["index,status,id,field,code,message"];
  const okByIndex = new Map(inserted.map((r) => [r.index, r.id]));
  const failByIndex = new Map(failed.map((r) => [r.index, r.errors]));
  const indexes = [...new Set([...okByIndex.keys(), ...failByIndex.keys()])].sort((a, b) => a - b);
  for (const index of indexes) {
    const id = okByIndex.get(index);
    const errs = failByIndex.get(index);
    if (id) {
      lines.push(`${index},ok,${id},,,`);
    }
    if (errs) {
      for (const err of errs) {
        const msg = err.message.replace(/"/g, '""');
        lines.push(`${index},error,,${err.field},${err.code},"${msg}"`);
      }
    }
  }
  return lines.join("\n");
};
