import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";

describe("GraphQL Endpoint", () => {
  let api: request.SuperTest<request.Test>;
  let token = "";
  let projectId = "";
  let tableId = "";

  beforeAll(async () => {
    process.env.API_KEY = "test-key";
    process.env.SQLITE_PATH = "./data/test-graphql.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);

    const reg = await api
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "graphql@test.com", password: "password123" });
    if (!reg.body.ok) {
      throw new Error(`Register failed: ${reg.status} ${JSON.stringify(reg.body)}`);
    }
    token = reg.body.data.token;

    const proj = await api
      .post("/api/projects")
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "GraphQL Test" });
    if (!proj.body.ok) {
      throw new Error(`Create project failed: ${proj.status} ${JSON.stringify(proj.body)}`);
    }
    projectId = proj.body.data.id;

    const tbl = await api
      .post(`/api/projects/${projectId}/tables`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "products" });
    if (!tbl.body.ok) {
      throw new Error(`Create table failed: ${tbl.status} ${JSON.stringify(tbl.body)}`);
    }
    tableId = tbl.body.data.id;

    await api
      .post(`/api/projects/${projectId}/tables/${tableId}/columns`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "name", type: "string", nullable: false });

    await api
      .post(`/api/projects/${projectId}/tables/${tableId}/columns`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "price", type: "int", nullable: true });

    await api
      .post(`/api/projects/${projectId}/tables/${tableId}/columns`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "active", type: "bool", nullable: false });
  });

  const gql = (query: string, variables?: Record<string, unknown>) =>
    api
      .post(`/api/projects/${projectId}/graphql`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ query, variables });

  const payload = (res: { body: { data: { data?: unknown; errors?: unknown } } }) => res.body.data;

  it("resolves a simple introspection query", async () => {
    const res = await gql("{ __schema { queryType { name } } }");
    expect(res.status).toBe(200);
    expect(payload(res).data).toBeDefined();
  });

  it("creates a row via mutation", async () => {
    const res = await gql(`mutation { createProducts(data: "{\\"name\\":\\"Widget\\",\\"price\\":10,\\"active\\":true}") { id name price active } }`);
    expect(res.status).toBe(200);
    const created = (payload(res).data as { createProducts: { id: string; name: string; price: number; active: boolean } }).createProducts;
    expect(created.id).toBeDefined();
    expect(created.name).toBe("Widget");
    expect(created.price).toBe(10);
    expect(created.active).toBe(true);
  });

  it("queries a row by id", async () => {
    const createRes = await gql(`mutation { createProducts(data: "{\\"name\\":\\"Gadget\\",\\"price\\":25,\\"active\\":false}") { id } }`);
    const id = (payload(createRes).data as { createProducts: { id: string } }).createProducts.id;

    const res = await gql(`{ products(id: "${id}") { id name price active } }`);
    expect(res.status).toBe(200);
    const row = (payload(res).data as { products: { name: string; price: number; active: boolean } }).products;
    expect(row.name).toBe("Gadget");
    expect(row.price).toBe(25);
    expect(row.active).toBe(false);
  });

  it("lists rows", async () => {
    const res = await gql("{ productsList(limit: 10) { data { id name } hasNext } }");
    expect(res.status).toBe(200);
    const list = (payload(res).data as { productsList: { data: unknown[] } }).productsList;
    expect(list.data.length).toBeGreaterThanOrEqual(2);
  });

  it("searches rows with filter", async () => {
    const res = await gql(`{ productsSearch(filter: "{\\"logic\\":\\"and\\",\\"conditions\\":[{\\"field\\":\\"name\\",\\"op\\":\\"eq\\",\\"value\\":\\"Widget\\"}]}") { data { id name } } }`);
    expect(res.status).toBe(200);
    const search = (payload(res).data as { productsSearch: { data: Array<{ name: string }> } }).productsSearch;
    expect(search.data).toHaveLength(1);
    expect(search.data[0]!.name).toBe("Widget");
  });

  it("updates a row via mutation", async () => {
    const createRes = await gql(`mutation { createProducts(data: "{\\"name\\":\\"Temp\\",\\"price\\":1,\\"active\\":true}") { id } }`);
    const id = (payload(createRes).data as { createProducts: { id: string } }).createProducts.id;

    const res = await gql(`mutation { updateProducts(id: "${id}", data: "{\\"name\\":\\"Updated\\",\\"price\\":99}") { id name price } }`);
    expect(res.status).toBe(200);
    const updated = (payload(res).data as { updateProducts: { name: string; price: number } }).updateProducts;
    expect(updated.name).toBe("Updated");
    expect(updated.price).toBe(99);
  });

  it("deletes a row via mutation", async () => {
    const createRes = await gql(`mutation { createProducts(data: "{\\"name\\":\\"DeleteMe\\",\\"price\\":0,\\"active\\":false}") { id } }`);
    const id = (payload(createRes).data as { createProducts: { id: string } }).createProducts.id;

    const delRes = await gql(`mutation { deleteProducts(id: "${id}") }`);
    expect(delRes.status).toBe(200);
    expect((payload(delRes).data as { deleteProducts: boolean }).deleteProducts).toBe(true);

    const getRes = await gql(`{ products(id: "${id}") { id } }`);
    expect((payload(getRes).data as { products: unknown }).products).toBeNull();
  });

  it("returns GraphQL errors without HTTP 400", async () => {
    const res = await gql("{ invalidField }");
    expect(res.status).toBe(200);
    expect(payload(res).errors).toBeDefined();
  });

  it("rejects mutation with invalid JSON data", async () => {
    const res = await gql(`mutation { createProducts(data: "not-json") { id } }`);
    expect(res.status).toBe(200);
    expect((payload(res).data as { createProducts: unknown }).createProducts).toBeNull();
  });

  it("exports SDL and invalidates cache after a new table", async () => {
    const before = await api
      .get(`/api/projects/${projectId}/graphql/schema`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(before.status).toBe(200);
    expect(before.body.data.sdl).toContain("type Products");

    const extra = await api
      .post(`/api/projects/${projectId}/tables`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ name: "tags" });
    expect(extra.status).toBe(201);

    const after = await api
      .get(`/api/projects/${projectId}/graphql/schema`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`);
    expect(after.body.data.sdl).toContain("type Tags");
  });
});
