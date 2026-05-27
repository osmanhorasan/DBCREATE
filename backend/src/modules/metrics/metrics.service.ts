import promClient from "prom-client";

const register = new promClient.Registry();

promClient.collectDefaultMetrics({ register });

export const httpRequestDuration = new promClient.Histogram({
  name: "http_request_duration_seconds",
  help: "HTTP request duration in seconds",
  labelNames: ["method", "path", "status_code"],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [register],
});

export const httpRequestsTotal = new promClient.Counter({
  name: "http_requests_total",
  help: "Total HTTP requests",
  labelNames: ["method", "path", "status_code"],
  registers: [register],
});

export const dbQueryDuration = new promClient.Histogram({
  name: "db_query_duration_seconds",
  help: "Database query duration in seconds",
  labelNames: ["operation"],
  buckets: [0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1],
  registers: [register],
});

export const dbQueriesTotal = new promClient.Counter({
  name: "db_queries_total",
  help: "Total database queries",
  labelNames: ["operation"],
  registers: [register],
});

export const wsConnectionsActive = new promClient.Gauge({
  name: "ws_connections_active",
  help: "Active WebSocket connections",
  registers: [register],
});

export const getMetrics = async (): Promise<string> => {
  return register.metrics();
};
