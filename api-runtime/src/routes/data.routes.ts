import { randomUUID } from "node:crypto";
import { Router, type Request } from "express";
import {
  applyFieldMask,
  evaluatePermission,
  parseQuery,
  rowMatchesFilters,
  sortRows,
  validateRowForCreate,
  validateRowForUpdate,
} from "@dbcreate/runtime-core";
import { getDb } from "../db";
import { getRuntime } from "../context";
import { fail, ok } from "../response";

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
      if (!ctx) return res.status(401).json(fail("Yetkisiz."));
      const table = findTable(req);
      if (!table) return res.status(404).json(fail("Tablo bulunamadi."));
      const perm = evaluatePermission(ctx.actor!, ctx.permissions, table.id, "list");
      if (!perm.allowed) return res.status(403).json(fail("Yetkisiz."));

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
      const data = page.map((row) => ({
        id: row.id,
        ...applyFieldMask(row.data, fieldMask),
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
      if (!ctx) return res.status(401).json(fail("Yetkisiz."));
      const table = findTable(req);
      if (!table) return res.status(404).json(fail("Tablo bulunamadi."));
      const perm = evaluatePermission(ctx.actor!, ctx.permissions, table.id, "read");
      if (!perm.allowed) return res.status(403).json(fail("Yetkisiz."));

      const db = await getDb();
      const row = await db.get<StoredRow>(
        `SELECT * FROM rows_meta WHERE id = ? AND project_id = ? AND table_id = ?`,
        req.params.rowId,
        ctx.project.projectId,
        table.id,
      );
      if (!row) return res.status(404).json(fail("Kayit bulunamadi."));
      const parsed = parseStored(row);
      return res.json(
        ok({
          id: parsed.id,
          ...applyFieldMask(parsed.data, perm.fieldMask),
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
      if (!ctx) return res.status(401).json(fail("Yetkisiz."));
      const table = findTable(req);
      if (!table) return res.status(404).json(fail("Tablo bulunamadi."));
      const perm = evaluatePermission(ctx.actor!, ctx.permissions, table.id, "create");
      if (!perm.allowed) return res.status(403).json(fail("Yetkisiz."));

      const body = (req.body ?? {}) as Record<string, unknown>;
      const validation = validateRowForCreate(table, body);
      if (!validation.ok) return res.status(400).json(fail(validation.error));

      const db = await getDb();
      const id = randomUUID();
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
          id,
          ...applyFieldMask(validation.data, perm.fieldMask),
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
      if (!ctx) return res.status(401).json(fail("Yetkisiz."));
      const table = findTable(req);
      if (!table) return res.status(404).json(fail("Tablo bulunamadi."));
      const perm = evaluatePermission(ctx.actor!, ctx.permissions, table.id, "update");
      if (!perm.allowed) return res.status(403).json(fail("Yetkisiz."));

      const db = await getDb();
      const current = await db.get<StoredRow>(
        `SELECT * FROM rows_meta WHERE id = ? AND project_id = ? AND table_id = ?`,
        req.params.rowId,
        ctx.project.projectId,
        table.id,
      );
      if (!current) return res.status(404).json(fail("Kayit bulunamadi."));
      const validation = validateRowForUpdate(
        table,
        (req.body ?? {}) as Record<string, unknown>,
      );
      if (!validation.ok) return res.status(400).json(fail(validation.error));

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
          id: current.id,
          ...applyFieldMask(merged, perm.fieldMask),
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
      if (!ctx) return res.status(401).json(fail("Yetkisiz."));
      const table = findTable(req);
      if (!table) return res.status(404).json(fail("Tablo bulunamadi."));
      const perm = evaluatePermission(ctx.actor!, ctx.permissions, table.id, "delete");
      if (!perm.allowed) return res.status(403).json(fail("Yetkisiz."));

      const db = await getDb();
      const result = await db.run(
        `DELETE FROM rows_meta WHERE id = ? AND project_id = ? AND table_id = ?`,
        req.params.rowId,
        ctx.project.projectId,
        table.id,
      );
      if ((result.changes ?? 0) === 0)
        return res.status(404).json(fail("Kayit bulunamadi."));
      return res.json(ok(null));
    } catch (error) {
      return next(error);
    }
  });

  return router;
};
