import { randomUUID } from "node:crypto";
import pino, { type Logger } from "pino";
import pinoHttp, { type HttpLogger } from "pino-http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { env } from "../config/env";

const isProd = env.nodeEnv === "production";

export const logger: Logger = pino({
  level: env.logLevel,
  base: { service: "dbcreate-backend" },
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers['x-api-key']",
      "req.headers['x-metrics-token']",
      "req.headers['x-api-client-token']",
      "*.jwtSecret",
      "*.jwt_secret",
      "*.password",
    ],
    censor: "[redacted]",
  },
  ...(isProd
    ? {}
    : {
        transport: {
          target: "pino-pretty",
          options: {
            colorize: true,
            translateTime: "HH:MM:ss.l",
            singleLine: true,
            ignore: "pid,hostname,service",
          },
        },
      }),
});

export const httpLogger: HttpLogger = pinoHttp({
  logger,
  genReqId: (req: IncomingMessage, res: ServerResponse) => {
    const existing = req.headers["x-request-id"];
    const id = (typeof existing === "string" && existing.length > 0 ? existing : randomUUID());
    res.setHeader("x-request-id", id);
    return id;
  },
  customLogLevel: (_req, res, err) => {
    if (err) return "error";
    if (res.statusCode >= 500) return "error";
    if (res.statusCode >= 400) return "warn";
    return "info";
  },
  customSuccessMessage: (req, res) => `${req.method} ${req.url} -> ${res.statusCode}`,
  customErrorMessage: (req, res, err) =>
    `${req.method} ${req.url} -> ${res.statusCode} (${err.message})`,
  serializers: {
    req: (req: IncomingMessage) => ({
      id: (req as IncomingMessage & { id: string }).id,
      method: req.method,
      url: req.url,
    }),
    res: (res: ServerResponse) => ({
      statusCode: res.statusCode,
    }),
  },
});
