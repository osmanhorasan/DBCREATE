import { Router } from "express";
import { z } from "zod";
import {
  adminFieldOverrideUpsertSchema,
  adminProjectPatchSchema,
  adminResourcePatchSchema,
} from "./adminRuntime.schema";
import {
  bootstrapResources,
  deleteFieldOverride,
  deleteResource,
  ensureAdminProject,
  getResourceById,
  listFieldOverrides,
  listResources,
  updateAdminProject,
  updateResource,
  upsertFieldOverride,
} from "./adminRuntime.service";
import { getProjectById } from "../project/project.service";
import { getUserScope } from "../auth/auth.middleware";
import { fail, ok } from "../../shared/response";

export const adminRuntimeRouter = Router({ mergeParams: true });

const projectParamsSchema = z.object({ projectId: z.string().uuid() });
const resourceParamsSchema = projectParamsSchema.extend({
  resourceId: z.string().uuid(),
});
const overrideParamsSchema = resourceParamsSchema.extend({
  overrideId: z.string().uuid(),
});

const ensureProjectAndAdmin = async (
  projectId: string,
  scope: string | null,
) => {
  const project = await getProjectById(projectId, scope);
  if (!project) return null;
  return ensureAdminProject(projectId, project.name);
};

adminRuntimeRouter.get("/", async (req, res, next) => {
  try {
    const { projectId } = projectParamsSchema.parse(req.params);
    const scope = getUserScope(req);
    const adminProject = await ensureProjectAndAdmin(projectId, scope);
    if (!adminProject) return res.status(404).json(fail("Proje bulunamadi."));
    return res.json(ok(adminProject));
  } catch (error) {
    return next(error);
  }
});

adminRuntimeRouter.patch("/", async (req, res, next) => {
  try {
    const { projectId } = projectParamsSchema.parse(req.params);
    const patch = adminProjectPatchSchema.parse(req.body);
    const scope = getUserScope(req);
    const ensured = await ensureProjectAndAdmin(projectId, scope);
    if (!ensured) return res.status(404).json(fail("Proje bulunamadi."));

    const result = await updateAdminProject(projectId, patch);
    if (!result.ok) {
      if (result.reason === "slug_conflict") {
        return res.status(409).json(fail("Slug zaten kullaniliyor."));
      }
      return res.status(404).json(fail("Admin yapilandirmasi bulunamadi."));
    }
    return res.json(ok(result.data));
  } catch (error) {
    return next(error);
  }
});

adminRuntimeRouter.post("/bootstrap", async (req, res, next) => {
  try {
    const { projectId } = projectParamsSchema.parse(req.params);
    const scope = getUserScope(req);
    const adminProject = await ensureProjectAndAdmin(projectId, scope);
    if (!adminProject) return res.status(404).json(fail("Proje bulunamadi."));
    const resources = await bootstrapResources(adminProject.id, projectId);
    return res.json(ok(resources));
  } catch (error) {
    return next(error);
  }
});

adminRuntimeRouter.get("/resources", async (req, res, next) => {
  try {
    const { projectId } = projectParamsSchema.parse(req.params);
    const scope = getUserScope(req);
    const adminProject = await ensureProjectAndAdmin(projectId, scope);
    if (!adminProject) return res.status(404).json(fail("Proje bulunamadi."));
    const resources = await listResources(adminProject.id);
    return res.json(ok(resources));
  } catch (error) {
    return next(error);
  }
});

adminRuntimeRouter.patch("/resources/:resourceId", async (req, res, next) => {
  try {
    const { projectId, resourceId } = resourceParamsSchema.parse(req.params);
    const patch = adminResourcePatchSchema.parse(req.body);
    const scope = getUserScope(req);
    const adminProject = await ensureProjectAndAdmin(projectId, scope);
    if (!adminProject) return res.status(404).json(fail("Proje bulunamadi."));

    const updated = await updateResource(adminProject.id, resourceId, patch);
    if (!updated) return res.status(404).json(fail("Kaynak bulunamadi."));
    return res.json(ok(updated));
  } catch (error) {
    return next(error);
  }
});

