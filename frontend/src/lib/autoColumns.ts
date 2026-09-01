import type { Column } from "@dbcreate/client";

const STAMP_NAMES = new Set(["created_at", "updated_at", "createdAt", "updatedAt"]);

export type ColumnLike = Pick<Column, "name" | "type" | "nullable" | "isPrimary">;

const isStampColumn = (column: ColumnLike): boolean =>
  STAMP_NAMES.has(column.name) &&
  (column.type === "datetime" || column.type === "date");

/** UUID PK / id and created_at / updated_at — filled by the server, not typed. */
export const isAutoFilledOnCreate = (
  column: ColumnLike,
  isRelation: boolean,
): boolean => {
  if (isRelation) return false;
  if (column.type === "uuid" && (column.isPrimary || column.name === "id" || !column.nullable)) {
    return true;
  }
  return isStampColumn(column);
};

export const isReadOnlyOnEdit = (
  column: ColumnLike,
  isRelation: boolean,
): boolean => {
  if (isRelation) return false;
  if (column.type === "uuid" && (column.isPrimary || column.name === "id")) return true;
  if (column.name === "created_at" || column.name === "createdAt") return true;
  if (column.name === "updated_at" || column.name === "updatedAt") return true;
  return false;
};

export const visibleFormColumns = (
  columns: Column[],
  mode: "create" | "edit",
  isRelation: (column: Column) => boolean,
): Column[] => {
  if (mode === "create") {
    return columns.filter((c) => !isAutoFilledOnCreate(c, isRelation(c)));
  }
  return columns.filter((c) => {
    const name = c.name;
    if (name === "updated_at" || name === "updatedAt") return false;
    return true;
  });
};
