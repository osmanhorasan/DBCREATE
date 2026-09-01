/**
 * Bu paket admin-runtime ve ileride admin code generator tarafindan
 * paylasilan saf (runtime-bagimsiz) tip + mapper'lari icerir.
 *
 * Backend / SDK ile uyumlu tut: AdminPanelProject, AdminResource,
 * AdminFieldOverride sekli @dbcreate/client'taki tiplerle ozdes olmali.
 */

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

export type ColumnDescriptor = {
  id: string;
  name: string;
  type: string;
  nullable: boolean;
  isPrimary: boolean;
  isUnique: boolean;
  defaultValue: string | null;
  sortOrder: number;
};

export type RelationDescriptor = {
  id: string;
  fromTableId: string;
  fromColumnId: string;
  toTableId: string;
  toColumnId: string;
};

export type ResourceField = {
  columnId: string;
  columnName: string;
  label: string;
  helpText: string | null;
  inputType: AdminFieldOverrideInputType;
  visibleInList: boolean;
  visibleInForm: boolean;
  readonly: boolean;
  required: boolean;
  autoFilledOnCreate: boolean;
  optionsJson: string | null;
  sortOrder: number;
  isPrimary: boolean;
  defaultValue: string | null;
  relation: {
    toTableId: string;
    toColumnId: string;
  } | null;
};

export type ResourceView = {
  resource: AdminResource;
  fields: ResourceField[];
};
