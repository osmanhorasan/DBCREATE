import type { ColumnSchema, TableSchema } from "./types";
import { isValidMediaValue } from "./media";

export type ValidationResult =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; error: string };

const typeMatches = (type: string, value: unknown): boolean => {
  if (value === null) return true;
  switch (type) {
    case "string":
    case "text":
    case "uuid":
    case "date":
    case "datetime":
    case "media":
      return typeof value === "string";
    case "int":
    case "bigint":
    case "decimal":
      return typeof value === "number";
    case "bool":
      return typeof value === "boolean";
    case "json":
      return typeof value === "object";
    default:
      return true;
  }
};

const coerceValue = (column: ColumnSchema, value: unknown): unknown => {
  if (value === null || value === undefined) return value;
  switch (column.type) {
    case "int":
    case "bigint": {
      if (typeof value === "number" && Number.isFinite(value)) return value;
      if (typeof value === "string" && value.trim() !== "") {
        const n = Number(value);
        if (Number.isFinite(n)) return n;
      }
      return value;
    }
    case "decimal": {
      if (typeof value === "number" && Number.isFinite(value)) return value;
      if (typeof value === "string" && value.trim() !== "") {
        const n = Number(value);
        if (Number.isFinite(n)) return n;
      }
      return value;
    }
    case "bool": {
      if (typeof value === "boolean") return value;
      if (typeof value === "string") {
        if (value === "true" || value === "1") return true;
        if (value === "false" || value === "0") return false;
      }
      if (typeof value === "number") return value !== 0;
      return value;
    }
    default:
      return value;
  }
};

export const coerceRowAgainstSchema = (
  table: TableSchema,
  raw: Record<string, unknown>,
): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  for (const column of table.columns) {
    if (!Object.prototype.hasOwnProperty.call(raw, column.name)) continue;
    out[column.name] = coerceValue(column, raw[column.name]);
  }
  for (const key of Object.keys(raw)) {
    if (out[key] === undefined && !table.columns.some((c) => c.name === key)) {
      out[key] = raw[key];
    }
  }
  return out;
};

export const validateRowForCreate = (
  table: TableSchema,
  raw: Record<string, unknown>,
): ValidationResult => {
  const coerced = coerceRowAgainstSchema(table, raw);
  const columnMap = new Map(table.columns.map((c) => [c.name, c]));

  for (const key of Object.keys(coerced)) {
    if (!columnMap.has(key)) {
      return { ok: false, error: `Tanimsiz alan: ${key}` };
    }
  }

  for (const column of table.columns) {
    const hasValue = Object.prototype.hasOwnProperty.call(coerced, column.name);
    if (!hasValue) {
      if (!column.nullable && column.defaultValue === null) {
        return { ok: false, error: `Zorunlu alan eksik: ${column.name}` };
      }
      continue;
    }
    const value = coerced[column.name];
    if (value === null && !column.nullable) {
      return { ok: false, error: `Alan null olamaz: ${column.name}` };
    }
    if (!typeMatches(column.type, value)) {
      return { ok: false, error: `Tip uyumsuz: ${column.name} (${column.type})` };
    }
    if (column.type === "media" && typeof value === "string") {
      if (value.trim() === "") {
        if (!column.nullable) {
          return { ok: false, error: `Zorunlu alan eksik: ${column.name}` };
        }
        coerced[column.name] = null;
        continue;
      }
      if (!isValidMediaValue(value)) {
        return { ok: false, error: `Medya degeri gecersiz: ${column.name}` };
      }
    }
  }
  return { ok: true, data: coerced };
};

export const validateRowForUpdate = (
  table: TableSchema,
  raw: Record<string, unknown>,
): ValidationResult => {
  const coerced = coerceRowAgainstSchema(table, raw);
  const columnMap = new Map(table.columns.map((c) => [c.name, c]));

  for (const key of Object.keys(coerced)) {
    if (!columnMap.has(key)) {
      return { ok: false, error: `Tanimsiz alan: ${key}` };
    }
    const column = columnMap.get(key)!;
    const value = coerced[key];
    if (value === null && !column.nullable) {
      return { ok: false, error: `Alan null olamaz: ${column.name}` };
    }
    if (!typeMatches(column.type, value)) {
      return { ok: false, error: `Tip uyumsuz: ${column.name} (${column.type})` };
    }
    if (column.type === "media" && typeof value === "string") {
      if (value.trim() === "") {
        if (!column.nullable) {
          return { ok: false, error: `Alan null olamaz: ${column.name}` };
        }
        coerced[key] = null;
        continue;
      }
      if (!isValidMediaValue(value)) {
        return { ok: false, error: `Medya degeri gecersiz: ${column.name}` };
      }
    }
  }
  return { ok: true, data: coerced };
};

export const applyFieldMask = (
  row: Record<string, unknown>,
  fieldMask: string[] | null,
): Record<string, unknown> => {
  if (!fieldMask || fieldMask.length === 0) return row;
  const out: Record<string, unknown> = {};
  for (const key of fieldMask) {
    if (Object.prototype.hasOwnProperty.call(row, key)) {
      out[key] = row[key];
    }
  }
  return out;
};
