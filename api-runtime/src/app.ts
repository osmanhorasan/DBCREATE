import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import rateLimit from "express-rate-limit";
import { ZodError } from "zod";
import { resolveProject, authenticate, versionMiddleware } from "./middleware";
import { buildAuthRouter, buildMeRouter } from "./routes/auth.routes";
import { buildDataRouter } from "./routes/data.routes";
import { buildFilesRouter } from "./routes/files.routes";
import { writeAudit } from "./audit";
import { fail } from "./response";
import { getRuntimeSchemaBySlug } from "./schema-resolver";
import { buildPostmanCollection, buildRuntimeOpenApi } from "@dbcreate/runtime-core";
import swaggerUi from "swagger-ui-express";
import { swaggerUiHtml } from "./swagger-page";
import { env } from "./config";
import { httpLogger, logger } from "./logger";
import { ApiError, ErrorCode } from "./errors";
import { metricsMiddleware, getMetrics } from "./metrics";
import { corsOptions } from "./cors";
import { requireMetricsAccess } from "./metricsGuard";
import { getDb } from "./db";

const auditWrapper = (req: Request, res: Response, next: NextFunction) => {
  const start = Date.now();
  // Snapshot request fields synchronously; Express 5 may detach `req.params`
  // by the time the `finish` event fires.
  const method = req.method;
  const originalUrl = req.originalUrl;
  const ip = req.ip ?? null;
  const userAgent = req.header("user-agent") ?? null;
  const paramsSnapshot = (req.params ?? {}) as Record<string, unknown>;
  const tableName =
    typeof paramsSnapshot.tableName === "string"
      ? (paramsSnapshot.tableName as string)
      : null;

  res.on("finish", () => {
    const runtime = req.runtime;
    if (!runtime) return;
    const duration = Date.now() - start;
    void writeAudit({
      apiProjectId: runtime.project.apiProjectId,
      actorKind: runtime.actor?.kind ?? "anonymous",
      actorId: runtime.actor?.id ?? null,
      actorLabel: runtime.actor?.label ?? null,
      method,
      path: originalUrl,
      tableName,
      action: null,
      statusCode: res.statusCode,
      ip,
      userAgent,
      durationMs: duration,
    }).catch(() => undefined);
  });
  next();
};

export const createRuntimeApp = () => {
  const app = express();
  app.use(cors(corsOptions()));
  app.use(httpLogger);
  app.use(versionMiddleware);
  app.use(metricsMiddleware);
  app.use(
    rateLimit({
      windowMs: 60 * 1000,
      max: 600,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );
  app.use(express.json({ limit: "5mb" }));

  app.get("/health", async (_req, res) => {
    try {
      const db = await getDb();
      await db.get("SELECT 1 AS ok");
      res.json({ ok: true, runtime: "ok", db: "connected" });
    } catch {
      res.status(503).json({ ok: false, runtime: "error", db: "error" });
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
  app.get("/", (_req, res) => {
    res.json({
      ok: true,
      message: "DBCreate API Runtime",
      endpoints: [
        "GET /health",
        "GET /openapi/:projectSlug.json",
        "GET /postman/:projectSlug.json",
        "GET /docs/:projectSlug",
        "POST /p/:projectSlug/auth/login",
        "POST /p/:projectSlug/auth/refresh",
        "GET /p/:projectSlug/me",
        "GET/POST /p/:projectSlug/files",
        "GET /p/:projectSlug/files/:fileId",
        "GET/POST /p/:projectSlug/:tableName",
        "GET/PATCH/DELETE /p/:projectSlug/:tableName/:rowId",
      ],
    });
  });

  app.get("/openapi/:projectSlug.json", async (req, res, next) => {
    try {
      const slug = req.params.projectSlug;
      const project = await getRuntimeSchemaBySlug(slug);
      if (!project) return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));
      const doc = buildRuntimeOpenApi(project, { serverUrl: `/p/${slug}` });
      if (req.query.download === "true") {
        res.setHeader(
          "Content-Disposition",
          `attachment; filename="${slug}-openapi.json"`,
        );
      }
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      return res.send(JSON.stringify(doc, null, 2));
    } catch (error) {
      return next(error);
    }
  });

  app.get("/postman/:projectSlug.json", async (req, res, next) => {
    try {
      const slug = req.params.projectSlug;
      const project = await getRuntimeSchemaBySlug(slug);
      if (!project) return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));
      const host = env.host === "0.0.0.0" || env.host === "::" ? "127.0.0.1" : env.host;
      const origin = `http://${host}:${env.port}`;
      const doc = buildRuntimeOpenApi(project, { serverUrl: `${origin}/p/${slug}` });
      const collection = buildPostmanCollection(doc, {
        auth: "runtime",
        collectionId: `runtime-${slug}`,
        groupByTag: true,
      });
      if (req.query.download === "true") {
        res.setHeader(
          "Content-Disposition",
          `attachment; filename="${slug}-postman-collection.json"`,
        );
      }
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      return res.send(JSON.stringify(collection, null, 2));
    } catch (error) {
      return next(error);
    }
  });

  app.use("/docs", swaggerUi.serve);
  app.get("/docs/:projectSlug", async (req, res, next) => {
    try {
      const slug = req.params.projectSlug;
      const project = await getRuntimeSchemaBySlug(slug);
      if (!project) return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      return res.send(
        swaggerUiHtml({
          title: `${slug} REST API`,
          specUrl: `/openapi/${encodeURIComponent(slug)}.json`,
        }),
      );
    } catch (error) {
      return next(error);
    }
  });

  app.use(
    "/p/:projectSlug",
    resolveProject,
    authenticate,
    auditWrapper,
    (() => {
      const router = express.Router({ mergeParams: true });
      router.use("/auth", buildAuthRouter());
      router.use(buildMeRouter());
      router.use("/files", buildFilesRouter());
      router.use(buildDataRouter());
      return router;
    })(),
  );

  app.use((error: unknown, req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof ApiError) {
      return res.status(error.statusCode).json(fail(error.message, error.code));
    }
    if (error instanceof ZodError) {
      return res.status(400).json(fail("Validation hatasi.", ErrorCode.VALIDATION, error.issues));
    }
    const message = error instanceof Error ? error.message : "Beklenmeyen hata.";
    logger.error({ err: error, reqId: req.id, path: req.path }, "unhandled-error");
    return res.status(500).json(fail(message, ErrorCode.INTERNAL));
  });

  return app;
};
