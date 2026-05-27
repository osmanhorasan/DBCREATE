import { Router } from "express";
import { z } from "zod";
import {
  createColumn,
  createIndex,
  createRelation,
  createTable,
  deleteColumn,
  deleteIndex,
  deleteRelation,
  deleteTable,
  getColumnById,
  getIndexById,
  getRelationById,
  getTableById,
  listIndexes,
  listColumns,
  listRelations,
  listTables,
  updateRelation,
  updateIndex,
  updateColumn,
  updateTable,
} from "./schema.service";
import {
  createColumnSchema,
  createIndexSchema,
  createRelationSchema,
  createTableSchema,
  paramsColumnSchema,
  paramsIndexSchema,
  paramsProjectSchema,
  paramsRelationSchema,
  paramsTableSchema,
  updateColumnSchema,
  updateIndexSchema,
  updateRelationSchema,
  updateTableSchema,
} from "./schema.schema";
import { fail, ok } from "../../shared/response";
import { ErrorCode } from "../../shared/errorCodes";
import { requireProjectRole } from "../project/project.middleware";

import {
  listValidations,
  getValidation,
  createValidation,
  updateValidation,
  deleteValidation,
} from "../validation/validation.service";
import { createValidationSchema, updateValidationSchema } from "../validation/validation.schema";

export const schemaRouter = Router({ mergeParams: true });

schemaRouter.get("/", async (req, res, next) => {
  try {
    const { projectId } = paramsProjectSchema.parse(req.params);
    const data = await listTables(projectId);
    res.json({ ok: true, data });
  } catch (error) {
    next(error);
  }
});

schemaRouter.post("/", requireProjectRole("admin", "editor"), async (req, res, next) => {
  try {
    const { projectId } = paramsProjectSchema.parse(req.params);
    const body = createTableSchema.parse(req.body);
    const result = await createTable(projectId, body.name);

    if (!result.ok) {
      return res.status(404).json({ ok: false, error: "Proje bulunamadi.", code: ErrorCode.NOT_FOUND });
    }

    return res.status(201).json({ ok: true, data: result.data });
  } catch (error) {
    return next(error);
  }
});

schemaRouter.get("/:tableId", async (req, res, next) => {
  try {
    const { projectId, tableId } = paramsTableSchema.parse(req.params);
    const tableRow = await getTableById(projectId, tableId);
    if (!tableRow) {
      return res.status(404).json({ ok: false, error: "Tablo bulunamadi.", code: ErrorCode.NOT_FOUND });
    }
    return res.json({ ok: true, data: tableRow });
  } catch (error) {
    return next(error);
  }
});

schemaRouter.patch("/:tableId", requireProjectRole("admin", "editor"), async (req, res, next) => {
  try {
    const { projectId, tableId } = paramsTableSchema.parse(req.params);
    const body = updateTableSchema.parse(req.body);
    const updated = await updateTable(projectId, tableId, body.name);

    if (!updated) {
      return res.status(404).json({ ok: false, error: "Tablo bulunamadi.", code: ErrorCode.NOT_FOUND });
    }

    const tableRow = await getTableById(projectId, tableId);
    return res.json({ ok: true, data: tableRow });
  } catch (error) {
    return next(error);
  }
});

schemaRouter.delete("/:tableId", requireProjectRole("admin", "editor"), async (req, res, next) => {
  try {
    const { projectId, tableId } = paramsTableSchema.parse(req.params);
    const deleted = await deleteTable(projectId, tableId);

    if (!deleted) {
      return res.status(404).json({ ok: false, error: "Tablo bulunamadi.", code: ErrorCode.NOT_FOUND });
    }

    return res.json({ ok: true });
  } catch (error) {
    return next(error);
  }
});

schemaRouter.get("/:tableId/columns", async (req, res, next) => {
  try {
    const { projectId, tableId } = paramsTableSchema.parse(req.params);
    const data = await listColumns(projectId, tableId);
    return res.json({ ok: true, data });
  } catch (error) {
    return next(error);
  }
});

schemaRouter.post("/:tableId/columns", requireProjectRole("admin", "editor"), async (req, res, next) => {
  try {
    const { projectId, tableId } = paramsTableSchema.parse(req.params);
    const body = createColumnSchema.parse(req.body);
    const result = await createColumn(projectId, tableId, body);

    if (!result.ok) {
      const error = result.reason === "project_not_found" ? "Proje bulunamadi." : "Tablo bulunamadi.";
      return res.status(404).json({ ok: false, error, code: ErrorCode.NOT_FOUND });
    }

    return res.status(201).json({ ok: true, data: result.data });
  } catch (error) {
    return next(error);
  }
});

schemaRouter.get("/:tableId/columns/:columnId", async (req, res, next) => {
  try {
    const { projectId, tableId, columnId } = paramsColumnSchema.parse(req.params);
    const column = await getColumnById(projectId, tableId, columnId);
    if (!column) {
      return res.status(404).json({ ok: false, error: "Alan bulunamadi.", code: ErrorCode.NOT_FOUND });
    }
    return res.json({ ok: true, data: column });
  } catch (error) {
    return next(error);
  }
});

