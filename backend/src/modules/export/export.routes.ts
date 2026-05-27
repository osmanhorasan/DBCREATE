import { Router } from "express";
import { exportAsCsv, exportAsJson, exportAsSql, streamCsvExport, streamSqlExport } from "./export.service";
import { csvExportQuerySchema, paramsExportSchema, sqlExportQuerySchema } from "./export.schema";
import { ErrorCode } from "../../shared/errorCodes";

export const exportRouter = Router({ mergeParams: true });

exportRouter.get("/json", async (req, res, next) => {
  try {
    const { projectId } = paramsExportSchema.parse(req.params);
    const result = await exportAsJson(projectId);
    if (!result.ok) {
      return res.status(404).json({ ok: false, error: "Proje bulunamadi.", code: ErrorCode.NOT_FOUND });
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
    const withData = query.withData ?? false;
    const dropIfExists = query.dropIfExists ?? false;

    if (query.stream) {
      try {
        const filename = `project-${projectId}-${query.dialect}.sql`;
        res.setHeader("Content-Type", "application/sql; charset=utf-8");
        if (query.download) {
          res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
        }
        res.setHeader("Transfer-Encoding", "chunked");
        for await (const chunk of streamSqlExport(projectId, query.dialect, withData, dropIfExists)) {
          res.write(chunk);
        }
        return res.end();
      } catch (error) {
        if (error instanceof Error && error.message === "project_not_found") {
          return res.status(404).json({ ok: false, error: "Proje bulunamadi.", code: ErrorCode.NOT_FOUND });
        }
        throw error;
      }
    }

    const result = await exportAsSql(projectId, query.dialect, withData, dropIfExists);
    if (!result.ok) {
      return res.status(404).json({ ok: false, error: "Proje bulunamadi.", code: ErrorCode.NOT_FOUND });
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
    const query = csvExportQuerySchema.parse(req.query);

    if (query.stream) {
      try {
        const filename = query.tableId
          ? `project-${projectId}-${query.tableId}.csv`
          : `project-${projectId}.csv`;
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        if (query.download) {
          res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
        }
        res.setHeader("Transfer-Encoding", "chunked");
        for await (const chunk of streamCsvExport(projectId, query.tableId)) {
          res.write(chunk);
        }
        return res.end();
      } catch (error) {
        if (error instanceof Error && error.message === "project_not_found") {
          return res.status(404).json({ ok: false, error: "Proje bulunamadi.", code: ErrorCode.NOT_FOUND });
        }
        throw error;
      }
    }

      const result = await exportAsCsv(projectId);
    if (!result.ok) {
      return res.status(404).json({ ok: false, error: "Proje bulunamadi.", code: ErrorCode.NOT_FOUND });
    }
    return res.json({ ok: true, data: result.data });
  } catch (error) {
    return next(error);
  }
});
