import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";

describe("GET /health", () => {
  let api: request.SuperTest<request.Test>;

  beforeAll(async () => {
    process.env.API_KEY = "test-key";
    process.env.SQLITE_PATH = "./data/test-health.db";
    await rm(path.resolve(process.cwd(), process.env.SQLITE_PATH), { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);
  });

  it("pings sqlite with SELECT 1", async () => {
    const res = await api.get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, db: "connected" });
  });
});
