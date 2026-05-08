import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";

describe("Auth + multi-tenant projects", () => {
  let api: request.SuperTest<request.Test>;
  let aliceToken = "";
  let bobToken = "";
  let aliceProjectId = "";

  beforeAll(async () => {
    process.env.API_KEY = "test-key";
    process.env.SQLITE_PATH = "./data/test-auth.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);
  });

  it("registers users and returns tokens", async () => {
    const aliceRes = await api
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "alice@example.com", password: "secret-pass-1" });
    expect(aliceRes.status).toBe(201);
    expect(aliceRes.body.data.token).toBeTruthy();
    aliceToken = aliceRes.body.data.token;

    const bobRes = await api
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "bob@example.com", password: "secret-pass-2" });
    expect(bobRes.status).toBe(201);
    bobToken = bobRes.body.data.token;
  });

  it("rejects duplicate registration", async () => {
    const res = await api
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "alice@example.com", password: "another-pass" });
    expect(res.status).toBe(409);
  });

  it("logs in and returns /me", async () => {
    const loginRes = await api
      .post("/api/auth/login")
      .set("x-api-key", "test-key")
      .send({ email: "alice@example.com", password: "secret-pass-1" });
    expect(loginRes.status).toBe(200);

    const meRes = await api
      .get("/api/auth/me")
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${aliceToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe("alice@example.com");
  });

  it("scopes projects per user", async () => {
    const aliceProjectRes = await api
      .post("/api/projects")
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${aliceToken}`)
      .send({ name: "Alice Project" });
    expect(aliceProjectRes.status).toBe(201);
    aliceProjectId = aliceProjectRes.body.data.id;

    const aliceList = await api
      .get("/api/projects")
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${aliceToken}`);
    expect(aliceList.status).toBe(200);
    expect(aliceList.body.data.find((p: { id: string }) => p.id === aliceProjectId)).toBeTruthy();

    const bobList = await api
      .get("/api/projects")
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${bobToken}`);
    expect(bobList.status).toBe(200);
    expect(bobList.body.data.find((p: { id: string }) => p.id === aliceProjectId)).toBeFalsy();

    const bobAccess = await api
      .get(`/api/projects/${aliceProjectId}`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${bobToken}`);
    expect(bobAccess.status).toBe(404);

    const anonAccess = await api
      .get(`/api/projects/${aliceProjectId}`)
      .set("x-api-key", "test-key");
    expect(anonAccess.status).toBe(404);
  });

  it("blocks bob from alices nested resources", async () => {
    const aliceTable = await api
      .post(`/api/projects/${aliceProjectId}/tables`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${aliceToken}`)
      .send({ name: "leads" });
    expect(aliceTable.status).toBe(201);

    const bobTryTables = await api
      .get(`/api/projects/${aliceProjectId}/tables`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${bobToken}`);
    expect(bobTryTables.status).toBe(404);
  });

  it("rejects password change with wrong current password", async () => {
    const res = await api
      .patch("/api/auth/me/password")
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${aliceToken}`)
      .send({ currentPassword: "wrong-pass", newPassword: "brand-new-pass-789" });
    expect(res.status).toBe(401);
  });

  it("rejects password change reusing the same password", async () => {
    const res = await api
      .patch("/api/auth/me/password")
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${aliceToken}`)
      .send({ currentPassword: "secret-pass-1", newPassword: "secret-pass-1" });
    expect(res.status).toBe(400);
  });

  it("changes password, invalidates old tokens, and issues a new one", async () => {
    const change = await api
      .patch("/api/auth/me/password")
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${aliceToken}`)
      .send({ currentPassword: "secret-pass-1", newPassword: "rotated-pass-456" });
    expect(change.status).toBe(200);
    expect(change.body.data.token).toBeTruthy();
    const newToken = change.body.data.token as string;

    const oldTokenMe = await api
      .get("/api/auth/me")
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${aliceToken}`);
    expect(oldTokenMe.status).toBe(401);

    const newTokenMe = await api
      .get("/api/auth/me")
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${newToken}`);
    expect(newTokenMe.status).toBe(200);
    expect(newTokenMe.body.data.user.email).toBe("alice@example.com");

    const oldLogin = await api
      .post("/api/auth/login")
      .set("x-api-key", "test-key")
      .send({ email: "alice@example.com", password: "secret-pass-1" });
    expect(oldLogin.status).toBe(401);

    const newLogin = await api
      .post("/api/auth/login")
      .set("x-api-key", "test-key")
      .send({ email: "alice@example.com", password: "rotated-pass-456" });
    expect(newLogin.status).toBe(200);

    aliceToken = newToken;
  });

  it("rejects password change without an active token", async () => {
    const res = await api
      .patch("/api/auth/me/password")
      .set("x-api-key", "test-key")
      .send({ currentPassword: "rotated-pass-456", newPassword: "another-pass-999" });
    expect(res.status).toBe(401);
  });
});
