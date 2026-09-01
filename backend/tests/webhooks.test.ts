import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";

const API_KEY = "test-key";

describe("Webhook CRUD", () => {
  let api: request.SuperTest<request.Test>;
  let projectId = "";
  let tableId = "";
  let columnId = "";
  let webhookId = "";

  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    process.env.API_KEY = API_KEY;
    process.env.SQLITE_PATH = "./data/test-webhooks.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);

    const projectRes = await api
      .post("/api/projects")
      .set("x-api-key", API_KEY)
      .send({ name: "Webhook Test Project" });
    projectId = projectRes.body.data.id;

    const tableRes = await api
      .post(`/api/projects/${projectId}/tables`)
      .set("x-api-key", API_KEY)
      .send({ name: "contacts" });
    tableId = tableRes.body.data.id;

    const colRes = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/columns`)
      .set("x-api-key", API_KEY)
      .send({ name: "email", type: "string", nullable: false });
    columnId = colRes.body.data.id;
  });

  it("lists webhooks (empty)", async () => {
    const res = await api
      .get(`/api/projects/${projectId}/webhooks`)
      .set("x-api-key", API_KEY);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });

  it("creates a webhook", async () => {
    const res = await api
      .post(`/api/projects/${projectId}/webhooks`)
      .set("x-api-key", API_KEY)
      .send({
        name: "My Webhook",
        url: "https://example.com/hook",
        events: ["create", "update"],
        tableId,
        secret: "my-secret",
      });
    expect(res.status).toBe(201);
    expect(res.body.data.name).toBe("My Webhook");
    expect(res.body.data.url).toBe("https://example.com/hook");
    expect(res.body.data.events).toEqual(["create", "update"]);
    expect(res.body.data.tableId).toBe(tableId);
    expect(res.body.data.active).toBe(true);
    expect(res.body.data.secret).toBe("my-secret");
    expect(res.body.data.id).toBeTruthy();
    webhookId = res.body.data.id;
  });

  it("lists webhooks after creation", async () => {
    const res = await api
      .get(`/api/projects/${projectId}/webhooks`)
      .set("x-api-key", API_KEY);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(1);
    expect(res.body.data[0].id).toBe(webhookId);
    expect(res.body.data[0].lastError).toBeNull();
    expect(res.body.data[0].failedDeliveries).toBe(0);
    expect(res.body.data[0].deliveryCount).toBe(0);
  });

  it("gets a single webhook", async () => {
    const res = await api
      .get(`/api/projects/${projectId}/webhooks/${webhookId}`)
      .set("x-api-key", API_KEY);
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(webhookId);
  });

  it("returns 404 for unknown webhook", async () => {
    const res = await api
      .get(`/api/projects/${projectId}/webhooks/00000000-0000-0000-0000-000000000000`)
      .set("x-api-key", API_KEY);
    expect(res.status).toBe(404);
  });

  it("updates a webhook", async () => {
    const res = await api
      .patch(`/api/projects/${projectId}/webhooks/${webhookId}`)
      .set("x-api-key", API_KEY)
      .send({ name: "Updated Hook", events: ["delete"], active: false });
    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe("Updated Hook");
    expect(res.body.data.events).toEqual(["delete"]);
    expect(res.body.data.active).toBe(false);
  });

  it("project isolation: other project sees empty list", async () => {
    const otherProject = await api
      .post("/api/projects")
      .set("x-api-key", API_KEY)
      .send({ name: "Other Project" });
    const otherId = otherProject.body.data.id;

    const res = await api
      .get(`/api/projects/${otherId}/webhooks`)
      .set("x-api-key", API_KEY);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });

  it("logs are empty before webhook fires", async () => {
    const res = await api
      .get(`/api/projects/${projectId}/webhooks/${webhookId}/logs`)
      .set("x-api-key", API_KEY);
    expect(res.status).toBe(200);
    expect(res.body.data.logs).toEqual([]);
    expect(res.body.data.total).toBe(0);
  });

  it("exposes last error and failed delivery count on the webhook", async () => {
    const { randomUUID } = await import("node:crypto");
    const { getDb } = await import("../src/db/sqlite");
    const db = await getDb();
    await db.run(
      `INSERT INTO webhook_logs (id, webhook_id, event, url, status_code, request_body, response_body, error, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      randomUUID(),
      webhookId,
      "create",
      "https://example.com/hook",
      null,
      "{}",
      null,
      "fetch failed",
      new Date().toISOString(),
    );

    const res = await api
      .get(`/api/projects/${projectId}/webhooks/${webhookId}`)
      .set("x-api-key", API_KEY);
    expect(res.status).toBe(200);
    expect(res.body.data.lastError).toBe("fetch failed");
    expect(res.body.data.lastStatusCode).toBeNull();
    expect(res.body.data.failedDeliveries).toBe(1);
    expect(res.body.data.deliveryCount).toBe(1);
  });

  it("deletes a webhook", async () => {
    const res = await api
      .delete(`/api/projects/${projectId}/webhooks/${webhookId}`)
      .set("x-api-key", API_KEY);
    expect(res.status).toBe(200);

    const getRes = await api
      .get(`/api/projects/${projectId}/webhooks/${webhookId}`)
      .set("x-api-key", API_KEY);
    expect(getRes.status).toBe(404);
  });

  it("creates a project-wide webhook (no tableId)", async () => {
    const res = await api
      .post(`/api/projects/${projectId}/webhooks`)
      .set("x-api-key", API_KEY)
      .send({
        name: "Global Webhook",
        url: "https://example.com/global",
        events: ["create", "update", "delete"],
      });
    expect(res.status).toBe(201);
    expect(res.body.data.tableId).toBeNull();
  });
});
