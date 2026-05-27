import type { NextFunction, Request, Response } from "express";
import { getRuntimeSchemaBySlug } from "./schema-resolver";
import { verifyJwt } from "./jwt";
import {
  findClientByPrefix,
  findUserById,
  loadActorForClient,
  loadActorForUser,
  loadPermissionsForRoles,
  touchClient,
} from "./auth";
import { verifyPassword } from "./passwords";
import type { RuntimeContext } from "./context";
import { fail } from "./response";
import { ErrorCode } from "./errors";

export const resolveProject = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const raw = req.params.projectSlug;
  const slug = Array.isArray(raw) ? raw[0] : raw;
  if (!slug) return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));
  const project = await getRuntimeSchemaBySlug(slug);
  if (!project) return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));
  if (!project.enabled) {
    return res.status(503).json(fail("API yayinda degil.", ErrorCode.UNAVAILABLE));
  }
  const context: RuntimeContext = {
    project,
    jwtSecret: project.jwtSecret,
    actor: null,
    permissions: [],
  };
  req.runtime = context;
  return next();
};

const tryBearerJwt = async (
  context: RuntimeContext,
  token: string,
): Promise<boolean> => {
  const claims = verifyJwt(token, context.jwtSecret);
  if (!claims) return false;
  if (claims.aud !== context.project.apiProjectId) return false;

  if (claims.kind === "user") {
    const user = await findUserById(context.project.apiProjectId, claims.sub);
    if (!user || user.status !== "active") return false;
    context.actor = await loadActorForUser(user);
    context.permissions = await loadPermissionsForRoles(
      context.project.apiProjectId,
      context.actor.roleIds,
    );
    return true;
  }
  if (claims.kind === "client") {
    const db = (await import("./db")).getDb;
    const row = await (await db()).get<{
      id: string;
      api_project_id: string;
      name: string;
      prefix: string;
      secret_hash: string;
      revoked_at: string | null;
    }>(
      `SELECT id, api_project_id, name, prefix, secret_hash, revoked_at
         FROM api_clients WHERE id = ? AND api_project_id = ?`,
      claims.sub,
      context.project.apiProjectId,
    );
    if (!row || row.revoked_at) return false;
    context.actor = await loadActorForClient(row);
    context.permissions = await loadPermissionsForRoles(
      context.project.apiProjectId,
      context.actor.roleIds,
    );
    return true;
  }
  return false;
};

const tryClientToken = async (
  context: RuntimeContext,
  token: string,
): Promise<boolean> => {
  const dot = token.indexOf(".");
  if (dot < 0) return false;
  const prefix = token.slice(0, dot);
  const secret = token.slice(dot + 1);
  const client = await findClientByPrefix(context.project.apiProjectId, prefix);
  if (!client || client.revoked_at) return false;
  if (!verifyPassword(secret, client.secret_hash)) return false;
  await touchClient(client.id);
  context.actor = await loadActorForClient(client);
  context.permissions = await loadPermissionsForRoles(
    context.project.apiProjectId,
    context.actor.roleIds,
  );
  return true;
};

export const authenticate = async (
  req: Request,
  _res: Response,
  next: NextFunction,
) => {
  if (!req.runtime) return next();
  const header = req.header("authorization") ?? "";
  const xApiToken = req.header("x-api-token") ?? "";

  const bearer = /^Bearer\s+(.+)$/i.exec(header);
  if (bearer && bearer[1]) {
    const token = bearer[1];
    if (await tryBearerJwt(req.runtime, token)) return next();
    if (await tryClientToken(req.runtime, token)) return next();
  }
  if (xApiToken) {
    if (await tryClientToken(req.runtime, xApiToken)) return next();
  }
  return next();
};

export const requireAuth = (req: Request, res: Response, next: NextFunction) => {
  if (!req.runtime?.actor) {
    return res.status(401).json(fail("Yetkisiz.", ErrorCode.UNAUTHORIZED));
  }
  return next();
};

declare global {
  namespace Express {
    interface Request {
      apiVersion?: string | undefined;
    }
  }
}

export const versionMiddleware = (req: Request, _res: Response, next: NextFunction) => {
  req.apiVersion = req.header("Accept-Version") || req.header("X-API-Version") || undefined;
  next();
};