schemaRouter.patch("/:tableId/columns/:columnId", requireProjectRole("admin", "editor"), async (req, res, next) => {
  try {
    const { projectId, tableId, columnId } = paramsColumnSchema.parse(req.params);
    const body = updateColumnSchema.parse(req.body);
    const updated = await updateColumn(projectId, tableId, columnId, body);

    if (!updated) {
      return res.status(404).json({ ok: false, error: "Alan bulunamadi.", code: ErrorCode.NOT_FOUND });
    }

    const column = await getColumnById(projectId, tableId, columnId);
    return res.json({ ok: true, data: column });
  } catch (error) {
    return next(error);
  }
});

schemaRouter.delete("/:tableId/columns/:columnId", requireProjectRole("admin", "editor"), async (req, res, next) => {
  try {
    const { projectId, tableId, columnId } = paramsColumnSchema.parse(req.params);
    const deleted = await deleteColumn(projectId, tableId, columnId);

    if (!deleted) {
      return res.status(404).json({ ok: false, error: "Alan bulunamadi.", code: ErrorCode.NOT_FOUND });
    }

    return res.json({ ok: true });
  } catch (error) {
    return next(error);
  }
});

const paramsValidationSchema = z.object({
  projectId: z.string().uuid(),
  tableId: z.string().uuid(),
  columnId: z.string().uuid(),
});

const paramsValidationByIdSchema = z.object({
  projectId: z.string().uuid(),
  tableId: z.string().uuid(),
  columnId: z.string().uuid(),
  validationId: z.string().uuid(),
});

schemaRouter.get("/:tableId/columns/:columnId/validations", async (req, res, next) => {
  try {
    const { projectId, columnId } = paramsValidationSchema.parse(req.params);
    const rules = await listValidations(projectId, columnId);
    return res.json(ok(rules));
  } catch (error) {
    return next(error);
  }
});

schemaRouter.get("/:tableId/columns/:columnId/validations/:validationId", async (req, res, next) => {
  try {
    const { projectId, validationId } = paramsValidationByIdSchema.parse(req.params);
    const rule = await getValidation(projectId, validationId);
    if (!rule) return res.status(404).json(fail("Validasyon kurali bulunamadi.", ErrorCode.NOT_FOUND));
    return res.json(ok(rule));
  } catch (error) {
    return next(error);
  }
});

schemaRouter.post("/:tableId/columns/:columnId/validations", requireProjectRole("admin", "editor"), async (req, res, next) => {
  try {
    const { projectId, tableId, columnId } = paramsValidationSchema.parse(req.params);
    const body = createValidationSchema.parse(req.body);
    const rule = await createValidation(projectId, tableId, columnId, body);
    if (!rule) return res.status(409).json(fail("Bu kolonda bu tip kural zaten mevcut.", ErrorCode.CONFLICT));
    return res.status(201).json(ok(rule));
  } catch (error) {
    return next(error);
  }
});

schemaRouter.patch("/:tableId/columns/:columnId/validations/:validationId", requireProjectRole("admin", "editor"), async (req, res, next) => {
  try {
    const { projectId, validationId } = paramsValidationByIdSchema.parse(req.params);
    const body = updateValidationSchema.parse(req.body);
    const rule = await updateValidation(projectId, validationId, body);
    if (!rule) return res.status(404).json(fail("Validasyon kurali bulunamadi.", ErrorCode.NOT_FOUND));
    return res.json(ok(rule));
  } catch (error) {
    return next(error);
  }
});

schemaRouter.delete("/:tableId/columns/:columnId/validations/:validationId", requireProjectRole("admin", "editor"), async (req, res, next) => {
  try {
    const { projectId, validationId } = paramsValidationByIdSchema.parse(req.params);
    const deleted = await deleteValidation(projectId, validationId);
    if (!deleted) return res.status(404).json(fail("Validasyon kurali bulunamadi.", ErrorCode.NOT_FOUND));
    return res.json(ok({ deleted: true }));
  } catch (error) {
    return next(error);
  }
});

schemaRouter.get("/:tableId/indexes", async (req, res, next) => {
  try {
    const { projectId, tableId } = paramsTableSchema.parse(req.params);
    const data = await listIndexes(projectId, tableId);
    return res.json({ ok: true, data });
  } catch (error) {
    return next(error);
  }
});

schemaRouter.post("/:tableId/indexes", requireProjectRole("admin", "editor"), async (req, res, next) => {
  try {
    const { projectId, tableId } = paramsTableSchema.parse(req.params);
    const body = createIndexSchema.parse(req.body);
    const result = await createIndex(projectId, tableId, body);
    if (!result.ok) {
      if (result.reason === "project_not_found") {
        return res.status(404).json({ ok: false, error: "Proje bulunamadi.", code: ErrorCode.NOT_FOUND });
      }
      if (result.reason === "table_not_found") {
        return res.status(404).json({ ok: false, error: "Tablo bulunamadi.", code: ErrorCode.NOT_FOUND });
      }
      return res.status(404).json({ ok: false, error: "Kolon bulunamadi.", code: ErrorCode.NOT_FOUND });
    }
    return res.status(201).json({ ok: true, data: result.data });
  } catch (error) {
    return next(error);
  }
});

