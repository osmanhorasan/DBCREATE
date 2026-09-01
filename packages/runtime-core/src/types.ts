export type RuntimeAction = "list" | "read" | "create" | "update" | "delete";

export const RUNTIME_ACTIONS: RuntimeAction[] = [
  "list",
  "read",
  "create",
  "update",
  "delete",
];

export type ColumnSchema = {
  id: string;
  name: string;
  type: string;
  nullable: boolean;
  isPrimary: boolean;
  isUnique: boolean;
  defaultValue: string | null;
  sortOrder: number;
};

export type TableSchema = {
  id: string;
  projectId: string;
  name: string;
  columns: ColumnSchema[];
};

export type RelationSchema = {
  sourceTableId: string;
  sourceColumnId: string;
  targetTableId: string;
  targetColumnId: string;
  onDeleteAction: string;
  onUpdateAction: string;
};

export type ProjectRuntimeSchema = {
  projectId: string;
  apiProjectId: string;
  slug: string;
  basePath: string | null;
  enabled: boolean;
  published: boolean;
  publishedSlug: string | null;
  tables: TableSchema[];
  relations: RelationSchema[];
};

export type ActorKind = "user" | "client";

export type Actor = {
  kind: ActorKind;
  id: string;
  label: string;
  roleIds: string[];
  roleNames: string[];
};

export type PermissionEntry = {
  roleId: string;
  tableId: string | null;
  action: RuntimeAction;
  conditionJson: string | null;
  fieldMaskJson: string | null;
};
