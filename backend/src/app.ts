import "dotenv/config";
import express from "express";
import cors from "cors";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import swaggerUi from "swagger-ui-express";
import { ZodError } from "zod";
import { projectRouter } from "./modules/project/project.routes";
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
import { attachUserFromToken } from "./modules/auth/auth.middleware";
import { requireProjectAccess } from "./modules/project/project.middleware";
import { cleanupExpiredTokens } from "./modules/auth/auth.service";
import { getDb } from "./db/sqlite";
import { env } from "./config/env";
import { openApiDocument } from "./openapi";
import { ApiError } from "./shared/errors";
import { isSqliteConstraintError } from "./shared/validators";
import { fail } from "./shared/response";

export const createApp = async () => {
  await getDb();
  await cleanupExpiredTokens().catch(() => undefined);

  const app = express();
  const apiKey = env.apiKey;

  app.use(
    cors({
      origin: true,
      credentials: false,
      exposedHeaders: ["Content-Disposition"],
    }),
  );
  app.use(morgan("dev"));
  app.use(
    rateLimit({
      windowMs: 60 * 1000,
      max: 600,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );
  app.use(express.json({ limit: "25mb" }));

  app.use((req, res, next) => {
    if (req.path === "/health" || req.path.startsWith("/api/docs")) {
      return next();
    }

    if (!apiKey) {
      return res.status(500).json(fail("API_KEY tanimli degil. Ortam degiskenine API_KEY ekleyin."));
    }

    const incomingApiKey = req.header("x-api-key");
    if (incomingApiKey !== apiKey) {
      return res.status(401).json(fail("Yetkisiz istek."));
    }

    return next();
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

  app.get("/health", (_req, res) => {
    res.json({ ok: true, db: "connected" });
  });
  app.use("/api/docs", docsRouter);
  app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(openApiDocument));

  app.use("/api/auth", authRouter);
  app.use("/api/templates", templatesRouter);
  app.use("/api/user-templates", userTemplatesRouter);
  app.use("/api/projects/restore", backupRestoreRouter);
  app.use("/api/audit", auditRouter);
  app.use("/api/projects", projectRouter);
  app.use("/api/projects/:projectId/backup", requireProjectAccess, backupExportRouter);
  app.use("/api/projects/:projectId/snapshots", requireProjectAccess, snapshotsRouter);
  app.use(
    "/api/projects/:projectId/tables/from-user-template",
    requireProjectAccess,
    projectFromUserTemplateRouter,
  );
  app.use("/api/projects/:projectId/tables/:tableId/rows", requireProjectAccess, dataRouter);
  app.use("/api/projects/:projectId/tables", requireProjectAccess, schemaRouter);
  app.use("/api/projects/:projectId/export", requireProjectAccess, exportRouter);
  app.use("/api/meta", metaRouter);

  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (error instanceof ApiError) {
      return res.status(error.statusCode).json(fail(error.message));
    }

    if (error instanceof ZodError) {
      return res.status(400).json(fail("Validation hatasi.", error.issues));
    }

    if (isSqliteConstraintError(error)) {
      return res.status(409).json(fail("Conflict: benzersizlik veya butunluk kurali ihlali."));
    }

    const message = error instanceof Error ? error.message : "Beklenmeyen hata.";
    return res.status(500).json(fail(message));
  });

  return app;
};
