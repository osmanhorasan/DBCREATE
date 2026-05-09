import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";

describe("Snapshot diff endpoint", () => {
  let api: request.SuperTest<request.Test>;
  let token = "";
  let projectId = "";
  let tableId = "";
  let nameColumnId = "";
  let snapshotId = "";

  beforeAll(async () => {
    process.env.API_KEY = "test-key";
    process.env.SQLITE_PATH = "./data/test-snapshot-diff.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);

    const reg = await api
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "diff@example.com", password: "secret-pass-1" });
    expect(reg.status).toBe(201);
    token = reg.body.data.token;

    const auth = (req: request.Test) =>
      req.set("x-api-key", "test-key").set("authorization", `Bearer ${token}`);

    const project = await auth(
      api.post("/api/projects").send({ name: "Diff Project" }),
    );
    expect(project.status).toBe(201);
    projectId = project.body.data.id;

    const table = await auth(
      api.post(`/api/projects/${projectId}/tables`).send({ name: "users" }),
    );
    expect(table.status).toBe(201);
    tableId = table.body.data.id;

    const idCol = await auth(
      api
        .post(`/api/projects/${projectId}/tables/${tableId}/columns`)
        .send({ name: "id", type: "uuid", isPrimary: true }),
    );
    expect(idCol.status).toBe(201);

    const nameCol = await auth(
      api
        .post(`/api/projects/${projectId}/tables/${tableId}/columns`)
        .send({ name: "name", type: "string", nullable: false }),
    );
    expect(nameCol.status).toBe(201);
    nameColumnId = nameCol.body.data.id;

    const snap = await auth(
      api
        .post(`/api/projects/${projectId}/snapshots`)
        .send({ name: "Initial" }),
    );
    expect(snap.status).toBe(201);
    snapshotId = snap.body.data.id;

    const emailCol = await auth(
      api
        .post(`/api/projects/${projectId}/tables/${tableId}/columns`)
        .send({ name: "email", type: "string", nullable: true }),
    );
    expect(emailCol.status).toBe(201);

    const update = await auth(
      api
        .patch(
          `/api/projects/${projectId}/tables/${tableId}/columns/${nameColumnId}`,
        )
        .send({ nullable: true }),
    );
    expect(update.status).toBe(200);

    const ordersTable = await auth(
      api
        .post(`/api/projects/${projectId}/tables`)
        .send({ name: "orders" }),
    );
    expect(ordersTable.status).toBe(201);
  });

  const auth = (req: request.Test) =>
    req.set("x-api-key", "test-key").set("authorization", `Bearer ${token}`);

  it("returns a diff between snapshot and current schema", async () => {
    const res = await auth(
      api
        .get(`/api/projects/${projectId}/snapshots/${snapshotId}/diff`)
        .query({ dialect: "sqlite" }),
    );
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);

    const body = res.body.data;
    expect(body.from.kind).toBe("snapshot");
    expect(body.to.kind).toBe("current");

    const tables = body.diff.tables as Array<{ kind: string; table: { name: string } }>;
    expect(tables.some((t) => t.kind === "added" && t.table.name === "orders")).toBe(true);
    const userChanged = tables.find(
      (t) => t.kind === "changed" && t.table.name === "users",
    ) as
      | {
          kind: "changed";
          columns: Array<{ kind: string; column: { name: string } }>;
        }
      | undefined;
    expect(userChanged).toBeDefined();
    expect(
      userChanged!.columns.some(
        (c) => c.kind === "added" && c.column.name === "email",
      ),
    ).toBe(true);
    expect(
      userChanged!.columns.some(
        (c) => c.kind === "changed" && c.column.name === "name",
      ),
    ).toBe(true);

    expect(body.migration.dialect).toBe("sqlite");
    expect(typeof body.migration.sql).toBe("string");
    expect(body.migration.sql).toContain("CREATE TABLE \"orders\"");
    expect(body.migration.sql).toContain("ALTER TABLE \"users\" ADD COLUMN \"email\"");
    expect(body.migration.warnings.length).toBeGreaterThan(0);
  });

  it("returns an empty migration when comparing snapshot with itself", async () => {
    const res = await auth(
      api
        .get(`/api/projects/${projectId}/snapshots/${snapshotId}/diff`)
        .query({ compareTo: snapshotId, dialect: "postgres" }),
    );
    expect(res.status).toBe(200);
    const body = res.body.data;
    expect(body.diff.tables.length).toBe(0);
    expect(body.diff.relations.length).toBe(0);
    expect(body.migration.sql).not.toContain("ALTER TABLE");
    expect(body.migration.sql).not.toContain("CREATE TABLE");
  });

  it("validates dialect query param", async () => {
    const res = await auth(
      api
        .get(`/api/projects/${projectId}/snapshots/${snapshotId}/diff`)
        .query({ dialect: "oracle" }),
    );
    expect(res.status).toBe(400);
  });

  it("returns 404 for missing snapshot", async () => {
    const fake = "00000000-0000-0000-0000-000000000000";
    const res = await auth(
      api.get(`/api/projects/${projectId}/snapshots/${fake}/diff`),
    );
    expect(res.status).toBe(404);
  });
});
