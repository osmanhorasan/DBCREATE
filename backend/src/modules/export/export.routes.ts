import { Router } from "express";
import { exportAsCsv, exportAsJson, exportAsSql } from "./export.service";
import { paramsExportSchema, sqlExportQuerySchema } from "./export.schema";

export const exportRouter = Router({ mergeParams: true });

exportRouter.get("/json", async (req, res, next) => {
  try {
    const { projectId } = paramsExportSchema.parse(req.params);
    const result = await exportAsJson(projectId);
    if (!result.ok) {
      return res.status(404).json({ ok: false, error: "Proje bulunamadi." });
    }
    return res.json({ ok: true, data: result.data });
  } catch (error) {
    return next(error);
  }
});

exportRouter.get("/sql", async (req, res, next) => {
  try {
    const { projectId } = paramsExportSchema.parse(req.params);
    const query = sqlExportQuerySchema.parse(req.query);
    const result = await exportAsSql(
      projectId,
      query.dialect,
      query.withData ?? false,
      query.dropIfExists ?? false,
    );
    if (!result.ok) {
      return res.status(404).json({ ok: false, error: "Proje bulunamadi." });
    }
    if (query.download) {
      const filename = `project-${projectId}-${query.dialect}.sql`;
      res.setHeader("Content-Type", "application/sql; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      return res.send(result.data.sql);
    }
    return res.json({ ok: true, data: result.data });
  } catch (error) {
    return next(error);
  }
});

exportRouter.get("/csv", async (req, res, next) => {
  try {
    const { projectId } = paramsExportSchema.parse(req.params);
    const result = await exportAsCsv(projectId);
    if (!result.ok) {
      return res.status(404).json({ ok: false, error: "Proje bulunamadi." });
    }
    return res.json({ ok: true, data: result.data });
  } catch (error) {
    return next(error);
  }
});
