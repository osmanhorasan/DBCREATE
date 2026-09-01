import { Router } from "express";
import { z } from "zod";
import { buildPostmanCollection, buildRuntimeOpenApi } from "@dbcreate/runtime-core";
import { getRuntimeSchemaForProject } from "./apiRuntime.schemaResolver";
import {
  RUNTIME_ACTIONS,
  createClient,
  createRole,
  createUser,
  deleteClient,
  deleteRole,
  deleteUser,
  attachSchemaWarnings,
  ensureApiProject,
  listAudit,
  listClients,
  listPermissions,
  listRoles,
  listUsers,
  replacePermissionsForRole,
  revokeClient,
  updateApiProject,
  updateRole,
  updateUser,
} from "./apiRuntime.service";
import { getProjectById } from "../project/project.service";
import { getUserScope } from "../auth/auth.middleware";
import { fail, ok } from "../../shared/response";
import { ErrorCode } from "../../shared/errorCodes";

export const apiRuntimeRouter = Router({ mergeParams: true });

const paramsSchema = z.object({ projectId: z.string().uuid() });

const projectPatchSchema = z.object({
  enabled: z.boolean().optional(),
  slug: z.string().trim().min(2).max(60).optional(),
  basePath: z.string().trim().max(200).nullable().optional(),
  description: z.string().trim().max(500).nullable().optional(),
  rotateSecret: z.boolean().optional(),
});

const ensureProjectAndApi = async (
  projectId: string,
  scope: string | null,
) => {
  const project = await getProjectById(projectId, scope);
  if (!project) return null;
  return ensureApiProject(projectId, project.name);
};

apiRuntimeRouter.get("/", async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const scope = getUserScope(req);
    const apiProject = await ensureProjectAndApi(projectId, scope);
    if (!apiProject) return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));
    return res.json(ok(await attachSchemaWarnings(apiProject)));
  } catch (error) {
    return next(error);
  }
});

apiRuntimeRouter.patch("/", async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const patch = projectPatchSchema.parse(req.body);
    const scope = getUserScope(req);
    const ensured = await ensureProjectAndApi(projectId, scope);
    if (!ensured) return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));

    const result = await updateApiProject(projectId, patch);
    if (!result.ok) {
      if (result.reason === "slug_conflict") {
        return res.status(409).json(fail("Slug zaten kullaniliyor.", ErrorCode.CONFLICT));
      }
      if (result.reason === "publish_failed") {
        return res.status(400).json(fail(result.error ?? "Yayin basarisiz.", ErrorCode.VALIDATION));
      }
      return res.status(404).json(fail("API yapilandirmasi bulunamadi.", ErrorCode.NOT_FOUND));
    }
    return res.json(ok(result.data));
  } catch (error) {
    return next(error);
  }
});

const clientCreateBody = z.object({
  name: z.string().trim().min(1).max(120),
  roleIds: z.array(z.string().uuid()).default([]),
});

apiRuntimeRouter.get("/clients", async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const scope = getUserScope(req);
    const apiProject = await ensureProjectAndApi(projectId, scope);
    if (!apiProject) return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));
    const clients = await listClients(apiProject.id);
    return res.json(ok(clients));
  } catch (error) {
    return next(error);
  }
});

apiRuntimeRouter.post("/clients", async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const body = clientCreateBody.parse(req.body);
    const scope = getUserScope(req);
    const apiProject = await ensureProjectAndApi(projectId, scope);
    if (!apiProject) return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));

    const created = await createClient(apiProject.id, body);
    return res.status(201).json(
      ok({ client: created.client, token: created.plainSecret }),
    );
  } catch (error) {
    return next(error);
  }
});

apiRuntimeRouter.post("/clients/:clientId/revoke", async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const clientId = z.string().uuid().parse(req.params.clientId);
    const scope = getUserScope(req);
    const apiProject = await ensureProjectAndApi(projectId, scope);
    if (!apiProject) return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));

    const result = await revokeClient(apiProject.id, clientId);
    if (!result) return res.status(404).json(fail("Token bulunamadi.", ErrorCode.NOT_FOUND));
    return res.json(ok(null));
  } catch (error) {
    return next(error);
  }
});

apiRuntimeRouter.delete("/clients/:clientId", async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const clientId = z.string().uuid().parse(req.params.clientId);
    const scope = getUserScope(req);
    const apiProject = await ensureProjectAndApi(projectId, scope);
    if (!apiProject) return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));

    const result = await deleteClient(apiProject.id, clientId);
    if (!result) return res.status(404).json(fail("Token bulunamadi.", ErrorCode.NOT_FOUND));
    return res.json(ok(null));
  } catch (error) {
    return next(error);
  }
});

