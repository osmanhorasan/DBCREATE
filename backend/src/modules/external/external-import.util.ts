import type { IntrospectedColumn } from "./external.schema";

const isInvalidMysqlDateString = (value: string): boolean => {
  const trimmed = value.trim();
  return trimmed === "" || trimmed.startsWith("0000-00-00");
};

const safeDateToIso = (value: Date): string | null => {
  if (Number.isNaN(value.getTime())) return null;
  return value.toISOString();
};

const coerceDateTime = (value: unknown): unknown => {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return safeDateToIso(value);
  if (typeof value === "string") {
    if (isInvalidMysqlDateString(value)) return null;
    return value;
  }
  return value;
};

const coerceDateOnly = (value: unknown): unknown => {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) {
    const iso = safeDateToIso(value);
    return iso ? iso.slice(0, 10) : null;
  }
  if (typeof value === "string") {
    if (isInvalidMysqlDateString(value)) return null;
    return value.length >= 10 ? value.slice(0, 10) : value;
  }
  return value;
};

/** Harici DB satır değerlerini DBCreate şema doğrulamasına uygun tipe çevirir. */
export const coerceImportValue = (value: unknown, columnType: string): unknown => {
  if (value === null || value === undefined) return null;

  switch (columnType) {
    case "bool":
      if (typeof value === "boolean") return value;
      if (typeof value === "number") return value !== 0;
      if (typeof value === "bigint") return value !== 0n;
      if (typeof value === "string") {
        const n = value.trim().toLowerCase();
        if (["1", "true", "yes", "evet"].includes(n)) return true;
        if (["0", "false", "no", "hayir", "hayır"].includes(n)) return false;
      }
      return Boolean(value);
    case "int":
    case "bigint":
      if (typeof value === "bigint") return Number(value);
      if (typeof value === "number") return Number.isFinite(value) ? Math.trunc(value) : value;
      if (typeof value === "string" && value.trim() !== "") {
        const n = Number(value);
        return Number.isNaN(n) ? value : Math.trunc(n);
      }
      return value;
    case "decimal":
      if (typeof value === "number") return value;
      if (typeof value === "bigint") return Number(value);
      if (typeof value === "string" && value.trim() !== "") {
        const n = Number(value);
        return Number.isNaN(n) ? value : n;
      }
      return value;
    case "datetime":
      return coerceDateTime(value);
    case "date":
      return coerceDateOnly(value);
    case "json":
      if (typeof value === "string") {
        try {
          return JSON.parse(value);
        } catch {
          return value;
        }
      }
      return value;
    case "text":
    case "string":
    case "uuid":
      if (Buffer.isBuffer(value)) return value.toString("utf8");
      if (value instanceof Date) return safeDateToIso(value) ?? null;
      if (typeof value === "object") return JSON.stringify(value);
      return String(value);
    default:
      if (Buffer.isBuffer(value)) return value.toString("utf8");
      if (value instanceof Date) return safeDateToIso(value) ?? null;
      return value;
  }
};

const findRawValue = (
  raw: Record<string, unknown>,
  columnName: string,
): unknown => {
  if (Object.prototype.hasOwnProperty.call(raw, columnName)) {
    return raw[columnName];
  }
  const lower = columnName.toLowerCase();
  const key = Object.keys(raw).find((k) => k.toLowerCase() === lower);
  return key !== undefined ? raw[key] : undefined;
};

/** Zorunlu kolon için kaynakta değer yoksa veya geçersiz tarih null olduysa güvenli varsayılan. */
const fillRequiredImportValue = (col: IntrospectedColumn): unknown => {
  const nowIso = new Date().toISOString();
  switch (col.type) {
    case "datetime":
      return nowIso;
    case "date":
      return nowIso.slice(0, 10);
    case "bool":
      return false;
    case "int":
    case "bigint":
      return 0;
    case "decimal":
      return 0;
    case "json":
      return {};
    case "string":
    case "text":
    case "uuid":
      return "";
    default:
      return "";
  }
};

export const normalizeRowsForImport = (
  rows: Array<Record<string, unknown>>,
  columns: IntrospectedColumn[],
): Array<Record<string, unknown>> =>
  rows.map((raw) => {
    const out: Record<string, unknown> = {};
    for (const col of columns) {
      const rawValue = findRawValue(raw, col.name);
      let value: unknown;

      if (rawValue === undefined) {
        if (col.nullable) continue;
        value = fillRequiredImportValue(col);
      } else {
        value = coerceImportValue(rawValue, col.type);
        if (value === null && !col.nullable) {
          value = fillRequiredImportValue(col);
        }
      }

      out[col.name] = value;
    }
    return out;
  });
