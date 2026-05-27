import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";

describe("Audit stats edge cases", () => {
  let api: request.SuperTest<request.Test>;
  let token = "";
  let projectId = "";

  beforeAll(async () => {
    process.env.API_KEY = "test-key";
    process.env.SQLITE_PATH = "./data/test-audit-stats-edge.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);

    const reg = await api
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "stats-edge@example.com", password: "secret-pass-2" });
    expect(reg.status).toBe(201);
    token = reg.body.data.token;

    const project = await api
      .post("/api/projects")
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "Stats Edge Project" });
    expect(project.status).toBe(201);
    projectId = project.body.data.id;

    await api
      .patch(`/api/projects/${projectId}`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "Updated" });
  });

  it("returns all-zero buckets when window has no data", async () => {
    const res = await api
      .get("/api/audit/stats?windowDays=90&topN=3")
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.windowDays).toBe(90);
    expect(typeof res.body.data.total24h).toBe("number");
    expect(typeof res.body.data.totalToday).toBe("number");
    expect(typeof res.body.data.totalSince).toBe("number");
    expect(Array.isArray(res.body.data.byAction)).toBe(true);
    expect(Array.isArray(res.body.data.byResource)).toBe(true);
    expect(res.body.data.buckets.length).toBe(90);
  });

  it("returns single bucket for 1-day window", async () => {
    const res = await api
      .get("/api/audit/stats?windowDays=1&topN=5")
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.windowDays).toBe(1);
    expect(res.body.data.buckets.length).toBe(1);
    expect(res.body.data.buckets[0]).toHaveProperty("bucketStart");
    expect(typeof res.body.data.buckets[0].count).toBe("number");
  });

  it("rejects out-of-range query params", async () => {
    const large = await api
      .get("/api/audit/stats?windowDays=999&topN=100")
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);

    expect(large.status).toBe(400);

    const small = await api
      .get("/api/audit/stats?windowDays=0&topN=0")
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);

    expect(small.status).toBe(400);
  });

  it("returns empty arrays for user with no audit entries", async () => {
    const reg2 = await api
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "no-activity@example.com", password: "secret-pass-3" });
    expect(reg2.status).toBe(201);
    const token2 = reg2.body.data.token;

    const res = await api
      .get("/api/audit/stats?windowDays=7")
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token2}`);

    expect(res.status).toBe(200);
    expect(res.body.data.totalSince).toBe(0);
    expect(res.body.data.total24h).toBe(0);
    expect(res.body.data.totalToday).toBe(0);
    expect(res.body.data.byAction).toEqual([]);
    expect(res.body.data.byResource).toEqual([]);
  });

  describe("Row audit diff", () => {
    let tableId = "";
    let columnId = "";
    let rowId = "";
    let auditEntryId = "";

    it("creates a table and column for row tests", async () => {
      const tableRes = await api
        .post(`/api/projects/${projectId}/tables`)
        .set("x-api-key", "test-key")
        .set("authorization", `Bearer ${token}`)
        .send({ name: "difftest" });
      expect(tableRes.status).toBe(201);
      tableId = tableRes.body.data.id;

      const colRes = await api
        .post(`/api/projects/${projectId}/tables/${tableId}/columns`)
        .set("x-api-key", "test-key")
        .set("authorization", `Bearer ${token}`)
        .send({ name: "title", type: "string", nullable: false });
      expect(colRes.status).toBe(201);
      columnId = colRes.body.data.id;
    });

    it("creates a row and captures diff via audit", async () => {
      const rowRes = await api
        .post(`/api/projects/${projectId}/tables/${tableId}/rows`)
        .set("x-api-key", "test-key")
        .set("authorization", `Bearer ${token}`)
        .send({ data: { title: "Hello" } });
      expect(rowRes.status).toBe(201);
      rowId = rowRes.body.data.id;

      const auditRes = await api
        .get("/api/audit?limit=100")
        .set("x-api-key", "test-key")
        .set("authorization", `Bearer ${token}`);
      expect(auditRes.status).toBe(200);
      expect(auditRes.body.data.length).toBeGreaterThanOrEqual(1);
      const entries = auditRes.body.data as Array<{ resource: string; id: string; changes: unknown }>;
      const summaries = entries.map((e) => ({ resource: e.resource, id: e.id, hasChanges: e.changes !== null }));
      const entry = entries.find((e) => e.resource === "rows");
      expect(entry, "No 'rows' entry found: " + JSON.stringify(summaries)).toBeTruthy();
      expect(entry.changes, "Entry " + entry.id + " has no changes").toBeTruthy();
      auditEntryId = entry.id;
    });

    it("returns changes via /api/audit/:entryId/diff", async () => {
      const diffRes = await api
        .get(`/api/audit/${auditEntryId}/diff`)
        .set("x-api-key", "test-key")
        .set("authorization", `Bearer ${token}`);
      expect(diffRes.status).toBe(200);
      expect(Array.isArray(diffRes.body.data)).toBe(true);
      expect(diffRes.body.data.length).toBeGreaterThanOrEqual(1);
      const titleChange = diffRes.body.data.find((c: { field: string }) => c.field === "title");
      expect(titleChange).toBeTruthy();
      expect(titleChange.from).toBeNull();
      expect(titleChange.to).toBe("Hello");
    });

    it("returns 404 for unknown audit entry", async () => {
      const res = await api
        .get("/api/audit/00000000-0000-0000-0000-000000000000/diff")
        .set("x-api-key", "test-key")
        .set("authorization", `Bearer ${token}`);
      expect(res.status).toBe(404);
    });

    it("returns 401 for unauthenticated diff request", async () => {
      const res = await api.get(`/api/audit/${auditEntryId}/diff`);
      expect(res.status).toBe(401);
    });
  });
});
