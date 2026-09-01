import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

describe("Row auto-generated columns", () => {
  let api: request.SuperTest<request.Test>;
  let projectId = "";
  let tableId = "";

  beforeAll(async () => {
    process.env.API_KEY = "test-key";
    process.env.SQLITE_PATH = "./data/test-row-autogen.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);

    const project = await api
      .post("/api/projects")
      .set("x-api-key", "test-key")
      .send({ name: "Autogen Project" });
    projectId = project.body.data.id;

    const table = await api
      .post(`/api/projects/${projectId}/tables`)
      .set("x-api-key", "test-key")
      .send({ name: "users" });
    tableId = table.body.data.id;

    for (const col of [
      { name: "id", type: "uuid", nullable: false, isPrimary: true },
      { name: "email", type: "string", nullable: false },
      { name: "name", type: "string", nullable: true },
      { name: "created_at", type: "datetime", nullable: false },
    ]) {
      const res = await api
        .post(`/api/projects/${projectId}/tables/${tableId}/columns`)
        .set("x-api-key", "test-key")
        .send(col);
      expect(res.status).toBe(201);
    }
  });

  it("fills uuid id and created_at when omitted", async () => {
    const res = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows`)
      .set("x-api-key", "test-key")
      .send({ data: { email: "test@test.com", name: "test" } });
    expect(res.status).toBe(201);
    const row = res.body.data;
    expect(row.id).toMatch(UUID_RE);
    expect(row.data.id).toBe(row.id);
    expect(row.data.email).toBe("test@test.com");
    expect(row.data.name).toBe("test");
    expect(typeof row.data.created_at).toBe("string");
    expect(row.data.created_at.length).toBeGreaterThan(10);
  });

  it("keeps a client-supplied uuid id", async () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const res = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows`)
      .set("x-api-key", "test-key")
      .send({ data: { id, email: "kept@test.com" } });
    expect(res.status).toBe(201);
    expect(res.body.data.id).toBe(id);
    expect(res.body.data.data.id).toBe(id);
  });
});
