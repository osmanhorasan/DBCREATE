import type { NextFunction, Request, Response } from "express";
import { projectRepo } from "./project.repo";
import { getUserScope } from "../auth/auth.middleware";
import { fail } from "../../shared/response";

export const requireProjectAccess = async (req: Request, res: Response, next: NextFunction) => {
  const rawId = req.params.projectId;
  const projectId = Array.isArray(rawId) ? rawId[0] : rawId;
  if (!projectId) {
    return next();
  }

  const scope = getUserScope(req);
  const project = await projectRepo.getById(projectId, scope);
  if (!project) {
    return res.status(404).json(fail("Proje bulunamadi."));
  }
  return next();
};
