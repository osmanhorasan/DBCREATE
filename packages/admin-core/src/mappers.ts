import {
  AdminFieldOverride,
  AdminFieldOverrideInputType,
  AdminResource,
  ColumnDescriptor,
  RelationDescriptor,
  ResourceField,
  ResourceView,
} from "./types";

/**
 * Bir DBCreate kolon tipini varsayilan admin form input tipine cevirir.
 * Override varsa onu uygula; yoksa makul bir default sec.
 */
export const inferInputType = (
  column: ColumnDescriptor,
  hasRelation: boolean,
): AdminFieldOverrideInputType => {
  if (hasRelation) return "relation";
  const t = column.type.toLowerCase();
  if (t === "boolean" || t === "bool") return "boolean";
  if (t === "int" || t === "integer" || t === "number" || t === "float" || t === "double" || t === "decimal" || t === "numeric")
    return "number";
  if (t === "date") return "date";
  if (t === "datetime" || t === "timestamp") return "datetime";
  if (t === "json") return "json";
  if (t === "media") return "media";
  if (t === "text") return "textarea";
  const name = column.name.toLowerCase();
  if (name === "email" || name.endsWith("_email")) return "email";
  if (name === "password" || name.endsWith("_password")) return "password";
  if (name === "url" || name.endsWith("_url")) return "url";
  if (name === "description" || name.endsWith("_description") || name === "body" || name === "content")
    return "textarea";
  return "text";
};

const STAMP_NAMES = new Set(["created_at", "updated_at", "createdAt", "updatedAt"]);

const isStampColumn = (column: ColumnDescriptor): boolean => {
  const type = column.type.toLowerCase();
  return (
    STAMP_NAMES.has(column.name) &&
    (type === "datetime" || type === "date" || type === "timestamp")
  );
};

/** PK / id and timestamps — server fills these; hide on create. */
export const isAutoFilledOnCreate = (
  column: ColumnDescriptor,
  hasRelation: boolean,
): boolean => {
  if (hasRelation) return false;
  if (column.isPrimary || column.name === "id") return true;
  return isStampColumn(column);
};

const isUpdatedStamp = (column: ColumnDescriptor): boolean =>
  column.name === "updated_at" || column.name === "updatedAt";

/**
 * Bir kolon listesi + override listesi + relation listesinden bir admin
 * kaynaginin form/list konfigurasyonunu uretir. Override null/undefined ise
 * default davranis uygulanir.
 */
export const buildResourceFields = (
  resource: AdminResource,
  columns: ColumnDescriptor[],
  overrides: AdminFieldOverride[],
  relations: RelationDescriptor[],
): ResourceField[] => {
  const overrideByColumn = new Map(
    overrides.map((o) => [o.columnId, o] as const),
  );
  const relationByFromColumn = new Map(
    relations.map((r) => [r.fromColumnId, r] as const),
  );

  return [...columns]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((column) => {
      const o = overrideByColumn.get(column.id);
      const rel = relationByFromColumn.get(column.id) ?? null;
      const hasRelation = Boolean(rel);
      const inferred = inferInputType(column, hasRelation);
      const inputType: AdminFieldOverrideInputType =
        o?.inputType ?? inferred;

      const autoFilledOnCreate = isAutoFilledOnCreate(column, hasRelation);
      const visibleInList = o?.visibleInList ?? !["password", "textarea", "json"].includes(inputType);
      const visibleInForm =
        o?.visibleInForm ?? (!column.isPrimary && !isUpdatedStamp(column));
      const readonly =
        o?.readonly ??
        (column.isPrimary ||
          column.name === "id" ||
          column.name === "created_at" ||
          column.name === "createdAt");
      const required =
        o?.required ??
        (!column.nullable &&
          !autoFilledOnCreate &&
          column.defaultValue === null);

      const field: ResourceField = {
        columnId: column.id,
        columnName: column.name,
        label: o?.label ?? humanize(column.name),
        helpText: o?.helpText ?? null,
        inputType,
        visibleInList,
        visibleInForm,
        readonly,
        required,
        autoFilledOnCreate,
        optionsJson: o?.optionsJson ?? null,
        sortOrder: o?.sortOrder ?? column.sortOrder,
        isPrimary: column.isPrimary,
        defaultValue: column.defaultValue,
        relation: rel
          ? { toTableId: rel.toTableId, toColumnId: rel.toColumnId }
          : null,
      };
      return field;
    })
    .sort((a, b) => a.sortOrder - b.sortOrder);
};

export const buildResourceView = (
  resource: AdminResource,
  columns: ColumnDescriptor[],
  overrides: AdminFieldOverride[],
  relations: RelationDescriptor[],
): ResourceView => ({
  resource,
  fields: buildResourceFields(resource, columns, overrides, relations),
});

export const humanize = (snakeOrKebab: string): string => {
  const cleaned = snakeOrKebab.replace(/[_-]+/g, " ").trim();
  if (!cleaned) return snakeOrKebab;
  return cleaned
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
};

/**
 * permission map: kullanici/rol -> table -> action -> izin
 * admin-runtime icin: belirli bir kaynak uzerinde belirli bir actionun
 * yapilip yapilamayacagini sorgulamak icin kullanilir.
 */
export type AdminAction = "list" | "read" | "create" | "update" | "delete";

export const ADMIN_ACTIONS: AdminAction[] = [
  "list",
  "read",
  "create",
  "update",
  "delete",
];

export type PermissionRule = {
  tableId: string | null;
  action: AdminAction;
};

export const canPerform = (
  rules: PermissionRule[],
  tableId: string,
  action: AdminAction,
): boolean => {
  for (const rule of rules) {
    if (rule.action !== action) continue;
    if (rule.tableId === null || rule.tableId === tableId) return true;
  }
  return false;
};
