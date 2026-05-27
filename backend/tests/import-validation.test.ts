import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";

describe("Import Validation", () => {
  let api: request.SuperTest<request.Test>;
  let token = "";
  let projectId = "";
  let tableId = "";

  beforeAll(async () => {
    process.env.API_KEY = "test-key";
    process.env.SQLITE_PATH = "./data/test-import.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);

    const reg = await api
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "import@test.com", password: "import-pass-123" });
    token = reg.body.data.token;

    const proj = await api
      .post("/api/projects")
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "Import Test" });
    projectId = proj.body.data.id;

    const tbl = await api
      .post(`/api/projects/${projectId}/tables`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "items" });
    tableId = tbl.body.data.id;

    for (const col of [
      { name: "sku", type: "string", nullable: false, isUnique: true },
      { name: "name", type: "string", nullable: false },
      { name: "price", type: "decimal", nullable: true },
      { name: "active", type: "bool", nullable: true },
    ]) {
      await api
        .post(`/api/projects/${projectId}/tables/${tableId}/columns`)
        .set("x-api-key", "test-key")
        .set("authorization", `Bearer ${token}`)
        .send(col);
    }
  });

  it("rejects empty import", async () => {
    const res = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows/import?continueOnError=true`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ rows: [] });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain("en az 1 satir");
  });

  it("rejects too many rows", async () => {
    const rows = Array.from({ length: 5001 }, (_, i) => ({
      sku: `SKU-${i}`,
      name: `Item ${i}`,
    }));
    const res = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows/import`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ rows });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain("5000");
  });

  it("rejects invalid JSON format (missing rows)", async () => {
    const res = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows/import`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ notRows: [] });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain("rows");
  });

  it("imports valid JSON rows", async () => {
    const rows = [
      { sku: "SKU-001", name: "Widget", price: 9.99, active: true },
      { sku: "SKU-002", name: "Gadget", price: 19.99, active: false },
      { sku: "SKU-003", name: "Doohickey", price: null, active: true },
    ];
    const res = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows/import`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ rows });
    expect(res.status).toBe(201);
    expect(res.body.data.inserted.length).toBe(3);
    expect(res.body.data.failed.length).toBe(0);
    expect(res.body.meta.insertedCount).toBe(3);
  });

  it("reports structured validation errors", async () => {
    const rows = [
      { sku: "SKU-100", name: "Good", price: "not-a-number" },
      { sku: "SKU-101", name_typo: "Bad" },
      { sku: "SKU-102", name: null, price: 10 },
    ];
    const res = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows/import?continueOnError=true`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ rows });
    expect(res.status).toBe(201);
    expect(res.body.data.inserted.length).toBe(0);
    expect(res.body.data.failed.length).toBe(3);

    const [r0, r1, r2] = res.body.data.failed;
    // row 0: price type mismatch
    expect(r0.errors[0].code).toBe("TYPE_MISMATCH");
    expect(r0.errors[0].field).toBe("price");
    // row 1: unknown field + missing required name
    const codes1 = r1.errors.map((e: { code: string }) => e.code);
    expect(codes1).toContain("UNKNOWN_FIELD");
    expect(codes1).toContain("REQUIRED_FIELD");
    // row 2: null value for non-nullable name
    expect(r2.errors[0].code).toBe("NULL_VALUE");
    expect(r2.errors[0].field).toBe("name");
  });

  it("detects duplicate unique keys within same import", async () => {
    const existingRes = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows/import?continueOnError=true`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ rows: [{ sku: "SKU-001", name: "Duplicate SKU" }] });
    expect(existingRes.status).toBe(201);
    expect(existingRes.body.data.failed.length).toBe(1);
    expect(existingRes.body.data.failed[0].errors[0].code).toBe("DUPLICATE_KEY");
    expect(existingRes.body.data.failed[0].errors[0].field).toBe("sku");
  });

  it("rejects import with continueOnError=false on first error (validation)", async () => {
    const rows = [
      { sku: "SKU-200", name: "First", price: 5 },
      { sku: "SKU-201", name: null, price: 10 },
    ];
    const res = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows/import`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ rows });
    expect(res.status).toBe(400);
    expect(res.body.details.failed.length).toBe(1);
    expect(res.body.details.failed[0].errors[0].code).toBe("NULL_VALUE");
  });

  it("imports CSV rows via text/csv content type", async () => {
    const csv = "sku,name,price,active\nCSV-001,CSV Item 1,12.50,true\nCSV-002,CSV Item 2,24.00,false";
    const res = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows/import?continueOnError=true`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .set("Content-Type", "text/csv")
      .send(csv);
    expect(res.status).toBe(201);
    expect(res.body.data.inserted.length).toBe(2);
    expect(res.body.data.failed.length).toBe(0);
  });

  it("rejects CSV rows with validation errors", async () => {
    const csv = "sku,name,price\nCSV-BAD,Good Product,hello\nCSV-BAD2,,\n,";
    const res = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows/import?continueOnError=true`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .set("Content-Type", "text/csv")
      .send(csv);
    expect(res.status).toBe(201);
    expect(res.body.data.failed.length).toBeGreaterThanOrEqual(1);
    const codes = res.body.data.failed.flatMap((f: { errors: Array<{ code: string }> }) => f.errors.map((e) => e.code));
    expect(codes).toContain("TYPE_MISMATCH");
  });

  it("downloads import report as CSV", async () => {
    const rows = [
      { sku: "RPT-001", name: "Report Item 1", price: 100 },
      { sku: "RPT-002", name: null, price: 200 },
    ];
    const res = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows/import?continueOnError=true&format=csv`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ rows });
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("text/csv");
    expect(res.text).toContain("index,status,id,field,code,message");
    expect(res.text).toContain("ok");
    expect(res.text).toContain("NULL_VALUE");
  });
});
