export type ApiOk<T> = { ok: true; data: T; meta?: Record<string, unknown> };
export type ApiFail = { ok: false; error: string; details?: unknown };
export type ApiResponse<T> = ApiOk<T> | ApiFail;

export type Project = {
  id: string;
  name: string;
  user_id: string | null;
  created_at: string;
  updated_at: string;
};

export type Table = {
  id: string;
  projectId: string;
  name: string;
  createdAt: string;
  updatedAt: string;
};

export type Column = {
  id: string;
  projectId: string;
  tableId: string;
  name: string;
  type: string;
  nullable: boolean;
  isPrimary: boolean;
  isUnique: boolean;
  defaultValue: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type Index = {
  id: string;
  projectId: string;
  tableId: string;
  name: string;
  columnIds: string[];
  isUnique: boolean;
  createdAt: string;
  updatedAt: string;
};

export type Relation = {
  id: string;
  projectId: string;
  sourceTableId: string;
  sourceColumnId: string;
  targetTableId: string;
  targetColumnId: string;
  onDeleteAction: string;
  onUpdateAction: string;
  createdAt: string;
  updatedAt: string;
};

export type Row = {
  id: string;
  projectId: string;
  tableId: string;
  data: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};

export type ListMeta = {
  total: number;
  limit: number;
  offset: number;
  hasNext: boolean;
};

export type AuthUser = { id: string; email: string };
export type AuthSession = { user: AuthUser; token: string; expiresAt: string };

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
  | "in"
  | "isNull"
  | "isNotNull";

export type FilterCondition = { field: string; op: FilterOp; value?: unknown };
export type FilterGroup = {
  logic: "and" | "or";
  conditions: Array<FilterCondition | FilterGroup>;
};

export type SortSpec = Array<{ field: string; dir: "asc" | "desc" }>;

export type SearchRequest = {
  limit?: number;
  offset?: number;
  sort?: SortSpec;
  filter?: FilterGroup;
};

export type Snapshot = {
  id: string;
  projectId: string;
  name: string;
  createdAt: string;
};

export type AuditEntry = {
  id: string;
  userId: string | null;
  projectId: string | null;
  action: string;
  resource: string;
  resourceId: string | null;
  metadata: Record<string, unknown> | null;
  ip: string | null;
  createdAt: string;
};

export type TemplateInfo = { key: string; name: string; description: string };

export type CanonicalType =
  | "string"
  | "text"
  | "uuid"
  | "int"
  | "bigint"
  | "decimal"
  | "bool"
  | "date"
  | "datetime"
  | "json";

export type Dialect = "mysql" | "postgres" | "sqlite";
