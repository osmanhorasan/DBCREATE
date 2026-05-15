import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import JSZip from "jszip";
import { rm } from "node:fs/promises";
import path from "node:path";

describe("Admin Panel code generator (Phase 5)", () => {
  let api: request.SuperTest<request.Test>;
  let token = "";
  let projectId = "";

  const auth = (req: request.Test) =>
    req.set("x-api-key", "test-key").set("authorization", `Bearer ${token}`);

  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    process.env.API_KEY = "test-key";
    process.env.SQLITE_PATH = "./data/test-admin-codegen.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);

    const reg = await api
      .post("/api/auth/register")
      .set("x-api-key", "test-key")
      .send({ email: "admin-codegen@example.com", password: "secret-pass-1" });
    expect(reg.status).toBe(201);
    token = reg.body.data.token;

    const project = await auth(
      api.post("/api/projects").send({ name: "Admin Codegen Project" }),
    );
    expect(project.status).toBe(201);
    projectId = project.body.data.id;

    const usersTable = await auth(
      api.post(`/api/projects/${projectId}/tables`).send({ name: "users" }),
    );
    expect(usersTable.status).toBe(201);
    const usersId = usersTable.body.data.id;
    await auth(
      api.post(`/api/projects/${projectId}/tables/${usersId}/columns`).send({
        name: "email",
        type: "string",
        nullable: false,
        isUnique: true,
      }),
    );

    await auth(api.get(`/api/projects/${projectId}/admin-panel`));
    await auth(
      api
        .patch(`/api/projects/${projectId}/admin-panel`)
        .send({ enabled: true, title: "Admin Codegen" }),
    );
    await auth(api.post(`/api/projects/${projectId}/admin-panel/bootstrap`));
  });

  it("returns full admin scaffold as JSON by default", async () => {
    const res = await auth(
      api.get(`/api/projects/${projectId}/admin-panel/codegen`),
    );
    expect(res.status).toBe(200);
    expect(res.body.data.stack).toBe("react-vite");
    expect(typeof res.body.data.slug).toBe("string");
    expect(res.body.data.title).toBe("Admin Codegen");

    const files: { path: string; content: string }[] = res.body.data.files;
    const paths = files.map((f) => f.path).sort();

    expect(paths).toEqual(
      expect.arrayContaining([
        ".env.example",
        ".gitignore",
        "README.md",
        "index.html",
        "package.json",
        "src/App.tsx",
        "src/components/FieldInput.tsx",
        "src/components/RequireAuth.tsx",
        "src/components/Shell.tsx",
        "src/index.css",
        "src/lib/auth.ts",
        "src/lib/config.ts",
        "src/lib/mappers.ts",
        "src/lib/runtimeClient.ts",
        "src/lib/studioClient.ts",
        "src/lib/types.ts",
        "src/main.tsx",
        "src/pages/DashboardPage.tsx",
        "src/pages/LoginPage.tsx",
        "src/pages/ResourceCreatePage.tsx",
        "src/pages/ResourceEditPage.tsx",
        "src/pages/ResourceListPage.tsx",
        "tsconfig.app.json",
        "tsconfig.json",
        "tsconfig.node.json",
        "vite.config.ts",
      ]),
    );
  });

  it("package.json includes react + vite + tailwind + tanstack-query", async () => {
    const res = await auth(
      api.get(`/api/projects/${projectId}/admin-panel/codegen`),
    );
    const pkg = (res.body.data.files as { path: string; content: string }[]).find(
      (f) => f.path === "package.json",
    )!;
    const parsed = JSON.parse(pkg.content) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    expect(parsed.dependencies.react).toBeTruthy();
    expect(parsed.dependencies["@tanstack/react-query"]).toBeTruthy();
    expect(parsed.dependencies["react-router-dom"]).toBeTruthy();
    expect(parsed.dependencies.tailwindcss).toBeTruthy();
    expect(parsed.devDependencies.vite).toBeTruthy();
  });

  it("config.ts bakes the admin panel slug as default fixed slug", async () => {
    const res = await auth(
      api.get(`/api/projects/${projectId}/admin-panel/codegen`),
    );
    const data = res.body.data as {
      slug: string;
      files: { path: string; content: string }[];
    };
    const cfg = data.files.find((f) => f.path === "src/lib/config.ts")!;
    expect(cfg.content).toContain(`"${data.slug}"`);
    expect(cfg.content).toContain("VITE_STUDIO_BASE_URL");
    expect(cfg.content).toContain("VITE_RUNTIME_BASE_URL");
  });

  it("client + auth modules use slug-scoped localStorage + bearer auth", async () => {
    const res = await auth(
      api.get(`/api/projects/${projectId}/admin-panel/codegen`),
    );
    const files = res.body.data.files as { path: string; content: string }[];
    const auth_ = files.find((f) => f.path === "src/lib/auth.ts")!;
    expect(auth_.content).toContain("dbcreate.admin.token.");
    expect(auth_.content).toContain("dbcreate.admin.user.");
    const rt = files.find((f) => f.path === "src/lib/runtimeClient.ts")!;
    expect(rt.content).toContain("Bearer");
    expect(rt.content).toContain("/p/${encodeURIComponent(slug)}/auth/login");
    const st = files.find((f) => f.path === "src/lib/studioClient.ts")!;
    expect(st.content).toContain("/api/admin-public/");
  });

  it("returns a working ZIP when format=zip", async () => {
    const res = await auth(
      api.get(`/api/projects/${projectId}/admin-panel/codegen?format=zip`),
    )
      .buffer(true)
      .parse((response, callback) => {
        const data: Buffer[] = [];
        response.on("data", (chunk: Buffer) => data.push(chunk));
        response.on("end", () => callback(null, Buffer.concat(data)));
      });

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("application/zip");
    expect(res.headers["content-disposition"]).toMatch(
      /attachment; filename=".+-admin-react-vite\.zip"/,
    );

    const buf = res.body as Buffer;
    expect(buf.length).toBeGreaterThan(1000);
    expect(buf.slice(0, 2).toString()).toBe("PK");

    const zip = await JSZip.loadAsync(buf);
    const entries = Object.keys(zip.files).filter((p) => !zip.files[p].dir);
    expect(entries.length).toBeGreaterThanOrEqual(25);
    const root = entries[0]?.split("/")[0];
    expect(root).toMatch(/^.+-admin-react-vite$/);
    expect(entries.some((p) => p.endsWith("/src/main.tsx"))).toBe(true);
    expect(entries.some((p) => p.endsWith("/package.json"))).toBe(true);
  });

  it("rejects unknown stack", async () => {
    const res = await auth(
      api
        .get(`/api/projects/${projectId}/admin-panel/codegen`)
        .query({ stack: "next-js" }),
    );
    expect(res.status).toBeGreaterThanOrEqual(400);
  });
});
