import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";

const API_KEY = "test-key";

describe("Snapshot restore edge cases", () => {
  let api: request.SuperTest<request.Test>;
  let token = "";
  let projectId = "";
  let tableId = "";
  let snapshotId = "";

  beforeAll(async () => {
    process.env.API_KEY = API_KEY;
    process.env.SQLITE_PATH = "./data/test-snapshot-edge.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);

    const reg = await api
      .post("/api/auth/register")
      .set("x-api-key", API_KEY)
      .send({ email: "snap-edge@example.com", password: "snap-pass-123" });
    token = reg.body.data.token;

    const proj = await api
      .post("/api/projects")
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`)
      .send({ name: "Snapshot Edge" });
    projectId = proj.body.data.id;

    const tbl = await api
      .post(`/api/projects/${projectId}/tables`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`)
      .send({ name: "items" });
    tableId = tbl.body.data.id;

    for (const col of [
      { name: "id", type: "uuid", nullable: false, isPrimary: true },
      { name: "title", type: "string", nullable: false },
    ]) {
      await api
        .post(`/api/projects/${projectId}/tables/${tableId}/columns`)
        .set("x-api-key", API_KEY)
        .set("authorization", `Bearer ${token}`)
        .send(col);
    }

    const firstRow = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`)
      .send({ data: { id: "11111111-1111-1111-1111-111111111111", title: "Original" } });
    expect(firstRow.status).toBe(201);

    const snap = await api
      .post(`/api/projects/${projectId}/snapshots`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`)
      .send({ name: "v1" });
    snapshotId = snap.body.data.id;
  });

  it("returns 404 when restoring an unknown snapshot id", async () => {
    const res = await api
      .post(
        `/api/projects/${projectId}/snapshots/00000000-0000-0000-0000-000000000000/restore`,
      )
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`)
      .send({});
    expect(res.status).toBe(404);
  });

  it("creates a brand new project on restore (original project is untouched)", async () => {
    const before = await api
      .get(`/api/projects/${projectId}/tables/${tableId}/rows`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`);
    const beforeCount = before.body.data.length;

    const res = await api
      .post(`/api/projects/${projectId}/snapshots/${snapshotId}/restore`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`)
      .send({ newName: "Restored copy" });
    expect(res.status).toBe(201);
    expect(res.body.data.projectId).toBeTruthy();
    expect(res.body.data.projectId).not.toBe(projectId);

    const newProj = await api
      .get(`/api/projects/${res.body.data.projectId}`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`);
    expect(newProj.status).toBe(200);
    expect(newProj.body.data.name).toBe("Restored copy");

    const originalAfter = await api
      .get(`/api/projects/${projectId}/tables/${tableId}/rows`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`);
    expect(originalAfter.body.data.length).toBe(beforeCount);
  });

  it("snapshot still restores the original shape after subsequent edits", async () => {
    await api
      .post(`/api/projects/${projectId}/tables/${tableId}/columns`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`)
      .send({ name: "added_later", type: "string", nullable: true });

    await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`)
      .send({ data: { id: "22222222-2222-2222-2222-222222222222", title: "Newer" } });

    const res = await api
      .post(`/api/projects/${projectId}/snapshots/${snapshotId}/restore`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`)
      .send({});
    expect(res.status).toBe(201);
    const newProjectId = res.body.data.projectId;

    const newTables = await api
      .get(`/api/projects/${newProjectId}/tables`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`);
    expect(newTables.status).toBe(200);
    expect(newTables.body.data.length).toBe(1);
    const restoredTableId = newTables.body.data[0].id;

    const cols = await api
      .get(`/api/projects/${newProjectId}/tables/${restoredTableId}/columns`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`);
    expect(cols.body.data.find((c: { name: string }) => c.name === "added_later")).toBeUndefined();
    expect(cols.body.data.length).toBe(2);

    const rows = await api
      .get(`/api/projects/${newProjectId}/tables/${restoredTableId}/rows`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`);
    expect(rows.body.data.length).toBe(1);
    expect(rows.body.data[0].data.title).toBe("Original");
  });

  it("the same snapshot can be restored multiple times to independent projects", async () => {
    const a = await api
      .post(`/api/projects/${projectId}/snapshots/${snapshotId}/restore`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`)
      .send({ newName: "Restore A" });
    const b = await api
      .post(`/api/projects/${projectId}/snapshots/${snapshotId}/restore`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`)
      .send({ newName: "Restore B" });

    expect(a.status).toBe(201);
    expect(b.status).toBe(201);
    expect(a.body.data.projectId).not.toBe(b.body.data.projectId);
  });

  it("DELETE snapshot returns 200 and subsequent restore returns 404", async () => {
    const localSnap = await api
      .post(`/api/projects/${projectId}/snapshots`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`)
      .send({ name: "to-delete" });
    const localId = localSnap.body.data.id;

    const del = await api
      .delete(`/api/projects/${projectId}/snapshots/${localId}`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`);
    expect(del.status).toBe(200);

    const restore = await api
      .post(`/api/projects/${projectId}/snapshots/${localId}/restore`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`)
      .send({});
    expect(restore.status).toBe(404);
  });
});
