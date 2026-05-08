import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";

describe("Bulk insert + Backup + Snapshots + Templates + Audit", () => {
  let api: request.SuperTest<request.Test>;
  let token = "";
  let projectId = "";
  let tableId = "";
  let snapshotId = "";

  beforeAll(async () => {
    process.env.API_KEY = "test-key";
    process.env.SQLITE_PATH = "./data/test-backup.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);

    const reg = await api
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "ops@example.com", password: "ops-pass-123" });
    token = reg.body.data.token;
    expect(reg.body.data.expiresAt).toBeTruthy();

    const proj = await api
      .post("/api/projects")
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "Ops Project" });
    projectId = proj.body.data.id;

    const tbl = await api
      .post(`/api/projects/${projectId}/tables`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "products" });
    tableId = tbl.body.data.id;

    for (const col of [
      { name: "id", type: "uuid", nullable: false, isPrimary: true },
      { name: "name", type: "string", nullable: false },
      { name: "stock", type: "int", nullable: true },
    ]) {
      await api
        .post(`/api/projects/${projectId}/tables/${tableId}/columns`)
        .set("x-api-key", "test-key")
        .set("authorization", `Bearer ${token}`)
        .send(col);
    }
  });

  it("bulk inserts rows in a single request", async () => {
    const rows = Array.from({ length: 50 }, (_, i) => ({
      id: `00000000-0000-0000-0000-${String(i).padStart(12, "0")}`,
      name: `Product ${i}`,
      stock: i,
    }));

    const res = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows/bulk`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ rows });
    expect(res.status).toBe(201);
    expect(res.body.data.inserted.length).toBe(50);
    expect(res.body.data.failed.length).toBe(0);
    expect(res.body.meta.insertedCount).toBe(50);
  });

  it("bulk insert reports invalid rows when continueOnError=true", async () => {
    const rows = [
      { id: "11111111-0000-0000-0000-000000000001", name: "Good", stock: 1 },
      { id: "11111111-0000-0000-0000-000000000002", name_typo: "Bad" },
      { id: "11111111-0000-0000-0000-000000000003", name: "Good2", stock: 2 },
    ];
    const res = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows/bulk`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ rows, continueOnError: true });
    expect(res.status).toBe(201);
    expect(res.body.data.inserted.length).toBe(2);
    expect(res.body.data.failed.length).toBe(1);
    expect(res.body.data.failed[0].index).toBe(1);
  });

  it("creates a backup payload", async () => {
    const res = await api
      .get(`/api/projects/${projectId}/backup`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.version).toBe(1);
    expect(res.body.data.tables.length).toBe(1);
    expect(res.body.data.tables[0].rows.length).toBeGreaterThan(50);
    expect(res.body.data.tables[0].columns.length).toBe(3);
  });

  it("restores from a backup payload as a new project", async () => {
    const backup = await api
      .get(`/api/projects/${projectId}/backup`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);

    const restore = await api
      .post(`/api/projects/restore`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ payload: backup.body.data, newName: "Ops Restored" });
    expect(restore.status).toBe(201);
    const newProjectId = restore.body.data.projectId;
    expect(newProjectId).toBeTruthy();
    expect(newProjectId).not.toBe(projectId);

    const tablesRes = await api
      .get(`/api/projects/${newProjectId}/tables`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(tablesRes.status).toBe(200);
    expect(tablesRes.body.data.length).toBe(1);
  });

  it("creates and restores a snapshot", async () => {
    const create = await api
      .post(`/api/projects/${projectId}/snapshots`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "v1" });
    expect(create.status).toBe(201);
    snapshotId = create.body.data.id;

    const list = await api
      .get(`/api/projects/${projectId}/snapshots`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(list.body.data.length).toBe(1);

    const restore = await api
      .post(`/api/projects/${projectId}/snapshots/${snapshotId}/restore`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ newName: "From Snapshot" });
    expect(restore.status).toBe(201);
    expect(restore.body.data.projectId).toBeTruthy();
  });

  it("creates a project from CRM template", async () => {
    const list = await api
      .get(`/api/templates`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(list.status).toBe(200);
    expect(list.body.data.find((t: { key: string }) => t.key === "crm")).toBeTruthy();

    const create = await api
      .post(`/api/templates/projects/from-template`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ template: "crm", name: "My CRM" });
    expect(create.status).toBe(201);

    const tables = await api
      .get(`/api/projects/${create.body.data.projectId}/tables`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(tables.body.data.length).toBe(3);
  });

  it("returns audit log for the user", async () => {
    const res = await api
      .get(`/api/audit?limit=200`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
    const actions = new Set(res.body.data.map((e: { action: string }) => e.action));
    expect(actions.has("create")).toBe(true);
  });

  it("bulk deletes selected rows by id", async () => {
    const list = await api
      .get(`/api/projects/${projectId}/tables/${tableId}/rows?limit=5`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(list.status).toBe(200);
    const ids = list.body.data.map((r: { id: string }) => r.id).slice(0, 3);
    expect(ids.length).toBe(3);

    const del = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows/bulk-delete`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ ids });
    expect(del.status).toBe(200);
    expect(del.body.data.deleted).toBe(3);

    for (const id of ids) {
      const res = await api
        .get(`/api/projects/${projectId}/tables/${tableId}/rows/${id}`)
        .set("x-api-key", "test-key")
        .set("authorization", `Bearer ${token}`);
      expect(res.status).toBe(404);
    }
  });

  it("rejects bulk delete with empty ids", async () => {
    const res = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows/bulk-delete`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ ids: [] });
    expect(res.status).toBe(400);
  });
});
