import express, { Router } from "express";
import {
  bulkDeleteRows,
  bulkInsertRows,
  createRow,
  deleteRow,
  formatImportCsv,
  getRowById,
  listRows,
  parseCsvRows,
  searchRows,
  updateRow,
} from "./data.service";
import {
  bulkDeleteSchema,
  bulkRowsSchema,
  createRowSchema,
  importJsonSchema,
  listRowsQuerySchema,
  paramsRowSchema,
  paramsTableRowsSchema,
  searchRowsSchema,
  updateRowSchema,
} from "./data.schema";
import { fail, ok } from "../../shared/response";
import { ErrorCode } from "../../shared/errorCodes";
import { requireProjectRole } from "../project/project.middleware";

export const dataRouter = Router({ mergeParams: true });

const csvParser = express.text({ type: ["text/csv", "text/plain"], limit: "25mb" });

dataRouter.get("/", async (req, res, next) => {
  try {
    const { projectId, tableId } = paramsTableRowsSchema.parse(req.params);
    const query = listRowsQuerySchema.parse(req.query);
    const result = await listRows(projectId, tableId, query.limit ?? 50, query.offset ?? 0, {
      sortBy: query.sortBy,
      sortDir: query.sortDir,
      filterField: query.filterField,
      filterOp: query.filterOp,
      filterValue: query.filterValue,
      cursor: query.cursor,
    });
    return res.json({ ok: true, data: result.data, meta: result.meta });
  } catch (error) {
    return next(error);
  }
});

dataRouter.post("/search", async (req, res, next) => {
  try {
    const { projectId, tableId } = paramsTableRowsSchema.parse(req.params);
    const body = searchRowsSchema.parse(req.body ?? {});
    const result = await searchRows(projectId, tableId, body);
    if (!result.ok) {
      return res.status(404).json(fail(result.error, ErrorCode.NOT_FOUND));
    }
    return res.json({ ok: true, data: result.data, meta: result.meta });
  } catch (error) {
    return next(error);
  }
});

dataRouter.post("/bulk", requireProjectRole("admin", "editor"), async (req, res, next) => {
  try {
    const { projectId, tableId } = paramsTableRowsSchema.parse(req.params);
    const body = bulkRowsSchema.parse(req.body);
    const result = await bulkInsertRows(projectId, tableId, body.rows, body.continueOnError ?? false);
    if (!result.ok) {
      return res.status(400).json(fail(result.error, ErrorCode.VALIDATION));
    }
    if (result.failed.length > 0 && !(body.continueOnError ?? false)) {
      return res.status(400).json(
        fail("Bulk insert validation hatasi.", ErrorCode.VALIDATION, {
          inserted: result.inserted,
          failed: result.failed,
        }),
      );
    }
    return res.status(201).json({
      ok: true,
      data: { inserted: result.inserted, failed: result.failed },
      meta: { insertedCount: result.inserted.length, failedCount: result.failed.length },
    });
  } catch (error) {
    return next(error);
  }
});

dataRouter.post("/bulk-delete", requireProjectRole("admin", "editor"), async (req, res, next) => {
  try {
    const { projectId, tableId } = paramsTableRowsSchema.parse(req.params);
    const body = bulkDeleteSchema.parse(req.body);
    const result = await bulkDeleteRows(projectId, tableId, body.ids);
    return res.json(ok(result));
  } catch (error) {
    return next(error);
  }
});

