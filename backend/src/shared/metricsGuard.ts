import type { Request, Response, NextFunction } from "express";
import { env } from "../config/env";
import { fail } from "./response";
import { ErrorCode } from "./errorCodes";

const isLoopback = (req: Request): boolean => {
  const ip = req.ip ?? req.socket.remoteAddress ?? "";
  return ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1" || ip.endsWith("127.0.0.1");
};

export const allowMetrics = (req: Request): boolean => {
  if (env.metricsToken) {
    const header = req.header("x-metrics-token");
    const bearer = req.header("authorization");
    return header === env.metricsToken || bearer === `Bearer ${env.metricsToken}`;
  }
  if (env.nodeEnv === "production") {
    return isLoopback(req);
  }
  return true;
};

export const requireMetricsAccess = (req: Request, res: Response, next: NextFunction) => {
  if (allowMetrics(req)) return next();
  return res.status(401).json(fail("Metrics yetkisiz.", ErrorCode.UNAUTHORIZED));
};
