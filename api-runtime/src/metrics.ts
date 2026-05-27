import type { Request, Response, NextFunction } from "express";

let registered = false;
let httpRequestDuration: {
  observe(labels: Record<string, string>, value: number): void;
} | null = null;
let httpRequestsTotal: {
  inc(labels: Record<string, string>): void;
} | null = null;

function lazyRegister() {
  if (registered) return;
  registered = true;
  try {
    const client = require("prom-client");
    const register = new client.Registry();
    client.collectDefaultMetrics?.({ register });
    httpRequestDuration = new client.Histogram({
      name: "http_request_duration_seconds",
      help: "HTTP request duration in seconds",
      labelNames: ["method", "path", "status"],
      buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
      registers: [register],
    });
    httpRequestsTotal = new client.Counter({
      name: "http_requests_total",
      help: "Total HTTP requests",
      labelNames: ["method", "path", "status"],
      registers: [register],
    });
  } catch {
    // prom-client not available
  }
}

export function metricsMiddleware(req: Request, res: Response, next: NextFunction) {
  if (!registered) lazyRegister();
  if (!httpRequestDuration || !httpRequestsTotal) return next();
  const start = Date.now();
  res.on("finish", () => {
    const duration = (Date.now() - start) / 1000;
    const labels = { method: req.method, path: req.route?.path ?? req.path, status: String(res.statusCode) };
    httpRequestDuration!.observe(labels, duration);
    httpRequestsTotal!.inc(labels);
  });
  next();
}

export async function getMetrics(): Promise<string> {
  try {
    const client = require("prom-client");
    return await client.register.metrics();
  } catch {
    return "# Metrics not available";
  }
}
