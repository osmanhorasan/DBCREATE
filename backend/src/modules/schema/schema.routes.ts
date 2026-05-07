import { Router } from "express";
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

schemaRouter.post("/", async (req, res, next) => {
  try {
    const { projectId } = paramsProjectSchema.parse(req.params);
    const body = createTableSchema.parse(req.body);
    const result = await createTable(projectId, body.name);

    if (!result.ok) {
      return res.status(404).json({ ok: false, error: "Proje bulunamadi." });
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
      return res.status(404).json({ ok: false, error: "Tablo bulunamadi." });
    }
    return res.json({ ok: true, data: tableRow });
  } catch (error) {
    return next(error);
  }
});

schemaRouter.patch("/:tableId", async (req, res, next) => {
  try {
    const { projectId, tableId } = paramsTableSchema.parse(req.params);
    const body = updateTableSchema.parse(req.body);
    const updated = await updateTable(projectId, tableId, body.name);

    if (!updated) {
      return res.status(404).json({ ok: false, error: "Tablo bulunamadi." });
    }

    const tableRow = await getTableById(projectId, tableId);
    return res.json({ ok: true, data: tableRow });
  } catch (error) {
    return next(error);
  }
});

schemaRouter.delete("/:tableId", async (req, res, next) => {
  try {
    const { projectId, tableId } = paramsTableSchema.parse(req.params);
    const deleted = await deleteTable(projectId, tableId);

    if (!deleted) {
      return res.status(404).json({ ok: false, error: "Tablo bulunamadi." });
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

schemaRouter.post("/:tableId/columns", async (req, res, next) => {
  try {
    const { projectId, tableId } = paramsTableSchema.parse(req.params);
    const body = createColumnSchema.parse(req.body);
    const result = await createColumn(projectId, tableId, body);

    if (!result.ok) {
      const error = result.reason === "project_not_found" ? "Proje bulunamadi." : "Tablo bulunamadi.";
      return res.status(404).json({ ok: false, error });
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
      return res.status(404).json({ ok: false, error: "Alan bulunamadi." });
    }
    return res.json({ ok: true, data: column });
  } catch (error) {
    return next(error);
  }
});

schemaRouter.patch("/:tableId/columns/:columnId", async (req, res, next) => {
  try {
    const { projectId, tableId, columnId } = paramsColumnSchema.parse(req.params);
    const body = updateColumnSchema.parse(req.body);
    const updated = await updateColumn(projectId, tableId, columnId, body);

    if (!updated) {
      return res.status(404).json({ ok: false, error: "Alan bulunamadi." });
    }

    const column = await getColumnById(projectId, tableId, columnId);
    return res.json({ ok: true, data: column });
  } catch (error) {
    return next(error);
  }
});

schemaRouter.delete("/:tableId/columns/:columnId", async (req, res, next) => {
  try {
    const { projectId, tableId, columnId } = paramsColumnSchema.parse(req.params);
    const deleted = await deleteColumn(projectId, tableId, columnId);

    if (!deleted) {
      return res.status(404).json({ ok: false, error: "Alan bulunamadi." });
    }

    return res.json({ ok: true });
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

schemaRouter.post("/:tableId/indexes", async (req, res, next) => {
  try {
    const { projectId, tableId } = paramsTableSchema.parse(req.params);
    const body = createIndexSchema.parse(req.body);
    const result = await createIndex(projectId, tableId, body);
    if (!result.ok) {
      if (result.reason === "project_not_found") {
        return res.status(404).json({ ok: false, error: "Proje bulunamadi." });
      }
      if (result.reason === "table_not_found") {
        return res.status(404).json({ ok: false, error: "Tablo bulunamadi." });
      }
      return res.status(404).json({ ok: false, error: "Kolon bulunamadi." });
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
      return res.status(404).json({ ok: false, error: "Index bulunamadi." });
    }
    return res.json({ ok: true, data: index });
  } catch (error) {
    return next(error);
  }
});

schemaRouter.patch("/:tableId/indexes/:indexId", async (req, res, next) => {
  try {
    const { projectId, tableId, indexId } = paramsIndexSchema.parse(req.params);
    const body = updateIndexSchema.parse(req.body);
    const result = await updateIndex(projectId, tableId, indexId, body);
    if (!result.ok) {
      if (result.reason === "index_not_found") {
        return res.status(404).json({ ok: false, error: "Index bulunamadi." });
      }
      return res.status(404).json({ ok: false, error: "Kolon bulunamadi." });
    }
    return res.json({ ok: true, data: result.data });
  } catch (error) {
    return next(error);
  }
});

schemaRouter.delete("/:tableId/indexes/:indexId", async (req, res, next) => {
  try {
    const { projectId, tableId, indexId } = paramsIndexSchema.parse(req.params);
    const deleted = await deleteIndex(projectId, tableId, indexId);
    if (!deleted) {
      return res.status(404).json({ ok: false, error: "Index bulunamadi." });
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

schemaRouter.post("/relations/all", async (req, res, next) => {
  try {
    const { projectId } = paramsProjectSchema.parse(req.params);
    const body = createRelationSchema.parse(req.body);
    const result = await createRelation(projectId, body);

    if (!result.ok) {
      if (result.reason === "project_not_found") {
        return res.status(404).json({ ok: false, error: "Proje bulunamadi." });
      }
      if (result.reason === "table_not_found") {
        return res.status(404).json({ ok: false, error: "Tablo bulunamadi." });
      }
      return res.status(404).json({ ok: false, error: "Kolon bulunamadi." });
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
      return res.status(404).json({ ok: false, error: "Relation bulunamadi." });
    }
    return res.json({ ok: true, data: relation });
  } catch (error) {
    return next(error);
  }
});

schemaRouter.patch("/relations/all/:relationId", async (req, res, next) => {
  try {
    const { projectId, relationId } = paramsRelationSchema.parse(req.params);
    const body = updateRelationSchema.parse(req.body);
    const updated = await updateRelation(projectId, relationId, body);
    if (!updated) {
      return res.status(404).json({ ok: false, error: "Relation bulunamadi." });
    }
    const relation = await getRelationById(projectId, relationId);
    return res.json({ ok: true, data: relation });
  } catch (error) {
    return next(error);
  }
});

schemaRouter.delete("/relations/all/:relationId", async (req, res, next) => {
  try {
    const { projectId, relationId } = paramsRelationSchema.parse(req.params);
    const deleted = await deleteRelation(projectId, relationId);
    if (!deleted) {
      return res.status(404).json({ ok: false, error: "Relation bulunamadi." });
    }
    return res.json({ ok: true });
  } catch (error) {
    return next(error);
  }
});
