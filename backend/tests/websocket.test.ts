import { beforeAll, describe, expect, it, afterAll } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";
import http from "node:http";
import { WebSocket } from "ws";

describe("WebSocket Real-time", () => {
  let api: request.SuperTest<request.Test>;
  let token = "";
  let projectId = "";
  let tableId = "";
  let server: http.Server;
  let port: number;

  beforeAll(async () => {
    process.env.API_KEY = "test-key";
    process.env.SQLITE_PATH = "./data/test-ws.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();

    server = http.createServer(app);
    const { createWsServer } = await import("../src/modules/ws/ws.service");
    createWsServer(server);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address()!;
    port = (addr as any).port;

    api = request(app);

    const reg = await api
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "ws@test.com", password: "ws-pass123" });
    expect(reg.status).toBe(201);
    token = reg.body.data.token;

    const proj = await api
      .post("/api/projects")
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "WS Test" });
    projectId = proj.body.data.id;

    const tbl = await api
      .post(`/api/projects/${projectId}/tables`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "ws_items" });
    tableId = tbl.body.data.id;

    await api
      .post(`/api/projects/${projectId}/tables/${tableId}/columns`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "title", type: "string" });
  }, 15000);

  afterAll(async () => {
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  }, 10000);

  const wsEvent = async (projectId: string, token: string, eventType: string): Promise<{ ws: WebSocket; msg: Promise<any> }> => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?projectId=${projectId}&token=${token}`);
    await new Promise<void>((resolve, reject) => {
      ws.once("open", () => resolve());
      ws.once("error", reject);
    });
    const msg = new Promise<any>((resolve) => {
      ws.on("message", (raw) => {
        const msg = JSON.parse(raw.toString());
        if (msg.type === eventType) {
          resolve(msg);
        }
      });
    });
    return { ws, msg };
  };

  it("receives row:create on WebSocket after creating a row", async () => {
    const { ws, msg: eventPromise } = await wsEvent(projectId, token, "row:create");

    const createRes = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ data: { title: "hello ws" } });
    expect(createRes.status).toBe(201);

    const msg = await eventPromise;
    expect(msg.data.tableId).toBe(tableId);
    expect(msg.data.data.title).toBe("hello ws");
    ws.close();
  });

  it("receives row:update after updating a row", async () => {
    const createRes = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ data: { title: "before" } });
    expect(createRes.status).toBe(201);
    const rowId = createRes.body.data.id;

    const { ws, msg: eventPromise } = await wsEvent(projectId, token, "row:update");

    await api
      .patch(`/api/projects/${projectId}/tables/${tableId}/rows/${rowId}`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ data: { title: "after" } });

    const msg = await eventPromise;
    expect(msg.data.rowId).toBe(rowId);
    expect(msg.data.data.title).toBe("after");
    ws.close();
  });

  it("receives row:delete after deleting a row", async () => {
    const createRes = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ data: { title: "delete me" } });
    expect(createRes.status).toBe(201);
    const rowId = createRes.body.data.id;

    const { ws, msg: eventPromise } = await wsEvent(projectId, token, "row:delete");

    await api
      .delete(`/api/projects/${projectId}/tables/${tableId}/rows/${rowId}`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);

    const msg = await eventPromise;
    expect(msg.data.rowId).toBe(rowId);
    ws.close();
  });

  it("rejects WebSocket with invalid token", async () => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?projectId=${projectId}&token=invalid`);
    let closed = false;
    ws.on("close", () => { closed = true; });
    await new Promise<void>((resolve) => setTimeout(resolve, 1000));
    expect(closed).toBe(true);
  });

  it("rejects WebSocket without projectId", async () => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?token=${token}`);
    let closed = false;
    ws.on("close", () => { closed = true; });
    await new Promise<void>((resolve) => setTimeout(resolve, 1000));
    expect(closed).toBe(true);
  });
});
