import type { Column } from "@dbcreate/client";

export type FilterOp =
  | "eq"
  | "ne"
  | "contains"
  | "startsWith"
  | "endsWith"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "isNull"
  | "isNotNull";

export type InputKind = "text" | "number" | "boolean" | "date" | "datetime" | "none";

const TEXT_OPS: FilterOp[] = [
  "eq",
  "ne",
  "contains",
  "startsWith",
  "endsWith",
  "isNull",
  "isNotNull",
];

const NUMBER_OPS: FilterOp[] = ["eq", "ne", "gt", "gte", "lt", "lte", "isNull", "isNotNull"];

const BOOL_OPS: FilterOp[] = ["eq", "ne", "isNull", "isNotNull"];

const DATE_OPS: FilterOp[] = ["eq", "ne", "gt", "gte", "lt", "lte", "isNull", "isNotNull"];

const JSON_OPS: FilterOp[] = ["eq", "ne", "contains", "isNull", "isNotNull"];

const ALL_OPS: FilterOp[] = [
  "eq",
  "ne",
  "contains",
  "startsWith",
  "endsWith",
  "gt",
  "gte",
  "lt",
  "lte",
  "isNull",
  "isNotNull",
];

export function opsForType(type: string | undefined | null): FilterOp[] {
  switch (type) {
    case "string":
    case "text":
    case "uuid":
    case "media":
      return TEXT_OPS;
    case "int":
    case "bigint":
    case "decimal":
      return NUMBER_OPS;
    case "bool":
      return BOOL_OPS;
    case "date":
    case "datetime":
      return DATE_OPS;
    case "json":
      return JSON_OPS;
    default:
      return ALL_OPS;
  }
}

export function inputKindFor(
  type: string | undefined | null,
  op: FilterOp,
): InputKind {
  if (op === "isNull" || op === "isNotNull") return "none";
  switch (type) {
    case "int":
    case "bigint":
    case "decimal":
      return "number";
    case "bool":
      return "boolean";
    case "date":
      return "date";
    case "datetime":
      return "datetime";
    default:
      return "text";
  }
}

export function defaultOpFor(type: string | undefined | null): FilterOp {
  const ops = opsForType(type);
  return ops[0] ?? "eq";
}

export function findColumnType(
  columns: Column[],
  fieldName: string,
): string | undefined {
  return columns.find((c) => c.name === fieldName)?.type;
}

export const OP_LABEL: Record<FilterOp, string> = {
  eq: "=",
  ne: "≠",
  contains: "contains",
  startsWith: "startsWith",
  endsWith: "endsWith",
  gt: ">",
  gte: "≥",
  lt: "<",
  lte: "≤",
  isNull: "isNull",
  isNotNull: "isNotNull",
};
