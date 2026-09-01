export type ApiOk<T> = { ok: true; data: T; meta?: Record<string, unknown> };
export type ApiFail = { ok: false; error: string; code?: string; details?: unknown };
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

export type FileRecord = {
  id: string;
  projectId: string;
  originalName: string;
  mime: string;
  size: number;
  createdAt: string;
  url: string;
};

export type ListMeta = {
  total: number | null;
  limit: number;
  offset: number;
  hasNext: boolean;
  nextCursor?: string | null;
};

export type AuthUser = { id: string; email: string };
export type AuthSession = { user: AuthUser; token: string; expiresAt: string };

export type ApiKeySummary = {
  id: string;
  userId: string | null;
  name: string;
  prefix: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
};

export type ApiKeyCreateResponse = ApiKeySummary & {
  rawKey: string;
};

export type ProjectRole = "admin" | "editor" | "viewer";

export type ProjectMember = {
  id: string;
  projectId: string;
  userId: string;
  role: ProjectRole;
  invitedBy: string | null;
  createdAt: string;
};

export type PluginHook = "beforeInsert" | "afterInsert" | "beforeUpdate" | "afterUpdate" | "beforeDelete" | "afterDelete" | "validate" | "afterRead";

export type Plugin = {
  id: string;
  projectId: string;
  name: string;
  description: string;
  code: string;
  active: boolean;
  hook: PluginHook;
  order: number;
  createdAt: string;
  updatedAt: string;
};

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
  cursor?: string;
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

export type AuditStats = {
  windowDays: number;
  sinceIso: string;
  total24h: number;
  totalToday: number;
  totalSince: number;
  byAction: Array<{ key: string; count: number }>;
  byResource: Array<{ key: string; count: number }>;
  buckets: Array<{ bucketStart: string; count: number }>;
};

export type TemplateInfo = { key: string; name: string; description: string };

export type UserTemplateColumn = {
  name: string;
  type: string;
  nullable?: boolean;
  isPrimary?: boolean;
  isUnique?: boolean;
  defaultValue?: string | null;
  sortOrder?: number;
};

export type UserTemplateIndex = {
  name: string;
  columnNames: string[];
  isUnique?: boolean;
};

export type UserTemplateSchema = {
  columns: UserTemplateColumn[];
  indexes: UserTemplateIndex[];
};

export type UserTemplate = {
  id: string;
  userId: string | null;
  name: string;
  description: string | null;
  schema: UserTemplateSchema;
  createdAt: string;
  updatedAt: string;
};

export type SnapshotDiffSource =
  | { kind: "snapshot"; id: string; name: string; createdAt: string }
  | { kind: "current"; name: string };

export type SnapshotColumnSnapshot = {
  id: string;
  name: string;
  type: string;
  nullable: boolean;
  isPrimary: boolean;
  isUnique: boolean;
  defaultValue: string | null;
  sortOrder: number;
};

export type SnapshotIndexSnapshot = {
  id: string;
  name: string;
  columnIds: string[];
  isUnique: boolean;
};

export type SnapshotTableSnapshot = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  columns: SnapshotColumnSnapshot[];
  indexes: SnapshotIndexSnapshot[];
};

export type SnapshotColumnChange = {
  field: "type" | "nullable" | "isPrimary" | "isUnique" | "defaultValue";
  before: unknown;
  after: unknown;
};

export type SnapshotColumnDiff =
  | { kind: "added"; column: SnapshotColumnSnapshot }
  | { kind: "removed"; column: SnapshotColumnSnapshot }
  | {
      kind: "changed";
      column: SnapshotColumnSnapshot;
      previous: SnapshotColumnSnapshot;
      changes: SnapshotColumnChange[];
    };

export type SnapshotIndexDiff =
  | { kind: "added"; index: SnapshotIndexSnapshot; columnNames: string[] }
  | { kind: "removed"; index: SnapshotIndexSnapshot; columnNames: string[] }
  | {
      kind: "changed";
      index: SnapshotIndexSnapshot;
      previous: SnapshotIndexSnapshot;
      columnNames: string[];
      previousColumnNames: string[];
    };

export type SnapshotTableDiff =
  | { kind: "added"; table: SnapshotTableSnapshot }
  | { kind: "removed"; table: SnapshotTableSnapshot }
  | {
      kind: "changed";
      table: SnapshotTableSnapshot;
      previous: SnapshotTableSnapshot;
      columns: SnapshotColumnDiff[];
      indexes: SnapshotIndexDiff[];
    };

export type SnapshotResolvedRelation = {
  sourceTable: string;
  sourceColumn: string;
  targetTable: string;
  targetColumn: string;
  onDeleteAction: string;
  onUpdateAction: string;
};

export type SnapshotRelationDiff =
  | { kind: "added"; relation: SnapshotResolvedRelation }
  | { kind: "removed"; relation: SnapshotResolvedRelation };

export type SnapshotDiff = {
  tables: SnapshotTableDiff[];
  relations: SnapshotRelationDiff[];
  warnings: string[];
};

export type SnapshotDiffResult = {
  from: SnapshotDiffSource;
  to: SnapshotDiffSource;
  diff: SnapshotDiff;
  migration: { dialect: Dialect; sql: string; warnings: string[] };
};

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
  | "json"
  | "media";

export type Dialect = "mysql" | "postgres" | "sqlite";

