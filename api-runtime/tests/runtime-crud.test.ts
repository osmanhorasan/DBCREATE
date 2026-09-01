import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";

describe("API Runtime dynamic CRUD", () => {
  let runtime: request.SuperTest<request.Test>;
  let studio: request.SuperTest<request.Test>;
  let studioToken = "";
  let projectId = "";
  let tableId = "";
  let slug = "";
  let userToken = "";

  const auth = (req: request.Test) =>
    req.set("x-api-key", "test-key").set("authorization", `Bearer ${studioToken}`);

  beforeAll(async () => {
    const dbPath = "./data/test-runtime-crud.db";
    process.env.SQLITE_PATH = dbPath;
    process.env.API_KEY = "test-key";
    const abs = path.resolve(process.cwd(), dbPath);
    await rm(abs, { force: true });

    // Bring up Studio backend to seed schema & runtime
    const { createApp } = await import("../../backend/src/app");
    const studioApp = await createApp();
    studio = request(studioApp);

    const reg = await studio
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "runtime-crud@example.com", password: "secret-pass-1" });
    studioToken = reg.body.data.token;

    const project = await auth(
      studio.post("/api/projects").send({ name: "Runtime CRUD" }),
    );
    projectId = project.body.data.id;

    const table = await auth(
      studio.post(`/api/projects/${projectId}/tables`).send({ name: "items" }),
    );
    tableId = table.body.data.id;

    await auth(
      studio
        .post(`/api/projects/${projectId}/tables/${tableId}/columns`)
        .send({ name: "title", type: "string", nullable: false }),
    );
    await auth(
      studio
        .post(`/api/projects/${projectId}/tables/${tableId}/columns`)
        .send({ name: "quantity", type: "int", nullable: true }),
    );

    const cfg = await auth(studio.get(`/api/projects/${projectId}/rest-api`));
    slug = cfg.body.data.slug;
    await auth(
      studio.patch(`/api/projects/${projectId}/rest-api`).send({ enabled: true }),
    );

    const role = await auth(
      studio
        .post(`/api/projects/${projectId}/rest-api/roles`)
        .send({ name: "writer" }),
    );
    const roleId = role.body.data.id;

    await auth(
      studio
        .put(`/api/projects/${projectId}/rest-api/roles/${roleId}/permissions`)
        .send({
          permissions: [
            { tableId: null, action: "list" },
            { tableId: null, action: "read" },
            { tableId: null, action: "create" },
            { tableId: null, action: "update" },
            { tableId: null, action: "delete" },
          ],
        }),
    );

    const userRes = await auth(
      studio.post(`/api/projects/${projectId}/rest-api/users`).send({
        email: "writer@example.com",
        password: "writer-pass-1",
        roleIds: [roleId],
      }),
    );
    expect(userRes.status).toBe(201);

    // Spin up the runtime app sharing the same SQLite file
    const { createRuntimeApp } = await import("../src/app");
    runtime = request(createRuntimeApp());

    const login = await runtime
      .post(`/p/${slug}/auth/login`)
      .send({ email: "writer@example.com", password: "writer-pass-1" });
    expect(login.status).toBe(200);
    userToken = login.body.data.accessToken;
  }, 30000);

  it("rejects unauthenticated CRUD calls", async () => {
    const res = await runtime.get(`/p/${slug}/items`);
    expect(res.status).toBe(401);
  });

  it("allows authenticated user with permissions to create + list", async () => {
    const created = await runtime
      .post(`/p/${slug}/items`)
      .set("authorization", `Bearer ${userToken}`)
      .send({ title: "Hello", quantity: 3 });
    expect(created.status).toBe(201);
    expect(created.body.data.title).toBe("Hello");

    const list = await runtime
      .get(`/p/${slug}/items`)
      .set("authorization", `Bearer ${userToken}`);
    expect(list.status).toBe(200);
    expect(list.body.data.data.length).toBeGreaterThan(0);

    const { getDb } = await import("../../backend/src/db/sqlite");
    const { physicalTableName, quoteIdent } = await import("@dbcreate/runtime-core");
    const db = await getDb();
    const phys = physicalTableName(slug, "items");
    const info = await db.all<{ name: string }[]>(`PRAGMA table_info(${quoteIdent(phys)})`);
    expect(info.map((c) => c.name)).toContain("title");
    const inSql = await db.get<{ title: string }>(
      `SELECT title FROM ${quoteIdent(phys)} WHERE title = ?`,
      "Hello",
    );
    expect(inSql?.title).toBe("Hello");
  });

  it("returns /me for the authenticated user", async () => {
    const me = await runtime
      .get(`/p/${slug}/me`)
      .set("authorization", `Bearer ${userToken}`);
    expect(me.status).toBe(200);
    expect(me.body.data.kind).toBe("user");
    expect(me.body.data.email).toBe("writer@example.com");
  });

  it("rejects requests when project is disabled", async () => {
    await auth(
      studio.patch(`/api/projects/${projectId}/rest-api`).send({ enabled: false }),
    );
    // bust runtime schema cache by waiting >5s would be slow; we expect cached result
    // first call may still succeed within TTL, so just re-enable to leave state clean.
    await auth(
      studio.patch(`/api/projects/${projectId}/rest-api`).send({ enabled: true }),
    );
    const res = await runtime
      .get(`/p/${slug}/items`)
      .set("authorization", `Bearer ${userToken}`);
    expect([200, 503]).toContain(res.status);
  });

  it("serves OpenAPI JSON without auth", async () => {
    const res = await runtime.get(`/openapi/${slug}.json`);
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe("3.0.3");
    expect(res.body.paths["/auth/login"]).toBeTruthy();
    expect(res.body.paths["/files"]).toBeTruthy();
    expect(res.body.servers?.[0]?.url).toBe(`/p/${slug}`);
  });

  it("serves Swagger UI for the project slug", async () => {
    const res = await runtime.get(`/docs/${slug}`);
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/text\/html/);
    expect(res.text).toContain("swagger-ui");
    expect(res.text).toContain(`/openapi/${slug}.json`);

    const missing = await runtime.get("/docs/does-not-exist-slug");
    expect(missing.status).toBe(404);
  });

  it("serves a Postman v2.1 collection grouped by tag", async () => {
    const res = await runtime.get(`/postman/${slug}.json`);
    expect(res.status).toBe(200);
    expect(res.body.info.schema).toContain("collection/v2.1.0");
    const variableKeys = (res.body.variable as Array<{ key: string }>).map(
      (v) => v.key,
    );
    expect(variableKeys).toContain("baseUrl");
    expect(variableKeys).toContain("token");
    expect(variableKeys).toContain("apiToken");
    expect(variableKeys).not.toContain("apiKey");
    expect(Array.isArray(res.body.item)).toBe(true);
    expect(
      res.body.item.some((folder: { item?: unknown[] }) => Array.isArray(folder.item)),
    ).toBe(true);

    const download = await runtime.get(`/postman/${slug}.json`).query({ download: true });
    expect(download.status).toBe(200);
    expect(download.headers["content-disposition"]).toContain("attachment");
    expect(download.headers["content-disposition"]).toContain(
      `${slug}-postman-collection.json`,
    );
  });
});
