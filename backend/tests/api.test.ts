import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";

describe("No-code DB API", () => {
  let app: Awaited<ReturnType<typeof createApp>>;
  let api: request.SuperTest<request.Test>;
  let projectId = "";
  let tableId = "";
  let emailColumnId = "";

  beforeAll(async () => {
    process.env.API_KEY = "test-key";
    process.env.SQLITE_PATH = "./data/test-e2e.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    app = await createApp();
    api = request(app);
  });

  it("creates project/table/column/row then exports sql", async () => {
    const projectRes = await api
      .post("/api/projects")
      .set("x-api-key", "test-key")
      .send({ name: "Test Project" });
    expect(projectRes.status).toBe(201);
    projectId = projectRes.body.data.id;

    const tableRes = await api
      .post(`/api/projects/${projectId}/tables`)
      .set("x-api-key", "test-key")
      .send({ name: "users" });
    expect(tableRes.status).toBe(201);
    tableId = tableRes.body.data.id;

    const colRes = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/columns`)
      .set("x-api-key", "test-key")
      .send({ name: "email", type: "string", nullable: false });
    expect(colRes.status).toBe(201);
    emailColumnId = colRes.body.data.id;
    expect(emailColumnId).toBeTruthy();

    const rowRes = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows`)
      .set("x-api-key", "test-key")
      .send({ data: { email: "hello@example.com" } });
    expect(rowRes.status).toBe(201);

    const exportRes = await api
      .get(`/api/projects/${projectId}/export/sql?dialect=postgres&withData=true`)
      .set("x-api-key", "test-key");
    expect(exportRes.status).toBe(200);
    expect(exportRes.body.data.sql).toContain("CREATE TABLE");
    expect(exportRes.body.data.sql).toContain("INSERT INTO");
  });

  it("supports filter and sort on rows", async () => {
    await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows`)
      .set("x-api-key", "test-key")
      .send({ data: { email: "abc@example.com" } });

    const listRes = await api
      .get(
        `/api/projects/${projectId}/tables/${tableId}/rows?sortBy=email&sortDir=asc&filterField=email&filterOp=contains&filterValue=abc`,
      )
      .set("x-api-key", "test-key");

    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBeGreaterThanOrEqual(1);
    expect(listRes.body.data[0].data.email).toContain("abc");
  });
});
