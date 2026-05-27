import type { NextFunction, Request, Response } from "express";
import { projectRepo } from "./project.repo";
import { getUserScope } from "../auth/auth.middleware";
import { fail } from "../../shared/response";
import { ErrorCode } from "../../shared/errorCodes";
import type { ProjectRole } from "../members/members.schema";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      projectRole?: ProjectRole | undefined;
    }
  }
}

export const requireProjectAccess = async (req: Request, res: Response, next: NextFunction) => {
  const rawId = req.params.projectId;
  const projectId = Array.isArray(rawId) ? rawId[0] : rawId;
  if (!projectId) {
    return next();
  }

  const scope = getUserScope(req);
  const project = await projectRepo.getById(projectId, scope);
  if (!project) {
    return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));
  }

  if (req.user?.id) {
    const role = await projectRepo.getRole(projectId, req.user.id);
    if (role) req.projectRole = role as ProjectRole;
  } else {
    req.projectRole = "admin";
  }

  return next();
};

export const requireProjectRole = (...roles: ProjectRole[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.projectRole || !roles.includes(req.projectRole)) {
      return res.status(403).json(fail("Bu islem icin yetkiniz yok.", ErrorCode.FORBIDDEN));
    }
    return next();
  };
};
