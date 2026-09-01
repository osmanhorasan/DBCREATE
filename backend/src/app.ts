import "dotenv/config";
import express from "express";
import cors from "cors";
import rateLimit from "express-rate-limit";
import swaggerUi from "swagger-ui-express";
import { ZodError } from "zod";
import { httpLogger, logger } from "./shared/logger";
import { metricsMiddleware } from "./modules/metrics/metrics.middleware";
import { getMetrics } from "./modules/metrics/metrics.service";
import { projectRouter } from "./modules/project/project.routes";
import { filesRouter } from "./modules/files/files.routes";
import { schemaRouter } from "./modules/schema/schema.routes";
import { dataRouter } from "./modules/data/data.routes";
import { exportRouter } from "./modules/export/export.routes";
import { metaRouter } from "./modules/meta/meta.routes";
import { authRouter } from "./modules/auth/auth.routes";
import { auditRouter } from "./modules/audit/audit.routes";
import { auditMiddleware } from "./modules/audit/audit.middleware";
import { backupExportRouter, backupRestoreRouter } from "./modules/backup/backup.routes";
import { templatesRouter } from "./modules/templates/templates.routes";
import { snapshotsRouter } from "./modules/snapshots/snapshots.routes";
import { docsRouter } from "./modules/docs/docs.routes";
import {
  userTemplatesRouter,
  projectFromUserTemplateRouter,
} from "./modules/userTemplates/userTemplates.routes";
import { apiRuntimeRouter } from "./modules/apiRuntime/apiRuntime.routes";
import { adminRuntimeRouter } from "./modules/adminRuntime/adminRuntime.routes";
import { adminPublicRouter } from "./modules/adminRuntime/adminRuntime.public.routes";
import { apiKeysRouter } from "./modules/apiKeys/apiKeys.routes";
import { webhooksRouter } from "./modules/webhooks/webhooks.routes";
import { viewsRouter } from "./modules/views/views.routes";
import { externalRouter } from "./modules/external/external.routes";
import { membersRouter } from "./modules/members/members.routes";
import { graphqlRouter } from "./modules/graphql/graphql.routes";
import { pluginsRouter } from "./modules/plugins/plugins.routes";
import { setupOAuth } from "./modules/oauth/oauth.service";
import { oauthRouter } from "./modules/oauth/oauth.routes";
import { findActiveByRawKey, recordKeyUsage } from "./modules/apiKeys/apiKeys.service";
import { getUserById } from "./modules/auth/auth.service";
import { attachUserFromToken } from "./modules/auth/auth.middleware";
import { requireProjectAccess } from "./modules/project/project.middleware";
import { cleanupExpiredTokens } from "./modules/auth/auth.service";
import { getDb } from "./db/sqlite";
import { env } from "./config/env";
import { openApiDocument } from "./openapi";
import { ApiError } from "./shared/errors";
import { isSqliteConstraintError } from "./shared/validators";
import { fail } from "./shared/response";
import { ErrorCode } from "./shared/errorCodes";
import { versionMiddleware } from "./modules/versioning/versioning.middleware";
import { corsOptions } from "./shared/cors";
import { requireMetricsAccess } from "./shared/metricsGuard";

const keyedLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.header("x-api-key") ?? "keyless",
});

const anonymousLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
});

