import { randomUUID } from "node:crypto";
import { Router, type Request } from "express";
import {
  applyFieldMask,
  applyGeneratedColumnDefaults,
  collectMediaFileIdsFromValue,
  deletePhysicalRow,
  evaluatePermission,
  getPhysicalRow,
  insertPhysicalRow,
  listAllPhysicalRows,
  listPhysicalRows,
  parseQuery,
  planOnDelete,
  relationsToPlanInput,
  rowMatchesFilters,
  sortRows,
  updatePhysicalRow,
  validateRowForCreate,
  validateRowForUpdate,
  type ProjectRuntimeSchema,
  type TableSchema,
} from "@dbcreate/runtime-core";
import { getDb } from "../db";
import { getRuntime } from "../context";
import { fail, ok } from "../response";
import { ErrorCode } from "../errors";
import { purgeUnreferencedMediaFiles } from "../files";

type StoredRow = {
  id: string;
  project_id: string;
  table_id: string;
  data_json: string;
  created_at: string;
  updated_at: string;
};

type ParsedStoredRow = {
  id: string;
  data: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};

const parseStored = (row: StoredRow): ParsedStoredRow => ({
  id: row.id,
  data: JSON.parse(row.data_json) as Record<string, unknown>,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const liveSlugOf = (project: ProjectRuntimeSchema): string | null =>
  project.published ? (project.publishedSlug ?? project.slug) : null;

const requireActor = (req: Request) => {
  const ctx = getRuntime(req);
  return ctx.actor ? ctx : null;
};

const findTable = (req: Request) => {
  const ctx = getRuntime(req);
  const raw = req.params.tableName;
  const name = Array.isArray(raw) ? raw[0] : raw;
  if (!name) return null;
  const table = ctx.project.tables.find((t) => t.name === name);
  return table ?? null;
};

const tableById = (project: ProjectRuntimeSchema, tableId: string): TableSchema | undefined =>
  project.tables.find((t) => t.id === tableId);

const loadAll = async (
  project: ProjectRuntimeSchema,
  table: TableSchema,
): Promise<ParsedStoredRow[]> => {
  const db = await getDb();
  const slug = liveSlugOf(project);
  if (slug) return listAllPhysicalRows(db, slug, table);
  const all = await db.all<StoredRow[]>(
    `SELECT * FROM rows_meta WHERE project_id = ? AND table_id = ?`,
    project.projectId,
    table.id,
  );
  return all.map(parseStored);
};

const loadOne = async (
  project: ProjectRuntimeSchema,
  table: TableSchema,
  rowId: string,
): Promise<ParsedStoredRow | null> => {
  const db = await getDb();
  const slug = liveSlugOf(project);
  if (slug) return getPhysicalRow(db, slug, table, rowId);
  const row = await db.get<StoredRow>(
    `SELECT * FROM rows_meta WHERE id = ? AND project_id = ? AND table_id = ?`,
    rowId,
    project.projectId,
    table.id,
  );
  return row ? parseStored(row) : null;
};

const persistInsert = async (
  project: ProjectRuntimeSchema,
  table: TableSchema,
  row: ParsedStoredRow,
) => {
  const db = await getDb();
  const slug = liveSlugOf(project);
  if (slug) {
    await insertPhysicalRow(db, slug, table, row);
    return;
  }
  await db.run(
    `INSERT INTO rows_meta (id, project_id, table_id, data_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    row.id,
    project.projectId,
    table.id,
    JSON.stringify(row.data),
    row.createdAt,
    row.updatedAt,
  );
};

const persistUpdate = async (
  project: ProjectRuntimeSchema,
  table: TableSchema,
  rowId: string,
  data: Record<string, unknown>,
  updatedAt: string,
) => {
  const db = await getDb();
  const slug = liveSlugOf(project);
  if (slug) {
    await updatePhysicalRow(db, slug, table, rowId, data, updatedAt);
    return;
  }
  await db.run(
    `UPDATE rows_meta SET data_json = ?, updated_at = ? WHERE id = ? AND project_id = ? AND table_id = ?`,
    JSON.stringify(data),
    updatedAt,
    rowId,
    project.projectId,
    table.id,
  );
};

const persistDelete = async (
  project: ProjectRuntimeSchema,
  table: TableSchema,
  rowId: string,
): Promise<boolean> => {
  const db = await getDb();
  const slug = liveSlugOf(project);
  if (slug) return deletePhysicalRow(db, slug, table, rowId);
  const result = await db.run(
    `DELETE FROM rows_meta WHERE id = ? AND project_id = ? AND table_id = ?`,
    rowId,
    project.projectId,
    table.id,
  );
  return (result.changes ?? 0) > 0;
};

export const buildDataRouter = () => {
  const router = Router({ mergeParams: true });

  router.get("/:tableName", async (req, res, next) => {
    try {
      const ctx = requireActor(req);
      if (!ctx) return res.status(401).json(fail("Yetkisiz.", ErrorCode.UNAUTHORIZED));
      const table = findTable(req);
      if (!table) return res.status(404).json(fail("Tablo bulunamadi.", ErrorCode.NOT_FOUND));
      const perm = evaluatePermission(ctx.actor!, ctx.permissions, table.id, "list");
      if (!perm.allowed) return res.status(403).json(fail("Yetkisiz.", ErrorCode.FORBIDDEN));

      const parsed = parseQuery(req.query as Record<string, unknown>);
      const db = await getDb();
      const slug = liveSlugOf(ctx.project);
      let page: ParsedStoredRow[];
      let total: number;
      if (slug) {
        const result = await listPhysicalRows(db, slug, table, {
          limit: parsed.limit,
          offset: parsed.offset,
          filters: parsed.filters,
          sort: parsed.sort,
        });
        page = result.rows;
        total = result.total;
      } else {
        const all = await db.all<StoredRow[]>(
          `SELECT * FROM rows_meta WHERE project_id = ? AND table_id = ?`,
          ctx.project.projectId,
          table.id,
        );
        const parsedAll = all.map(parseStored);
        const filtered = parsedAll.filter((r) => rowMatchesFilters(r.data, parsed.filters));
        const sorted = sortRows(filtered, parsed.sort);
        page = sorted.slice(parsed.offset, parsed.offset + parsed.limit);
        total = filtered.length;
      }

      const fieldMask = parsed.fields ?? perm.fieldMask ?? null;
      const data = page.map((row) => ({
        ...applyFieldMask(row.data, fieldMask),
        id: row.id,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      }));
      return res.json(
        ok({
          data,
          meta: {
            total,
            limit: parsed.limit,
            offset: parsed.offset,
            hasNext: parsed.offset + parsed.limit < total,
          },
        }),
      );
    } catch (error) {
      return next(error);
    }
  });

  router.get("/:tableName/:rowId", async (req, res, next) => {
    try {
      const ctx = requireActor(req);
      if (!ctx) return res.status(401).json(fail("Yetkisiz.", ErrorCode.UNAUTHORIZED));
      const table = findTable(req);
      if (!table) return res.status(404).json(fail("Tablo bulunamadi.", ErrorCode.NOT_FOUND));
      const perm = evaluatePermission(ctx.actor!, ctx.permissions, table.id, "read");
      if (!perm.allowed) return res.status(403).json(fail("Yetkisiz.", ErrorCode.FORBIDDEN));

      const parsed = await loadOne(ctx.project, table, String(req.params.rowId));
      if (!parsed) return res.status(404).json(fail("Kayit bulunamadi.", ErrorCode.NOT_FOUND));
      return res.json(
        ok({
          ...applyFieldMask(parsed.data, perm.fieldMask),
          id: parsed.id,
          createdAt: parsed.createdAt,
          updatedAt: parsed.updatedAt,
        }),
      );
    } catch (error) {
      return next(error);
    }
  });

  router.post("/:tableName", async (req, res, next) => {
    try {
      const ctx = requireActor(req);
      if (!ctx) return res.status(401).json(fail("Yetkisiz.", ErrorCode.UNAUTHORIZED));
      const table = findTable(req);
      if (!table) return res.status(404).json(fail("Tablo bulunamadi.", ErrorCode.NOT_FOUND));
      const perm = evaluatePermission(ctx.actor!, ctx.permissions, table.id, "create");
      if (!perm.allowed) return res.status(403).json(fail("Yetkisiz.", ErrorCode.FORBIDDEN));

      const body = (req.body ?? {}) as Record<string, unknown>;
      const withDefaults = applyGeneratedColumnDefaults(
        body,
        table.columns,
        "create",
        randomUUID,
      );
      const validation = validateRowForCreate(table, withDefaults);
      if (!validation.ok) return res.status(400).json(fail(validation.error, ErrorCode.VALIDATION));

      const generatedId = validation.data.id;
      const id =
        typeof generatedId === "string" && generatedId.length > 0
          ? generatedId
          : randomUUID();
      const now = new Date().toISOString();
      await persistInsert(ctx.project, table, {
        id,
        data: validation.data,
        createdAt: now,
        updatedAt: now,
      });
      return res.status(201).json(
        ok({
          ...applyFieldMask(validation.data, perm.fieldMask),
          id,
          createdAt: now,
          updatedAt: now,
        }),
      );
    } catch (error) {
      return next(error);
    }
  });

  router.patch("/:tableName/:rowId", async (req, res, next) => {
    try {
      const ctx = requireActor(req);
      if (!ctx) return res.status(401).json(fail("Yetkisiz.", ErrorCode.UNAUTHORIZED));
      const table = findTable(req);
      if (!table) return res.status(404).json(fail("Tablo bulunamadi.", ErrorCode.NOT_FOUND));
      const perm = evaluatePermission(ctx.actor!, ctx.permissions, table.id, "update");
      if (!perm.allowed) return res.status(403).json(fail("Yetkisiz.", ErrorCode.FORBIDDEN));

      const current = await loadOne(ctx.project, table, String(req.params.rowId));
      if (!current) return res.status(404).json(fail("Kayit bulunamadi.", ErrorCode.NOT_FOUND));
      const validation = validateRowForUpdate(
        table,
        applyGeneratedColumnDefaults(
          (req.body ?? {}) as Record<string, unknown>,
          table.columns,
          "update",
          randomUUID,
        ),
      );
      if (!validation.ok) return res.status(400).json(fail(validation.error, ErrorCode.VALIDATION));

      const merged = { ...current.data, ...validation.data };
      const now = new Date().toISOString();
      await persistUpdate(ctx.project, table, current.id, merged, now);
      return res.json(
        ok({
          ...applyFieldMask(merged, perm.fieldMask),
          id: current.id,
          createdAt: current.createdAt,
          updatedAt: now,
        }),
      );
    } catch (error) {
      return next(error);
    }
  });

  router.delete("/:tableName/:rowId", async (req, res, next) => {
    try {
      const ctx = requireActor(req);
      if (!ctx) return res.status(401).json(fail("Yetkisiz.", ErrorCode.UNAUTHORIZED));
      const table = findTable(req);
      if (!table) return res.status(404).json(fail("Tablo bulunamadi.", ErrorCode.NOT_FOUND));
      const perm = evaluatePermission(ctx.actor!, ctx.permissions, table.id, "delete");
      if (!perm.allowed) return res.status(403).json(fail("Yetkisiz.", ErrorCode.FORBIDDEN));

      const current = await loadOne(ctx.project, table, String(req.params.rowId));
      if (!current) return res.status(404).json(fail("Kayit bulunamadi.", ErrorCode.NOT_FOUND));

      const relations = ctx.project.relations ?? [];
      if (relations.length > 0) {
        const rowsByTable = new Map<string, Array<{ id: string; data: Record<string, unknown> }>>();
        for (const t of ctx.project.tables) {
          const all = await loadAll(ctx.project, t);
          rowsByTable.set(
            t.id,
            all.map((r) => ({ id: r.id, data: r.data })),
          );
        }
        const columnsByTable = new Map(ctx.project.tables.map((t) => [t.id, t.columns]));
        const plan = planOnDelete({
          tableId: table.id,
          row: { id: current.id, data: current.data },
          relations: relationsToPlanInput(relations, ctx.project.tables),
          rowsByTable,
          columnsByTable,
        });
        if (!plan.ok) return res.status(409).json(fail(plan.error, ErrorCode.CONFLICT));

        for (const d of plan.deletes) {
          if (d.tableId === table.id) continue;
          const childPerm = evaluatePermission(ctx.actor!, ctx.permissions, d.tableId, "delete");
          if (!childPerm.allowed) {
            return res
              .status(403)
              .json(fail("Bagli kayitlari silmeye yetkiniz yok.", ErrorCode.FORBIDDEN));
          }
        }
        for (const u of plan.updates) {
          const childPerm = evaluatePermission(ctx.actor!, ctx.permissions, u.tableId, "update");
          if (!childPerm.allowed) {
            return res
              .status(403)
              .json(fail("Bagli kayitlari guncellemeye yetkiniz yok.", ErrorCode.FORBIDDEN));
          }
        }

        const db = await getDb();
        const mediaIds = new Set<string>();
        for (const d of plan.deletes) {
          const snap = rowsByTable.get(d.tableId)?.find((r) => r.id === d.rowId);
          if (!snap) continue;
          for (const id of collectMediaFileIdsFromValue(snap.data)) mediaIds.add(id);
        }
        await db.exec("BEGIN");
        try {
          const now = new Date().toISOString();
          for (const u of plan.updates) {
            const child = tableById(ctx.project, u.tableId);
            if (!child) continue;
            const row = await loadOne(ctx.project, child, u.rowId);
            if (!row) continue;
            await persistUpdate(ctx.project, child, u.rowId, { ...row.data, ...u.patch }, now);
          }
          for (const d of plan.deletes) {
            const child = tableById(ctx.project, d.tableId);
            if (!child) continue;
            await persistDelete(ctx.project, child, d.rowId);
          }
          await db.exec("COMMIT");
        } catch (error) {
          await db.exec("ROLLBACK");
          throw error;
        }
        await purgeUnreferencedMediaFiles(ctx.project, [...mediaIds]);
        return res.json(ok(null));
      }

      const deleted = await persistDelete(ctx.project, table, String(req.params.rowId));
      if (!deleted) return res.status(404).json(fail("Kayit bulunamadi.", ErrorCode.NOT_FOUND));
      await purgeUnreferencedMediaFiles(ctx.project, collectMediaFileIdsFromValue(current.data));
      return res.json(ok(null));
    } catch (error) {
      return next(error);
    }
  });

  return router;
};
