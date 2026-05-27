import type { NextFunction, Request, Response } from "express";
import { recordAudit } from "./audit.service";

const RESOURCE_PATTERNS: Array<{ regex: RegExp; resource: string; idGroup?: number }> = [
  { regex: /^\/api\/projects\/([^/]+)\/tables\/([^/]+)\/rows\/search$/, resource: "rows.search" },
  { regex: /^\/api\/projects\/([^/]+)\/tables\/([^/]+)\/rows\/bulk$/, resource: "rows.bulk" },
  { regex: /^\/api\/projects\/([^/]+)\/tables\/([^/]+)\/rows\/([^/]+)$/, resource: "row", idGroup: 3 },
  { regex: /^\/api\/projects\/([^/]+)\/tables\/([^/]+)\/rows$/, resource: "rows" },
  {
    regex: /^\/api\/projects\/([^/]+)\/tables\/([^/]+)\/columns\/([^/]+)$/,
    resource: "column",
    idGroup: 3,
  },
  { regex: /^\/api\/projects\/([^/]+)\/tables\/([^/]+)\/columns$/, resource: "columns" },
  {
    regex: /^\/api\/projects\/([^/]+)\/tables\/([^/]+)\/indexes\/([^/]+)$/,
    resource: "index",
    idGroup: 3,
  },
  { regex: /^\/api\/projects\/([^/]+)\/tables\/([^/]+)\/indexes$/, resource: "indexes" },
  {
    regex: /^\/api\/projects\/([^/]+)\/tables\/relations\/all\/([^/]+)$/,
    resource: "relation",
    idGroup: 2,
  },
  { regex: /^\/api\/projects\/([^/]+)\/tables\/relations\/all$/, resource: "relations" },
  { regex: /^\/api\/projects\/([^/]+)\/tables\/([^/]+)$/, resource: "table", idGroup: 2 },
  { regex: /^\/api\/projects\/([^/]+)\/tables$/, resource: "tables" },
  { regex: /^\/api\/projects\/([^/]+)\/snapshots\/([^/]+)$/, resource: "snapshot", idGroup: 2 },
  { regex: /^\/api\/projects\/([^/]+)\/snapshots$/, resource: "snapshots" },
  { regex: /^\/api\/projects\/([^/]+)\/restore$/, resource: "restore" },
  { regex: /^\/api\/projects\/([^/]+)\/export\/(json|csv|sql)$/, resource: "export" },
  { regex: /^\/api\/projects\/([^/]+)$/, resource: "project" },
  { regex: /^\/api\/projects$/, resource: "projects" },
  { regex: /^\/api\/auth\/(login|logout|register|refresh)$/, resource: "auth" },
];

const matchResource = (
  pathname: string,
): { resource: string; projectId: string | null; resourceId: string | null } => {
  for (const pattern of RESOURCE_PATTERNS) {
    const m = pathname.match(pattern.regex);
    if (m) {
      const projectId = pattern.regex.source.includes("/projects/") ? m[1] ?? null : null;
      const resourceId = pattern.idGroup ? m[pattern.idGroup] ?? null : null;
      return { resource: pattern.resource, projectId, resourceId };
    }
  }
  return { resource: "other", projectId: null, resourceId: null };
};

const ACTION_BY_METHOD: Record<string, string> = {
  GET: "read",
  POST: "create",
  PATCH: "update",
  PUT: "update",
  DELETE: "delete",
};

export const auditMiddleware = (req: Request, res: Response, next: NextFunction) => {
  const method = req.method.toUpperCase();
  if (!ACTION_BY_METHOD[method]) return next();
  const pathname = req.path; // capture before Express 5 sub-routers modify req.url
  if (pathname === "/health" || pathname.startsWith("/api/docs")) return next();

  res.on("finish", () => {
    if (res.statusCode >= 400) return;
    if (method === "GET" && !pathname.endsWith("/export/sql")
      && !pathname.endsWith("/export/json") && !pathname.endsWith("/export/csv")) {
      return;
    }

    const action = ACTION_BY_METHOD[method] ?? "other";
    const matched = matchResource(pathname);
    const ip = req.ip ?? req.socket.remoteAddress ?? null;

    void recordAudit({
      userId: req.user?.id ?? null,
      projectId: matched.projectId,
      action,
      resource: matched.resource,
      resourceId: matched.resourceId,
      ip,
      metadata: { method, path: pathname, status: res.statusCode },
      changes: (res.locals as Record<string, unknown>).changes as
        | Array<{ field: string; from: unknown; to: unknown }>
        | undefined,
    });
  });

  return next();
};
