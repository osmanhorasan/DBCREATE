import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";

const API_KEY = "test-key";

describe("Rate limiting", () => {
  let api: request.SuperTest<request.Test>;

  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    process.env.API_KEY = API_KEY;
    process.env.SQLITE_PATH = "./data/test-rate-limit.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);
  });

  it("returns rate-limit headers on anonymous (health) endpoint", async () => {
    const res = await api.get("/health");
    expect(res.status).toBe(200);
    expect(res.headers["ratelimit-limit"]).toBe("60");
    expect(res.headers["ratelimit-remaining"]).toBeDefined();
    expect(res.headers["ratelimit-reset"]).toBeDefined();
  });

  it("returns rate-limit headers on keyed (API) endpoint", async () => {
    const res = await api.get("/api/projects").set("x-api-key", API_KEY);
    expect(res.status).toBe(200);
    expect(res.headers["ratelimit-limit"]).toBe("600");
    expect(res.headers["ratelimit-remaining"]).toBeDefined();
  });

  it("returns 401 when x-api-key is missing on keyed route", async () => {
    const res = await api.get("/api/projects");
    expect(res.status).toBe(401);
  });

  it("docs endpoint uses anonymous limiter", async () => {
    const res = await api.get("/api/docs");
    expect(res.headers["ratelimit-limit"]).toBe("60");
    expect(res.headers["ratelimit-remaining"]).toBeDefined();
  });

  it("admin-public endpoint uses anonymous limiter", async () => {
    const res = await api.get("/api/admin-public/manifest");
    expect(res.headers["ratelimit-limit"]).toBe("60");
    expect(res.headers["ratelimit-remaining"]).toBeDefined();
  });

  it("enforces anonymous rate limit (429 when exhausted)", async () => {
    for (let i = 0; i < 57; i++) {
      const r = await api.get("/health");
      expect(r.status).toBe(200);
    }
    const overflow = await api.get("/health");
    expect(overflow.status).toBe(429);
  });
});
