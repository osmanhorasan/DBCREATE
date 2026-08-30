import { z } from "zod";

export const paramsTableRowsSchema = z.object({
  projectId: z.string().uuid(),
  tableId: z.string().uuid(),
});

/** SQLite row ids may be RFC-4122-shaped without a version nibble (Zod .uuid() rejects those). */
export const rowIdSchema = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, "Gecersiz id");

export const paramsRowSchema = z.object({
  projectId: z.string().uuid(),
  tableId: z.string().uuid(),
  rowId: rowIdSchema,
});

const filterOpEnum = z.enum([
  "eq",
  "ne",
  "contains",
  "startsWith",
  "endsWith",
  "gt",
  "gte",
  "lt",
  "lte",
  "in",
  "isNull",
  "isNotNull",
]);

export type FilterOp = z.infer<typeof filterOpEnum>;

export type FilterCondition = {
  field: string;
  op: FilterOp;
  value?: unknown;
};

export type FilterGroup = {
  logic: "and" | "or";
  conditions: Array<FilterCondition | FilterGroup>;
};

const filterGroupSchema: z.ZodType<FilterGroup> = z.lazy(() =>
  z.object({
    logic: z.enum(["and", "or"]),
    conditions: z.array(z.union([filterConditionSchema, filterGroupSchema])),
  }),
);

const filterConditionSchema = z.object({
  field: z.string().min(1),
  op: filterOpEnum,
  value: z.unknown().optional(),
});

export const sortSpecSchema = z.array(
  z.object({
    field: z.string().min(1),
    dir: z.enum(["asc", "desc"]),
  }),
);

export type SortSpec = z.infer<typeof sortSpecSchema>;

export const listRowsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(1000).optional(),
  offset: z.coerce.number().int().min(0).optional(),
  cursor: z.string().min(1).optional(),
  sortBy: z.string().min(1).optional(),
  sortDir: z.enum(["asc", "desc"]).optional(),
  filterField: z.string().min(1).optional(),
  filterOp: filterOpEnum.optional(),
  filterValue: z.string().optional(),
});

export const searchRowsSchema = z.object({
  limit: z.number().int().min(1).max(1000).optional(),
  offset: z.number().int().min(0).optional(),
  cursor: z.string().min(1).optional(),
  sort: sortSpecSchema.optional(),
  filter: filterGroupSchema.optional(),
});

export const createRowSchema = z.object({
  data: z.record(z.string(), z.unknown()),
});

export const updateRowSchema = z.object({
  data: z.record(z.string(), z.unknown()),
});

export const bulkRowsSchema = z.object({
  rows: z.array(z.record(z.string(), z.unknown())).min(1).max(5000),
  continueOnError: z.boolean().optional(),
});

export const bulkDeleteSchema = z.object({
  ids: z.array(rowIdSchema).min(1, "ids bos olamaz"),
});

export const importJsonSchema = z.object({
  rows: z.array(z.record(z.string(), z.unknown())),
});

export type ValidationError = {
  field: string;
  code: string;
  message: string;
};

export type RowRecord = {
  id: string;
  projectId: string;
  tableId: string;
  data: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};

export type ListMeta = {
  total: number | null;
  limit: number;
  offset: number;
  hasNext: boolean;
  nextCursor: string | null;
};
