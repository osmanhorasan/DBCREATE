import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";
import { isValidMediaValue, collectMediaFileIdsFromValue } from "@dbcreate/runtime-core";

const TINY_PNG = Buffer.from(
  "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082",
  "hex",
);

describe("isValidMediaValue", () => {
  it("accepts media://uuid and http(s) URLs", () => {
    expect(isValidMediaValue("media://11111111-1111-4111-8111-111111111111")).toBe(true);
    expect(isValidMediaValue("https://cdn.example.com/a.png")).toBe(true);
    expect(isValidMediaValue("http://localhost:3000/x.jpg")).toBe(true);
  });

  it("rejects random strings", () => {
    expect(isValidMediaValue("not-a-url")).toBe(false);
    expect(isValidMediaValue("media://nope")).toBe(false);
    expect(isValidMediaValue("/uploads/foo.png")).toBe(false);
  });
});

describe("collectMediaFileIdsFromValue", () => {
  it("collects nested local refs and ignores http(s)", () => {
    const ids = collectMediaFileIdsFromValue({
      avatar: "media://11111111-1111-4111-8111-111111111111",
      cover: "https://cdn.example.com/a.png",
      nested: { shot: "media://22222222-2222-4222-8222-222222222222" },
    });
    expect(ids.sort()).toEqual([
      "11111111-1111-4111-8111-111111111111",
      "22222222-2222-4222-8222-222222222222",
    ]);
  });
});

