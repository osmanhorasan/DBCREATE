import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";

describe("RBAC - Project Members", () => {
  let api: request.SuperTest<request.Test>;
  let token1 = "";
  let token2 = "";
  let userId1 = "";
  let userId2 = "";
  let projectId = "";

  beforeAll(async () => {
    process.env.API_KEY = "test-key";
    process.env.SQLITE_PATH = "./data/test-rbac.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);

    const reg1 = await api
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "owner@test.com", password: "owner-pass" });
    token1 = reg1.body.data.token;
    userId1 = reg1.body.data.user.id;

    const reg2 = await api
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "member@test.com", password: "member-pass" });
    token2 = reg2.body.data.token;
    userId2 = reg2.body.data.user.id;

    const proj = await api
      .post("/api/projects")
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token1}`)
      .send({ name: "RBAC Test" });
    projectId = proj.body.data.id;
  });

  it("owner is auto-added as admin member", async () => {
    const res = await api
      .get(`/api/projects/${projectId}/members`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token1}`);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(1);
    expect(res.body.data[0].role).toBe("admin");
    expect(res.body.data[0].userId).toBe(userId1);
  });

  it("adds a new member by email", async () => {
    const res = await api
      .post(`/api/projects/${projectId}/members`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token1}`)
      .send({ email: "member@test.com", role: "editor" });
    expect(res.status).toBe(201);
    expect(res.body.data.role).toBe("editor");
    expect(res.body.data.userId).toBe(userId2);
  });

  it("prevents duplicate member", async () => {
    const res = await api
      .post(`/api/projects/${projectId}/members`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token1}`)
      .send({ email: "member@test.com", role: "editor" });
    expect(res.status).toBe(400);
  });

  it("rejects non-existent email", async () => {
    const res = await api
      .post(`/api/projects/${projectId}/members`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token1}`)
      .send({ email: "nobody@test.com", role: "viewer" });
    expect(res.status).toBe(400);
  });

  it("updates member role", async () => {
    const list = await api
      .get(`/api/projects/${projectId}/members`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token1}`);
    const member = list.body.data.find((m: any) => m.userId === userId2);

    const res = await api
      .patch(`/api/projects/${projectId}/members/${member.id}`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token1}`)
      .send({ role: "viewer" });
    expect(res.status).toBe(200);
    expect(res.body.data.role).toBe("viewer");
  });

  it("member can access the project", async () => {
    const res = await api
      .get(`/api/projects/${projectId}`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token2}`);
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(projectId);
  });

  it("removes a member", async () => {
    const list = await api
      .get(`/api/projects/${projectId}/members`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token1}`);
    const member = list.body.data.find((m: any) => m.userId === userId2);

    const res = await api
      .delete(`/api/projects/${projectId}/members/${member.id}`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token1}`);
    expect(res.status).toBe(200);
    expect(res.body.data.deleted).toBe(true);
  });

  it("member cannot access project after removal", async () => {
    const res = await api
      .get(`/api/projects/${projectId}`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token2}`);
    expect(res.status).toBe(404);
  });

  it("returns 404 on missing member", async () => {
    const res = await api
      .get(`/api/projects/${projectId}/members/00000000-0000-0000-0000-000000000000`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token1}`);
    expect(res.status).toBe(404);
  });
});