export const createApp = async () => {
  await getDb();
  await cleanupExpiredTokens().catch(() => undefined);

  const app = express();
  setupOAuth();
  const apiKey = env.apiKey;

  app.use(cors(corsOptions()));
  app.use(httpLogger);
  app.use(express.json({ limit: "25mb" }));
  app.use(metricsMiddleware);
  app.use(versionMiddleware);

  app.use((req, res, next) => {
    const p = req.path;
    if (
      p === "/health" ||
      p === "/metrics" ||
      p.startsWith("/api/docs") ||
      p.startsWith("/api/admin-public") ||
      p.startsWith("/api/oauth")
    ) {
      return anonymousLimiter(req, res, next);
    }
    return keyedLimiter(req, res, next);
  });

  app.use(async (req, res, next) => {
    const p = req.path;
    if (
      p === "/health" ||
      p === "/metrics" ||
      p.startsWith("/api/docs") ||
      p.startsWith("/api/admin-public") ||
      p.startsWith("/api/oauth")
    ) {
      return next();
    }

    const incomingApiKey = req.header("x-api-key");
    if (!incomingApiKey) {
      return res.status(401).json(fail("Yetkisiz istek.", ErrorCode.UNAUTHORIZED));
    }

    if (apiKey && incomingApiKey === apiKey) {
      return next();
    }

    try {
      const dbKey = await findActiveByRawKey(incomingApiKey);
      if (dbKey) {
        void recordKeyUsage(dbKey.id);
        if (dbKey.user_id) {
          const owner = await getUserById(dbKey.user_id);
          if (owner) {
            req.user = owner;
          }
        }
        return next();
      }
    } catch {
      // DB lookup hatalari sessiz gec; 401 ile devam et
    }

    if (!apiKey) {
      return res.status(500).json(fail("API_KEY tanimli degil. Ortam degiskenine API_KEY ekleyin.", ErrorCode.INTERNAL));
    }
    return res.status(401).json(fail("Yetkisiz istek.", ErrorCode.UNAUTHORIZED));
  });

  app.use(attachUserFromToken);
  app.use(auditMiddleware);

  app.get("/", (_req, res) => {
    res.json({
      ok: true,
      message: "No-code DB API hazir.",
      endpoints: [
        "GET /health",
        "POST /api/auth/register",
        "POST /api/auth/login",
        "POST /api/auth/logout",
        "POST /api/auth/refresh",
        "GET /api/auth/me",
        "PATCH /api/auth/me/password",
        "GET /api/projects",
        "POST /api/projects",
        "GET /api/projects/:projectId",
        "PATCH /api/projects/:projectId",
        "DELETE /api/projects/:projectId",
        "GET /api/projects/:projectId/tables",
        "POST /api/projects/:projectId/tables",
        "GET /api/projects/:projectId/tables/:tableId/columns",
        "POST /api/projects/:projectId/tables/:tableId/columns",
        "GET /api/projects/:projectId/tables/:tableId/indexes",
        "POST /api/projects/:projectId/tables/:tableId/indexes",
        "POST /api/projects/:projectId/files",
        "GET /api/projects/:projectId/files/:fileId",
        "GET /api/projects/:projectId/tables/:tableId/rows",
        "POST /api/projects/:projectId/tables/:tableId/rows",
        "POST /api/projects/:projectId/tables/:tableId/rows/bulk",
        "POST /api/projects/:projectId/tables/:tableId/rows/bulk-delete",
        "POST /api/projects/:projectId/tables/:tableId/rows/search",
        "GET /api/projects/:projectId/tables/relations/all",
        "POST /api/projects/:projectId/tables/relations/all",
        "GET /api/projects/:projectId/snapshots",
        "POST /api/projects/:projectId/snapshots",
        "GET /api/projects/:projectId/snapshots/:snapshotId/diff?compareTo=current|<id>&dialect=sqlite|postgres|mysql",
        "POST /api/projects/:projectId/snapshots/:snapshotId/restore",
        "GET /api/projects/:projectId/rest-api",
        "PATCH /api/projects/:projectId/rest-api",
        "GET/POST /api/projects/:projectId/rest-api/clients",
        "DELETE /api/projects/:projectId/rest-api/clients/:clientId",
        "POST /api/projects/:projectId/rest-api/clients/:clientId/revoke",
        "GET/POST /api/projects/:projectId/rest-api/users",
        "PATCH/DELETE /api/projects/:projectId/rest-api/users/:userId",
        "GET/POST /api/projects/:projectId/rest-api/roles",
        "PATCH/DELETE /api/projects/:projectId/rest-api/roles/:roleId",
        "GET /api/projects/:projectId/rest-api/permissions",
        "PUT /api/projects/:projectId/rest-api/roles/:roleId/permissions",
        "GET /api/projects/:projectId/rest-api/audit",
        "GET /api/projects/:projectId/rest-api/openapi.json",
        "GET /api/projects/:projectId/rest-api/postman.json",
        "GET /api/projects/:projectId/backup?download=true",
        "POST /api/projects/restore",
        "GET /api/templates",
        "POST /api/templates/projects/from-template",
        "GET /api/user-templates",
        "POST /api/user-templates",
        "DELETE /api/user-templates/:templateId",
        "POST /api/projects/:projectId/tables/from-user-template/:templateId",
        "GET /api/projects/:projectId/export/json",
        "GET /api/projects/:projectId/export/csv?stream=true&download=true&tableId=...",
        "GET /api/projects/:projectId/export/sql?dialect=sqlite&withData=true&dropIfExists=true&stream=true&download=true",
        "GET /api/audit",
        "GET /api/meta/types?dialect=sqlite",
        "GET /api/meta/relation-actions",
        "GET /api/docs",
        "GET /api/docs/openapi.json",
        "GET /api/docs/postman.json",
      ],
    });
  });

  app.get("/health", async (_req, res) => {
    try {
      const db = await getDb();
      await db.get("SELECT 1 AS ok");
      res.json({ ok: true, db: "connected" });
    } catch {
      res.status(503).json({ ok: false, db: "error" });
    }
  });
  app.get("/metrics", requireMetricsAccess, async (_req, res) => {
    try {
      const metrics = await getMetrics();
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.status(200).send(metrics);
    } catch {
      res.status(500).send("Metrics error");
    }
  });
  app.use("/api/docs", docsRouter);
  app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(openApiDocument));
  app.use("/api/admin-public", adminPublicRouter);

  app.use("/api/auth", authRouter);
  app.use("/api/oauth", oauthRouter);

  const v1Router = express.Router();

  v1Router.use("/api-keys", apiKeysRouter);
  v1Router.use("/templates", templatesRouter);
  v1Router.use("/user-templates", userTemplatesRouter);
  v1Router.use("/projects/restore", backupRestoreRouter);
  v1Router.use("/audit", auditRouter);
  v1Router.use("/projects", projectRouter);
  v1Router.use("/projects/:projectId/backup", requireProjectAccess, backupExportRouter);
  v1Router.use("/projects/:projectId/snapshots", requireProjectAccess, snapshotsRouter);
  v1Router.use("/projects/:projectId/webhooks", requireProjectAccess, webhooksRouter);
  v1Router.use("/projects/:projectId/views", requireProjectAccess, viewsRouter);
  v1Router.use("/projects/:projectId/external", requireProjectAccess, externalRouter);
  v1Router.use("/projects/:projectId/members", requireProjectAccess, membersRouter);
  v1Router.use("/projects/:projectId/graphql", requireProjectAccess, graphqlRouter);
  v1Router.use("/projects/:projectId/plugins", requireProjectAccess, pluginsRouter);
  v1Router.use("/projects/:projectId/rest-api", requireProjectAccess, apiRuntimeRouter);
  v1Router.use("/projects/:projectId/admin-panel", requireProjectAccess, adminRuntimeRouter);
  v1Router.use("/projects/:projectId/tables/from-user-template", requireProjectAccess, projectFromUserTemplateRouter);
  v1Router.use("/projects/:projectId/files", requireProjectAccess, filesRouter);
  v1Router.use("/projects/:projectId/tables/:tableId/rows", requireProjectAccess, dataRouter);
  v1Router.use("/projects/:projectId/tables", requireProjectAccess, schemaRouter);
  v1Router.use("/projects/:projectId/export", requireProjectAccess, exportRouter);
  v1Router.use("/meta", metaRouter);

  app.use("/api/v1", v1Router);
  app.use("/api", v1Router);

  app.use((error: unknown, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (error instanceof ApiError) {
      return res.status(error.statusCode).json(fail(error.message, error.code));
    }

    if (error instanceof ZodError) {
      return res.status(400).json(fail("Validation hatasi.", ErrorCode.VALIDATION, error.issues));
    }

    if (isSqliteConstraintError(error)) {
      return res.status(409).json(fail("Conflict: benzersizlik veya butunluk kurali ihlali.", ErrorCode.CONFLICT));
    }

    const message = error instanceof Error ? error.message : "Beklenmeyen hata.";
    logger.error({ err: error, reqId: req.id, path: req.path }, "unhandled-error");
    return res.status(500).json(fail(message, ErrorCode.INTERNAL));
  });

  return app;
};
