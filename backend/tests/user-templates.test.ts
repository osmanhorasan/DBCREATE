import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";

describe("User table templates", () => {
  let api: request.SuperTest<request.Test>;
  let token = "";
  let projectId = "";
  let sourceTableId = "";
  let templateId = "";

  const auth = (req: request.Test) =>
    req.set("x-api-key", "test-key").set("authorization", `Bearer ${token}`);

  beforeAll(async () => {
    process.env.API_KEY = "test-key";
    process.env.SQLITE_PATH = "./data/test-user-templates.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);

    const reg = await api
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "tpl@example.com", password: "secret-pass-1" });
    expect(reg.status).toBe(201);
    token = reg.body.data.token;

    const project = await auth(
      api.post("/api/projects").send({ name: "Templates Project" }),
    );
    expect(project.status).toBe(201);
    projectId = project.body.data.id;

    const table = await auth(
      api.post(`/api/projects/${projectId}/tables`).send({ name: "users" }),
    );
    expect(table.status).toBe(201);
    sourceTableId = table.body.data.id;

    const idCol = await auth(
      api
        .post(`/api/projects/${projectId}/tables/${sourceTableId}/columns`)
        .send({ name: "id", type: "uuid", isPrimary: true }),
    );
    expect(idCol.status).toBe(201);

    const emailCol = await auth(
      api
        .post(`/api/projects/${projectId}/tables/${sourceTableId}/columns`)
        .send({ name: "email", type: "string", isUnique: true, nullable: false }),
    );
    expect(emailCol.status).toBe(201);

    const idxRes = await auth(
      api
        .post(`/api/projects/${projectId}/tables/${sourceTableId}/indexes`)
        .send({ name: "idx_email", columnIds: [emailCol.body.data.id], isUnique: true }),
    );
    expect(idxRes.status).toBe(201);
  });

  it("creates a template by capturing an existing table", async () => {
    const res = await auth(
      api.post("/api/user-templates").send({
        name: "User Profile",
        description: "Standard user table",
        sourceProjectId: projectId,
        sourceTableId,
      }),
    );
    expect(res.status).toBe(201);
    expect(res.body.data.name).toBe("User Profile");
    expect(Array.isArray(res.body.data.schema.columns)).toBe(true);
    expect(res.body.data.schema.columns.length).toBe(2);
    expect(res.body.data.schema.indexes.length).toBe(1);
    expect(res.body.data.schema.indexes[0].columnNames).toContain("email");
    templateId = res.body.data.id;
  });

  it("rejects duplicate template names", async () => {
    const res = await auth(
      api.post("/api/user-templates").send({
        name: "User Profile",
        sourceProjectId: projectId,
        sourceTableId,
      }),
    );
    expect(res.status).toBe(409);
  });

  it("lists the user's templates", async () => {
    const res = await auth(api.get("/api/user-templates"));
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(1);
    expect(res.body.data[0].name).toBe("User Profile");
  });

  it("applies the template as a new table on the project", async () => {
    const res = await auth(
      api
        .post(
          `/api/projects/${projectId}/tables/from-user-template/${templateId}`,
        )
        .send({ name: "customers" }),
    );
    expect(res.status).toBe(201);
    const newTableId = res.body.data.tableId as string;

    const cols = await auth(
      api.get(`/api/projects/${projectId}/tables/${newTableId}/columns`),
    );
    expect(cols.status).toBe(200);
    expect(cols.body.data.map((c: { name: string }) => c.name).sort()).toEqual([
      "email",
      "id",
    ]);

    const idx = await auth(
      api.get(`/api/projects/${projectId}/tables/${newTableId}/indexes`),
    );
    expect(idx.status).toBe(200);
    expect(idx.body.data.length).toBe(1);
    expect(idx.body.data[0].name).toBe("idx_email");
  });

  it("rejects applying when target name is taken", async () => {
    const res = await auth(
      api
        .post(
          `/api/projects/${projectId}/tables/from-user-template/${templateId}`,
        )
        .send({ name: "customers" }),
    );
    expect(res.status).toBe(409);
  });

  it("deletes the template", async () => {
    const res = await auth(api.delete(`/api/user-templates/${templateId}`));
    expect(res.status).toBe(200);
    const list = await auth(api.get("/api/user-templates"));
    expect(list.body.data.length).toBe(0);
  });
});
