import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";

const ENV_KEY = "env-admin-key";

describe("Multi-key API key management", () => {
  let api: request.SuperTest<request.Test>;
  let token = "";
  let createdKeyId = "";
  let createdRawKey = "";

  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    process.env.API_KEY = ENV_KEY;
    process.env.SQLITE_PATH = "./data/test-api-keys.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);

    const reg = await api
      .post("/api/auth/register")
      .set("x-api-key", ENV_KEY)
      .send({ email: "keys@example.com", password: "keys-pass-123" });
    token = reg.body.data.token;
  });

  it("requires authentication to list keys", async () => {
    const res = await api.get("/api/api-keys").set("x-api-key", ENV_KEY);
    expect(res.status).toBe(401);
  });

  it("creates a key and returns the plaintext once", async () => {
    const res = await api
      .post("/api/api-keys")
      .set("x-api-key", ENV_KEY)
      .set("authorization", `Bearer ${token}`)
      .send({ name: "my-laptop" });
    expect(res.status).toBe(201);
    expect(res.body.data.name).toBe("my-laptop");
    expect(typeof res.body.data.rawKey).toBe("string");
    expect(res.body.data.rawKey.startsWith("dbc_")).toBe(true);
    expect(res.body.data.prefix.startsWith("dbc_")).toBe(true);
    expect(res.body.data.rawKey).not.toBe(res.body.data.prefix);
    expect(res.body.data.revokedAt).toBeNull();
    createdKeyId = res.body.data.id;
    createdRawKey = res.body.data.rawKey;
  });

  it("lists keys without leaking the plaintext", async () => {
    const res = await api
      .get("/api/api-keys")
      .set("x-api-key", ENV_KEY)
      .set("authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(1);
    expect(res.body.data[0].id).toBe(createdKeyId);
    expect(res.body.data[0].rawKey).toBeUndefined();
    expect(res.body.data[0].key_hash).toBeUndefined();
  });

  it("can authenticate using the freshly created DB key (replacing env API_KEY)", async () => {
    const res = await api
      .get("/api/auth/me")
      .set("x-api-key", createdRawKey)
      .set("authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe("keys@example.com");
  });

  it("rejects a bogus key", async () => {
    const res = await api
      .get("/api/auth/me")
      .set("x-api-key", "dbc_aaaaaaaaaaaa_not-a-real-key")
      .set("authorization", `Bearer ${token}`);
    expect(res.status).toBe(401);
  });

  it("revoking the key blocks further use", async () => {
    const del = await api
      .delete(`/api/api-keys/${createdKeyId}`)
      .set("x-api-key", ENV_KEY)
      .set("authorization", `Bearer ${token}`);
    expect(del.status).toBe(200);

    const blocked = await api
      .get("/api/auth/me")
      .set("x-api-key", createdRawKey);
    expect(blocked.status).toBe(401);

    const list = await api
      .get("/api/api-keys")
      .set("x-api-key", ENV_KEY)
      .set("authorization", `Bearer ${token}`);
    expect(list.body.data[0].revokedAt).not.toBeNull();
  });

  it("revoking an unknown key returns 404", async () => {
    const res = await api
      .delete("/api/api-keys/00000000-0000-0000-0000-000000000000")
      .set("x-api-key", ENV_KEY)
      .set("authorization", `Bearer ${token}`);
    expect(res.status).toBe(404);
  });

  it("a second user cannot see or revoke another user's key", async () => {
    const aliceCreate = await api
      .post("/api/api-keys")
      .set("x-api-key", ENV_KEY)
      .set("authorization", `Bearer ${token}`)
      .send({ name: "alice-key" });
    expect(aliceCreate.status).toBe(201);
    const aliceKeyId = aliceCreate.body.data.id;

    const bobReg = await api
      .post("/api/auth/register")
      .set("x-api-key", ENV_KEY)
      .send({ email: "bob@example.com", password: "bob-pass-1234" });
    const bobToken = bobReg.body.data.token;

    const bobList = await api
      .get("/api/api-keys")
      .set("x-api-key", ENV_KEY)
      .set("authorization", `Bearer ${bobToken}`);
    expect(bobList.body.data.length).toBe(0);

    const bobRevoke = await api
      .delete(`/api/api-keys/${aliceKeyId}`)
      .set("x-api-key", ENV_KEY)
      .set("authorization", `Bearer ${bobToken}`);
    expect(bobRevoke.status).toBe(404);
  });
});
