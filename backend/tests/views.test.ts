import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";

describe("Views CRUD + Execution", () => {
  let api: request.SuperTest<request.Test>;
  let token = "";
  let projectId = "";
  let tableId = "";
  let viewId = "";
  let rowId = "";

  beforeAll(async () => {
    process.env.API_KEY = "test-key";
    process.env.SQLITE_PATH = "./data/test-views.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);

    const reg = await api
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "views@test.com", password: "views-pass" });
    token = reg.body.data.token;

    const proj = await api
      .post("/api/projects")
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "Views Test" });
    projectId = proj.body.data.id;

    const tbl = await api
      .post(`/api/projects/${projectId}/tables`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "tasks" });
    tableId = tbl.body.data.id;

    for (const col of [
      { name: "title", type: "string", nullable: false },
      { name: "status", type: "string", nullable: true },
      { name: "priority", type: "int", nullable: true },
    ]) {
      await api
        .post(`/api/projects/${projectId}/tables/${tableId}/columns`)
        .set("x-api-key", "test-key")
        .set("authorization", `Bearer ${token}`)
        .send(col);
    }

    for (let i = 1; i <= 5; i++) {
      const row = await api
        .post(`/api/projects/${projectId}/tables/${tableId}/rows`)
        .set("x-api-key", "test-key")
        .set("authorization", `Bearer ${token}`)
        .send({ data: { title: `Task ${i}`, status: i <= 3 ? "active" : "done", priority: i } });
      if (i === 1) rowId = row.body.data.id;
    }
  });

  it("creates a view with filter and sort", async () => {
    const res = await api
      .post(`/api/projects/${projectId}/views`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({
        name: "Active Tasks (High Priority)",
        tableId,
        filter: { logic: "and", conditions: [{ field: "status", op: "eq", value: "active" }] },
        sort: [{ field: "priority", dir: "desc" }],
      });
    expect(res.status).toBe(201);
    expect(res.body.data.name).toBe("Active Tasks (High Priority)");
    expect(res.body.data.filter.logic).toBe("and");
    expect(res.body.data.sort[0].field).toBe("priority");
    viewId = res.body.data.id;
  });

  it("lists views", async () => {
    const res = await api
      .get(`/api/projects/${projectId}/views`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(1);
    expect(res.body.data[0].name).toBe("Active Tasks (High Priority)");
  });

  it("gets a view by id", async () => {
    const res = await api
      .get(`/api/projects/${projectId}/views/${viewId}`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(viewId);
  });

  it("updates a view", async () => {
    const res = await api
      .patch(`/api/projects/${projectId}/views/${viewId}`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "Updated View" });
    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe("Updated View");
  });

  it("executes a view and returns matching rows", async () => {
    const res = await api
      .get(`/api/projects/${projectId}/views/${viewId}/rows?limit=10`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(3); // only 3 active tasks
    expect(res.body.meta.total).toBe(3);
  });

  it("deletes a view", async () => {
    const res = await api
      .delete(`/api/projects/${projectId}/views/${viewId}`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.deleted).toBe(true);
  });

  it("returns 404 for deleted view", async () => {
    const res = await api
      .get(`/api/projects/${projectId}/views/${viewId}`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(res.status).toBe(404);
  });

  it("returns 404 for rows of deleted view", async () => {
    const res = await api
      .get(`/api/projects/${projectId}/views/${viewId}/rows`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(res.status).toBe(404);
  });

  it("creates a view without filter (all rows)", async () => {
    const res = await api
      .post(`/api/projects/${projectId}/views`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "All Tasks", tableId });
    expect(res.status).toBe(201);

    const rows = await api
      .get(`/api/projects/${projectId}/views/${res.body.data.id}/rows?limit=10`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(rows.status).toBe(200);
    expect(rows.body.data.length).toBe(5);
  });
});
