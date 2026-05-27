import { Router } from "express";
import { z } from "zod";
import {
  createProject,
  deleteProject,
  getProjectById,
  listProjects,
  updateProjectName,
} from "./project.service";
import { createProjectSchema, updateProjectSchema } from "./project.schema";
import { getUserScope } from "../auth/auth.middleware";
import { fail, ok } from "../../shared/response";
import { ErrorCode } from "../../shared/errorCodes";
import { requireProjectAccess, requireProjectRole } from "./project.middleware";

const paramsSchema = z.object({
  projectId: z.string().uuid(),
});

export const projectRouter = Router();

projectRouter.get("/", async (req, res, next) => {
  try {
    const scope = getUserScope(req);
    const data = await listProjects(scope);
    res.json(ok(data));
  } catch (error) {
    next(error);
  }
});

projectRouter.get("/:projectId", async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const scope = getUserScope(req);
    const project = await getProjectById(projectId, scope);

    if (!project) {
      return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));
    }

    return res.json(ok(project));
  } catch (error) {
    return next(error);
  }
});

projectRouter.post("/", async (req, res, next) => {
  try {
    const body = createProjectSchema.parse(req.body);
    const scope = getUserScope(req);
    const project = await createProject(body.name, scope);
    res.status(201).json(ok(project));
  } catch (error) {
    next(error);
  }
});

projectRouter.patch("/:projectId", requireProjectAccess, requireProjectRole("admin"), async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const body = updateProjectSchema.parse(req.body);
    const scope = getUserScope(req);
    const updated = await updateProjectName(projectId, body.name, scope);

    if (!updated) {
      return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));
    }

    const project = await getProjectById(projectId, scope);
    return res.json(ok(project));
  } catch (error) {
    return next(error);
  }
});

projectRouter.delete("/:projectId", requireProjectAccess, requireProjectRole("admin"), async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const scope = getUserScope(req);
    const deleted = await deleteProject(projectId, scope);

    if (!deleted) {
      return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));
    }

    return res.json(ok(null));
  } catch (error) {
    return next(error);
  }
});
