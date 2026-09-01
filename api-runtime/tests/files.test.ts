import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";

const TINY_PNG = Buffer.from(
  "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082",
  "hex",
);

describe("API Runtime file uploads", () => {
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
    const dbPath = "./data/test-runtime-files.db";
    process.env.SQLITE_PATH = dbPath;
    process.env.API_KEY = "test-key";
    const abs = path.resolve(process.cwd(), dbPath);
    await rm(abs, { force: true });

    const { createApp } = await import("../../backend/src/app");
    const studioApp = await createApp();
    studio = request(studioApp);

    const reg = await studio
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "runtime-files@example.com", password: "secret-pass-1" });
    studioToken = reg.body.data.token;

    const project = await auth(studio.post("/api/projects").send({ name: "Runtime Files" }));
    projectId = project.body.data.id;

    const table = await auth(
      studio.post(`/api/projects/${projectId}/tables`).send({ name: "items" }),
    );
    tableId = table.body.data.id;

    await auth(
      studio
        .post(`/api/projects/${projectId}/tables/${tableId}/columns`)
        .send({ name: "avatar", type: "media", nullable: true }),
    );

    const cfg = await auth(studio.get(`/api/projects/${projectId}/rest-api`));
    slug = cfg.body.data.slug;
    await auth(studio.patch(`/api/projects/${projectId}/rest-api`).send({ enabled: true }));

    const role = await auth(
      studio.post(`/api/projects/${projectId}/rest-api/roles`).send({ name: "writer" }),
    );
    const roleId = role.body.data.id;

    await auth(
      studio.put(`/api/projects/${projectId}/rest-api/roles/${roleId}/permissions`).send({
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
        email: "writer-files@example.com",
        password: "writer-pass-1",
        roleIds: [roleId],
      }),
    );
    expect(userRes.status).toBe(201);

    const { createRuntimeApp } = await import("../src/app");
    runtime = request(createRuntimeApp());

    const login = await runtime
      .post(`/p/${slug}/auth/login`)
      .send({ email: "writer-files@example.com", password: "writer-pass-1" });
    expect(login.status).toBe(200);
    userToken = login.body.data.accessToken;
  }, 30000);

  it("rejects unauthenticated uploads", async () => {
    const res = await runtime
      .post(`/p/${slug}/files`)
      .attach("file", TINY_PNG, { filename: "dot.png", contentType: "image/png" });
    expect(res.status).toBe(401);
  });

  it("uploads and serves bytes for an authenticated actor", async () => {
    const uploaded = await runtime
      .post(`/p/${slug}/files`)
      .set("authorization", `Bearer ${userToken}`)
      .attach("file", TINY_PNG, { filename: "dot.png", contentType: "image/png" });
    expect(uploaded.status).toBe(201);
    const fileId = uploaded.body.data.id as string;
    expect(uploaded.body.data.url).toBe(`media://${fileId}`);

    const got = await runtime
      .get(`/p/${slug}/files/${fileId}`)
      .set("authorization", `Bearer ${userToken}`)
      .buffer(true)
      .parse((res, fn) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => fn(null, Buffer.concat(chunks)));
      });
    expect(got.status).toBe(200);
    expect(got.headers["content-type"]).toMatch(/image\/png/);
    expect(Buffer.compare(got.body as Buffer, TINY_PNG)).toBe(0);

    const row = await runtime
      .post(`/p/${slug}/items`)
      .set("authorization", `Bearer ${userToken}`)
      .send({ avatar: `media://${fileId}` });
    expect(row.status).toBe(201);
    expect(row.body.data.avatar).toBe(`media://${fileId}`);
  });

  it("deletes the blob when the last runtime row is removed", async () => {
    const uploaded = await runtime
      .post(`/p/${slug}/files`)
      .set("authorization", `Bearer ${userToken}`)
      .attach("file", TINY_PNG, { filename: "gone.png", contentType: "image/png" });
    expect(uploaded.status).toBe(201);
    const fileId = uploaded.body.data.id as string;

    const row = await runtime
      .post(`/p/${slug}/items`)
      .set("authorization", `Bearer ${userToken}`)
      .send({ avatar: `media://${fileId}` });
    expect(row.status).toBe(201);

    const del = await runtime
      .delete(`/p/${slug}/items/${row.body.data.id}`)
      .set("authorization", `Bearer ${userToken}`);
    expect(del.status).toBe(200);

    const got = await runtime
      .get(`/p/${slug}/files/${fileId}`)
      .set("authorization", `Bearer ${userToken}`);
    expect(got.status).toBe(404);
  });

  it("rejects oversized uploads", async () => {
    const huge = Buffer.alloc(10 * 1024 * 1024 + 1, 1);
    const res = await runtime
      .post(`/p/${slug}/files`)
      .set("authorization", `Bearer ${userToken}`)
      .attach("file", huge, { filename: "big.png", contentType: "image/png" });
    expect(res.status).toBe(400);
  });
});