schemaRouter.get("/:tableId/indexes/:indexId", async (req, res, next) => {
  try {
    const { projectId, tableId, indexId } = paramsIndexSchema.parse(req.params);
    const index = await getIndexById(projectId, tableId, indexId);
    if (!index) {
      return res.status(404).json({ ok: false, error: "Index bulunamadi.", code: ErrorCode.NOT_FOUND });
    }
    return res.json({ ok: true, data: index });
  } catch (error) {
    return next(error);
  }
});

schemaRouter.patch("/:tableId/indexes/:indexId", requireProjectRole("admin", "editor"), async (req, res, next) => {
  try {
    const { projectId, tableId, indexId } = paramsIndexSchema.parse(req.params);
    const body = updateIndexSchema.parse(req.body);
    const result = await updateIndex(projectId, tableId, indexId, body);
    if (!result.ok) {
      if (result.reason === "index_not_found") {
        return res.status(404).json({ ok: false, error: "Index bulunamadi.", code: ErrorCode.NOT_FOUND });
      }
      return res.status(404).json({ ok: false, error: "Kolon bulunamadi.", code: ErrorCode.NOT_FOUND });
    }
    return res.json({ ok: true, data: result.data });
  } catch (error) {
    return next(error);
  }
});

schemaRouter.delete("/:tableId/indexes/:indexId", requireProjectRole("admin", "editor"), async (req, res, next) => {
  try {
    const { projectId, tableId, indexId } = paramsIndexSchema.parse(req.params);
    const deleted = await deleteIndex(projectId, tableId, indexId);
    if (!deleted) {
      return res.status(404).json({ ok: false, error: "Index bulunamadi.", code: ErrorCode.NOT_FOUND });
    }
    return res.json({ ok: true });
  } catch (error) {
    return next(error);
  }
});

schemaRouter.get("/relations/all", async (req, res, next) => {
  try {
    const { projectId } = paramsProjectSchema.parse(req.params);
    const data = await listRelations(projectId);
    return res.json({ ok: true, data });
  } catch (error) {
    return next(error);
  }
});

schemaRouter.post("/relations/all", requireProjectRole("admin", "editor"), async (req, res, next) => {
  try {
    const { projectId } = paramsProjectSchema.parse(req.params);
    const body = createRelationSchema.parse(req.body);
    const result = await createRelation(projectId, body);

    if (!result.ok) {
      if (result.reason === "project_not_found") {
        return res.status(404).json({ ok: false, error: "Proje bulunamadi.", code: ErrorCode.NOT_FOUND });
      }
      if (result.reason === "table_not_found") {
        return res.status(404).json({ ok: false, error: "Tablo bulunamadi.", code: ErrorCode.NOT_FOUND });
      }
      return res.status(404).json({ ok: false, error: "Kolon bulunamadi.", code: ErrorCode.NOT_FOUND });
    }

    return res.status(201).json({ ok: true, data: result.data });
  } catch (error) {
    return next(error);
  }
});

schemaRouter.get("/relations/all/:relationId", async (req, res, next) => {
  try {
    const { projectId, relationId } = paramsRelationSchema.parse(req.params);
    const relation = await getRelationById(projectId, relationId);
    if (!relation) {
      return res.status(404).json({ ok: false, error: "Relation bulunamadi.", code: ErrorCode.NOT_FOUND });
    }
    return res.json({ ok: true, data: relation });
  } catch (error) {
    return next(error);
  }
});

schemaRouter.patch("/relations/all/:relationId", requireProjectRole("admin", "editor"), async (req, res, next) => {
  try {
    const { projectId, relationId } = paramsRelationSchema.parse(req.params);
    const body = updateRelationSchema.parse(req.body);
    const updated = await updateRelation(projectId, relationId, body);
    if (!updated) {
      return res.status(404).json({ ok: false, error: "Relation bulunamadi.", code: ErrorCode.NOT_FOUND });
    }
    const relation = await getRelationById(projectId, relationId);
    return res.json({ ok: true, data: relation });
  } catch (error) {
    return next(error);
  }
});

schemaRouter.delete("/relations/all/:relationId", requireProjectRole("admin", "editor"), async (req, res, next) => {
  try {
    const { projectId, relationId } = paramsRelationSchema.parse(req.params);
    const deleted = await deleteRelation(projectId, relationId);
    if (!deleted) {
      return res.status(404).json({ ok: false, error: "Relation bulunamadi.", code: ErrorCode.NOT_FOUND });
    }
    return res.json({ ok: true });
  } catch (error) {
    return next(error);
  }
});
