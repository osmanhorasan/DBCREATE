import type {
  ColumnSchema,
  ProjectRuntimeSchema,
  RelationSchema,
  TableSchema,
} from "@dbcreate/runtime-core";
import { getDb } from "./db";

type ApiProjectRow = {
  id: string;
  project_id: string;
  slug: string;
  enabled: number;
  base_path: string | null;
  jwt_secret: string;
  published: number | null;
  published_slug: string | null;
};

type TableRow = { id: string; project_id: string; name: string };
type ColumnRow = {
  id: string;
  table_id: string;
  name: string;
  type: string;
  nullable: number;
  is_primary: number;
  is_unique: number;
  default_value: string | null;
  sort_order: number;
};

const cache = new Map<string, { value: ProjectRuntimeSchema; expiresAt: number }>();
const TTL_MS = 5000;

export const invalidateRuntimeSchema = () => cache.clear();

export const getRuntimeSchemaBySlug = async (
  slug: string,
): Promise<(ProjectRuntimeSchema & { jwtSecret: string }) | null> => {
  const cached = cache.get(slug);
  if (cached && cached.expiresAt > Date.now()) {
    const sec = await loadJwtSecret(cached.value.apiProjectId);
    if (!sec) return null;
    return { ...cached.value, jwtSecret: sec };
  }

  const db = await getDb();
  const api = await db.get<ApiProjectRow>(
    `SELECT id, project_id, slug, enabled, base_path, jwt_secret, published, published_slug
       FROM api_projects WHERE slug = ?`,
    slug,
  );
  if (!api) return null;

  const tables = await db.all<TableRow[]>(
    `SELECT id, project_id, name FROM tables_meta WHERE project_id = ?`,
    api.project_id,
  );
  const columns = await db.all<ColumnRow[]>(
    `SELECT id, table_id, name, type, nullable, is_primary, is_unique, default_value, sort_order
       FROM columns_meta WHERE project_id = ?`,
    api.project_id,
  );

  const byTable = new Map<string, ColumnSchema[]>();
  for (const c of columns) {
    if (!byTable.has(c.table_id)) byTable.set(c.table_id, []);
    byTable.get(c.table_id)!.push({
      id: c.id,
      name: c.name,
      type: c.type,
      nullable: Boolean(c.nullable),
      isPrimary: Boolean(c.is_primary),
      isUnique: Boolean(c.is_unique),
      defaultValue: c.default_value,
      sortOrder: c.sort_order,
    });
  }
  for (const cols of byTable.values()) cols.sort((a, b) => a.sortOrder - b.sortOrder);

  const tableSchemas: TableSchema[] = tables.map((t) => ({
    id: t.id,
    projectId: t.project_id,
    name: t.name,
    columns: byTable.get(t.id) ?? [],
  }));

  const relationRows = await db.all<
    {
      source_table_id: string;
      source_column_id: string;
      target_table_id: string;
      target_column_id: string;
      on_delete_action: string;
      on_update_action: string;
    }[]
  >(
    `SELECT source_table_id, source_column_id, target_table_id, target_column_id, on_delete_action, on_update_action
       FROM relations_meta WHERE project_id = ?`,
    api.project_id,
  );
  const relations: RelationSchema[] = relationRows.map((r) => ({
    sourceTableId: r.source_table_id,
    sourceColumnId: r.source_column_id,
    targetTableId: r.target_table_id,
    targetColumnId: r.target_column_id,
    onDeleteAction: r.on_delete_action,
    onUpdateAction: r.on_update_action,
  }));

  const published = Boolean(api.published);
  const schema: ProjectRuntimeSchema = {
    projectId: api.project_id,
    apiProjectId: api.id,
    slug: api.slug,
    basePath: api.base_path,
    enabled: Boolean(api.enabled),
    published,
    publishedSlug: published ? (api.published_slug ?? api.slug) : null,
    tables: tableSchemas,
    relations,
  };

  cache.set(slug, { value: schema, expiresAt: Date.now() + TTL_MS });
  return { ...schema, jwtSecret: api.jwt_secret };
};

const loadJwtSecret = async (apiProjectId: string): Promise<string | null> => {
  const db = await getDb();
  const row = await db.get<{ jwt_secret: string }>(
    `SELECT jwt_secret FROM api_projects WHERE id = ?`,
    apiProjectId,
  );
  return row?.jwt_secret ?? null;
};
