import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";

const API_KEY = "test-key";

describe("Relations + cascade behaviour", () => {
  let api: request.SuperTest<request.Test>;
  let token = "";
  let projectId = "";
  let usersTableId = "";
  let postsTableId = "";
  let usersIdColumnId = "";
  let postsAuthorColumnId = "";
  let relationId = "";

  beforeAll(async () => {
    process.env.API_KEY = API_KEY;
    process.env.SQLITE_PATH = "./data/test-relations-cascade.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);

    const reg = await api
      .post("/api/auth/register")
      .set("x-api-key", API_KEY)
      .send({ email: "cascade@example.com", password: "cascade-pass-123" });
    token = reg.body.data.token;

    const proj = await api
      .post("/api/projects")
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`)
      .send({ name: "Cascade Project" });
    projectId = proj.body.data.id;

    const users = await api
      .post(`/api/projects/${projectId}/tables`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`)
      .send({ name: "users" });
    usersTableId = users.body.data.id;

    const posts = await api
      .post(`/api/projects/${projectId}/tables`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`)
      .send({ name: "posts" });
    postsTableId = posts.body.data.id;

    const usersId = await api
      .post(`/api/projects/${projectId}/tables/${usersTableId}/columns`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`)
      .send({ name: "id", type: "uuid", nullable: false, isPrimary: true });
    usersIdColumnId = usersId.body.data.id;

    const postsId = await api
      .post(`/api/projects/${projectId}/tables/${postsTableId}/columns`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`)
      .send({ name: "id", type: "uuid", nullable: false, isPrimary: true });
    expect(postsId.status).toBe(201);

    const postsAuthor = await api
      .post(`/api/projects/${projectId}/tables/${postsTableId}/columns`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`)
      .send({ name: "author_id", type: "uuid", nullable: false });
    postsAuthorColumnId = postsAuthor.body.data.id;

    const rel = await api
      .post(`/api/projects/${projectId}/tables/relations/all`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`)
      .send({
        sourceTableId: postsTableId,
        sourceColumnId: postsAuthorColumnId,
        targetTableId: usersTableId,
        targetColumnId: usersIdColumnId,
        onDeleteAction: "CASCADE",
      });
    expect(rel.status).toBe(201);
    relationId = rel.body.data.id;
  });

  it("creates a relation and lists it under /relations/all", async () => {
    const res = await api
      .get(`/api/projects/${projectId}/tables/relations/all`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    const found = res.body.data.find((r: { id: string }) => r.id === relationId);
    expect(found).toBeTruthy();
    expect(found.onDeleteAction).toBe("CASCADE");
  });

  it("deletes only the relation when DELETE /relations/all/:id is called", async () => {
    const del = await api
      .delete(`/api/projects/${projectId}/tables/relations/all/${relationId}`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`);
    expect(del.status).toBe(200);

    const list = await api
      .get(`/api/projects/${projectId}/tables/relations/all`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`);
    expect(list.body.data.find((r: { id: string }) => r.id === relationId)).toBeUndefined();

    const usersStill = await api
      .get(`/api/projects/${projectId}/tables/${usersTableId}`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`);
    expect(usersStill.status).toBe(200);

    const re = await api
      .post(`/api/projects/${projectId}/tables/relations/all`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`)
      .send({
        sourceTableId: postsTableId,
        sourceColumnId: postsAuthorColumnId,
        targetTableId: usersTableId,
        targetColumnId: usersIdColumnId,
        onDeleteAction: "SET NULL",
      });
    expect(re.status).toBe(201);
    relationId = re.body.data.id;
  });

  it("deleting a referenced column cascades into the relation row", async () => {
    const delCol = await api
      .delete(
        `/api/projects/${projectId}/tables/${postsTableId}/columns/${postsAuthorColumnId}`,
      )
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`);
    expect(delCol.status).toBe(200);

    const list = await api
      .get(`/api/projects/${projectId}/tables/relations/all`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`);
    expect(list.status).toBe(200);
    expect(list.body.data.find((r: { id: string }) => r.id === relationId)).toBeUndefined();
  });

  it("deleting a table cascades into its columns (and indexes)", async () => {
    const colsBefore = await api
      .get(`/api/projects/${projectId}/tables/${postsTableId}/columns`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`);
    expect(colsBefore.body.data.length).toBeGreaterThan(0);

    const del = await api
      .delete(`/api/projects/${projectId}/tables/${postsTableId}`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`);
    expect(del.status).toBe(200);

    const colsAfter = await api
      .get(`/api/projects/${projectId}/tables/${postsTableId}/columns`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`);
    expect(colsAfter.body.data.length).toBe(0);

    const tableAfter = await api
      .get(`/api/projects/${projectId}/tables/${postsTableId}`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`);
    expect(tableAfter.status).toBe(404);
  });

  it("deleting the project cascades into all tables, columns, snapshots", async () => {
    const snap = await api
      .post(`/api/projects/${projectId}/snapshots`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`)
      .send({ name: "pre-delete" });
    expect(snap.status).toBe(201);

    const del = await api
      .delete(`/api/projects/${projectId}`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`);
    expect(del.status).toBe(200);

    const proj = await api
      .get(`/api/projects/${projectId}`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`);
    expect(proj.status).toBe(404);

    const tables = await api
      .get(`/api/projects/${projectId}/tables`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`);
    expect(tables.status).toBe(404);

    const snaps = await api
      .get(`/api/projects/${projectId}/snapshots`)
      .set("x-api-key", API_KEY)
      .set("authorization", `Bearer ${token}`);
    expect(snaps.status).toBe(404);
  });
});