export type RestApiAction = "list" | "read" | "create" | "update" | "delete";

export type GraphQLExecuteResult = {
  data: unknown;
  errors: Array<{ message: string }> | null;
};

export type GraphQLSchemaExport = {
  sdl: string;
};

export type RestApiProject = {
  id: string;
  projectId: string;
  slug: string;
  enabled: boolean;
  published: boolean;
  publishedAt: string | null;
  publishedSlug: string | null;
  schemaWarnings?: string[];
  basePath: string | null;
  description: string | null;
  createdAt: string;
  updatedAt: string;
};

export type RestApiClient = {
  id: string;
  apiProjectId: string;
  name: string;
  prefix: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  updatedAt: string;
  roles: string[];
};

export type RestApiClientWithToken = {
  client: RestApiClient;
  token: string;
};

export type RestApiUser = {
  id: string;
  apiProjectId: string;
  email: string;
  status: "active" | "disabled";
  createdAt: string;
  updatedAt: string;
  roles: string[];
};

export type RestApiRole = {
  id: string;
  apiProjectId: string;
  name: string;
  description: string | null;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
};

export type RestApiPermission = {
  id: string;
  apiProjectId: string;
  roleId: string;
  tableId: string | null;
  action: RestApiAction;
  conditionJson: string | null;
  fieldMaskJson: string | null;
  createdAt: string;
  updatedAt: string;
};

export type RestApiPermissionInput = {
  tableId: string | null;
  action: RestApiAction;
  conditionJson?: string | null;
  fieldMaskJson?: string | null;
};

export type RestApiPermissionsResponse = {
  actions: RestApiAction[];
  permissions: RestApiPermission[];
};

export type RestApiAuditEntry = {
  id: string;
  apiProjectId: string;
  actorKind: "user" | "client" | "anonymous";
  actorId: string | null;
  actorLabel: string | null;
  method: string;
  path: string;
  tableName: string | null;
  action: string | null;
  statusCode: number;
  ip: string | null;
  userAgent: string | null;
  durationMs: number | null;
  createdAt: string;
};

export type RestApiCodegenStack = "node-express";

export type RestApiCodegenFile = {
  path: string;
  content: string;
};

export type RestApiCodegenResult = {
  projectId: string;
  slug: string;
  stack: RestApiCodegenStack;
  files: RestApiCodegenFile[];
};

export type AdminPanelProject = {
  id: string;
  projectId: string;
  slug: string;
  enabled: boolean;
  title: string;
  description: string | null;
  themeJson: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AdminResource = {
  id: string;
  adminProjectId: string;
  tableId: string;
  tableName: string;
  label: string;
  icon: string | null;
  visible: boolean;
  sortOrder: number;
  listConfigJson: string | null;
  formConfigJson: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AdminFieldOverrideInputType =
  | "text"
  | "textarea"
  | "number"
  | "boolean"
  | "date"
  | "datetime"
  | "select"
  | "relation"
  | "json"
  | "password"
  | "email"
  | "url"
  | "media";

export type AdminPanelCodegenStack = "react-vite";

export type AdminPanelCodegenFile = {
  path: string;
  content: string;
};

export type AdminPanelCodegenResult = {
  projectId: string;
  slug: string;
  title: string;
  stack: AdminPanelCodegenStack;
  files: AdminPanelCodegenFile[];
};

export type AdminFieldOverride = {
  id: string;
  adminResourceId: string;
  columnId: string;
  columnName: string;
  label: string | null;
  helpText: string | null;
  inputType: AdminFieldOverrideInputType | null;
  visibleInList: boolean | null;
  visibleInForm: boolean | null;
  readonly: boolean | null;
  required: boolean | null;
  optionsJson: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type ExternalConnection = {
  id: string;
  projectId: string;
  name: string;
  dbType: string;
  host: string | null;
  port: number | null;
  database: string;
  username: string | null;
  sslEnabled: boolean;
  createdAt: string;
  updatedAt: string;
};

export type IntrospectedColumn = {
  name: string;
  type: string;
  nullable: boolean;
  isPrimary: boolean;
  isUnique: boolean;
  defaultValue: string | null;
};

export type IntrospectedTable = {
  name: string;
  columns: IntrospectedColumn[];
};

export type ImportResult = {
  ok: boolean;
  tablesImported: number;
  rowsImported: number;
  errors: string[];
};

export type View = {
  id: string;
  projectId: string;
  name: string;
  tableId: string | null;
  filter: unknown | null;
  sort: unknown | null;
  createdAt: string;
  updatedAt: string;
};

export type ValidationRuleType = "regex" | "min" | "max" | "enum" | "email" | "url";

export type ValidationRule = {
  id: string;
  projectId: string;
  tableId: string;
  columnId: string;
  ruleType: string;
  ruleValue: string;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
};

export type WebhookEvent = "create" | "update" | "delete";

export type Webhook = {
  id: string;
  projectId: string;
  tableId: string | null;
  name: string;
  url: string;
  events: WebhookEvent[];
  secret: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  lastError: string | null;
  lastStatusCode: number | null;
  lastAttemptAt: string | null;
  failedDeliveries: number;
  deliveryCount: number;
};

export type WebhookLog = {
  id: string;
  webhook_id: string;
  event: string;
  url: string;
  status_code: number | null;
  request_body: string | null;
  response_body: string | null;
  error: string | null;
  created_at: string;
};