const userCreateBody = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(6).max(120),
  roleIds: z.array(z.string().uuid()).default([]),
});

const userUpdateBody = z.object({
  password: z.string().min(6).max(120).optional(),
  status: z.enum(["active", "disabled"]).optional(),
  roleIds: z.array(z.string().uuid()).optional(),
});

apiRuntimeRouter.get("/users", async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const scope = getUserScope(req);
    const apiProject = await ensureProjectAndApi(projectId, scope);
    if (!apiProject) return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));
    const users = await listUsers(apiProject.id);
    return res.json(ok(users));
  } catch (error) {
    return next(error);
  }
});

apiRuntimeRouter.post("/users", async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const body = userCreateBody.parse(req.body);
    const scope = getUserScope(req);
    const apiProject = await ensureProjectAndApi(projectId, scope);
    if (!apiProject) return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));

    const created = await createUser(apiProject.id, body);
    if (!created.ok) {
      return res.status(409).json(fail("Bu e-posta zaten kayitli.", ErrorCode.CONFLICT));
    }
    return res.status(201).json(ok(created.data));
  } catch (error) {
    return next(error);
  }
});

apiRuntimeRouter.patch("/users/:userId", async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const userId = z.string().uuid().parse(req.params.userId);
    const patch = userUpdateBody.parse(req.body);
    const scope = getUserScope(req);
    const apiProject = await ensureProjectAndApi(projectId, scope);
    if (!apiProject) return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));

    const result = await updateUser(apiProject.id, userId, patch);
    if (!result.ok) return res.status(404).json(fail("Kullanici bulunamadi.", ErrorCode.NOT_FOUND));
    return res.json(ok(result.data));
  } catch (error) {
    return next(error);
  }
});

apiRuntimeRouter.delete("/users/:userId", async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const userId = z.string().uuid().parse(req.params.userId);
    const scope = getUserScope(req);
    const apiProject = await ensureProjectAndApi(projectId, scope);
    if (!apiProject) return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));
    const deleted = await deleteUser(apiProject.id, userId);
    if (!deleted) return res.status(404).json(fail("Kullanici bulunamadi.", ErrorCode.NOT_FOUND));
    return res.json(ok(null));
  } catch (error) {
    return next(error);
  }
});

const roleCreateBody = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).nullable().optional(),
  isDefault: z.boolean().optional(),
});

const roleUpdateBody = roleCreateBody.partial();

apiRuntimeRouter.get("/roles", async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const scope = getUserScope(req);
    const apiProject = await ensureProjectAndApi(projectId, scope);
    if (!apiProject) return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));
    const roles = await listRoles(apiProject.id);
    return res.json(ok(roles));
  } catch (error) {
    return next(error);
  }
});

apiRuntimeRouter.post("/roles", async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const body = roleCreateBody.parse(req.body);
    const scope = getUserScope(req);
    const apiProject = await ensureProjectAndApi(projectId, scope);
    if (!apiProject) return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));
    const result = await createRole(apiProject.id, body);
    if (!result.ok) return res.status(409).json(fail("Ayni isimli rol mevcut.", ErrorCode.CONFLICT));
    return res.status(201).json(ok(result.data));
  } catch (error) {
    return next(error);
  }
});

apiRuntimeRouter.patch("/roles/:roleId", async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const roleId = z.string().uuid().parse(req.params.roleId);
    const body = roleUpdateBody.parse(req.body);
    const scope = getUserScope(req);
    const apiProject = await ensureProjectAndApi(projectId, scope);
    if (!apiProject) return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));
    const result = await updateRole(apiProject.id, roleId, body);
    if (!result.ok) {
      if (result.reason === "duplicate") {
        return res.status(409).json(fail("Ayni isimli rol mevcut.", ErrorCode.CONFLICT));
      }
      return res.status(404).json(fail("Rol bulunamadi.", ErrorCode.NOT_FOUND));
    }
    return res.json(ok(result.data));
  } catch (error) {
    return next(error);
  }
});

apiRuntimeRouter.delete("/roles/:roleId", async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const roleId = z.string().uuid().parse(req.params.roleId);
    const scope = getUserScope(req);
    const apiProject = await ensureProjectAndApi(projectId, scope);
    if (!apiProject) return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));
    const deleted = await deleteRole(apiProject.id, roleId);
    if (!deleted) return res.status(404).json(fail("Rol bulunamadi.", ErrorCode.NOT_FOUND));
    return res.json(ok(null));
  } catch (error) {
    return next(error);
  }
});

const permissionsBody = z.object({
  permissions: z
    .array(
      z.object({
        tableId: z.string().uuid().nullable(),
        action: z.enum(["list", "read", "create", "update", "delete"]),
        conditionJson: z.string().nullable().optional(),
        fieldMaskJson: z.string().nullable().optional(),
      }),
    )
    .default([]),
});

