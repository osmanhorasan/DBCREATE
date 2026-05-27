import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";

describe("Column Validations", () => {
  let api: request.SuperTest<request.Test>;
  let token = "";
  let projectId = "";
  let tableId = "";
  let columnId = "";

  beforeAll(async () => {
    process.env.API_KEY = "test-key";
    process.env.SQLITE_PATH = "./data/test-colval.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);

    const reg = await api
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "colval@test.com", password: "colval-pass" });
    token = reg.body.data.token;

    const proj = await api
      .post("/api/projects")
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "ColVal Test" });
    projectId = proj.body.data.id;

    const tbl = await api
      .post(`/api/projects/${projectId}/tables`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "validated_items" });
    tableId = tbl.body.data.id;

    const col = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/columns`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "email", type: "string", nullable: false });
    columnId = col.body.data.id;
  });

  it("creates a regex validation rule", async () => {
    const res = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/columns/${columnId}/validations`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ ruleType: "regex", ruleValue: "^[a-z]+@test\\.com$", errorMessage: "Sadece @test.com email adresleri" });
    expect(res.status).toBe(201);
    expect(res.body.data.ruleType).toBe("regex");
    expect(res.body.data.ruleValue).toBe("^[a-z]+@test\\.com$");
    expect(res.body.data.errorMessage).toBe("Sadece @test.com email adresleri");
  });

  it("creates an email validation rule", async () => {
    const res = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/columns/${columnId}/validations`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ ruleType: "email", ruleValue: "true" });
    expect(res.status).toBe(201);
    expect(res.body.data.ruleType).toBe("email");
  });

  it("rejects duplicate rule type on same column", async () => {
    const res = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/columns/${columnId}/validations`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ ruleType: "email", ruleValue: "true" });
    expect(res.status).toBe(409);
  });

  it("lists validation rules for a column", async () => {
    const res = await api
      .get(`/api/projects/${projectId}/tables/${tableId}/columns/${columnId}/validations`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(2);
    expect(res.body.data.map((r: { ruleType: string }) => r.ruleType)).toContain("regex");
    expect(res.body.data.map((r: { ruleType: string }) => r.ruleType)).toContain("email");
  });

  it("gets a single validation rule by id", async () => {
    const list = await api
      .get(`/api/projects/${projectId}/tables/${tableId}/columns/${columnId}/validations`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    const ruleId = list.body.data[0].id;

    const res = await api
      .get(`/api/projects/${projectId}/tables/${tableId}/columns/${columnId}/validations/${ruleId}`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(ruleId);
  });

  it("updates a validation rule", async () => {
    const list = await api
      .get(`/api/projects/${projectId}/tables/${tableId}/columns/${columnId}/validations`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    const ruleId = list.body.data.find((r: { ruleType: string }) => r.ruleType === "regex").id;

    const res = await api
      .patch(`/api/projects/${projectId}/tables/${tableId}/columns/${columnId}/validations/${ruleId}`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ errorMessage: "Guncellendi" });
    expect(res.status).toBe(200);
    expect(res.body.data.errorMessage).toBe("Guncellendi");
  });

  it("deletes a validation rule", async () => {
    const list = await api
      .get(`/api/projects/${projectId}/tables/${tableId}/columns/${columnId}/validations`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    const ruleId = list.body.data.find((r: { ruleType: string }) => r.ruleType === "email").id;

    const res = await api
      .delete(`/api/projects/${projectId}/tables/${tableId}/columns/${columnId}/validations/${ruleId}`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.deleted).toBe(true);
  });

  it("returns 404 for unknown validation rule", async () => {
    const res = await api
      .get(`/api/projects/${projectId}/tables/${tableId}/columns/${columnId}/validations/00000000-0000-0000-0000-000000000000`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(res.status).toBe(404);
  });

  it("enforces email validation during row creation", async () => {
    const bad = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ data: { email: "not-an-email" } });
    expect(bad.status).toBe(400);

    const good = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ data: { email: "user@test.com" } });
    expect(good.status).toBe(201);
  });

  it("enforces regex validation during row creation", async () => {
    const bad = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ data: { email: "other@example.com" } });
    expect(bad.status).toBe(400);

    const good = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ data: { email: "valid@test.com" } });
    expect(good.status).toBe(201);
  });
});
