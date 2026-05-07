"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const supertest_1 = __importDefault(require("supertest"));
const promises_1 = require("node:fs/promises");
const node_path_1 = __importDefault(require("node:path"));
const app_1 = require("../src/app");
(0, vitest_1.describe)("No-code DB API", () => {
    let app;
    let api;
    let projectId = "";
    let tableId = "";
    let emailColumnId = "";
    (0, vitest_1.beforeAll)(async () => {
        process.env.API_KEY = "test-key";
        process.env.SQLITE_PATH = "./data/test-e2e.db";
        const dbPath = node_path_1.default.resolve(process.cwd(), process.env.SQLITE_PATH);
        await (0, promises_1.rm)(dbPath, { force: true });
        app = await (0, app_1.createApp)();
        api = (0, supertest_1.default)(app);
    });
    (0, vitest_1.it)("creates project/table/column/row then exports sql", async () => {
        const projectRes = await api
            .post("/api/projects")
            .set("x-api-key", "test-key")
            .send({ name: "Test Project" });
        (0, vitest_1.expect)(projectRes.status).toBe(201);
        projectId = projectRes.body.data.id;
        const tableRes = await api
            .post(`/api/projects/${projectId}/tables`)
            .set("x-api-key", "test-key")
            .send({ name: "users" });
        (0, vitest_1.expect)(tableRes.status).toBe(201);
        tableId = tableRes.body.data.id;
        const colRes = await api
            .post(`/api/projects/${projectId}/tables/${tableId}/columns`)
            .set("x-api-key", "test-key")
            .send({ name: "email", type: "string", nullable: false });
        (0, vitest_1.expect)(colRes.status).toBe(201);
        emailColumnId = colRes.body.data.id;
        (0, vitest_1.expect)(emailColumnId).toBeTruthy();
        const rowRes = await api
            .post(`/api/projects/${projectId}/tables/${tableId}/rows`)
            .set("x-api-key", "test-key")
            .send({ data: { email: "hello@example.com" } });
        (0, vitest_1.expect)(rowRes.status).toBe(201);
        const exportRes = await api
            .get(`/api/projects/${projectId}/export/sql?dialect=postgres&withData=true`)
            .set("x-api-key", "test-key");
        (0, vitest_1.expect)(exportRes.status).toBe(200);
        (0, vitest_1.expect)(exportRes.body.data.sql).toContain("CREATE TABLE");
        (0, vitest_1.expect)(exportRes.body.data.sql).toContain("INSERT INTO");
    });
    (0, vitest_1.it)("supports filter and sort on rows", async () => {
        await api
            .post(`/api/projects/${projectId}/tables/${tableId}/rows`)
            .set("x-api-key", "test-key")
            .send({ data: { email: "abc@example.com" } });
        const listRes = await api
            .get(`/api/projects/${projectId}/tables/${tableId}/rows?sortBy=email&sortDir=asc&filterField=email&filterOp=contains&filterValue=abc`)
            .set("x-api-key", "test-key");
        (0, vitest_1.expect)(listRes.status).toBe(200);
        (0, vitest_1.expect)(listRes.body.data.length).toBeGreaterThanOrEqual(1);
        (0, vitest_1.expect)(listRes.body.data[0].data.email).toContain("abc");
    });
});
//# sourceMappingURL=api.test.js.map