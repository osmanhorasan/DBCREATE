import type { ColumnSchema } from "./types";

const STAMP_NAMES = new Set(["created_at", "updated_at", "createdAt", "updatedAt"]);

const isBlank = (value: unknown): boolean =>
  value === undefined || value === null || value === "";

export const isStampColumn = (column: Pick<ColumnSchema, "name" | "type">): boolean => {
  const type = column.type.toLowerCase();
  return (
    STAMP_NAMES.has(column.name) &&
    (type === "datetime" || type === "date" || type === "timestamp")
  );
};

/** PK / id and created_at / updated_at — filled by the runtime, not typed by the user. */
export const isAutoFilledOnCreate = (column: Pick<ColumnSchema, "name" | "type" | "isPrimary">): boolean =>
  column.isPrimary || column.name === "id" || isStampColumn(column);

export const applyGeneratedColumnDefaults = (
  data: Record<string, unknown>,
  columns: ColumnSchema[],
  mode: "create" | "update",
  generateId: () => string,
  now: () => string = () => new Date().toISOString(),
): Record<string, unknown> => {
  const stamp = now();
  const out = { ...data };
  for (const col of columns) {
    const blank = isBlank(out[col.name]);
    if (mode === "create" && blank && (col.isPrimary || col.name === "id")) {
      if (col.type !== "int" && col.type !== "bigint" && col.type !== "decimal") {
        out[col.name] = generateId();
      }
      continue;
    }
    if (!isStampColumn(col)) continue;
    const value = col.type.toLowerCase() === "date" ? stamp.slice(0, 10) : stamp;
    if (mode === "create" && blank) {
      out[col.name] = value;
    }
    if (mode === "update" && (col.name === "updated_at" || col.name === "updatedAt")) {
      out[col.name] = value;
    }
  }
  return out;
};
