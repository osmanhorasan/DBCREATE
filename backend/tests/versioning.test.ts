import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import type { Express } from "express";

let app: Express;

beforeAll(async () => {
  process.env.API_KEY = "test-key";
  process.env.SQLITE_PATH = "./data/test-versioning.db";
  const { createApp } = await import("../src/app");
  app = await createApp();
});

describe("API Versioning", () => {
  it("health check is not versioned", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  it("docs are not versioned", async () => {
    const res = await request(app).get("/api/docs/openapi.json");
    expect(res.status).toBe(200);
  });

  it("project routes work under /api and /api/v1 prefix", async () => {
    const res1 = await request(app)
      .get("/api/projects")
      .set("x-api-key", "test-key");
    const res2 = await request(app)
      .get("/api/v1/projects")
      .set("x-api-key", "test-key");
    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
    expect(res1.body).toEqual(res2.body);
  });

  it("meta routes work under /api/v1 prefix", async () => {
    const res = await request(app)
      .get("/api/v1/meta/types?dialect=sqlite")
      .set("x-api-key", "test-key");
    expect(res.status).toBe(200);
  });

  it("templates routes work under /api/v1 prefix", async () => {
    const res = await request(app)
      .get("/api/v1/templates")
      .set("x-api-key", "test-key");
    expect(res.status).toBe(200);
    // Also check backward compat
    const res2 = await request(app)
      .get("/api/templates")
      .set("x-api-key", "test-key");
    expect(res2.status).toBe(200);
  });
});
