import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";
import { physicalTableName, quoteIdent } from "@dbcreate/runtime-core";

describe("publish: real SQLite tables", () => {
  let api: request.SuperTest<request.Test>;
  let token = "";
  let projectId = "";
  let tableId = "";
  let slug = "";
  let rowId = "";

  const auth = (req: request.Test) =>
    req.set("x-api-key", "test-key").set("authorization", `Bearer ${token}`);

  beforeAll(async () => {
    process.env.API_KEY = "test-key";
    process.env.SQLITE_PATH = "./data/test-publish-sql.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);

    const reg = await api
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "publish@example.com", password: "secret-pass-1" });
    expect(reg.status).toBe(201);
    token = reg.body.data.token;

    const project = await auth(api.post("/api/projects").send({ name: "Publish SQL" }));
    expect(project.status).toBe(201);
    projectId = project.body.data.id;

    const table = await auth(
      api.post(`/api/projects/${projectId}/tables`).send({ name: "items" }),
    );
    expect(table.status).toBe(201);
    tableId = table.body.data.id;

    const col = await auth(
      api.post(`/api/projects/${projectId}/tables/${tableId}/columns`).send({
        name: "title",
        type: "string",
        nullable: false,
      }),
    );
    expect(col.status).toBe(201);

    const row = await auth(
      api.post(`/api/projects/${projectId}/tables/${tableId}/rows`).send({ data: { title: "Draft" } }),
    );
    expect(row.status).toBe(201);
    rowId = row.body.data.id;

    const cfg = await auth(api.get(`/api/projects/${projectId}/rest-api`));
    expect(cfg.status).toBe(200);
    expect(cfg.body.data.published).toBe(false);
    slug = cfg.body.data.slug;
  });

  it("creates a physical table and copies JSON rows on REST enable", async () => {
    const res = await auth(
      api.patch(`/api/projects/${projectId}/rest-api`).send({ enabled: true }),
    );
    expect(res.status).toBe(200);
    expect(res.body.data.enabled).toBe(true);
    expect(res.body.data.published).toBe(true);
    expect(res.body.data.publishedSlug).toBe(slug);

    const { getDb } = await import("../src/db/sqlite");
    const db = await getDb();
    const phys = physicalTableName(slug, "items");
    const info = await db.all<{ name: string }[]>(`PRAGMA table_info(${quoteIdent(phys)})`);
    const names = info.map((c) => c.name);
    expect(names).toContain("id");
    expect(names).toContain("createdAt");
    expect(names).toContain("updatedAt");
    expect(names).toContain("title");

    const copied = await db.get<{ title: string; id: string }>(
      `SELECT id, title FROM ${quoteIdent(phys)} WHERE id = ?`,
      rowId,
    );
    expect(copied?.title).toBe("Draft");
  });

  it("reads and writes Studio rows from SQL after publish (not rows_meta)", async () => {
    const created = await auth(
      api.post(`/api/projects/${projectId}/tables/${tableId}/rows`).send({ data: { title: "Live" } }),
    );
    expect(created.status).toBe(201);
    const liveId = created.body.data.id as string;

    const list = await auth(
      api.get(`/api/projects/${projectId}/tables/${tableId}/rows`).query({
        filterField: "title",
        filterOp: "eq",
        filterValue: "Live",
      }),
    );
    expect(list.status).toBe(200);
    expect(list.body.data.some((r: { id: string }) => r.id === liveId)).toBe(true);

    const { getDb } = await import("../src/db/sqlite");
    const db = await getDb();
    const phys = physicalTableName(slug, "items");
    const inSql = await db.get<{ id: string }>(
      `SELECT id FROM ${quoteIdent(phys)} WHERE id = ?`,
      liveId,
    );
    expect(inSql?.id).toBe(liveId);
    const inJson = await db.get<{ id: string }>(
      `SELECT id FROM rows_meta WHERE id = ?`,
      liveId,
    );
    expect(inJson).toBeFalsy();
  });

  it("adds new columns on re-publish via ALTER", async () => {
    const col = await auth(
      api.post(`/api/projects/${projectId}/tables/${tableId}/columns`).send({
        name: "views",
        type: "int",
        nullable: true,
      }),
    );
    expect(col.status).toBe(201);

    const res = await auth(
      api.patch(`/api/projects/${projectId}/rest-api`).send({ enabled: true }),
    );
    expect(res.status).toBe(200);

    const { getDb } = await import("../src/db/sqlite");
    const db = await getDb();
    const phys = physicalTableName(slug, "items");
    const info = await db.all<{ name: string }[]>(`PRAGMA table_info(${quoteIdent(phys)})`);
    expect(info.map((c) => c.name)).toContain("views");
  });

  it("returns a recreate warning when a published column type changes", async () => {
    const cols = await auth(api.get(`/api/projects/${projectId}/tables/${tableId}/columns`));
    expect(cols.status).toBe(200);
    const title = (cols.body.data as Array<{ id: string; name: string }>).find((c) => c.name === "title");
    expect(title).toBeTruthy();

    const patched = await auth(
      api.patch(`/api/projects/${projectId}/tables/${tableId}/columns/${title!.id}`).send({
        type: "int",
      }),
    );
    expect(patched.status).toBe(200);

    const cfg = await auth(api.get(`/api/projects/${projectId}/rest-api`));
    expect(cfg.status).toBe(200);
    const warnings = cfg.body.data.schemaWarnings as string[];
    expect(warnings.some((w) => /title/.test(w) && /recreate/.test(w))).toBe(true);

    const republish = await auth(
      api.patch(`/api/projects/${projectId}/rest-api`).send({ enabled: true }),
    );
    expect(republish.status).toBe(200);
    expect(
      (republish.body.data.schemaWarnings as string[]).some((w) => /title/.test(w) && /recreate/.test(w)),
    ).toBe(true);

    const { getDb } = await import("../src/db/sqlite");
    const db = await getDb();
    const phys = physicalTableName(slug, "items");
    const info = await db.all<{ name: string; type: string }[]>(`PRAGMA table_info(${quoteIdent(phys)})`);
    const live = info.find((c) => c.name === "title");
    expect(live?.type.toUpperCase()).toBe("TEXT");
  });

  it("does not drop physical tables when REST is disabled", async () => {
    const res = await auth(
      api.patch(`/api/projects/${projectId}/rest-api`).send({ enabled: false }),
    );
    expect(res.status).toBe(200);
    expect(res.body.data.enabled).toBe(false);
    expect(res.body.data.published).toBe(true);

    const { getDb } = await import("../src/db/sqlite");
    const db = await getDb();
    const phys = physicalTableName(slug, "items");
    const info = await db.all<{ name: string }[]>(`PRAGMA table_info(${quoteIdent(phys)})`);
    expect(info.length).toBeGreaterThan(0);
  });

  it("keeps unpublished projects on JSON rows_meta", async () => {
    const other = await auth(api.post("/api/projects").send({ name: "Still JSON" }));
    const otherId = other.body.data.id as string;
    const table = await auth(
      api.post(`/api/projects/${otherId}/tables`).send({ name: "notes" }),
    );
    const otherTableId = table.body.data.id as string;
    await auth(
      api.post(`/api/projects/${otherId}/tables/${otherTableId}/columns`).send({
        name: "body",
        type: "string",
        nullable: true,
      }),
    );
    const row = await auth(
      api.post(`/api/projects/${otherId}/tables/${otherTableId}/rows`).send({ data: { body: "json" } }),
    );
    expect(row.status).toBe(201);

    const { getDb } = await import("../src/db/sqlite");
    const db = await getDb();
    const stored = await db.get<{ data_json: string }>(
      `SELECT data_json FROM rows_meta WHERE id = ?`,
      row.body.data.id,
    );
    expect(JSON.parse(stored?.data_json ?? "{}").body).toBe("json");
  });
});