adminRuntimeRouter.delete("/resources/:resourceId", async (req, res, next) => {
  try {
    const { projectId, resourceId } = resourceParamsSchema.parse(req.params);
    const scope = getUserScope(req);
    const adminProject = await ensureProjectAndAdmin(projectId, scope);
    if (!adminProject) return res.status(404).json(fail("Proje bulunamadi."));

    const removed = await deleteResource(adminProject.id, resourceId);
    if (!removed) return res.status(404).json(fail("Kaynak bulunamadi."));
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
});

adminRuntimeRouter.get(
  "/resources/:resourceId/fields",
  async (req, res, next) => {
    try {
      const { projectId, resourceId } = resourceParamsSchema.parse(req.params);
      const scope = getUserScope(req);
      const adminProject = await ensureProjectAndAdmin(projectId, scope);
      if (!adminProject) return res.status(404).json(fail("Proje bulunamadi."));

      const resource = await getResourceById(adminProject.id, resourceId);
      if (!resource) return res.status(404).json(fail("Kaynak bulunamadi."));

      const fields = await listFieldOverrides(resource.id);
      return res.json(ok(fields));
    } catch (error) {
      return next(error);
    }
  },
);

adminRuntimeRouter.put(
  "/resources/:resourceId/fields",
  async (req, res, next) => {
    try {
      const { projectId, resourceId } = resourceParamsSchema.parse(req.params);
      const data = adminFieldOverrideUpsertSchema.parse(req.body);
      const scope = getUserScope(req);
      const adminProject = await ensureProjectAndAdmin(projectId, scope);
      if (!adminProject) return res.status(404).json(fail("Proje bulunamadi."));

      const resource = await getResourceById(adminProject.id, resourceId);
      if (!resource) return res.status(404).json(fail("Kaynak bulunamadi."));

      const result = await upsertFieldOverride(resource.id, data);
      if (!result.ok) {
        return res
          .status(400)
          .json(fail("Kolon bu kaynaga ait degil."));
      }
      return res.json(ok(result.data));
    } catch (error) {
      return next(error);
    }
  },
);

const codegenQuery = z.object({
  stack: z.enum(["react-vite"]).default("react-vite"),
  format: z.enum(["json", "zip"]).default("json"),
});

adminRuntimeRouter.get("/codegen", async (req, res, next) => {
  try {
    const { projectId } = projectParamsSchema.parse(req.params);
    const query = codegenQuery.parse(req.query);
    const scope = getUserScope(req);
    const ensured = await ensureProjectAndAdmin(projectId, scope);
    if (!ensured) return res.status(404).json(fail("Proje bulunamadi."));

    const { generateAdminProject, buildAdminCodegenZip } = await import(
      "../adminCodegen/adminCodegen.service"
    );
    const result = await generateAdminProject(projectId, query.stack);
    if (!result.ok) {
      if (result.reason === "project_not_found") {
        return res.status(404).json(fail("Admin paneli bulunamadi."));
      }
      return res.status(400).json(fail("Desteklenmeyen stack."));
    }

    if (query.format === "zip") {
      const zip = await buildAdminCodegenZip(result.data);
      const filename = `${result.data.slug}-admin-${result.data.stack}.zip`;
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

adminRuntimeRouter.delete(
  "/resources/:resourceId/fields/:overrideId",
  async (req, res, next) => {
    try {
      const { projectId, resourceId, overrideId } =
        overrideParamsSchema.parse(req.params);
      const scope = getUserScope(req);
      const adminProject = await ensureProjectAndAdmin(projectId, scope);
      if (!adminProject) return res.status(404).json(fail("Proje bulunamadi."));

      const resource = await getResourceById(adminProject.id, resourceId);
      if (!resource) return res.status(404).json(fail("Kaynak bulunamadi."));

      const removed = await deleteFieldOverride(resource.id, overrideId);
      if (!removed) return res.status(404).json(fail("Override bulunamadi."));
      return res.status(204).end();
    } catch (error) {
      return next(error);
    }
  },
);
