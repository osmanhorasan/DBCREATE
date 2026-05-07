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

const paramsSchema = z.object({
  projectId: z.string().uuid(),
});

export const projectRouter = Router();

projectRouter.get("/", async (_req, res, next) => {
  try {
    const data = await listProjects();
    res.json({ ok: true, data });
  } catch (error) {
    next(error);
  }
});

projectRouter.get("/:projectId", async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const project = await getProjectById(projectId);

    if (!project) {
      return res.status(404).json({ ok: false, error: "Proje bulunamadi." });
    }

    return res.json({ ok: true, data: project });
  } catch (error) {
    return next(error);
  }
});

projectRouter.post("/", async (req, res, next) => {
  try {
    const body = createProjectSchema.parse(req.body);
    const project = await createProject(body.name);
    res.status(201).json({ ok: true, data: project });
  } catch (error) {
    next(error);
  }
});

projectRouter.patch("/:projectId", async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const body = updateProjectSchema.parse(req.body);
    const updated = await updateProjectName(projectId, body.name);

    if (!updated) {
      return res.status(404).json({ ok: false, error: "Proje bulunamadi." });
    }

    const project = await getProjectById(projectId);
    return res.json({ ok: true, data: project });
  } catch (error) {
    return next(error);
  }
});

projectRouter.delete("/:projectId", async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const deleted = await deleteProject(projectId);

    if (!deleted) {
      return res.status(404).json({ ok: false, error: "Proje bulunamadi." });
    }

    return res.json({ ok: true });
  } catch (error) {
    return next(error);
  }
});