dataRouter.post(
  "/import",
  requireProjectRole("admin", "editor"),
  csvParser,
  async (req, res, next) => {
    try {
      const { projectId, tableId } = paramsTableRowsSchema.parse(req.params);
      const continueOnError = req.query.continueOnError === "true";
      const formatCsv = req.query.format === "csv";

      let rows: Array<Record<string, unknown>>;
      if (typeof req.body === "string") {
        rows = parseCsvRows(req.body);
      } else {
        const parsed = importJsonSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json(fail("Body 'rows' alani zorunlu.", ErrorCode.VALIDATION));
        }
        rows = parsed.data.rows;
      }

      if (rows.length === 0) {
        return res.status(400).json(fail("Import icin en az 1 satir gerekli.", ErrorCode.VALIDATION));
      }
      if (rows.length > 5000) {
        return res.status(400).json(fail("En fazla 5000 satir import edilebilir.", ErrorCode.VALIDATION));
      }

      const result = await bulkInsertRows(projectId, tableId, rows, continueOnError);
      if (!result.ok) {
        return res.status(400).json(fail(result.error, ErrorCode.VALIDATION));
      }

      if (result.failed.length > 0 && !continueOnError) {
        return res.status(400).json(
          fail("Import validation hatasi.", ErrorCode.VALIDATION, {
            inserted: result.inserted,
            failed: result.failed,
          }),
        );
      }

      if (formatCsv) {
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        return res.status(200).send(formatImportCsv(result.inserted, result.failed));
      }

      return res.status(201).json({
        ok: true,
        data: { inserted: result.inserted, failed: result.failed },
        meta: { insertedCount: result.inserted.length, failedCount: result.failed.length },
      });
    } catch (error) {
      return next(error);
    }
  },
);

dataRouter.post("/", requireProjectRole("admin", "editor"), async (req, res, next) => {
  try {
    const { projectId, tableId } = paramsTableRowsSchema.parse(req.params);
    const body = createRowSchema.parse(req.body);
    const result = await createRow(projectId, tableId, body.data);
    if (!result.ok) {
      const status = "notFound" in result && result.notFound ? 404 : 400;
      const code = status === 404 ? ErrorCode.NOT_FOUND : ErrorCode.VALIDATION;
      return res.status(status).json(fail(result.error, code, "errors" in result ? result.errors : undefined));
    }
    res.locals.changes = Object.entries(body.data).map(([field, to]) => ({
      field,
      from: null,
      to,
    }));
    return res.status(201).json(ok(result.data));
  } catch (error) {
    return next(error);
  }
});

dataRouter.get("/:rowId", async (req, res, next) => {
  try {
    const { projectId, tableId, rowId } = paramsRowSchema.parse(req.params);
    const row = await getRowById(projectId, tableId, rowId);
    if (!row) {
      return res.status(404).json(fail("Satir bulunamadi.", ErrorCode.NOT_FOUND));
    }
    return res.json(ok(row));
  } catch (error) {
    return next(error);
  }
});

dataRouter.patch("/:rowId", requireProjectRole("admin", "editor"), async (req, res, next) => {
  try {
    const { projectId, tableId, rowId } = paramsRowSchema.parse(req.params);
    const body = updateRowSchema.parse(req.body);
    const result = await updateRow(projectId, tableId, rowId, body.data);
    if (!result.ok) {
      const status = "notFound" in result && result.notFound ? 404 : 400;
      const code = status === 404 ? ErrorCode.NOT_FOUND : ErrorCode.VALIDATION;
      return res.status(status).json(fail(result.error, code, "errors" in result ? result.errors : undefined));
    }
    res.locals.changes = Object.entries(body.data).map(([field, to]) => ({
      field,
      from: null,
      to,
    }));
    return res.json(ok(result.data));
  } catch (error) {
    return next(error);
  }
});

dataRouter.delete("/:rowId", requireProjectRole("admin", "editor"), async (req, res, next) => {
  try {
    const { projectId, tableId, rowId } = paramsRowSchema.parse(req.params);
    const result = await deleteRow(projectId, tableId, rowId);
    if (!result.ok) {
      const status =
        "notFound" in result && result.notFound
          ? 404
          : "conflict" in result && result.conflict
            ? 409
            : 400;
      const code =
        status === 404
          ? ErrorCode.NOT_FOUND
          : status === 409
            ? ErrorCode.CONFLICT
            : ErrorCode.VALIDATION;
      return res.status(status).json(fail(result.error, code));
    }
    return res.json(ok({ deleted: result.deleted }));
  } catch (error) {
    return next(error);
  }
});
