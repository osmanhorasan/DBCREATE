import { randomUUID } from "node:crypto";
import { Router, type Request } from "express";
import {
  applyFieldMask,
  applyGeneratedColumnDefaults,
  evaluatePermission,
  parseQuery,
  planOnDelete,
  relationsToPlanInput,
  rowMatchesFilters,
  sortRows,
  validateRowForCreate,
  validateRowForUpdate,
} from "@dbcreate/runtime-core";
import { getDb } from "../db";
import { getRuntime } from "../context";
import { fail, ok } from "../response";
import { ErrorCode } from "../errors";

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
      const all = await db.all<StoredRow[]>(
        `SELECT * FROM rows_meta WHERE project_id = ? AND table_id = ?`,
        ctx.project.projectId,
        table.id,
      );
      const parsedAll = all.map(parseStored);
      const filtered = parsedAll.filter((r) => rowMatchesFilters(r.data, parsed.filters));
      const sorted = sortRows(filtered, parsed.sort);
      const page = sorted.slice(parsed.offset, parsed.offset + parsed.limit);

      const fieldMask =
        parsed.fields ?? perm.fieldMask ?? null;
      // System fields (id/createdAt/updatedAt) must override any user-defined
      // columns with the same name — keep them last in the spread order so the
      // canonical rows_meta.id is what clients use for navigation.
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
            total: filtered.length,
            limit: parsed.limit,
            offset: parsed.offset,
            hasNext: parsed.offset + parsed.limit < filtered.length,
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

      const db = await getDb();
      const row = await db.get<StoredRow>(
        `SELECT * FROM rows_meta WHERE id = ? AND project_id = ? AND table_id = ?`,
        req.params.rowId,
        ctx.project.projectId,
        table.id,
      );
      if (!row) return res.status(404).json(fail("Kayit bulunamadi.", ErrorCode.NOT_FOUND));
      const parsed = parseStored(row);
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

      const db = await getDb();
      const generatedId = validation.data.id;
      const id =
        typeof generatedId === "string" && generatedId.length > 0
          ? generatedId
          : randomUUID();
      const now = new Date().toISOString();
      await db.run(
        `INSERT INTO rows_meta (id, project_id, table_id, data_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        id,
        ctx.project.projectId,
        table.id,
        JSON.stringify(validation.data),
        now,
        now,
      );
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

      const db = await getDb();
      const current = await db.get<StoredRow>(
        `SELECT * FROM rows_meta WHERE id = ? AND project_id = ? AND table_id = ?`,
        req.params.rowId,
        ctx.project.projectId,
        table.id,
      );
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

      const merged = { ...JSON.parse(current.data_json), ...validation.data };
      const now = new Date().toISOString();
      await db.run(
        `UPDATE rows_meta SET data_json = ?, updated_at = ? WHERE id = ?`,
        JSON.stringify(merged),
        now,
        current.id,
      );
      return res.json(
        ok({
          ...applyFieldMask(merged, perm.fieldMask),
          id: current.id,
          createdAt: current.created_at,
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

      const db = await getDb();
      const current = await db.get<StoredRow>(
        `SELECT * FROM rows_meta WHERE id = ? AND project_id = ? AND table_id = ?`,
        req.params.rowId,
        ctx.project.projectId,
        table.id,
      );
      if (!current) return res.status(404).json(fail("Kayit bulunamadi.", ErrorCode.NOT_FOUND));

      const relations = ctx.project.relations ?? [];
      if (relations.length > 0) {
        const rowsByTable = new Map<string, Array<{ id: string; data: Record<string, unknown> }>>();
        for (const t of ctx.project.tables) {
          const all = await db.all<StoredRow[]>(
            `SELECT * FROM rows_meta WHERE project_id = ? AND table_id = ?`,
            ctx.project.projectId,
            t.id,
          );
          rowsByTable.set(
            t.id,
            all.map((r) => ({ id: r.id, data: parseStored(r).data })),
          );
        }
        const columnsByTable = new Map(ctx.project.tables.map((t) => [t.id, t.columns]));
        const parsed = parseStored(current);
        const plan = planOnDelete({
          tableId: table.id,
          row: { id: parsed.id, data: parsed.data },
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

        await db.exec("BEGIN");
        try {
          const now = new Date().toISOString();
          for (const u of plan.updates) {
            const row = await db.get<StoredRow>(
              `SELECT * FROM rows_meta WHERE id = ? AND project_id = ? AND table_id = ?`,
              u.rowId,
              ctx.project.projectId,
              u.tableId,
            );
            if (!row) continue;
            const data = { ...parseStored(row).data, ...u.patch };
            await db.run(
              `UPDATE rows_meta SET data_json = ?, updated_at = ? WHERE id = ?`,
              JSON.stringify(data),
              now,
              row.id,
            );
          }
          for (const d of plan.deletes) {
            await db.run(
              `DELETE FROM rows_meta WHERE id = ? AND project_id = ? AND table_id = ?`,
              d.rowId,
              ctx.project.projectId,
              d.tableId,
            );
          }
          await db.exec("COMMIT");
        } catch (error) {
          await db.exec("ROLLBACK");
          throw error;
        }
        return res.json(ok(null));
      }

      const result = await db.run(
        `DELETE FROM rows_meta WHERE id = ? AND project_id = ? AND table_id = ?`,
        req.params.rowId,
        ctx.project.projectId,
        table.id,
      );
      if ((result.changes ?? 0) === 0)
        return res.status(404).json(fail("Kayit bulunamadi.", ErrorCode.NOT_FOUND));
      return res.json(ok(null));
    } catch (error) {
      return next(error);
    }
  });

  return router;
};
