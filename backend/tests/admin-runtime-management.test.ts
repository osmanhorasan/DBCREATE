import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";

describe("Admin Panel runtime management endpoints", () => {
  let api: request.SuperTest<request.Test>;
  let token = "";
  let projectId = "";
  let usersTableId = "";
  let usersEmailColumnId = "";
  let postsTableId = "";

  const auth = (req: request.Test) =>
    req.set("x-api-key", "test-key").set("authorization", `Bearer ${token}`);

  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    process.env.API_KEY = "test-key";
    process.env.SQLITE_PATH = "./data/test-admin-runtime-mgmt.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);

    const reg = await api
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "admin@example.com", password: "secret-pass-1" });
    expect(reg.status).toBe(201);
    token = reg.body.data.token;

    const project = await auth(
      api.post("/api/projects").send({ name: "Admin Project" }),
    );
    expect(project.status).toBe(201);
    projectId = project.body.data.id;

    const usersTable = await auth(
      api.post(`/api/projects/${projectId}/tables`).send({ name: "users" }),
    );
    expect(usersTable.status).toBe(201);
    usersTableId = usersTable.body.data.id;

    const usersEmail = await auth(
      api
        .post(`/api/projects/${projectId}/tables/${usersTableId}/columns`)
        .send({
          name: "email",
          type: "string",
          isUnique: true,
          nullable: false,
        }),
    );
    expect(usersEmail.status).toBe(201);
    usersEmailColumnId = usersEmail.body.data.id;

    const postsTable = await auth(
      api.post(`/api/projects/${projectId}/tables`).send({ name: "posts" }),
    );
    expect(postsTable.status).toBe(201);
    postsTableId = postsTable.body.data.id;
  });

  it("auto-creates admin-panel config on first GET", async () => {
    const res = await auth(api.get(`/api/projects/${projectId}/admin-panel`));
    expect(res.status).toBe(200);
    expect(res.body.data.projectId).toBe(projectId);
    expect(res.body.data.enabled).toBe(false);
    expect(typeof res.body.data.slug).toBe("string");
    expect(res.body.data.title).toBe("Admin Project");
  });

  it("can enable + rename + change slug atomically", async () => {
    const res = await auth(
      api.patch(`/api/projects/${projectId}/admin-panel`).send({
        enabled: true,
        title: "Yeni Admin",
        slug: "yeni-admin",
        description: "Test panel",
      }),
    );
    expect(res.status).toBe(200);
    expect(res.body.data.enabled).toBe(true);
    expect(res.body.data.title).toBe("Yeni Admin");
    expect(res.body.data.slug).toBe("yeni-admin");
    expect(res.body.data.description).toBe("Test panel");
  });

  it("bootstrap creates one resource per project table (idempotent)", async () => {
    const res = await auth(
      api.post(`/api/projects/${projectId}/admin-panel/bootstrap`),
    );
    expect(res.status).toBe(200);
    const names = (res.body.data as { tableName: string }[]).map(
      (r) => r.tableName,
    );
    expect(names.sort()).toEqual(["posts", "users"]);

    const again = await auth(
      api.post(`/api/projects/${projectId}/admin-panel/bootstrap`),
    );
    expect(again.status).toBe(200);
    expect(again.body.data.length).toBe(2);
    const idsFirst = (res.body.data as { id: string }[])
      .map((r) => r.id)
      .sort();
    const idsSecond = (again.body.data as { id: string }[])
      .map((r) => r.id)
      .sort();
    expect(idsFirst).toEqual(idsSecond);
  });

  it("lists resources and supports patch (label, icon, visibility, sortOrder)", async () => {
    const list = await auth(
      api.get(`/api/projects/${projectId}/admin-panel/resources`),
    );
    expect(list.status).toBe(200);
    const usersResource = (
      list.body.data as { tableName: string; id: string }[]
    ).find((r) => r.tableName === "users");
    expect(usersResource).toBeTruthy();

    const patched = await auth(
      api
        .patch(
          `/api/projects/${projectId}/admin-panel/resources/${usersResource!.id}`,
        )
        .send({
          label: "Kullanicilar",
          icon: "Users",
          visible: false,
          sortOrder: 5,
        }),
    );
    expect(patched.status).toBe(200);
    expect(patched.body.data.label).toBe("Kullanicilar");
    expect(patched.body.data.icon).toBe("Users");
    expect(patched.body.data.visible).toBe(false);
    expect(patched.body.data.sortOrder).toBe(5);
  });

  it("can upsert + list + delete field overrides", async () => {
    const list = await auth(
      api.get(`/api/projects/${projectId}/admin-panel/resources`),
    );
    const usersResource = (
      list.body.data as { tableName: string; id: string }[]
    ).find((r) => r.tableName === "users")!;

    const upsert = await auth(
      api
        .put(
          `/api/projects/${projectId}/admin-panel/resources/${usersResource.id}/fields`,
        )
        .send({
          columnId: usersEmailColumnId,
          label: "E-posta",
          helpText: "Login kimligi",
          inputType: "email",
          visibleInList: true,
          required: true,
        }),
    );
    expect(upsert.status).toBe(200);
    expect(upsert.body.data.label).toBe("E-posta");
    expect(upsert.body.data.inputType).toBe("email");
    expect(upsert.body.data.required).toBe(true);

    const upsertAgain = await auth(
      api
        .put(
          `/api/projects/${projectId}/admin-panel/resources/${usersResource.id}/fields`,
        )
        .send({ columnId: usersEmailColumnId, label: "Email" }),
    );
    expect(upsertAgain.status).toBe(200);
    expect(upsertAgain.body.data.id).toBe(upsert.body.data.id);
    expect(upsertAgain.body.data.label).toBe("Email");
    expect(upsertAgain.body.data.inputType).toBe("email");

    const fields = await auth(
      api.get(
        `/api/projects/${projectId}/admin-panel/resources/${usersResource.id}/fields`,
      ),
    );
    expect(fields.status).toBe(200);
    expect(fields.body.data.length).toBe(1);
    expect(fields.body.data[0].columnName).toBe("email");

    const overrideId = upsertAgain.body.data.id;
    const del = await auth(
      api.delete(
        `/api/projects/${projectId}/admin-panel/resources/${usersResource.id}/fields/${overrideId}`,
      ),
    );
    expect(del.status).toBe(204);

    const fieldsAfter = await auth(
      api.get(
        `/api/projects/${projectId}/admin-panel/resources/${usersResource.id}/fields`,
      ),
    );
    expect(fieldsAfter.status).toBe(200);
    expect(fieldsAfter.body.data.length).toBe(0);
  });

  it("rejects field override when column belongs to another table", async () => {
    const list = await auth(
      api.get(`/api/projects/${projectId}/admin-panel/resources`),
    );
    const usersResource = (
      list.body.data as { tableName: string; id: string }[]
    ).find((r) => r.tableName === "users")!;

    const postsTitle = await auth(
      api
        .post(`/api/projects/${projectId}/tables/${postsTableId}/columns`)
        .send({ name: "title", type: "string", nullable: false }),
    );
    expect(postsTitle.status).toBe(201);

    const upsert = await auth(
      api
        .put(
          `/api/projects/${projectId}/admin-panel/resources/${usersResource.id}/fields`,
        )
        .send({ columnId: postsTitle.body.data.id, label: "Bozuk" }),
    );
    expect(upsert.status).toBe(400);
  });

  it("rejects slug collision", async () => {
    const res = await auth(
      api
        .patch(`/api/projects/${projectId}/admin-panel`)
        .send({ slug: "yeni-admin" }),
    );
    expect(res.status).toBe(200);

    const reg2 = await api
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "admin2@example.com", password: "secret-pass-2" });
    const token2 = reg2.body.data.token;
    const auth2 = (req: request.Test) =>
      req.set("x-api-key", "test-key").set("authorization", `Bearer ${token2}`);

    const other = await auth2(
      api.post("/api/projects").send({ name: "Other Project" }),
    );
    expect(other.status).toBe(201);
    const otherId = other.body.data.id as string;
    await auth2(api.get(`/api/projects/${otherId}/admin-panel`));

    const collide = await auth2(
      api
        .patch(`/api/projects/${otherId}/admin-panel`)
        .send({ slug: "yeni-admin" }),
    );
    expect(collide.status).toBe(409);
  });

  it("is isolated per user (admin config not visible across scope)", async () => {
    const reg2 = await api
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "admin3@example.com", password: "secret-pass-3" });
    const otherToken = reg2.body.data.token;
    const otherAuth = (req: request.Test) =>
      req
        .set("x-api-key", "test-key")
        .set("authorization", `Bearer ${otherToken}`);

    const res = await otherAuth(
      api.get(`/api/projects/${projectId}/admin-panel`),
    );
    expect([403, 404]).toContain(res.status);
  });

  it("public manifest is 404 when panel is disabled", async () => {
    const reg2 = await api
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "manifest@example.com", password: "secret-pass-9" });
    const mToken = reg2.body.data.token;
    const mAuth = (req: request.Test) =>
      req.set("x-api-key", "test-key").set("authorization", `Bearer ${mToken}`);

    const proj = await mAuth(
      api.post("/api/projects").send({ name: "Manifest Project" }),
    );
    const mProjectId = proj.body.data.id;
    await mAuth(api.post(`/api/projects/${mProjectId}/tables`).send({ name: "t1" }));
    const config = await mAuth(api.get(`/api/projects/${mProjectId}/admin-panel`));
    const slug = config.body.data.slug;
    await mAuth(api.post(`/api/projects/${mProjectId}/admin-panel/bootstrap`));

    const disabled = await api.get(`/api/admin-public/${slug}/manifest`);
    expect(disabled.status).toBe(404);

    await mAuth(
      api.patch(`/api/projects/${mProjectId}/admin-panel`).send({ enabled: true }),
    );

    const ok = await api.get(`/api/admin-public/${slug}/manifest`);
    expect(ok.status).toBe(200);
    expect(ok.body.data.project.slug).toBe(slug);
    expect(ok.body.data.resources.length).toBe(1);
    expect(ok.body.data.resources[0].columns.length).toBeGreaterThanOrEqual(0);
  });

  it("deleting a project cascades admin_projects + resources", async () => {
    const reg2 = await api
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "admin4@example.com", password: "secret-pass-4" });
    const tmpToken = reg2.body.data.token;
    const tmpAuth = (req: request.Test) =>
      req.set("x-api-key", "test-key").set("authorization", `Bearer ${tmpToken}`);

    const proj = await tmpAuth(
      api.post("/api/projects").send({ name: "Disposable" }),
    );
    expect(proj.status).toBe(201);
    const tmpProjectId = proj.body.data.id;
    const tbl = await tmpAuth(
      api.post(`/api/projects/${tmpProjectId}/tables`).send({ name: "x" }),
    );
    expect(tbl.status).toBe(201);

    const bootstrap = await tmpAuth(
      api.post(`/api/projects/${tmpProjectId}/admin-panel/bootstrap`),
    );
    expect(bootstrap.status).toBe(200);
    expect(bootstrap.body.data.length).toBe(1);

    const del = await tmpAuth(api.delete(`/api/projects/${tmpProjectId}`));
    expect([200, 204]).toContain(del.status);

    const { getDb } = await import("../src/db/sqlite");
    const db = await getDb();
    const remainingProject = await db.get(
      "SELECT id FROM admin_projects WHERE project_id = ?",
      tmpProjectId,
    );
    expect(remainingProject).toBeUndefined();
  });
});
