import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";

describe("Docs endpoints", () => {
  let api: request.SuperTest<request.Test>;

  beforeAll(async () => {
    process.env.API_KEY = "test-key";
    process.env.SQLITE_PATH = "./data/test-docs.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);
  });

  it("serves OpenAPI JSON without API key", async () => {
    const res = await api.get("/api/docs/openapi.json");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/application\/json/);
    expect(res.body).toHaveProperty("openapi");
    expect(res.body.info?.title).toBe("No-Code DB API");
    expect(res.body).toHaveProperty("paths");
    expect(typeof res.body.paths).toBe("object");
    expect(Object.keys(res.body.paths).length).toBeGreaterThan(5);
  });

  it("sets attachment header when download=true on openapi", async () => {
    const res = await api.get("/api/docs/openapi.json").query({ download: true });
    expect(res.status).toBe(200);
    expect(res.headers["content-disposition"]).toContain("attachment");
    expect(res.headers["content-disposition"]).toContain(
      "dbcreate-openapi.json",
    );
  });

  it("serves a Postman collection without API key", async () => {
    const res = await api.get("/api/docs/postman.json");
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("info");
    expect(res.body.info.schema).toContain("collection/v2.1.0");
    expect(Array.isArray(res.body.item)).toBe(true);
    expect(res.body.item.length).toBeGreaterThan(5);

    const variableKeys = (res.body.variable as Array<{ key: string }>).map(
      (v) => v.key,
    );
    expect(variableKeys).toContain("baseUrl");
    expect(variableKeys).toContain("apiKey");
    expect(variableKeys).toContain("token");

    const first = res.body.item[0];
    expect(first).toHaveProperty("request");
    expect(first.request).toHaveProperty("method");
    expect(first.request.url.host).toEqual(["{{baseUrl}}"]);
  });

  it("sets attachment header when download=true on postman", async () => {
    const res = await api.get("/api/docs/postman.json").query({ download: true });
    expect(res.status).toBe(200);
    expect(res.headers["content-disposition"]).toContain("attachment");
    expect(res.headers["content-disposition"]).toContain(
      "dbcreate-postman-collection.json",
    );
  });

  it("supports Accept-Version header for versioned spec", async () => {
    const res = await api
      .get("/api/docs/openapi.json")
      .set("Accept-Version", "v1");
    expect(res.status).toBe(200);
    expect(res.body.info.version).toBe("1.0.0");
  });

  it("supports X-API-Version header for versioned spec", async () => {
    const res = await api
      .get("/api/docs/openapi.json")
      .set("X-API-Version", "v1");
    expect(res.status).toBe(200);
    expect(res.body.info.version).toBe("1.0.0");
  });

  it("defaults to latest spec without version header", async () => {
    const res = await api.get("/api/docs/openapi.json");
    expect(res.status).toBe(200);
    expect(res.body.info.version).toBe("1.1.0");
  });

  it("includes Zod-generated auth schemas in register/login endpoints", async () => {
    const res = await api.get("/api/docs/openapi.json");
    expect(res.status).toBe(200);
    const register = res.body.paths["/api/auth/register"]?.post;
    expect(register).toBeDefined();
    const emailSchema = register.requestBody?.content?.["application/json"]?.schema?.properties?.email;
    expect(emailSchema?.type).toBe("string");
    expect(emailSchema?.format).toBe("email");
    const passwordSchema = register.requestBody?.content?.["application/json"]?.schema?.properties?.password;
    expect(passwordSchema?.minLength).toBe(8);
    expect(passwordSchema?.maxLength).toBe(200);
  });

  it("uses project Zod schema for create project endpoint", async () => {
    const res = await api.get("/api/docs/openapi.json");
    expect(res.status).toBe(200);
    const createProject = res.body.paths["/api/projects"]?.post;
    expect(createProject).toBeDefined();
    const nameSchema = createProject.requestBody?.content?.["application/json"]?.schema?.properties?.name;
    expect(nameSchema?.type).toBe("string");
    expect(nameSchema?.minLength).toBe(1);
    expect(nameSchema?.maxLength).toBe(100);
  });
});
