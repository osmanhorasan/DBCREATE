import type {
  ColumnSchema,
  ProjectRuntimeSchema,
  RelationSchema,
  TableSchema,
} from "@dbcreate/runtime-core";
import { getDb } from "../../db/sqlite";

type ApiProjectRow = {
  id: string;
  project_id: string;
  slug: string;
  enabled: number;
  base_path: string | null;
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

export const getRuntimeSchemaForProject = async (
  projectId: string,
): Promise<ProjectRuntimeSchema | null> => {
  const db = await getDb();
  const api = await db.get<ApiProjectRow>(
    `SELECT id, project_id, slug, enabled, base_path, published, published_slug
       FROM api_projects WHERE project_id = ?`,
    projectId,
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
  return {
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
};
