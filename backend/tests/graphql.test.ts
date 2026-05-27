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

  const gql = (query: string) =>
    api
      .post(`/api/projects/${projectId}/graphql`)
      .set("x-api-key", "test-key")
      .set("authorization", `Bearer ${token}`)
      .send({ query });

  it("resolves a simple introspection query", async () => {
    const res = await gql("{ __schema { queryType { name } } }");
    expect(res.status).toBe(200);
    expect(res.body.data).toBeDefined();
  });

  it("creates a row via mutation", async () => {
    const res = await gql(`mutation { createProducts(data: "{\\"name\\":\\"Widget\\",\\"price\\":10,\\"active\\":true}") { id name price active } }`);
    expect(res.status).toBe(200);
    expect(res.body.data.createProducts.id).toBeDefined();
    expect(res.body.data.createProducts.name).toBe("Widget");
    expect(res.body.data.createProducts.price).toBe(10);
    expect(res.body.data.createProducts.active).toBe(true);
  });

  it("queries a row by id", async () => {
    const createRes = await gql(`mutation { createProducts(data: "{\\"name\\":\\"Gadget\\",\\"price\\":25,\\"active\\":false}") { id } }`);
    const id = createRes.body.data.createProducts.id;

    const res = await gql(`{ products(id: "${id}") { id name price active } }`);
    expect(res.status).toBe(200);
    expect(res.body.data.products.name).toBe("Gadget");
    expect(res.body.data.products.price).toBe(25);
    expect(res.body.data.products.active).toBe(false);
  });

  it("lists rows", async () => {
    const res = await gql("{ productsList(limit: 10) { data { id name } hasNext } }");
    expect(res.status).toBe(200);
    expect(res.body.data.productsList.data.length).toBeGreaterThanOrEqual(2);
  });

  it("searches rows with filter", async () => {
    const res = await gql(`{ productsSearch(filter: "{\\"logic\\":\\"and\\",\\"conditions\\":[{\\"field\\":\\"name\\",\\"op\\":\\"eq\\",\\"value\\":\\"Widget\\"}]}") { data { id name } } }`);
    expect(res.status).toBe(200);
    expect(res.body.data.productsSearch.data).toHaveLength(1);
    expect(res.body.data.productsSearch.data[0].name).toBe("Widget");
  });

  it("updates a row via mutation", async () => {
    const createRes = await gql(`mutation { createProducts(data: "{\\"name\\":\\"Temp\\",\\"price\\":1,\\"active\\":true}") { id } }`);
    const id = createRes.body.data.createProducts.id;

    const res = await gql(`mutation { updateProducts(id: "${id}", data: "{\\"name\\":\\"Updated\\",\\"price\\":99}") { id name price } }`);
    expect(res.status).toBe(200);
    expect(res.body.data.updateProducts.name).toBe("Updated");
    expect(res.body.data.updateProducts.price).toBe(99);
  });

  it("deletes a row via mutation", async () => {
    const createRes = await gql(`mutation { createProducts(data: "{\\"name\\":\\"DeleteMe\\",\\"price\\":0,\\"active\\":false}") { id } }`);
    const id = createRes.body.data.createProducts.id;

    const delRes = await gql(`mutation { deleteProducts(id: "${id}") }`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.deleteProducts).toBe(true);

    const getRes = await gql(`{ products(id: "${id}") { id } }`);
    expect(getRes.body.data.products).toBeNull();
  });

  it("rejects invalid query with errors", async () => {
    const res = await gql("{ invalidField }");
    expect(res.status).toBe(400);
    expect(res.body.data.errors).toBeDefined();
  });

  it("rejects mutation with invalid JSON data", async () => {
    const res = await gql(`mutation { createProducts(data: "not-json") { id } }`);
    expect(res.status).toBe(200);
    expect(res.body.data.createProducts).toBeNull();
  });
});
