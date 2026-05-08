import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";

describe("Multi-condition search and streaming export", () => {
  let api: request.SuperTest<request.Test>;
  let token = "";
  let projectId = "";
  let tableId = "";

  beforeAll(async () => {
    process.env.API_KEY = "test-key";
    process.env.SQLITE_PATH = "./data/test-search.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);

    const reg = await api
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "stream@example.com", password: "stream-pass-1" });
    token = reg.body.data.token;

    const projectRes = await api
      .post("/api/projects")
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "Stream Project" });
    projectId = projectRes.body.data.id;

    const tableRes = await api
      .post(`/api/projects/${projectId}/tables`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "users" });
    tableId = tableRes.body.data.id;

    const cols = [
      { name: "email", type: "string", nullable: false },
      { name: "score", type: "int", nullable: true },
      { name: "is_active", type: "bool", nullable: true },
    ];
    for (const col of cols) {
      const r = await api
        .post(`/api/projects/${projectId}/tables/${tableId}/columns`)
        .set("x-api-key", "test-key")
        .set("authorization", `Bearer ${token}`)
        .send(col);
      expect(r.status).toBe(201);
    }

    const fixtures = [
      { email: "alice@example.com", score: 90, is_active: true },
      { email: "bob@example.com", score: 40, is_active: false },
      { email: "carol@test.com", score: 70, is_active: true },
      { email: "dan@test.com", score: 20, is_active: true },
    ];
    for (const data of fixtures) {
      const r = await api
        .post(`/api/projects/${projectId}/tables/${tableId}/rows`)
        .set("x-api-key", "test-key")
        .set("authorization", `Bearer ${token}`)
        .send({ data });
      expect(r.status).toBe(201);
    }
  });

  it("performs multi-condition AND/OR search", async () => {
    const res = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows/search`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({
        limit: 50,
        offset: 0,
        sort: [{ field: "score", dir: "desc" }],
        filter: {
          logic: "and",
          conditions: [
            { field: "is_active", op: "eq", value: true },
            {
              logic: "or",
              conditions: [
                { field: "email", op: "contains", value: "test" },
                { field: "score", op: "gte", value: 80 },
              ],
            },
          ],
        },
      });
    expect(res.status).toBe(200);
    const emails = res.body.data.map((r: { data: { email: string } }) => r.data.email);
    expect(emails).toContain("alice@example.com");
    expect(emails).toContain("carol@test.com");
    expect(emails).toContain("dan@test.com");
    expect(emails).not.toContain("bob@example.com");
    expect(res.body.data[0].data.email).toBe("alice@example.com");
  });

  it("supports isNull / isNotNull operators", async () => {
    const insertNull = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ data: { email: "null@example.com", score: null, is_active: null } });
    expect(insertNull.status).toBe(201);

    const res = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows/search`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({
        filter: { logic: "and", conditions: [{ field: "score", op: "isNull" }] },
      });
    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBe(1);
    expect(res.body.data[0].data.email).toBe("null@example.com");
  });

  it("streams SQL export with INSERTs", async () => {
    const res = await api
      .get(`/api/projects/${projectId}/export/sql?dialect=sqlite&withData=true&stream=true`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .buffer(true)
      .parse((response, callback) => {
        let chunks = "";
        response.setEncoding("utf8");
        response.on("data", (c: string) => (chunks += c));
        response.on("end", () => callback(null, chunks));
      });

    expect(res.status).toBe(200);
    const body = res.body as unknown as string;
    expect(body).toContain("CREATE TABLE");
    expect(body).toContain("INSERT INTO");
    expect(body).toContain("alice@example.com");
  });

  it("streams CSV export", async () => {
    const res = await api
      .get(`/api/projects/${projectId}/export/csv?stream=true&tableId=${tableId}`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .buffer(true)
      .parse((response, callback) => {
        let chunks = "";
        response.setEncoding("utf8");
        response.on("data", (c: string) => (chunks += c));
        response.on("end", () => callback(null, chunks));
      });

    expect(res.status).toBe(200);
    const body = res.body as unknown as string;
    const lines = body.trim().split(/\r?\n/);
    expect(lines[0]).toBe("email,score,is_active");
    expect(lines.length).toBeGreaterThan(4);
  });
});
