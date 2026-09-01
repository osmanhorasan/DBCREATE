import {
  buildAddColumnSql,
  buildAlterColumnSql,
  buildProjectDdl,
  physicalTableName,
  pgColumnDrift,
  quoteIdent,
  sqliteColumnDriftWarnings,
  userColumns,
  type DdlIndex,
} from "@dbcreate/runtime-core";
import type { TableSchema } from "@dbcreate/runtime-core";
import { encodeCell } from "@dbcreate/runtime-core";
import { getDb } from "../../db/sqlite";
import { getRuntimeSchemaForProject } from "../apiRuntime/apiRuntime.schemaResolver";
import { listColumns, listIndexes } from "../schema/schema.service";

export type PublishState = {
  published: boolean;
  publishedSlug: string | null;
  slug: string;
  enabled: boolean;
};

export const getPublishState = async (projectId: string): Promise<PublishState | null> => {
  const db = await getDb();
  const row = await db.get<{
    published: number | null;
    published_slug: string | null;
    slug: string;
    enabled: number;
  }>(
    `SELECT published, published_slug, slug, enabled FROM api_projects WHERE project_id = ?`,
    projectId,
  );
  if (!row) return null;
  return {
    published: Boolean(row.published),
    publishedSlug: row.published_slug,
    slug: row.slug,
    enabled: Boolean(row.enabled),
  };
};

const loadDdlIndexes = async (projectId: string, tables: TableSchema[]) => {
  const map = new Map<string, DdlIndex[]>();
  for (const table of tables) {
    const indexes = await listIndexes(projectId, table.id);
    const cols = await listColumns(projectId, table.id);
    const byId = new Map(cols.map((c) => [c.id, c.name]));
    map.set(
      table.id,
      indexes.map((idx) => ({
        name: idx.name,
        unique: idx.isUnique,
        columnNames: idx.columnIds.map((id) => byId.get(id)).filter((n): n is string => Boolean(n)),
      })),
    );
  }
  return map;
};

export type PublishResult = {
  ok: true;
  warnings: string[];
  tables: string[];
  copiedRows: number;
  firstPublish: boolean;
};

export const publishProject = async (projectId: string): Promise<PublishResult | { ok: false; error: string }> => {
  const schema = await getRuntimeSchemaForProject(projectId);
  if (!schema) return { ok: false, error: "API yapilandirmasi bulunamadi." };

  const db = await getDb();
  const dialect = db.dialect;
  const existing = await getPublishState(projectId);
  if (!existing) return { ok: false, error: "API yapilandirmasi bulunamadi." };

  const firstPublish = !existing.published;
  const frozenSlug = existing.publishedSlug ?? schema.slug;
  const tableIndexes = await loadDdlIndexes(projectId, schema.tables);
  const { statements, warnings } = buildProjectDdl(
    frozenSlug,
    schema.tables,
    schema.relations,
    tableIndexes,
    { physicalNames: true, dialect },
  );

  if (!firstPublish) {
    const extra = await applySchemaDiff(frozenSlug, schema.tables);
    warnings.push(...extra.warnings);
  }

  for (const sql of statements) {
    await db.exec(sql);
  }

  const copiedRows = await copyJsonRows(frozenSlug, schema.tables, projectId);

  const now = new Date().toISOString();
  await db.run(
    `UPDATE api_projects
        SET published = 1, published_at = COALESCE(published_at, ?), published_slug = COALESCE(published_slug, ?), updated_at = ?
      WHERE project_id = ?`,
    now,
    frozenSlug,
    now,
    projectId,
  );

  return {
    ok: true,
    warnings,
    tables: schema.tables.map((t) => physicalTableName(frozenSlug, t.name)),
    copiedRows,
    firstPublish,
  };
};

const loadPragmaColumns = async (phys: string) => {
  const db = await getDb();
  return db.all<{ name: string; type: string; notnull: number }[]>(
    `PRAGMA table_info(${quoteIdent(phys)})`,
  );
};

