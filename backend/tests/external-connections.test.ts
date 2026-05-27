import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";

describe("External DB Connections", () => {
  let api: request.SuperTest<request.Test>;
  let token = "";
  let projectId = "";

  beforeAll(async () => {
    process.env.API_KEY = "test-key";
    process.env.SQLITE_PATH = "./data/test-external.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);

    const reg = await api
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "external@test.com", password: "external-pass" });
    token = reg.body.data.token;

    const proj = await api
      .post("/api/projects")
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "External Test" });
    projectId = proj.body.data.id;
  });

  it("creates a connection", async () => {
    const res = await api
      .post(`/api/projects/${projectId}/external`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({
        name: "Test SQLite",
        dbType: "sqlite",
        database: ":memory:",
      });
    expect(res.status).toBe(201);
    expect(res.body.data.name).toBe("Test SQLite");
    expect(res.body.data.dbType).toBe("sqlite");
  });

  it("lists connections", async () => {
    const res = await api
      .get(`/api/projects/${projectId}/external`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
  });

  it("gets a connection by id", async () => {
    const list = await api
      .get(`/api/projects/${projectId}/external`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    const id = list.body.data[0]!.id;

    const res = await api
      .get(`/api/projects/${projectId}/external/${id}`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(id);
  });

  it("updates a connection", async () => {
    const list = await api
      .get(`/api/projects/${projectId}/external`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    const id = list.body.data[0]!.id;

    const res = await api
      .patch(`/api/projects/${projectId}/external/${id}`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "Updated SQLite" });
    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe("Updated SQLite");
  });

  it("tests a connection - succeeds for :memory: sqlite", async () => {
    const list = await api
      .get(`/api/projects/${projectId}/external`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    const id = list.body.data[0]!.id;

    const res = await api
      .post(`/api/projects/${projectId}/external/${id}/test`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.connected).toBe(true);
  });

  it("introspect returns 404 on missing connection", async () => {
    const fakeUuid = "00000000-0000-0000-0000-000000000000";
    const res = await api
      .post(`/api/projects/${projectId}/external/${fakeUuid}/introspect`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(res.status).toBe(404);
  });

  it("deletes a connection", async () => {
    const list = await api
      .get(`/api/projects/${projectId}/external`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    const id = list.body.data[0]!.id;

    const res = await api
      .delete(`/api/projects/${projectId}/external/${id}`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.deleted).toBe(true);

    const getRes = await api
      .get(`/api/projects/${projectId}/external/${id}`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(getRes.status).toBe(404);
  });

  it("rejects invalid dbType", async () => {
    const res = await api
      .post(`/api/projects/${projectId}/external`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "Bad", dbType: "mongodb" });
    expect(res.status).toBe(400);
  });

  it("creates a second connection for delete cascade test", async () => {
    const res = await api
      .post(`/api/projects/${projectId}/external`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({
        name: "Second SQLite",
        dbType: "sqlite",
        database: ":memory:",
      });
    expect(res.status).toBe(201);
    expect(res.body.data.name).toBe("Second SQLite");
  });

  it("imports tables and data from an external SQLite file", async () => {
    // 1. Create a SQLite file with tables + data
    const { default: sqlite3 } = await import("sqlite3");
    const { open } = await import("sqlite");
    const srcPath = path.resolve(process.cwd(), "./data/test-external-src.db");
    await rm(srcPath, { force: true });

    const srcDb = await open({
      filename: srcPath,
      driver: sqlite3.Database,
    });
    await srcDb.exec(`
      CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, email TEXT);
      INSERT INTO users VALUES (1, 'Alice', 'alice@test.com');
      INSERT INTO users VALUES (2, 'Bob', 'bob@test.com');
      CREATE TABLE posts (id INTEGER PRIMARY KEY, title TEXT);
      INSERT INTO posts VALUES (1, 'Hello');
    `);
    await srcDb.close();

    // 2. Create external connection pointing to this file
    const connRes = await api
      .post(`/api/projects/${projectId}/external`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({
        name: "Import Test Source",
        dbType: "sqlite",
        database: srcPath,
      });
    expect(connRes.status).toBe(201);
    const connId = connRes.body.data.id;

    // 3. Introspect to verify tables are visible
    const introRes = await api
      .post(`/api/projects/${projectId}/external/${connId}/introspect`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(introRes.status).toBe(200);
    expect(introRes.body.data).toHaveLength(2);
    const tableNames = introRes.body.data.map((t: { name: string }) => t.name).sort();
    expect(tableNames).toEqual(["posts", "users"]);

    // 4. Import
    const importRes = await api
      .post(`/api/projects/${projectId}/external/${connId}/import`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({});
    expect(importRes.status).toBe(200);
    expect(importRes.body.data.tablesImported).toBe(2);
    expect(importRes.body.data.rowsImported).toBe(3);
    expect(importRes.body.data.ok).toBe(true);

    // 5. Verify tables created in project
    const tablesRes = await api
      .get(`/api/projects/${projectId}/tables`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(tablesRes.status).toBe(200);

    const projectTableNames = tablesRes.body.data.map((t: { name: string }) => t.name).sort();
    expect(projectTableNames).toContain("users");
    expect(projectTableNames).toContain("posts");

    // 6. Verify rows were imported for users table
    const usersTable = tablesRes.body.data.find((t: { name: string }) => t.name === "users");
    const rowsRes = await api
      .get(`/api/projects/${projectId}/tables/${usersTable.id}/rows`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(rowsRes.status).toBe(200);
    expect(rowsRes.body.data).toHaveLength(2);

    // Cleanup: remove source db file
    await rm(srcPath, { force: true });
  });
});
