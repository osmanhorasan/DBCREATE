export type ParsedSort = { field: string; dir: "asc" | "desc" };

export type ParsedFilterOp =
  | "eq"
  | "ne"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "contains"
  | "startsWith"
  | "endsWith"
  | "isNull"
  | "isNotNull"
  | "in";

export type ParsedFilter = {
  field: string;
  op: ParsedFilterOp;
  value?: unknown;
};

export type ParsedQuery = {
  limit: number;
  offset: number;
  sort: ParsedSort[];
  filters: ParsedFilter[];
  fields: string[] | null;
};

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

const parseLimit = (input: unknown): number => {
  if (input === undefined || input === null) return DEFAULT_LIMIT;
  const n = Number(input);
  if (!Number.isFinite(n)) return DEFAULT_LIMIT;
  return Math.min(MAX_LIMIT, Math.max(1, Math.floor(n)));
};

const parseOffset = (input: unknown): number => {
  if (input === undefined || input === null) return 0;
  const n = Number(input);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.floor(n));
};

const parseSort = (input: unknown): ParsedSort[] => {
  if (typeof input !== "string" || input.trim() === "") return [];
  return input
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((token) => {
      if (token.startsWith("-")) return { field: token.slice(1), dir: "desc" as const };
      if (token.startsWith("+")) return { field: token.slice(1), dir: "asc" as const };
      return { field: token, dir: "asc" as const };
    });
};

const parseFields = (input: unknown): string[] | null => {
  if (typeof input !== "string" || input.trim() === "") return null;
  const parts = input
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length === 0 ? null : parts;
};

const FILTER_REGEX = /^(?<field>[a-zA-Z0-9_]+)(?:\[(?<op>[a-zA-Z]+)\])?$/;

export const parseQuery = (query: Record<string, unknown>): ParsedQuery => {
  const limit = parseLimit(query.limit);
  const offset = parseOffset(query.offset);
  const sort = parseSort(query.sort);
  const fields = parseFields(query.fields);
  const filters: ParsedFilter[] = [];

  const reserved = new Set(["limit", "offset", "sort", "fields"]);

  for (const [rawKey, rawValue] of Object.entries(query)) {
    if (reserved.has(rawKey)) continue;
    const match = FILTER_REGEX.exec(rawKey);
    if (!match || !match.groups) continue;
    const field = match.groups.field!;
    const op = (match.groups.op ?? "eq").toLowerCase() as ParsedFilterOp;

    if (op === "isNull" || op === "isNotNull") {
      filters.push({ field, op });
      continue;
    }
    if (op === "in") {
      const arr = Array.isArray(rawValue)
        ? rawValue
        : typeof rawValue === "string"
          ? rawValue.split(",").map((s) => s.trim()).filter(Boolean)
          : [];
      filters.push({ field, op, value: arr });
      continue;
    }
    filters.push({ field, op, value: rawValue });
  }

  return { limit, offset, sort, filters, fields };
};

const parseComparable = (value: unknown): string | number => {
  if (typeof value === "number") return value;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "string") {
    const n = Number(value);
    if (!Number.isNaN(n) && value.trim() !== "") return n;
    return value.toLowerCase();
  }
  if (value === null || value === undefined) return "";
  return String(value).toLowerCase();
};

export const rowMatchesFilters = (
  row: Record<string, unknown>,
  filters: ParsedFilter[],
): boolean => {
  for (const f of filters) {
    const value = row[f.field];
    if (f.op === "isNull") {
      if (value !== null && value !== undefined) return false;
      continue;
    }
    if (f.op === "isNotNull") {
      if (value === null || value === undefined) return false;
      continue;
    }
    if (value === undefined || value === null) return false;

    if (f.op === "in") {
      const arr = Array.isArray(f.value) ? f.value : [];
      const target = parseComparable(value);
      if (!arr.some((item) => parseComparable(item) === target)) return false;
      continue;
    }

    if (f.op === "contains" || f.op === "startsWith" || f.op === "endsWith") {
      const src = String(value).toLowerCase();
      const text = String(f.value ?? "").toLowerCase();
      if (f.op === "contains" && !src.includes(text)) return false;
      if (f.op === "startsWith" && !src.startsWith(text)) return false;
      if (f.op === "endsWith" && !src.endsWith(text)) return false;
      continue;
    }

    const left = parseComparable(value);
    const right = parseComparable(f.value);
    if (f.op === "eq" && left !== right) return false;
    if (f.op === "ne" && left === right) return false;
    if (f.op === "gt" && !(left > right)) return false;
    if (f.op === "gte" && !(left >= right)) return false;
    if (f.op === "lt" && !(left < right)) return false;
    if (f.op === "lte" && !(left <= right)) return false;
  }
  return true;
};

export const sortRows = <
  T extends { data: Record<string, unknown>; updatedAt: string },
>(
  rows: T[],
  sort: ParsedSort[],
): T[] => {
  if (sort.length === 0) {
    return [...rows].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  }
  return [...rows].sort((a, b) => {
    for (const s of sort) {
      const direction = s.dir === "desc" ? -1 : 1;
      const av = a.data[s.field];
      const bv = b.data[s.field];
      if (av === undefined && bv === undefined) continue;
      if (av === undefined) return 1;
      if (bv === undefined) return -1;
      const ac = parseComparable(av);
      const bc = parseComparable(bv);
      if (ac > bc) return direction;
      if (ac < bc) return -direction;
    }
    return 0;
  });
};
