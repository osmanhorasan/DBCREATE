import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";

describe("Plugin System", () => {
  let api: request.SuperTest<request.Test>;
  let token = "";
  let projectId = "";
  let tableId = "";
  let pluginIds: string[] = [];
  let createdRowId = "";

  beforeAll(async () => {
    process.env.API_KEY = "test-key";
    process.env.SQLITE_PATH = "./data/test-plugins.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);

    const reg = await api
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "plugins@test.com", password: "password123" });
    token = reg.body.data.token;

    const proj = await api
      .post("/api/projects")
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "Plugin Test" });
    projectId = proj.body.data.id;

    const tbl = await api
      .post(`/api/projects/${projectId}/tables`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "items" });
    tableId = tbl.body.data.id;

    await api
      .post(`/api/projects/${projectId}/tables/${tableId}/columns`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "title", type: "string", nullable: false });
  });

  const auth = () => (req: request.Test) =>
    req.set("x-api-key", "test-key").set("authorization", `Bearer ${token}`);

  const pluginUrl = () => `/api/projects/${projectId}/plugins`;

  it("lists plugins (empty)", async () => {
    const res = await auth()(api.get(pluginUrl()));
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });

  it("creates plugins and returns them in order", async () => {
    const p1 = await auth()(api.post(pluginUrl()).send({
      name: "Set Default Title",
      hook: "beforeInsert",
      code: 'if (!ctx.data.title) ctx.data.title = "Default Title"; return ctx.data;',
      active: true,
    }));
    expect(p1.status).toBe(201);

    const p2 = await auth()(api.post(pluginUrl()).send({
      name: "Log Insert",
      hook: "afterInsert",
      code: "/* log only */",
    }));
    expect(p2.status).toBe(201);

    const p3 = await auth()(api.post(pluginUrl()).send({
      name: "Title Length Check",
      hook: "validate",
      code: "if (ctx.data.title && ctx.data.title.length > 20) throw new Error('Title too long');",
    }));
    expect(p3.status).toBe(201);

    const list = await auth()(api.get(pluginUrl()));
    pluginIds = list.body.data.map((p: { id: string }) => p.id);
    expect(pluginIds).toHaveLength(3);
  });

  it("gets a plugin by id", async () => {
    const res = await auth()(api.get(`${pluginUrl()}/${pluginIds[0]}`));
    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe("Set Default Title");
  });

  it("returns 404 for non-existent plugin", async () => {
    const res = await auth()(api.get(`${pluginUrl()}/00000000-0000-0000-0000-000000000000`));
    expect(res.status).toBe(404);
  });

  it("updates a plugin's active state", async () => {
    const res = await auth()(api.patch(`${pluginUrl()}/${pluginIds[1]}`).send({ active: false }));
    expect(res.status).toBe(200);
    expect(res.body.data.active).toBe(false);

    const restored = await auth()(api.patch(`${pluginUrl()}/${pluginIds[1]}`).send({ active: true }));
    expect(restored.body.data.active).toBe(true);
  });

  it("deletes a plugin", async () => {
    const res = await auth()(api.delete(`${pluginUrl()}/${pluginIds[1]}`));
    expect(res.status).toBe(200);
    expect(res.body.data.deleted).toBe(true);

    const getRes = await auth()(api.get(`${pluginUrl()}/${pluginIds[1]}`));
    expect(getRes.status).toBe(404);
  });

  it("beforeInsert plugin modifies data during row creation", async () => {
    const res = await auth()(api.post(`/api/projects/${projectId}/tables/${tableId}/rows`).send({ data: {} }));
    expect(res.status).toBe(201);
    expect(res.body.data.data.title).toBe("Default Title");
  });

  it("validate plugin blocks long title", async () => {
    const res = await auth()(api.post(`/api/projects/${projectId}/tables/${tableId}/rows`).send({ data: { title: "a".repeat(21) } }));
    expect(res.status).toBe(400);
    expect(res.body.error).toContain("too long");
  });

  it("beforeDelete plugin can block deletion", async () => {
    await auth()(api.post(pluginUrl()).send({
      name: "Anti Delete",
      hook: "beforeDelete",
      code: "throw new Error('Deletion blocked by plugin');",
    }));

    const createRes = await auth()(api.post(`/api/projects/${projectId}/tables/${tableId}/rows`).send({ data: { title: "protect" } }));
    const rowId = createRes.body.data.id;

    const delRes = await auth()(api.delete(`/api/projects/${projectId}/tables/${tableId}/rows/${rowId}`));
    expect(delRes.status).toBe(400);
    expect(delRes.body.error).toContain("plugin");
  });

  it("beforeUpdate plugin modifies data during update", async () => {
    await auth()(api.post(pluginUrl()).send({
      name: "Uppercase Title",
      hook: "beforeUpdate",
      code: "if (ctx.data.title) ctx.data.title = ctx.data.title.toUpperCase(); return ctx.data;",
    }));

    const createRes = await auth()(api.post(`/api/projects/${projectId}/tables/${tableId}/rows`).send({ data: { title: "hello" } }));
    const rowId = createRes.body.data.id;

    const updRes = await auth()(api.patch(`/api/projects/${projectId}/tables/${tableId}/rows/${rowId}`).send({ data: { title: "world" } }));
    expect(updRes.status).toBe(200);
    expect(updRes.body.data.data.title).toBe("WORLD");
  });
});
