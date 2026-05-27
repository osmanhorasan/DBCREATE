import { Router } from "express";
import {
  createConnectionSchema,
  updateConnectionSchema,
  importSchema,
  paramsExternalSchema,
  paramsExternalByIdSchema,
} from "./external.schema";
import {
  listConnections,
  getConnection,
  createConnection,
  updateConnection,
  deleteConnection,
  testConnection,
  introspectConnection,
  importFromExternal,
} from "./external.service";
import { fail, ok } from "../../shared/response";
import { ErrorCode } from "../../shared/errorCodes";

export const externalRouter = Router({ mergeParams: true });

externalRouter.get("/", async (req, res, next) => {
  try {
    const { projectId } = paramsExternalSchema.parse(req.params);
    const data = await listConnections(projectId);
    return res.json(ok(data));
  } catch (error) {
    return next(error);
  }
});

externalRouter.post("/", async (req, res, next) => {
  try {
    const { projectId } = paramsExternalSchema.parse(req.params);
    const body = createConnectionSchema.parse(req.body);
    const conn = await createConnection(projectId, body);
    return res.status(201).json(ok(conn));
  } catch (error) {
    return next(error);
  }
});

externalRouter.get("/:connectionId", async (req, res, next) => {
  try {
    const { projectId, connectionId } = paramsExternalByIdSchema.parse(req.params);
    const conn = await getConnection(projectId, connectionId);
    if (!conn) return res.status(404).json(fail("Baglanti bulunamadi.", ErrorCode.NOT_FOUND));
    return res.json(ok(conn));
  } catch (error) {
    return next(error);
  }
});

externalRouter.patch("/:connectionId", async (req, res, next) => {
  try {
    const { projectId, connectionId } = paramsExternalByIdSchema.parse(req.params);
    const body = updateConnectionSchema.parse(req.body);
    const conn = await updateConnection(projectId, connectionId, body);
    if (!conn) return res.status(404).json(fail("Baglanti bulunamadi.", ErrorCode.NOT_FOUND));
    return res.json(ok(conn));
  } catch (error) {
    return next(error);
  }
});

externalRouter.delete("/:connectionId", async (req, res, next) => {
  try {
    const { projectId, connectionId } = paramsExternalByIdSchema.parse(req.params);
    const deleted = await deleteConnection(projectId, connectionId);
    if (!deleted) return res.status(404).json(fail("Baglanti bulunamadi.", ErrorCode.NOT_FOUND));
    return res.json(ok({ deleted: true }));
  } catch (error) {
    return next(error);
  }
});

externalRouter.post("/:connectionId/test", async (req, res, next) => {
  try {
    const { projectId, connectionId } = paramsExternalByIdSchema.parse(req.params);
    const result = await testConnection(projectId, connectionId);
    if (result === false) {
      const conn = await getConnection(projectId, connectionId);
      if (!conn) return res.status(404).json(fail("Baglanti bulunamadi.", ErrorCode.NOT_FOUND));
      return res.json(ok({ connected: false }));
    }
    return res.json(ok({ connected: true }));
  } catch (error) {
    return next(error);
  }
});

externalRouter.post("/:connectionId/introspect", async (req, res, next) => {
  try {
    const { projectId, connectionId } = paramsExternalByIdSchema.parse(req.params);
    const tables = await introspectConnection(projectId, connectionId);
    if (!tables) return res.status(404).json(fail("Baglanti bulunamadi.", ErrorCode.NOT_FOUND));
    return res.json(ok(tables));
  } catch (error) {
    return next(error);
  }
});

externalRouter.post("/:connectionId/import", async (req, res, next) => {
  try {
    const { projectId, connectionId } = paramsExternalByIdSchema.parse(req.params);
    const body = importSchema.parse(req.body);
    const result = await importFromExternal(projectId, connectionId, body.tableNames);
    if (!result) return res.status(404).json(fail("Baglanti bulunamadi.", ErrorCode.NOT_FOUND));
    return res.json(ok(result));
  } catch (error) {
    return next(error);
  }
});
