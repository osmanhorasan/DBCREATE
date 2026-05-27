import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";

describe("Export edge cases", () => {
  let api: request.SuperTest<request.Test>;
  let token = "";
  let projectId = "";
  let tableId = "";

  const auth = (req: request.Test) =>
    req.set("x-api-key", "test-key").set("authorization", `Bearer ${token}`);

  beforeAll(async () => {
    process.env.API_KEY = "test-key";
    process.env.SQLITE_PATH = "./data/test-export-edge.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);

    const reg = await api
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "export-edge@example.com", password: "edge-pass-1" });
    token = reg.body.data.token;

    const project = await auth(
      api.post("/api/projects").send({ name: "Export Edge Project" }),
    );
    projectId = project.body.data.id;

    const table = await auth(
      api.post(`/api/projects/${projectId}/tables`).send({ name: "items" }),
    );
    tableId = table.body.data.id;

    const cols = [
      { name: "name", type: "string", nullable: false },
      { name: "description", type: "text", nullable: true },
      { name: "price", type: "int", nullable: true },
      { name: "tags", type: "json", nullable: true },
    ];
    for (const col of cols) {
      const r = await auth(
        api.post(`/api/projects/${projectId}/tables/${tableId}/columns`).send(col),
      );
      expect(r.status).toBe(201);
    }

    const rows = [
      { name: "widget", description: "A simple widget", price: 10, tags: ["tool"] },
      { name: "gadget", description: "Has a 'quote' and a comma, right?", price: 25, tags: null },
      { name: "doohickey", description: null, price: null, tags: ["a", "b"] },
      { name: "whatsit", description: "Line1\nLine2\nLine3", price: 100, tags: ["multi\nline"] },
    ];
    for (const row of rows) {
      const r = await auth(
        api.post(`/api/projects/${projectId}/tables/${tableId}/rows`).send({ data: row }),
      );
      expect(r.status).toBe(201);
    }
  });

  describe("SQL export edge cases", () => {
    it("exports SQL with quotes and special chars properly escaped", async () => {
      const res = await auth(
        api.get(`/api/projects/${projectId}/export/sql?dialect=sqlite&withData=true`),
      );
      expect(res.status).toBe(200);
      const sql = res.body.data.sql as string;
      expect(sql).toContain("CREATE TABLE");
      expect(sql).toContain("INSERT INTO");
      expect(sql).toContain("'Has a ''quote'' and a comma, right?'");
      expect(sql).toContain("Line1");
      expect(sql).toContain("Line3");
    });

    it("exports SQL with NULL values as NULL literal", async () => {
      const res = await auth(
        api.get(`/api/projects/${projectId}/export/sql?dialect=sqlite&withData=true`),
      );
      const sql = res.body.data.sql as string;
      const insertLines = sql.split("\n").filter((l: string) => l.startsWith("INSERT INTO"));
      expect(insertLines.some((l: string) => l.includes(", NULL,"))).toBe(true);
    });

    it("supports dropIfExists with reverse-ordered DROP statements", async () => {
      const res = await auth(
        api.get(`/api/projects/${projectId}/export/sql?dialect=postgres&dropIfExists=true`),
      );
      expect(res.status).toBe(200);
      const sql = res.body.data.sql as string;
      expect(sql).toContain("DROP TABLE IF EXISTS");
    });

    it("streams SQL export and yields complete content", async () => {
      const res = await auth(
        api.get(`/api/projects/${projectId}/export/sql?dialect=sqlite&withData=true&stream=true`),
      )
        .buffer(true)
        .parse((response, callback) => {
          let chunks = "";
          response.setEncoding("utf8");
          response.on("data", (c: string) => (chunks += c));
          response.on("end", () => callback(null, chunks));
        });

      expect(res.status).toBe(200);
      const body = res.body as unknown as string;
      expect(body).toContain("CREATE TABLE");
      expect(body).toContain("INSERT INTO");
      expect(body).toContain("widget");
      expect(body).toContain("gadget");
    });

    it("returns 404 for unknown project", async () => {
      const fakeId = "00000000-0000-0000-0000-000000000000";
      const res = await auth(
        api.get(`/api/projects/${fakeId}/export/sql?dialect=sqlite`),
      );
      expect(res.status).toBe(404);
    });
  });

  describe("CSV export edge cases", () => {
    it("exports CSV with properly quoted fields", async () => {
      const res = await auth(
        api.get(`/api/projects/${projectId}/export/csv`),
      );
      expect(res.status).toBe(200);
      const files: Array<{ table: string; csv: string }> = res.body.data.files;
      const file = files.find((f) => f.table === "items");
      expect(file).toBeTruthy();

      const lines = file!.csv.trim().split(/\r?\n/);
      expect(lines[0]).toBe("name,description,price,tags");
      expect(lines.length).toBeGreaterThanOrEqual(4);
    });

    it("handles commas and quotes in CSV values", async () => {
      const res = await auth(
        api.get(`/api/projects/${projectId}/export/csv`),
      );
      const files: Array<{ table: string; csv: string }> = res.body.data.files;
      const file = files.find((f) => f.table === "items")!;
      const lines = file.csv.trim().split(/\r?\n/);

      const gadgetLine = lines.find((l: string) => l.startsWith('"gadget'));
      expect(gadgetLine).toBeTruthy();
      expect(gadgetLine).toMatch(/Has a.*quote.*comma/);
    });

    it("streams CSV for a specific table", async () => {
      const res = await auth(
        api.get(`/api/projects/${projectId}/export/csv?stream=true&tableId=${tableId}`),
      )
        .buffer(true)
        .parse((response, callback) => {
          let chunks = "";
          response.setEncoding("utf8");
          response.on("data", (c: string) => (chunks += c));
          response.on("end", () => callback(null, chunks));
        });

      expect(res.status).toBe(200);
      const body = res.body as unknown as string;
      const lines = body.trim().split(/\r?\n/);
      expect(lines[0]).toBe("name,description,price,tags");
      expect(lines.length).toBeGreaterThanOrEqual(4);
    });

    it("streams CSV for all tables", async () => {
      const res = await auth(
        api.get(`/api/projects/${projectId}/export/csv?stream=true`),
      )
        .buffer(true)
        .parse((response, callback) => {
          let chunks = "";
          response.setEncoding("utf8");
          response.on("data", (c: string) => (chunks += c));
          response.on("end", () => callback(null, chunks));
        });

      expect(res.status).toBe(200);
      const body = res.body as unknown as string;
      expect(body).toContain("--- TABLE: items ---");
      expect(body).toContain("name,description,price,tags");
    });

    it("returns 404 for unknown project", async () => {
      const fakeId = "00000000-0000-0000-0000-000000000000";
      const res = await auth(
        api.get(`/api/projects/${fakeId}/export/csv`),
      );
      expect(res.status).toBe(404);
    });
  });

  describe("JSON export edge cases", () => {
    it("exports project as JSON with all tables and rows", async () => {
      const res = await auth(
        api.get(`/api/projects/${projectId}/export/json`),
      );
      expect(res.status).toBe(200);
      expect(res.body.data.projectId).toBe(projectId);
      expect(res.body.data.tables.length).toBe(1);
      expect(res.body.data.tables[0].table).toBe("items");
      expect(res.body.data.tables[0].rows.length).toBe(4);
    });

    it("returns 404 for unknown project", async () => {
      const fakeId = "00000000-0000-0000-0000-000000000000";
      const res = await auth(
        api.get(`/api/projects/${fakeId}/export/json`),
      );
      expect(res.status).toBe(404);
    });
  });
});