apiRuntimeRouter.get("/permissions", async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const scope = getUserScope(req);
    const apiProject = await ensureProjectAndApi(projectId, scope);
    if (!apiProject) return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));
    const list = await listPermissions(apiProject.id);
    return res.json(ok({ actions: RUNTIME_ACTIONS, permissions: list }));
  } catch (error) {
    return next(error);
  }
});

apiRuntimeRouter.put("/roles/:roleId/permissions", async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const roleId = z.string().uuid().parse(req.params.roleId);
    const body = permissionsBody.parse(req.body);
    const scope = getUserScope(req);
    const apiProject = await ensureProjectAndApi(projectId, scope);
    if (!apiProject) return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));

    const result = await replacePermissionsForRole(
      apiProject.id,
      roleId,
      body.permissions,
    );
    if (!result.ok) return res.status(404).json(fail("Rol bulunamadi.", ErrorCode.NOT_FOUND));
    return res.json(ok(result.data));
  } catch (error) {
    return next(error);
  }
});

const auditQuery = z.object({
  limit: z.coerce.number().int().min(1).max(500).optional(),
  before: z.string().datetime().optional(),
});

const codegenQuery = z.object({
  stack: z.enum(["node-express"]).default("node-express"),
  format: z.enum(["json", "zip"]).default("json"),
});

apiRuntimeRouter.get("/codegen", async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const query = codegenQuery.parse(req.query);
    const scope = getUserScope(req);
    const apiProject = await ensureProjectAndApi(projectId, scope);
    if (!apiProject) return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));

    const { generateBackendProject } = await import("../codegen/codegen.service");
    const result = await generateBackendProject(projectId, query.stack);
    if (!result.ok) {
      if (result.reason === "project_not_found") {
        return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));
      }
      return res.status(400).json(fail("Desteklenmeyen stack.", ErrorCode.VALIDATION));
    }

    if (query.format === "zip") {
      const { buildCodegenZip } = await import("../codegen/codegen.zip");
      const zip = await buildCodegenZip(result.data);
      const filename = `${result.data.slug}-${result.data.stack}.zip`;
      res.setHeader("Content-Type", "application/zip");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${filename}"`,
      );
      return res.send(zip);
    }
    return res.json(ok(result.data));
  } catch (error) {
    return next(error);
  }
});

apiRuntimeRouter.get("/openapi.json", async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const scope = getUserScope(req);
    const apiProject = await ensureProjectAndApi(projectId, scope);
    if (!apiProject) return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));

    const schema = await getRuntimeSchemaForProject(projectId);
    if (!schema) return res.status(404).json(fail("Proje sema bulunamadi.", ErrorCode.NOT_FOUND));

    const doc = buildRuntimeOpenApi(schema, { serverUrl: `/p/${apiProject.slug}` });
    if (req.query.download === "true") {
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${apiProject.slug}-openapi.json"`,
      );
    }
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.send(JSON.stringify(doc, null, 2));
  } catch (error) {
    return next(error);
  }
});

apiRuntimeRouter.get("/postman.json", async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const scope = getUserScope(req);
    const apiProject = await ensureProjectAndApi(projectId, scope);
    if (!apiProject) return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));

    const schema = await getRuntimeSchemaForProject(projectId);
    if (!schema) return res.status(404).json(fail("Proje sema bulunamadi.", ErrorCode.NOT_FOUND));

    const origin = (
      process.env.API_RUNTIME_PUBLIC_URL ||
      `http://127.0.0.1:${process.env.API_RUNTIME_PORT || "3100"}`
    ).replace(/\/$/, "");
    const doc = buildRuntimeOpenApi(schema, {
      serverUrl: `${origin}/p/${apiProject.slug}`,
    });
    const collection = buildPostmanCollection(doc, {
      auth: "runtime",
      collectionId: `runtime-${apiProject.slug}`,
      groupByTag: true,
    });
    if (req.query.download === "true") {
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${apiProject.slug}-postman-collection.json"`,
      );
    }
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.send(JSON.stringify(collection, null, 2));
  } catch (error) {
    return next(error);
  }
});

apiRuntimeRouter.get("/audit", async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const query = auditQuery.parse(req.query);
    const scope = getUserScope(req);
    const apiProject = await ensureProjectAndApi(projectId, scope);
    if (!apiProject) return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));

    const list = await listAudit(apiProject.id, {
      limit: query.limit ?? 50,
      ...(query.before !== undefined ? { before: query.before } : {}),
    });
    return res.json(ok(list));
  } catch (error) {
    return next(error);
  }
});
