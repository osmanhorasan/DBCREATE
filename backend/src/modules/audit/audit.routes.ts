import { Router } from "express";
import { z } from "zod";
import { getAuditStats, listAudit } from "./audit.service";
import { getUserScope } from "../auth/auth.middleware";
import { fail, ok } from "../../shared/response";
import { ErrorCode } from "../../shared/errorCodes";
import { getDb } from "../../db/sqlite";

export const auditRouter = Router();

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(500).optional(),
  offset: z.coerce.number().int().min(0).optional(),
  projectId: z.string().uuid().optional(),
  resource: z.string().trim().min(1).optional(),
  action: z.string().trim().min(1).optional(),
});

const statsQuerySchema = z.object({
  windowDays: z.coerce.number().int().min(1).max(90).optional(),
  topN: z.coerce.number().int().min(1).max(20).optional(),
});

auditRouter.get("/stats", async (req, res, next) => {
  try {
    const query = statsQuerySchema.parse(req.query);
    const scope = getUserScope(req);
    if (!scope) {
      return res.status(401).json(fail("Audit istatistikleri icin token gerekli.", ErrorCode.UNAUTHORIZED));
    }
    const result = await getAuditStats({
      userId: scope,
      ...(query.windowDays ? { windowDays: query.windowDays } : {}),
      ...(query.topN ? { topN: query.topN } : {}),
    });
    return res.json(ok(result));
  } catch (error) {
    return next(error);
  }
});

auditRouter.get("/", async (req, res, next) => {
  try {
    const query = querySchema.parse(req.query);
    const scope = getUserScope(req);
    if (!scope) {
      return res.status(401).json(fail("Audit log icin token gerekli.", ErrorCode.UNAUTHORIZED));
    }
    const result = await listAudit({
      userId: scope,
      projectId: query.projectId ?? null,
      ...(query.resource ? { resource: query.resource } : {}),
      ...(query.action ? { action: query.action } : {}),
      limit: query.limit ?? 50,
      offset: query.offset ?? 0,
    });
    return res.json({ ...ok(result.data), meta: result.meta });
  } catch (error) {
    return next(error);
  }
});

const diffParamsSchema = z.object({ entryId: z.string().uuid() });

auditRouter.get("/:entryId/diff", async (req, res, next) => {
  try {
    const { entryId } = diffParamsSchema.parse(req.params);
    const scope = getUserScope(req);
    if (!scope) {
      return res.status(401).json(fail("Diff icin token gerekli.", ErrorCode.UNAUTHORIZED));
    }
    const db = await getDb();
    const row = await db.get<{ changes_json: string | null }>(
      "SELECT changes_json FROM audit_logs WHERE id = ? AND user_id = ?",
      entryId,
      scope,
    );
    if (!row) return res.status(404).json(fail("Audit kaydi bulunamadi.", ErrorCode.NOT_FOUND));
    const changes = row.changes_json ? (JSON.parse(row.changes_json) as Array<{ field: string; from: unknown; to: unknown }>) : null;
    return res.json(ok(changes));
  } catch (error) {
    return next(error);
  }
});