describe("Media column type and file uploads", () => {
  let api: request.SuperTest<request.Test>;
  let projectId = "";
  let tableId = "";

  beforeAll(async () => {
    process.env.API_KEY = "test-key";
    process.env.SQLITE_PATH = "./data/test-files-media.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);

    const project = await api
      .post("/api/projects")
      .set("x-api-key", "test-key")
      .send({ name: "Media Project" });
    projectId = project.body.data.id;

    const table = await api
      .post(`/api/projects/${projectId}/tables`)
      .set("x-api-key", "test-key")
      .send({ name: "profiles" });
    tableId = table.body.data.id;
  });

  it("accepts media as a column type", async () => {
    const res = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/columns`)
      .set("x-api-key", "test-key")
      .send({ name: "avatar", type: "media", nullable: true });
    expect(res.status).toBe(201);
    expect(res.body.data.type).toBe("media");
  });

  it("exports media columns as TEXT in sqlite", async () => {
    const res = await api
      .get(`/api/projects/${projectId}/export/sql`)
      .query({ dialect: "sqlite" })
      .set("x-api-key", "test-key");
    expect(res.status).toBe(200);
    expect(res.body.data.sql).toMatch(/"avatar" TEXT/);
  });

  it("uploads a file, stores meta, and serves bytes", async () => {
    const uploaded = await api
      .post(`/api/projects/${projectId}/files`)
      .set("x-api-key", "test-key")
      .attach("file", TINY_PNG, { filename: "dot.png", contentType: "image/png" });
    expect(uploaded.status).toBe(201);
    expect(uploaded.body.data.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
    expect(uploaded.body.data.url).toBe(`media://${uploaded.body.data.id}`);
    expect(uploaded.body.data.mime).toBe("image/png");
    expect(uploaded.body.data.size).toBe(TINY_PNG.length);

    const got = await api
      .get(`/api/projects/${projectId}/files/${uploaded.body.data.id}`)
      .set("x-api-key", "test-key")
      .buffer(true)
      .parse((res, fn) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => fn(null, Buffer.concat(chunks)));
      });
    expect(got.status).toBe(200);
    expect(got.headers["content-type"]).toMatch(/image\/png/);
    expect(Buffer.compare(got.body as Buffer, TINY_PNG)).toBe(0);
  });

  it("rejects files over 10 MB", async () => {
    const huge = Buffer.alloc(10 * 1024 * 1024 + 1, 1);
    const res = await api
      .post(`/api/projects/${projectId}/files`)
      .set("x-api-key", "test-key")
      .attach("file", huge, { filename: "big.png", contentType: "image/png" });
    expect(res.status).toBe(400);
  });

  it("rejects disallowed mime types", async () => {
    const res = await api
      .post(`/api/projects/${projectId}/files`)
      .set("x-api-key", "test-key")
      .attach("file", Buffer.from("hello"), { filename: "note.txt", contentType: "text/plain" });
    expect(res.status).toBe(400);
  });

  it("accepts media:// and https values on row create", async () => {
    const uploaded = await api
      .post(`/api/projects/${projectId}/files`)
      .set("x-api-key", "test-key")
      .attach("file", TINY_PNG, { filename: "dot.png", contentType: "image/png" });
    const mediaUrl = uploaded.body.data.url as string;

    const local = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows`)
      .set("x-api-key", "test-key")
      .send({ data: { avatar: mediaUrl } });
    expect(local.status).toBe(201);
    expect(local.body.data.data.avatar).toBe(mediaUrl);

    const remote = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows`)
      .set("x-api-key", "test-key")
      .send({ data: { avatar: "https://cdn.example.com/photo.jpg" } });
    expect(remote.status).toBe(201);
    expect(remote.body.data.data.avatar).toBe("https://cdn.example.com/photo.jpg");
  });

  it("rejects random strings for media columns", async () => {
    const res = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows`)
      .set("x-api-key", "test-key")
      .send({ data: { avatar: "not-a-media-value" } });
    expect(res.status).toBe(400);
  });

  it("deletes the local file when the last referencing row is removed", async () => {
    const uploaded = await api
      .post(`/api/projects/${projectId}/files`)
      .set("x-api-key", "test-key")
      .attach("file", TINY_PNG, { filename: "orphan.png", contentType: "image/png" });
    expect(uploaded.status).toBe(201);
    const fileId = uploaded.body.data.id as string;
    const mediaUrl = uploaded.body.data.url as string;

    const row = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows`)
      .set("x-api-key", "test-key")
      .send({ data: { avatar: mediaUrl } });
    expect(row.status).toBe(201);
    const rowId = row.body.data.id as string;

    const del = await api
      .delete(`/api/projects/${projectId}/tables/${tableId}/rows/${rowId}`)
      .set("x-api-key", "test-key");
    expect(del.status).toBe(200);

    const got = await api
      .get(`/api/projects/${projectId}/files/${fileId}`)
      .set("x-api-key", "test-key");
    expect(got.status).toBe(404);
  });

  it("keeps a file while another row still references it", async () => {
    const uploaded = await api
      .post(`/api/projects/${projectId}/files`)
      .set("x-api-key", "test-key")
      .attach("file", TINY_PNG, { filename: "shared.png", contentType: "image/png" });
    const fileId = uploaded.body.data.id as string;
    const mediaUrl = uploaded.body.data.url as string;

    const first = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows`)
      .set("x-api-key", "test-key")
      .send({ data: { avatar: mediaUrl } });
    const second = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows`)
      .set("x-api-key", "test-key")
      .send({ data: { avatar: mediaUrl } });
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);

    const delFirst = await api
      .delete(`/api/projects/${projectId}/tables/${tableId}/rows/${first.body.data.id}`)
      .set("x-api-key", "test-key");
    expect(delFirst.status).toBe(200);

    const still = await api
      .get(`/api/projects/${projectId}/files/${fileId}`)
      .set("x-api-key", "test-key")
      .buffer(true)
      .parse((res, fn) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => fn(null, Buffer.concat(chunks)));
      });
    expect(still.status).toBe(200);

    const delSecond = await api
      .delete(`/api/projects/${projectId}/tables/${tableId}/rows/${second.body.data.id}`)
      .set("x-api-key", "test-key");
    expect(delSecond.status).toBe(200);

    const gone = await api
      .get(`/api/projects/${projectId}/files/${fileId}`)
      .set("x-api-key", "test-key");
    expect(gone.status).toBe(404);
  });

  it("does not delete files when the row only holds an http(s) URL", async () => {
    const uploaded = await api
      .post(`/api/projects/${projectId}/files`)
      .set("x-api-key", "test-key")
      .attach("file", TINY_PNG, { filename: "keep.png", contentType: "image/png" });
    const fileId = uploaded.body.data.id as string;

    const row = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows`)
      .set("x-api-key", "test-key")
      .send({ data: { avatar: "https://cdn.example.com/photo.jpg" } });
    expect(row.status).toBe(201);

    const del = await api
      .delete(`/api/projects/${projectId}/tables/${tableId}/rows/${row.body.data.id}`)
      .set("x-api-key", "test-key");
    expect(del.status).toBe(200);

    const got = await api
      .get(`/api/projects/${projectId}/files/${fileId}`)
      .set("x-api-key", "test-key");
    expect(got.status).toBe(200);
  });
});

describe("Media cascade after REST publish", () => {
  let api: request.SuperTest<request.Test>;
  let token = "";
  let projectId = "";
  let tableId = "";

  const auth = (req: request.Test) =>
    req.set("x-api-key", "test-key").set("authorization", `Bearer ${token}`);

  beforeAll(async () => {
    process.env.API_KEY = "test-key";
    process.env.SQLITE_PATH = "./data/test-files-media.db";
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);

    const reg = await api
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "media-publish@example.com", password: "secret-pass-1" });
    token = reg.body.data.token;

    const project = await auth(api.post("/api/projects").send({ name: "Published Media" }));
    projectId = project.body.data.id;

    const table = await auth(
      api.post(`/api/projects/${projectId}/tables`).send({ name: "shots" }),
    );
    tableId = table.body.data.id;

    await auth(
      api
        .post(`/api/projects/${projectId}/tables/${tableId}/columns`)
        .send({ name: "avatar", type: "media", nullable: true }),
    );

    await auth(api.get(`/api/projects/${projectId}/rest-api`));
    const enabled = await auth(
      api.patch(`/api/projects/${projectId}/rest-api`).send({ enabled: true }),
    );
    expect(enabled.status).toBe(200);
  });

  it("removes the blob after deleting a published SQL row", async () => {
    const uploaded = await auth(
      api
        .post(`/api/projects/${projectId}/files`)
        .attach("file", TINY_PNG, { filename: "pub.png", contentType: "image/png" }),
    );
    expect(uploaded.status).toBe(201);
    const fileId = uploaded.body.data.id as string;
    const mediaUrl = uploaded.body.data.url as string;

    const row = await auth(
      api.post(`/api/projects/${projectId}/tables/${tableId}/rows`).send({ data: { avatar: mediaUrl } }),
    );
    expect(row.status).toBe(201);

    const del = await auth(
      api.delete(`/api/projects/${projectId}/tables/${tableId}/rows/${row.body.data.id}`),
    );
    expect(del.status).toBe(200);

    const got = await auth(api.get(`/api/projects/${projectId}/files/${fileId}`));
    expect(got.status).toBe(404);
  });
});