export const collectPhysicalSchemaWarnings = async (projectId: string): Promise<string[]> => {
  const state = await getPublishState(projectId);
  if (!state?.published) return [];
  const slug = state.publishedSlug ?? state.slug;
  const schema = await getRuntimeSchemaForProject(projectId);
  if (!schema) return [];
  const warnings: string[] = [];
  const db = await getDb();
  for (const table of schema.tables) {
    const info = await loadPragmaColumns(physicalTableName(slug, table.name));
    if (info.length === 0) continue;
    if (db.dialect === "postgres") {
      for (const drift of pgColumnDrift(table, info)) {
        warnings.push(
          `${table.name}.${drift.column.name}: ${drift.kind === "type" ? `tip ${drift.have} → ${drift.want}` : "NULL kisiti"} (Postgres ALTER uygulanacak).`,
        );
      }
    } else {
      warnings.push(...sqliteColumnDriftWarnings(table, info));
    }
  }
  return warnings;
};

const applySchemaDiff = async (
  slug: string,
  tables: TableSchema[],
): Promise<{ warnings: string[] }> => {
  const warnings: string[] = [];
  const db = await getDb();
  for (const table of tables) {
    const phys = physicalTableName(slug, table.name);
    const info = await loadPragmaColumns(phys);
    if (info.length === 0) continue;
    if (db.dialect === "sqlite") {
      warnings.push(...sqliteColumnDriftWarnings(table, info));
    }
    const have = new Set(info.map((c) => c.name));
    for (const col of userColumns(table)) {
      if (have.has(col.name)) continue;
      const sql = buildAddColumnSql(slug, table, col, { physicalNames: true, dialect: db.dialect });
      try {
        await db.exec(sql);
      } catch (err) {
        warnings.push(
          `${table.name}.${col.name}: ALTER TABLE ADD COLUMN basarisiz (${err instanceof Error ? err.message : "hata"}).`,
        );
      }
    }
    if (db.dialect === "postgres") {
      for (const drift of pgColumnDrift(table, info)) {
        const sql = buildAlterColumnSql(slug, table, drift.column, drift.kind, { physicalNames: true });
        try {
          await db.exec(sql);
        } catch (err) {
          warnings.push(
            `${table.name}.${drift.column.name}: ALTER COLUMN basarisiz (${err instanceof Error ? err.message : "hata"}).`,
          );
        }
      }
    }
  }
  return { warnings };
};

const copyJsonRows = async (
  slug: string,
  tables: TableSchema[],
  projectId: string,
): Promise<number> => {
  const db = await getDb();
  let copied = 0;
  for (const table of tables) {
    const phys = quoteIdent(physicalTableName(slug, table.name));
    const rows = await db.all<
      { id: string; data_json: string; created_at: string; updated_at: string }[]
    >(
      `SELECT id, data_json, created_at, updated_at FROM rows_meta WHERE project_id = ? AND table_id = ?`,
      projectId,
      table.id,
    );
    const cols = userColumns(table);
    const names = ["id", "createdAt", "updatedAt", ...cols.map((c) => c.name)];
    const placeholders = names.map(() => "?").join(", ");
    const insertSql = `INSERT OR IGNORE INTO ${phys} (${names.map(quoteIdent).join(", ")}) VALUES (${placeholders})`;
    for (const row of rows) {
      let data: Record<string, unknown> = {};
      try {
        data = JSON.parse(row.data_json) as Record<string, unknown>;
      } catch {
        data = {};
      }
      const values: unknown[] = [row.id, row.created_at, row.updated_at];
      for (const c of cols) {
        const v = data[c.name];
        values.push(v === undefined ? null : encodeCell(c, v, db.dialect));
      }
      await db.run(insertSql, ...values);
      copied += 1;
    }
  }
  return copied;
};

export const liveSlugForProject = async (projectId: string): Promise<string | null> => {
  const state = await getPublishState(projectId);
  if (!state?.published) return null;
  return state.publishedSlug ?? state.slug;
};
