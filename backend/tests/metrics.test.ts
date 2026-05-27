import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import { createApp } from "../src/app";

let app: Awaited<ReturnType<typeof createApp>>;

beforeAll(async () => {
  app = await createApp();
});

describe("GET /metrics", () => {
  it("returns prometheus metrics", async () => {
    const res = await request(app).get("/metrics");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("text/plain");
    expect(res.text).toContain("http_requests_total");
    expect(res.text).toContain("http_request_duration_seconds");
    expect(res.text).toContain("db_query_duration_seconds");
    expect(res.text).toContain("db_queries_total");
    expect(res.text).toContain("ws_connections_active");
  });

  it("counts HTTP requests after a request", async () => {
    await request(app).get("/health");
    const res = await request(app).get("/metrics");
    expect(res.text).toContain('http_requests_total{method="GET",path="/health",status_code="200"}');
  });
});
