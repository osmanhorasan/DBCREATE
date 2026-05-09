import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";

describe("Audit stats endpoint", () => {
  let api: request.SuperTest<request.Test>;
  let token = "";

  beforeAll(async () => {
    process.env.API_KEY = "test-key";
    process.env.SQLITE_PATH = "./data/test-audit-stats.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);

    const reg = await api
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "stats@example.com", password: "secret-pass-1" });
    expect(reg.status).toBe(201);
    token = reg.body.data.token;

    const project = await api
      .post("/api/projects")
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "Stats Project" });
    expect(project.status).toBe(201);

    await api
      .patch(`/api/projects/${project.body.data.id}`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "Stats Project Updated" });
  });

  it("requires auth", async () => {
    const res = await api.get("/api/audit/stats").set("x-api-key", "test-key");
    expect(res.status).toBe(401);
  });

  it("returns shape with metrics, breakdowns, and buckets", async () => {
    const res = await api
      .get("/api/audit/stats?windowDays=7&topN=3")
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data).toMatchObject({ windowDays: 7 });
    expect(typeof data.total24h).toBe("number");
    expect(typeof data.totalToday).toBe("number");
    expect(typeof data.totalSince).toBe("number");
    expect(Array.isArray(data.byAction)).toBe(true);
    expect(Array.isArray(data.byResource)).toBe(true);
    expect(Array.isArray(data.buckets)).toBe(true);
    expect(data.buckets.length).toBe(7);
    expect(data.totalSince).toBeGreaterThan(0);
    expect(data.byAction.length).toBeGreaterThan(0);
    expect(data.byAction[0]).toHaveProperty("key");
    expect(data.byAction[0]).toHaveProperty("count");
  });

  it("validates query params", async () => {
    const tooLarge = await api
      .get("/api/audit/stats?windowDays=999")
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(tooLarge.status).toBe(400);

    const tooSmall = await api
      .get("/api/audit/stats?topN=0")
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(tooSmall.status).toBe(400);
  });
});
