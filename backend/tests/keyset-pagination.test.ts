import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";

describe("Keyset pagination", () => {
  let api: request.SuperTest<request.Test>;
  let token = "";
  let projectId = "";
  let tableId = "";

  beforeAll(async () => {
    process.env.API_KEY = "test-key";
    process.env.SQLITE_PATH = "./data/test-keyset.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);

    const reg = await api
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "keyset@example.com", password: "keyset-pass-1" });
    token = reg.body.data.token;

    const projectRes = await api
      .post("/api/projects")
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "Keyset Project" });
    projectId = projectRes.body.data.id;

    const tableRes = await api
      .post(`/api/projects/${projectId}/tables`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "items" });
    tableId = tableRes.body.data.id;

    const cols = [
      { name: "name", type: "string", nullable: false },
      { name: "price", type: "int", nullable: true },
    ];
    for (const col of cols) {
      const r = await api
        .post(`/api/projects/${projectId}/tables/${tableId}/columns`)
        .set("x-api-key", "test-key")
        .set("authorization", `Bearer ${token}`)
        .send(col);
      expect(r.status).toBe(201);
    }

    for (let i = 0; i < 25; i++) {
      const r = await api
        .post(`/api/projects/${projectId}/tables/${tableId}/rows`)
        .set("x-api-key", "test-key")
        .set("authorization", `Bearer ${token}`)
        .send({ data: { name: `item-${i}`, price: i * 10 } });
      expect(r.status).toBe(201);
    }
  });

  it("returns nextCursor on first page without cursor", async () => {
    const res = await api
      .get(`/api/projects/${projectId}/tables/${tableId}/rows?limit=10`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(10);
    expect(res.body.meta.hasNext).toBe(true);
    expect(typeof res.body.meta.nextCursor).toBe("string");
    expect(res.body.meta.total).toBe(25);
  });

  it("paginates correctly with cursor", async () => {
    const page1 = await api
      .get(`/api/projects/${projectId}/tables/${tableId}/rows?limit=10`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);

    const cursor = page1.body.meta.nextCursor;
    const page1Ids = page1.body.data.map((r: { id: string }) => r.id);

    const page2 = await api
      .get(`/api/projects/${projectId}/tables/${tableId}/rows?limit=10&cursor=${cursor}`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);

    expect(page2.status).toBe(200);
    expect(page2.body.data.length).toBe(10);
    expect(page2.body.meta.hasNext).toBe(true);
    expect(typeof page2.body.meta.nextCursor).toBe("string");

    const page2Ids = page2.body.data.map((r: { id: string }) => r.id);
    for (const id of page2Ids) {
      expect(page1Ids).not.toContain(id);
    }
  });

  it("returns hasNext:false and nextCursor:null on last page", async () => {
    let cursor: string | null = null;
    let lastPage = null;

    for (let i = 0; i < 5; i++) {
      const res = await api
        .get(`/api/projects/${projectId}/tables/${tableId}/rows?limit=10${cursor ? `&cursor=${cursor}` : ""}`)
        .set("x-api-key", "test-key")
        .set("authorization", `Bearer ${token}`);
      expect(res.status).toBe(200);
      if (!res.body.meta.hasNext) {
        lastPage = res;
        break;
      }
      cursor = res.body.meta.nextCursor;
    }

    expect(lastPage).not.toBeNull();
    expect(lastPage!.body.meta.hasNext).toBe(false);
    expect(lastPage!.body.meta.nextCursor).toBeNull();
  });

  it("supports cursor with sort on a column", async () => {
    const page1 = await api
      .get(`/api/projects/${projectId}/tables/${tableId}/rows?limit=5&sortBy=name&sortDir=asc`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);

    expect(page1.status).toBe(200);
    expect(page1.body.data.length).toBe(5);
    expect(page1.body.meta.hasNext).toBe(true);

    const cursor = page1.body.meta.nextCursor;
    const page1Names = page1.body.data.map((r: { data: { name: string } }) => r.data.name);

    const page2 = await api
      .get(`/api/projects/${projectId}/tables/${tableId}/rows?limit=5&sortBy=name&sortDir=asc&cursor=${cursor}`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);

    expect(page2.status).toBe(200);
    expect(page2.body.data.length).toBe(5);

    const page2Names = page2.body.data.map((r: { data: { name: string } }) => r.data.name);
    for (const name of page2Names) {
      expect(page1Names).not.toContain(name);
    }

    const allNames = [...page1Names, ...page2Names];
    expect(allNames).toEqual([...allNames].sort());
  });

  it("supports cursor via search endpoint", async () => {
    const page1 = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows/search`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ limit: 8, sort: [{ field: "price", dir: "asc" }] });

    expect(page1.status).toBe(200);
    expect(page1.body.data.length).toBe(8);
    expect(page1.body.meta.hasNext).toBe(true);
    expect(typeof page1.body.meta.nextCursor).toBe("string");

    const cursor = page1.body.meta.nextCursor;
    const page1Ids = page1.body.data.map((r: { id: string }) => r.id);
    const page1Prices = page1.body.data.map((r: { data: { price: number } }) => r.data.price);

    const page2 = await api
      .post(`/api/projects/${projectId}/tables/${tableId}/rows/search`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ limit: 8, cursor, sort: [{ field: "price", dir: "asc" }] });

    expect(page2.status).toBe(200);
    expect(page2.body.data.length).toBe(8);
    const page2Prices = page2.body.data.map((r: { data: { price: number } }) => r.data.price);

    const page2Ids = page2.body.data.map((r: { id: string }) => r.id);
    for (const id of page2Ids) {
      expect(page1Ids).not.toContain(id);
    }

    const allPrices = [...page1Prices, ...page2Prices];
    expect(allPrices).toEqual([...allPrices].sort((a, b) => a - b));
  });

  it("returns empty result for invalid cursor", async () => {
    const res = await api
      .get(`/api/projects/${projectId}/tables/${tableId}/rows?cursor=invalid-cursor-value`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(res.body.meta.hasNext).toBe(false);
    expect(res.body.meta.nextCursor).toBeNull();
  });

  it("total is null when using cursor", async () => {
    const page1 = await api
      .get(`/api/projects/${projectId}/tables/${tableId}/rows?limit=5`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);

    const cursor = page1.body.meta.nextCursor;

    const res = await api
      .get(`/api/projects/${projectId}/tables/${tableId}/rows?limit=5&cursor=${cursor}`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBeNull();
    expect(typeof res.body.meta.nextCursor).toBe("string");
  });
});
