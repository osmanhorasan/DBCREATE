import "dotenv/config";
import express from "express";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import swaggerUi from "swagger-ui-express";
import { ZodError } from "zod";
import { projectRouter } from "./modules/project/project.routes";
import { schemaRouter } from "./modules/schema/schema.routes";
import { dataRouter } from "./modules/data/data.routes";
import { exportRouter } from "./modules/export/export.routes";
import { metaRouter } from "./modules/meta/meta.routes";
import { getDb } from "./db/sqlite";
import { env } from "./config/env";
import { openApiDocument } from "./openapi";
import { ApiError } from "./shared/errors";
import { isSqliteConstraintError } from "./shared/validators";
import { fail } from "./shared/response";

export const createApp = async () => {
  await getDb();

  const app = express();
  const apiKey = env.apiKey;

  app.use(morgan("dev"));
  app.use(
    rateLimit({
      windowMs: 60 * 1000,
      max: 300,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );
  app.use(express.json());

  app.use((req, res, next) => {
    if (req.path === "/health") {
      return next();
    }

    if (!apiKey) {
      return res.status(500).json({
        ...fail("API_KEY tanimli degil. Ortam degiskenine API_KEY ekleyin."),
      });
    }

    const incomingApiKey = req.header("x-api-key");
    if (incomingApiKey !== apiKey) {
      return res.status(401).json(fail("Yetkisiz istek."));
    }

    return next();
  });

  app.get("/", (_req, res) => {
    res.json({
      ok: true,
      message: "No-code DB API hazir.",
      endpoints: [
        "GET /health",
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
        "GET /api/projects/:projectId/tables/relations/all",
        "POST /api/projects/:projectId/tables/relations/all",
        "GET /api/projects/:projectId/export/json",
        "GET /api/projects/:projectId/export/csv",
        "GET /api/projects/:projectId/export/sql?dialect=sqlite&withData=true&dropIfExists=true",
        "GET /api/meta/types?dialect=sqlite",
        "GET /api/meta/relation-actions",
        "GET /api/docs",
      ],
    });
  });

  app.get("/health", (_req, res) => {
    res.json({ ok: true, db: "connected" });
  });
  app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(openApiDocument));

  app.use("/api/projects", projectRouter);
  app.use("/api/projects/:projectId/tables", schemaRouter);
  app.use("/api/projects/:projectId/tables/:tableId/rows", dataRouter);
  app.use("/api/projects/:projectId/export", exportRouter);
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
