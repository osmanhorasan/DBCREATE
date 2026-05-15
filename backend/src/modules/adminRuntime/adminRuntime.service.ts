import { randomUUID } from "node:crypto";
import { getDb } from "../../db/sqlite";
import { slugify } from "../../shared/slug";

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

export type AdminFieldOverride = {
  id: string;
  adminResourceId: string;
  columnId: string;
  columnName: string;
  label: string | null;
  helpText: string | null;
  inputType: string | null;
  visibleInList: boolean | null;
  visibleInForm: boolean | null;
  readonly: boolean | null;
  required: boolean | null;
  optionsJson: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

type AdminProjectRow = {
  id: string;
  project_id: string;
  slug: string;
  enabled: number;
  title: string;
  description: string | null;
  theme_json: string | null;
  created_at: string;
  updated_at: string;
};

type AdminResourceRow = {
  id: string;
  admin_project_id: string;
  table_id: string;
  label: string;
  icon: string | null;
  visible: number;
  list_config_json: string | null;
  form_config_json: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

type AdminFieldOverrideRow = {
  id: string;
  admin_resource_id: string;
  column_id: string;
  label: string | null;
  help_text: string | null;
  input_type: string | null;
  visible_in_list: number | null;
  visible_in_form: number | null;
  readonly: number | null;
  required: number | null;
  options_json: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

const mapProject = (row: AdminProjectRow): AdminPanelProject => ({
  id: row.id,
  projectId: row.project_id,
  slug: row.slug,
  enabled: Boolean(row.enabled),
  title: row.title,
  description: row.description,
  themeJson: row.theme_json,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const mapResource = (
  row: AdminResourceRow,
  tableName: string,
): AdminResource => ({
  id: row.id,
  adminProjectId: row.admin_project_id,
  tableId: row.table_id,
  tableName,
  label: row.label,
  icon: row.icon,
  visible: Boolean(row.visible),
  sortOrder: row.sort_order,
  listConfigJson: row.list_config_json,
  formConfigJson: row.form_config_json,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const toNullableBoolNumber = (
  v: boolean | null | undefined,
): number | null => {
  if (v === null || v === undefined) return null;
  return v ? 1 : 0;
};

const fromNullableBool = (v: number | null): boolean | null => {
  if (v === null || v === undefined) return null;
  return Boolean(v);
};

const mapFieldOverride = (
  row: AdminFieldOverrideRow,
  columnName: string,
): AdminFieldOverride => ({
  id: row.id,
  adminResourceId: row.admin_resource_id,
  columnId: row.column_id,
  columnName,
  label: row.label,
  helpText: row.help_text,
  inputType: row.input_type,
  visibleInList: fromNullableBool(row.visible_in_list),
  visibleInForm: fromNullableBool(row.visible_in_form),
  readonly: fromNullableBool(row.readonly),
  required: fromNullableBool(row.required),
  optionsJson: row.options_json,
  sortOrder: row.sort_order,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const humanize = (snakeOrKebab: string): string => {
  const cleaned = snakeOrKebab.replace(/[_-]+/g, " ").trim();
  if (!cleaned) return snakeOrKebab;
  return cleaned
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
};

const generateUniqueSlug = async (
  base: string,
  ignoreAdminProjectId?: string,
) => {
  const db = await getDb();
  const cleaned = slugify(base) || "admin";
  let candidate = cleaned;
  let suffix = 0;
  for (;;) {
    const row = await db.get<{ id: string }>(
      `SELECT id FROM admin_projects WHERE slug = ?`,
      candidate,
    );
    if (!row || row.id === ignoreAdminProjectId) return candidate;
    suffix += 1;
    candidate = `${cleaned}-${suffix}`;
  }
};

export const getAdminProjectByProjectId = async (
  projectId: string,
): Promise<AdminPanelProject | null> => {
  const db = await getDb();
  const row = await db.get<AdminProjectRow>(
    `SELECT * FROM admin_projects WHERE project_id = ?`,
    projectId,
  );
  return row ? mapProject(row) : null;
};

export const getAdminProjectBySlug = async (
  slug: string,
): Promise<AdminPanelProject | null> => {
  const db = await getDb();
  const row = await db.get<AdminProjectRow>(
    `SELECT * FROM admin_projects WHERE slug = ?`,
    slug,
  );
  return row ? mapProject(row) : null;
};

export const ensureAdminProject = async (
  projectId: string,
  projectName: string,
): Promise<AdminPanelProject> => {
  const existing = await getAdminProjectByProjectId(projectId);
  if (existing) return existing;

  const db = await getDb();
  const id = randomUUID();
  const now = new Date().toISOString();
  const slug = await generateUniqueSlug(projectName);
  const title = projectName.trim() || "Admin Panel";

  await db.run(
    `INSERT INTO admin_projects (id, project_id, slug, enabled, title, description, theme_json, created_at, updated_at)
       VALUES (?, ?, ?, 0, ?, NULL, NULL, ?, ?)`,
    id,
    projectId,
    slug,
    title,
    now,
    now,
  );

  return {
    id,
    projectId,
    slug,
    enabled: false,
    title,
    description: null,
    themeJson: null,
    createdAt: now,
    updatedAt: now,
  };
};

export const updateAdminProject = async (
  projectId: string,
  patch: {
    enabled?: boolean | undefined;
    slug?: string | undefined;
    title?: string | undefined;
    description?: string | null | undefined;
    themeJson?: string | null | undefined;
  },
): Promise<
  | { ok: true; data: AdminPanelProject }
  | { ok: false; reason: "not_found" | "slug_conflict" }
> => {
  const db = await getDb();
  const existing = await db.get<AdminProjectRow>(
    `SELECT * FROM admin_projects WHERE project_id = ?`,
    projectId,
  );
  if (!existing) return { ok: false, reason: "not_found" };

  let nextSlug = existing.slug;
  if (patch.slug !== undefined) {
    const desired = slugify(patch.slug);
    if (desired !== existing.slug) {
      const taken = await db.get<{ id: string }>(
        `SELECT id FROM admin_projects WHERE slug = ? AND id != ?`,
        desired,
        existing.id,
      );
      if (taken) return { ok: false, reason: "slug_conflict" };
      nextSlug = desired;
    }
  }

  const nextEnabled =
    patch.enabled === undefined ? existing.enabled : patch.enabled ? 1 : 0;
  const nextTitle =
    patch.title === undefined ? existing.title : patch.title.trim();
  const nextDescription =
    patch.description === undefined ? existing.description : patch.description;
  const nextThemeJson =
    patch.themeJson === undefined ? existing.theme_json : patch.themeJson;
  const now = new Date().toISOString();

  await db.run(
    `UPDATE admin_projects
       SET slug = ?, enabled = ?, title = ?, description = ?, theme_json = ?, updated_at = ?
       WHERE id = ?`,
    nextSlug,
    nextEnabled,
    nextTitle,
    nextDescription,
    nextThemeJson,
    now,
    existing.id,
  );

  const updated = await db.get<AdminProjectRow>(
    `SELECT * FROM admin_projects WHERE id = ?`,
    existing.id,
  );
  if (!updated) return { ok: false, reason: "not_found" };
  return { ok: true, data: mapProject(updated) };
};

type TableRow = { id: string; name: string };

const loadProjectTables = async (projectId: string): Promise<TableRow[]> => {
  const db = await getDb();
  return db.all<TableRow[]>(
    `SELECT id, name FROM tables_meta WHERE project_id = ? ORDER BY created_at ASC`,
    projectId,
  );
};

const loadResourceRow = async (
  adminProjectId: string,
  tableId: string,
): Promise<AdminResourceRow | null> => {
  const db = await getDb();
  const row = await db.get<AdminResourceRow>(
    `SELECT * FROM admin_resources WHERE admin_project_id = ? AND table_id = ?`,
    adminProjectId,
    tableId,
  );
  return row ?? null;
};

const insertResource = async (
  adminProjectId: string,
  table: TableRow,
  sortOrder: number,
): Promise<AdminResourceRow> => {
  const db = await getDb();
  const id = randomUUID();
  const now = new Date().toISOString();
  const label = humanize(table.name);
  await db.run(
    `INSERT INTO admin_resources
       (id, admin_project_id, table_id, label, icon, visible, list_config_json, form_config_json, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, NULL, 1, NULL, NULL, ?, ?, ?)`,
    id,
    adminProjectId,
    table.id,
    label,
    sortOrder,
    now,
    now,
  );
  return {
    id,
    admin_project_id: adminProjectId,
    table_id: table.id,
    label,
    icon: null,
    visible: 1,
    list_config_json: null,
    form_config_json: null,
    sort_order: sortOrder,
    created_at: now,
    updated_at: now,
  };
};

/**
 * Idempotent: proje semasindaki tum tablolar icin admin_resources kayitlari
 * uretir. Var olanlar bozulmaz; sadece eksik olanlar eklenir.
 */
export const bootstrapResources = async (
  adminProjectId: string,
  projectId: string,
): Promise<AdminResource[]> => {
  const tables = await loadProjectTables(projectId);
  const result: AdminResource[] = [];
  let nextOrder = 0;

  const db = await getDb();
  const existingRows = await db.all<AdminResourceRow[]>(
    `SELECT * FROM admin_resources WHERE admin_project_id = ? ORDER BY sort_order ASC, created_at ASC`,
    adminProjectId,
  );
  const byTableId = new Map(existingRows.map((r) => [r.table_id, r]));
  nextOrder =
    existingRows.reduce((max, r) => Math.max(max, r.sort_order), -1) + 1;

  for (const table of tables) {
    const existing = byTableId.get(table.id);
    if (existing) {
      result.push(mapResource(existing, table.name));
      continue;
    }
    const created = await insertResource(adminProjectId, table, nextOrder);
    nextOrder += 1;
    result.push(mapResource(created, table.name));
  }

  return result;
};

export const listResources = async (
  adminProjectId: string,
): Promise<AdminResource[]> => {
  const db = await getDb();
  const rows = await db.all<
    (AdminResourceRow & { table_name: string })[]
  >(
    `SELECT ar.*, t.name AS table_name
       FROM admin_resources ar
       JOIN tables_meta t ON t.id = ar.table_id
       WHERE ar.admin_project_id = ?
       ORDER BY ar.sort_order ASC, ar.created_at ASC`,
    adminProjectId,
  );
  return rows.map((row) => mapResource(row, row.table_name));
};

export const getResourceById = async (
  adminProjectId: string,
  resourceId: string,
): Promise<AdminResource | null> => {
  const db = await getDb();
  const row = await db.get<AdminResourceRow & { table_name: string }>(
    `SELECT ar.*, t.name AS table_name
       FROM admin_resources ar
       JOIN tables_meta t ON t.id = ar.table_id
       WHERE ar.admin_project_id = ? AND ar.id = ?`,
    adminProjectId,
    resourceId,
  );
  return row ? mapResource(row, row.table_name) : null;
};

export const updateResource = async (
  adminProjectId: string,
  resourceId: string,
  patch: {
    label?: string | undefined;
    icon?: string | null | undefined;
    visible?: boolean | undefined;
    sortOrder?: number | undefined;
    listConfigJson?: string | null | undefined;
    formConfigJson?: string | null | undefined;
  },
): Promise<AdminResource | null> => {
  const existing = await loadResourceRow(adminProjectId, resourceId)
    ?? (await (async () => {
      const db = await getDb();
      const row = await db.get<AdminResourceRow>(
        `SELECT * FROM admin_resources WHERE admin_project_id = ? AND id = ?`,
        adminProjectId,
        resourceId,
      );
      return row ?? null;
    })());
  if (!existing) return null;

  const db = await getDb();
  const now = new Date().toISOString();
  const nextLabel = patch.label === undefined ? existing.label : patch.label;
  const nextIcon = patch.icon === undefined ? existing.icon : patch.icon;
  const nextVisible =
    patch.visible === undefined ? existing.visible : patch.visible ? 1 : 0;
  const nextSort =
    patch.sortOrder === undefined ? existing.sort_order : patch.sortOrder;
  const nextListConfig =
    patch.listConfigJson === undefined
      ? existing.list_config_json
      : patch.listConfigJson;
  const nextFormConfig =
    patch.formConfigJson === undefined
      ? existing.form_config_json
      : patch.formConfigJson;

  await db.run(
    `UPDATE admin_resources
       SET label = ?, icon = ?, visible = ?, sort_order = ?, list_config_json = ?, form_config_json = ?, updated_at = ?
       WHERE id = ?`,
    nextLabel,
    nextIcon,
    nextVisible,
    nextSort,
    nextListConfig,
    nextFormConfig,
    now,
    existing.id,
  );

  return getResourceById(adminProjectId, existing.id);
};

export const deleteResource = async (
  adminProjectId: string,
  resourceId: string,
): Promise<boolean> => {
  const db = await getDb();
  const result = await db.run(
    `DELETE FROM admin_resources WHERE admin_project_id = ? AND id = ?`,
    adminProjectId,
    resourceId,
  );
  return (result.changes ?? 0) > 0;
};

export const listFieldOverrides = async (
  adminResourceId: string,
): Promise<AdminFieldOverride[]> => {
  const db = await getDb();
  const rows = await db.all<
    (AdminFieldOverrideRow & { column_name: string })[]
  >(
    `SELECT af.*, c.name AS column_name
       FROM admin_field_overrides af
       JOIN columns_meta c ON c.id = af.column_id
       WHERE af.admin_resource_id = ?
       ORDER BY af.sort_order ASC, af.created_at ASC`,
    adminResourceId,
  );
  return rows.map((row) => mapFieldOverride(row, row.column_name));
};

export const upsertFieldOverride = async (
  adminResourceId: string,
  data: {
    columnId: string;
    label?: string | null | undefined;
    helpText?: string | null | undefined;
    inputType?: string | null | undefined;
    visibleInList?: boolean | null | undefined;
    visibleInForm?: boolean | null | undefined;
    readonly?: boolean | null | undefined;
    required?: boolean | null | undefined;
    optionsJson?: string | null | undefined;
    sortOrder?: number | undefined;
  },
): Promise<
  | { ok: true; data: AdminFieldOverride }
  | { ok: false; reason: "column_not_in_resource" }
> => {
  const db = await getDb();
  const resource = await db.get<AdminResourceRow>(
    `SELECT * FROM admin_resources WHERE id = ?`,
    adminResourceId,
  );
  if (!resource) return { ok: false, reason: "column_not_in_resource" };

  const column = await db.get<{ id: string; name: string; table_id: string }>(
    `SELECT id, name, table_id FROM columns_meta WHERE id = ?`,
    data.columnId,
  );
  if (!column || column.table_id !== resource.table_id) {
    return { ok: false, reason: "column_not_in_resource" };
  }

  const existing = await db.get<AdminFieldOverrideRow>(
    `SELECT * FROM admin_field_overrides WHERE admin_resource_id = ? AND column_id = ?`,
    adminResourceId,
    data.columnId,
  );

  const now = new Date().toISOString();

  if (existing) {
    const nextLabel = data.label === undefined ? existing.label : data.label;
    const nextHelp = data.helpText === undefined ? existing.help_text : data.helpText;
    const nextInput = data.inputType === undefined ? existing.input_type : data.inputType;
    const nextVL = data.visibleInList === undefined ? existing.visible_in_list : toNullableBoolNumber(data.visibleInList);
    const nextVF = data.visibleInForm === undefined ? existing.visible_in_form : toNullableBoolNumber(data.visibleInForm);
    const nextRO = data.readonly === undefined ? existing.readonly : toNullableBoolNumber(data.readonly);
    const nextReq = data.required === undefined ? existing.required : toNullableBoolNumber(data.required);
    const nextOpt = data.optionsJson === undefined ? existing.options_json : data.optionsJson;
    const nextSort = data.sortOrder === undefined ? existing.sort_order : data.sortOrder;

    await db.run(
      `UPDATE admin_field_overrides
         SET label = ?, help_text = ?, input_type = ?, visible_in_list = ?, visible_in_form = ?, readonly = ?, required = ?, options_json = ?, sort_order = ?, updated_at = ?
         WHERE id = ?`,
      nextLabel,
      nextHelp,
      nextInput,
      nextVL,
      nextVF,
      nextRO,
      nextReq,
      nextOpt,
      nextSort,
      now,
      existing.id,
    );

    const refreshed = await db.get<AdminFieldOverrideRow>(
      `SELECT * FROM admin_field_overrides WHERE id = ?`,
      existing.id,
    );
    if (!refreshed) return { ok: false, reason: "column_not_in_resource" };
    return { ok: true, data: mapFieldOverride(refreshed, column.name) };
  }

  const id = randomUUID();
  await db.run(
    `INSERT INTO admin_field_overrides
       (id, admin_resource_id, column_id, label, help_text, input_type, visible_in_list, visible_in_form, readonly, required, options_json, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    adminResourceId,
    data.columnId,
    data.label ?? null,
    data.helpText ?? null,
    data.inputType ?? null,
    toNullableBoolNumber(data.visibleInList),
    toNullableBoolNumber(data.visibleInForm),
    toNullableBoolNumber(data.readonly),
    toNullableBoolNumber(data.required),
    data.optionsJson ?? null,
    data.sortOrder ?? 0,
    now,
    now,
  );

  const inserted = await db.get<AdminFieldOverrideRow>(
    `SELECT * FROM admin_field_overrides WHERE id = ?`,
    id,
  );
  if (!inserted) return { ok: false, reason: "column_not_in_resource" };
  return { ok: true, data: mapFieldOverride(inserted, column.name) };
};

export type AdminManifestColumn = {
  id: string;
  name: string;
  type: string;
  nullable: boolean;
  isPrimary: boolean;
  isUnique: boolean;
  defaultValue: string | null;
  sortOrder: number;
};

export type AdminManifestRelation = {
  id: string;
  fromTableId: string;
  fromColumnId: string;
  toTableId: string;
  toColumnId: string;
};

export type AdminManifestResource = AdminResource & {
  columns: AdminManifestColumn[];
  fieldOverrides: AdminFieldOverride[];
};

export type AdminManifest = {
  project: AdminPanelProject;
  resources: AdminManifestResource[];
  relations: AdminManifestRelation[];
};

type ColumnMetaRow = {
  id: string;
  name: string;
  type: string;
  nullable: number;
  is_primary: number;
  is_unique: number;
  default_value: string | null;
  sort_order: number;
};

type RelationRow = {
  id: string;
  source_table_id: string;
  source_column_id: string;
  target_table_id: string;
  target_column_id: string;
};

export const buildAdminManifest = async (
  slug: string,
): Promise<AdminManifest | null> => {
  const db = await getDb();
  const projectRow = await db.get<AdminProjectRow>(
    `SELECT * FROM admin_projects WHERE slug = ?`,
    slug,
  );
  if (!projectRow) return null;
  const project = mapProject(projectRow);

  const resourceRows = await db.all<
    (AdminResourceRow & { table_name: string })[]
  >(
    `SELECT ar.*, t.name AS table_name
       FROM admin_resources ar
       JOIN tables_meta t ON t.id = ar.table_id
       WHERE ar.admin_project_id = ? AND ar.visible = 1
       ORDER BY ar.sort_order ASC, ar.created_at ASC`,
    project.id,
  );

  const tableIds = resourceRows.map((r) => r.table_id);
  const resources: AdminManifestResource[] = [];

  for (const resourceRow of resourceRows) {
    const resource = mapResource(resourceRow, resourceRow.table_name);
    const columnRows = await db.all<ColumnMetaRow[]>(
      `SELECT id, name, type, nullable, is_primary, is_unique, default_value, sort_order
         FROM columns_meta
         WHERE table_id = ?
         ORDER BY sort_order ASC, created_at ASC`,
      resource.tableId,
    );
    const overrideRows = await db.all<
      (AdminFieldOverrideRow & { column_name: string })[]
    >(
      `SELECT af.*, c.name AS column_name
         FROM admin_field_overrides af
         JOIN columns_meta c ON c.id = af.column_id
         WHERE af.admin_resource_id = ?`,
      resource.id,
    );

    resources.push({
      ...resource,
      columns: columnRows.map((c) => ({
        id: c.id,
        name: c.name,
        type: c.type,
        nullable: Boolean(c.nullable),
        isPrimary: Boolean(c.is_primary),
        isUnique: Boolean(c.is_unique),
        defaultValue: c.default_value,
        sortOrder: c.sort_order,
      })),
      fieldOverrides: overrideRows.map((row) =>
        mapFieldOverride(row, row.column_name),
      ),
    });
  }

  const relations: AdminManifestRelation[] =
    tableIds.length === 0
      ? []
      : await loadRelationsForTables(tableIds);

  return { project, resources, relations };
};

const loadRelationsForTables = async (
  tableIds: string[],
): Promise<AdminManifestRelation[]> => {
  if (tableIds.length === 0) return [];
  const db = await getDb();
  const placeholders = tableIds.map(() => "?").join(",");
  const rows = await db.all<RelationRow[]>(
    `SELECT id, source_table_id, source_column_id, target_table_id, target_column_id
       FROM relations_meta
       WHERE source_table_id IN (${placeholders})`,
    ...tableIds,
  );
  return rows.map((r) => ({
    id: r.id,
    fromTableId: r.source_table_id,
    fromColumnId: r.source_column_id,
    toTableId: r.target_table_id,
    toColumnId: r.target_column_id,
  }));
};

export const deleteFieldOverride = async (
  adminResourceId: string,
  overrideId: string,
): Promise<boolean> => {
  const db = await getDb();
  const result = await db.run(
    `DELETE FROM admin_field_overrides WHERE admin_resource_id = ? AND id = ?`,
    adminResourceId,
    overrideId,
  );
  return (result.changes ?? 0) > 0;
};
