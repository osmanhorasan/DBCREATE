import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";
import { isValidMediaValue } from "@dbcreate/runtime-core";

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
});
