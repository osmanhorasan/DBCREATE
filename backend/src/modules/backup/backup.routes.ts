import { Router } from "express";
import { z } from "zod";
import { buildBackup, restoreBackup, BackupPayload } from "./backup.service";
import { getUserScope } from "../auth/auth.middleware";
import { fail, ok } from "../../shared/response";
import { ErrorCode } from "../../shared/errorCodes";

const paramsSchema = z.object({ projectId: z.string().uuid() });
const restoreBodySchema = z.object({
  payload: z.unknown(),
  newName: z.string().trim().min(1).max(120).optional(),
});

export const backupExportRouter = Router({ mergeParams: true });

backupExportRouter.get("/", async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const scope = getUserScope(req);
    const backup = await buildBackup(projectId, scope);
    if (!backup) return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));

    if (req.query.download === "true" || req.query.download === "1") {
      const filename = `backup-${projectId}.json`;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      return res.send(JSON.stringify(backup, null, 2));
    }
    return res.json(ok(backup));
  } catch (error) {
    return next(error);
  }
});

export const backupRestoreRouter = Router();

backupRestoreRouter.post("/", async (req, res, next) => {
  try {
    const body = restoreBodySchema.parse(req.body);
    const scope = getUserScope(req);
    const result = await restoreBackup(
      body.payload as BackupPayload,
      scope,
      body.newName,
    );
    if (!result.ok) {
      return res.status(400).json(fail("Geri yukleme basarisiz: desteklenmeyen surum.", ErrorCode.VALIDATION));
    }
    return res.status(201).json(ok(result.data));
  } catch (error) {
    return next(error);
  }
});
