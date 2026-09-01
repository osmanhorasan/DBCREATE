import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";

describe("REST API code generator (Phase 2)", () => {
  let api: request.SuperTest<request.Test>;
  let token = "";
  let projectId = "";

  const auth = (req: request.Test) =>
    req.set("x-api-key", "test-key").set("authorization", `Bearer ${token}`);

  beforeAll(async () => {
    process.env.API_KEY = "test-key";
    process.env.SQLITE_PATH = "./data/test-codegen.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);

    const reg = await api
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "codegen@example.com", password: "secret-pass-1" });
    expect(reg.status).toBe(201);
    token = reg.body.data.token;

    const project = await auth(
      api.post("/api/projects").send({ name: "Codegen Project" }),
    );
    expect(project.status).toBe(201);
    projectId = project.body.data.id;

    const tablePosts = await auth(
      api.post(`/api/projects/${projectId}/tables`).send({ name: "posts" }),
    );
    expect(tablePosts.status).toBe(201);
    const postsId = tablePosts.body.data.id;

    const cols = [
      { name: "title", type: "string", nullable: false, isUnique: false },
      { name: "body", type: "string", nullable: true },
      { name: "views", type: "int", nullable: false, defaultValue: "0" },
      { name: "published", type: "bool", nullable: false, defaultValue: "false" },
      { name: "tags", type: "json", nullable: true },
    ];
    for (const col of cols) {
      const res = await auth(
        api.post(`/api/projects/${projectId}/tables/${postsId}/columns`).send(col),
      );
      expect(res.status).toBe(201);
    }

    await auth(api.get(`/api/projects/${projectId}/rest-api`));
    await auth(
      api.patch(`/api/projects/${projectId}/rest-api`).send({ enabled: true }),
    );
  });

  it("returns full project scaffold as JSON by default", async () => {
    const res = await auth(
      api.get(`/api/projects/${projectId}/rest-api/codegen`),
    );
    expect(res.status).toBe(200);
    const files: { path: string; content: string }[] = res.body.data.files;
    const paths = files.map((f) => f.path).sort();

    expect(paths).toEqual(
      expect.arrayContaining([
        ".env.example",
        ".gitignore",
        "README.md",
        "openapi.json",
        "package.json",
        "src/auth.ts",
        "src/db.ts",
        "src/env.ts",
        "src/routes/index.ts",
        "src/routes/posts.routes.ts",
        "src/schema.ts",
        "src/server.ts",
        "tsconfig.json",
      ]),
    );

    const pkg = JSON.parse(
      files.find((f) => f.path === "package.json")!.content,
    );
    expect(pkg.name).toMatch(/-api$/);
    expect(pkg.dependencies).toMatchObject({
      express: expect.any(String),
      sqlite: expect.any(String),
      sqlite3: expect.any(String),
      zod: expect.any(String),
      nanoid: expect.any(String),
    });
    expect(pkg.devDependencies.typescript).toBeTruthy();
    expect(pkg.scripts.build).toBe("tsc");

    const readme = files.find((f) => f.path === "README.md")!.content;
    expect(readme).toMatch(/API_KEY/);
    expect(readme).toMatch(/openapi\.json/i);
    expect(readme).toMatch(/npm start/);
    expect(readme).toMatch(/real SQLite tables/);
  });

  it("includes valid OpenAPI 3.0 spec embedded as openapi.json", async () => {
    const res = await auth(
      api.get(`/api/projects/${projectId}/rest-api/codegen`),
    );
    const files: { path: string; content: string }[] = res.body.data.files;
    const openapiFile = files.find((f) => f.path === "openapi.json");
    expect(openapiFile).toBeTruthy();
    const doc = JSON.parse(openapiFile!.content);
    expect(doc.openapi).toBe("3.0.3");
    expect(doc.paths["/posts"]).toBeTruthy();
    expect(doc.paths["/posts/{rowId}"]).toBeTruthy();
  });

  it("renders per-table router with CRUD + auth + zod schemas", async () => {
    const res = await auth(
      api.get(`/api/projects/${projectId}/rest-api/codegen`),
    );
    const files: { path: string; content: string }[] = res.body.data.files;

    const router = files.find((f) => f.path === "src/routes/posts.routes.ts")!.content;
    expect(router).toMatch(/postsRouter\.use\(requireApiKey\)/);
    expect(router).toMatch(/postsRouter\.get\("\/"/);
    expect(router).toMatch(/postsRouter\.post\("\/"/);
    expect(router).toMatch(/postsRouter\.get\("\/:id"/);
    expect(router).toMatch(/postsRouter\.patch\("\/:id"/);
    expect(router).toMatch(/postsRouter\.delete\("\/:id"/);
    expect(router).toMatch(/postsCreateSchema\.parse/);
    expect(router).toMatch(/postsUpdateSchema\.parse/);

    const schema = files.find((f) => f.path === "src/schema.ts")!.content;
    expect(schema).toMatch(/export const postsCreateSchema/);
    expect(schema).toMatch(/export const postsUpdateSchema/);
    expect(schema).toMatch(/"title": z\.string\(\)/);
    expect(schema).toMatch(/"body": z\.string\(\)\.nullable\(\)\.optional\(\)/);
    expect(schema).toMatch(/"views": z\.number\(\)\.int\(\)\.optional\(\)/);
    expect(schema).toMatch(/"published": z\.boolean\(\)\.optional\(\)/);
    expect(schema).toMatch(/"tags": z\.unknown\(\)\.nullable\(\)\.optional\(\)/);

    const db = files.find((f) => f.path === "src/db.ts")!.content;
    expect(db).toMatch(/CREATE TABLE IF NOT EXISTS "posts"/);
    expect(db).toMatch(/"views" INTEGER NOT NULL DEFAULT 0/);
    expect(db).toMatch(/"published" INTEGER NOT NULL DEFAULT 0/);

    const auth1 = files.find((f) => f.path === "src/auth.ts")!.content;
    expect(auth1).toMatch(/x-api-key/);

    const server = files.find((f) => f.path === "src/server.ts")!.content;
    expect(server).toMatch(/openapi\.json/);
    expect(server).toMatch(/createApp/);
  });

  it("returns a zip archive when ?format=zip is requested", async () => {
    const res = await auth(
      api.get(`/api/projects/${projectId}/rest-api/codegen?format=zip`),
    ).buffer(true).parse((response, callback) => {
      const data: Buffer[] = [];
      response.on("data", (chunk: Buffer) => data.push(chunk));
      response.on("end", () => callback(null, Buffer.concat(data)));
    });
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/application\/zip/);
    expect(res.headers["content-disposition"]).toMatch(/attachment/);
    const buf = res.body as Buffer;
    expect(buf.byteLength).toBeGreaterThan(500);
    expect(buf.slice(0, 2).toString()).toBe("PK");

    const JSZip = (await import("jszip")).default;
    const zip = await JSZip.loadAsync(buf);
    const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir);
    const root = names[0]!.split("/")[0];
    expect(names).toEqual(
      expect.arrayContaining([
        `${root}/package.json`,
        `${root}/src/server.ts`,
        `${root}/src/routes/posts.routes.ts`,
        `${root}/openapi.json`,
      ]),
    );
  });

  it("rejects unsupported stack values", async () => {
    const res = await auth(
      api.get(`/api/projects/${projectId}/rest-api/codegen?stack=python-flask`),
    );
    expect(res.status).toBe(400);
  });
});
