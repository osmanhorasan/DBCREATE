import type {
  ColumnSchema,
  ProjectRuntimeSchema,
  TableSchema,
} from "@dbcreate/runtime-core";
import { buildRuntimeOpenApi } from "@dbcreate/runtime-core";
import { getRuntimeSchemaForProject } from "../apiRuntime/apiRuntime.schemaResolver";

export type CodegenStack = "node-express";

export const SUPPORTED_STACKS: CodegenStack[] = ["node-express"];

export type GeneratedFile = {
  path: string;
  content: string;
};

export type CodegenResult = {
  projectId: string;
  slug: string;
  stack: CodegenStack;
  files: GeneratedFile[];
};

const isValidIdentifier = (name: string): boolean =>
  /^[A-Za-z_][A-Za-z0-9_]*$/.test(name);

const safeName = (name: string): string =>
  isValidIdentifier(name) ? name : `_${name.replace(/[^A-Za-z0-9_]/g, "_")}`;

const pascal = (name: string): string =>
  safeName(name)
    .replace(/_+/g, " ")
    .replace(/(^|\s)([a-z])/g, (_, _s, ch: string) => ch.toUpperCase())
    .replace(/\s+/g, "");

const sqlType = (type: string): string => {
  switch (type) {
    case "int":
    case "bigint":
    case "bool":
      return "INTEGER";
    case "decimal":
      return "REAL";
    default:
      return "TEXT";
  }
};

const sqlDefault = (column: ColumnSchema): string => {
  if (column.defaultValue === null) return "";
  const raw = column.defaultValue;
  switch (column.type) {
    case "int":
    case "bigint":
    case "decimal": {
      const n = Number(raw);
      return Number.isFinite(n) ? ` DEFAULT ${n}` : "";
    }
    case "bool":
      return ` DEFAULT ${raw === "true" || raw === "1" ? 1 : 0}`;
    default:
      return ` DEFAULT ${JSON.stringify(raw)}`;
  }
};

const zodCreateExpr = (column: ColumnSchema): string => {
  const baseExpr = (() => {
    switch (column.type) {
      case "int":
      case "bigint":
        return "z.number().int()";
      case "decimal":
        return "z.number()";
      case "bool":
        return "z.boolean()";
      case "json":
        return "z.unknown()";
      case "date":
        return 'z.string().regex(/^\\d{4}-\\d{2}-\\d{2}$/)';
      case "datetime":
        return "z.string().datetime({ offset: true })";
      case "uuid":
        return "z.string().uuid()";
      default:
        return "z.string()";
    }
  })();

  let expr = baseExpr;
  if (column.nullable) expr = `${expr}.nullable()`;
  const optional = column.nullable || column.defaultValue !== null;
  if (optional) expr = `${expr}.optional()`;
  return expr;
};

const buildTablesMetaLiteral = (tables: TableSchema[]): string => {
  const entries = tables.map((table) => {
    const cols = table.columns.map((c) => {
      const parts = [
        `name: ${JSON.stringify(c.name)}`,
        `type: ${JSON.stringify(c.type)}`,
        `nullable: ${c.nullable}`,
        `isUnique: ${c.isUnique}`,
        `defaultValue: ${c.defaultValue === null ? "null" : JSON.stringify(c.defaultValue)}`,
      ];
      return `    { ${parts.join(", ")} }`;
    });
    return `  {
    name: ${JSON.stringify(table.name)},
    columns: [
${cols.join(",\n")}
    ],
  }`;
  });
  return `[\n${entries.join(",\n")}\n]`;
};

const renderPackageJson = (slug: string): string =>
  JSON.stringify(
    {
      name: `${slug}-api`,
      version: "0.1.0",
      private: true,
      description: `DBCreate code generator ile uretilmis ${slug} REST API`,
      main: "dist/server.js",
      scripts: {
        dev: "tsx watch src/server.ts",
        build: "tsc",
        start: "node dist/server.js",
        typecheck: "tsc --noEmit",
      },
      dependencies: {
        cors: "^2.8.5",
        dotenv: "^16.4.5",
        express: "^4.21.2",
        morgan: "^1.10.0",
        nanoid: "^3.3.7",
        sqlite: "^5.1.1",
        sqlite3: "^5.1.7",
        zod: "^3.23.8",
      },
      devDependencies: {
        "@types/cors": "^2.8.17",
        "@types/express": "^4.17.21",
        "@types/morgan": "^1.9.9",
        "@types/node": "^22.7.4",
        tsx: "^4.19.2",
        typescript: "^5.6.3",
      },
    },
    null,
    2,
  );

const renderTsconfig = (): string =>
  JSON.stringify(
    {
      compilerOptions: {
        target: "ES2022",
        module: "commonjs",
        moduleResolution: "node",
        outDir: "dist",
        rootDir: "src",
        strict: true,
        esModuleInterop: true,
        resolveJsonModule: true,
        skipLibCheck: true,
        forceConsistentCasingInFileNames: true,
      },
      include: ["src/**/*.ts"],
    },
    null,
    2,
  );

const renderEnvExample = (slug: string): string =>
  [
    "# DBCreate code generator ile uretilmis API icin ornek env",
    "PORT=4000",
    `DATABASE_PATH=./${slug}.sqlite`,
    "API_KEY=change-me-please",
    "CORS_ORIGIN=*",
    "",
  ].join("\n");

const renderGitignore = (): string =>
  [
    "node_modules/",
    "dist/",
    ".env",
    ".env.local",
    "*.sqlite",
    "*.sqlite-journal",
    "*.db",
    "",
  ].join("\n");

const renderReadme = (project: ProjectRuntimeSchema): string =>
  [
    `# ${project.slug} REST API`,
    "",
    "Standalone Node + Express + SQLite API generated by DBCreate Studio (`node-express` stack).",
    "",
    "This ZIP uses **real SQLite tables**. It is not the Studio in-app row store (`rows_meta.data_json`).",
    "",
    "## How to run",
    "",
    "```bash",
    "cp .env.example .env",
    "# Set API_KEY to a long random secret. Do not commit .env.",
    "npm install",
    "npm run build",
    "npm start",
    "```",
    "",
    "Development (watch):",
    "",
    "```bash",
    "npm run dev",
    "```",
    "",
    `Default listen port is \`PORT\` (4000). Health: \`GET http://127.0.0.1:4000/health\`.`,
    "",
    "## API_KEY",
    "",
    "CRUD routes require `x-api-key: <key>` or `Authorization: Bearer <key>`. The value must match `API_KEY` in `.env`.",
    "",
    "`GET /health` and `GET /openapi.json` are unauthenticated.",
    "",
    "## OpenAPI",
    "",
    "- Embedded spec: `openapi.json` at the project root (OpenAPI 3.0).",
    "- Live: `GET /openapi.json` after the server starts.",
    "",
    "## Tables",
    ...(project.tables.length > 0
      ? project.tables.map((t) => `- \`${t.name}\` (${t.columns.length} columns)`)
      : ["- (no tables)"]),
    "",
    "## Endpoints",
    "",
    "- `GET /health`",
    "- `GET /openapi.json`",
    ...project.tables.flatMap((t) => [
      `- \`GET /${t.name}\``,
      `- \`POST /${t.name}\``,
      `- \`GET /${t.name}/:id\``,
      `- \`PATCH /${t.name}/:id\``,
      `- \`DELETE /${t.name}/:id\``,
    ]),
    "",
  ].join("\n");

const renderEnv = (): string =>
  `import "dotenv/config";

export const env = {
  port: Number(process.env.PORT) || 4000,
  databasePath: process.env.DATABASE_PATH || "./data.sqlite",
  apiKey: process.env.API_KEY || "",
  corsOrigin: process.env.CORS_ORIGIN || "*",
};
`;

const renderSchema = (tables: TableSchema[]): string => {
  const tableMeta = buildTablesMetaLiteral(tables);
  const schemas = tables
    .map((table) => {
      const propEntries = table.columns
        .map((c) => `  ${JSON.stringify(c.name)}: ${zodCreateExpr(c)}`)
        .join(",\n");
      const createName = `${table.name}CreateSchema`;
      const updateName = `${table.name}UpdateSchema`;
      const querySymbol = `${table.name}QuerySchema`;
      return [
        `export const ${createName} = z.object({`,
        propEntries,
        "});",
        "",
        `export const ${updateName} = z.object({`,
        propEntries,
        "}).partial();",
        "",
        `export const ${querySymbol} = z.object({`,
        "  limit: z.coerce.number().int().min(1).max(200).optional(),",
        "  offset: z.coerce.number().int().min(0).optional(),",
        "  sort: z.string().optional(),",
        "  fields: z.string().optional(),",
        "}).passthrough();",
        "",
      ].join("\n");
    })
    .join("\n");

  return `import { z } from "zod";

export type ColumnMeta = {
  name: string;
  type: string;
  nullable: boolean;
  isUnique: boolean;
  defaultValue: string | null;
};

export type TableMeta = {
  name: string;
  columns: ColumnMeta[];
};

export const tables: TableMeta[] = ${tableMeta};

export const tableByName = new Map<string, TableMeta>(
  tables.map((t) => [t.name, t]),
);

export const decodeRow = (table: TableMeta, raw: Record<string, unknown>): Record<string, unknown> => {
  const out: Record<string, unknown> = { ...raw };
  for (const col of table.columns) {
    const v = out[col.name];
    if (v === null || v === undefined) continue;
    if (col.type === "bool") out[col.name] = v === 1 || v === "1" || v === true;
    else if (col.type === "int" || col.type === "bigint") out[col.name] = typeof v === "string" ? Number(v) : v;
    else if (col.type === "decimal") out[col.name] = typeof v === "string" ? Number(v) : v;
    else if (col.type === "json" && typeof v === "string") {
      try { out[col.name] = JSON.parse(v); } catch { /* leave as string */ }
    }
  }
  return out;
};

export const encodeRow = (table: TableMeta, payload: Record<string, unknown>): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  for (const col of table.columns) {
    if (!(col.name in payload)) continue;
    const v = payload[col.name];
    if (v === null || v === undefined) {
      out[col.name] = null;
      continue;
    }
    if (col.type === "bool") out[col.name] = v ? 1 : 0;
    else if (col.type === "json" && typeof v !== "string") out[col.name] = JSON.stringify(v);
    else out[col.name] = v as string | number;
  }
  return out;
};

${schemas}`;
};

const renderDb = (tables: TableSchema[]): string => {
  const ddlLines = tables.map((table) => {
    const cols = ['id TEXT PRIMARY KEY', 'createdAt TEXT NOT NULL', 'updatedAt TEXT NOT NULL'];
    for (const c of table.columns) {
      const type = sqlType(c.type);
      const nullable = c.nullable ? "" : " NOT NULL";
      const unique = c.isUnique ? " UNIQUE" : "";
      const def = sqlDefault(c);
      cols.push(`"${c.name}" ${type}${nullable}${unique}${def}`);
    }
    return `  await db.exec(\`CREATE TABLE IF NOT EXISTS "${table.name}" (${cols.join(", ")})\`);`;
  });

  return `import path from "path";
import sqlite3 from "sqlite3";
import { open, type Database } from "sqlite";
import { env } from "./env";

let dbPromise: Promise<Database> | null = null;

const buildDb = async (): Promise<Database> => {
  const filename = path.resolve(env.databasePath);
  const db = await open({ filename, driver: sqlite3.Database });
  await db.exec("PRAGMA journal_mode = WAL");
  await db.exec("PRAGMA foreign_keys = ON");
${ddlLines.join("\n")}
  return db;
};

export const getDb = (): Promise<Database> => {
  if (!dbPromise) dbPromise = buildDb();
  return dbPromise;
};
`;
};

const renderAuth = (): string =>
  `import type { RequestHandler } from "express";
import { env } from "./env";

const extractKey = (header: string | undefined): string => {
  if (!header) return "";
  const m = header.match(/^Bearer\\s+(.+)$/i);
  return m ? m[1] : header;
};

export const requireApiKey: RequestHandler = (req, res, next) => {
  const key = req.header("x-api-key") || extractKey(req.header("authorization"));
  if (!env.apiKey || key !== env.apiKey) {
    res.status(401).json({ ok: false, error: "unauthorized", code: ErrorCode.UNAUTHORIZED });
    return;
  }
  next();
};
`;

const renderTableRoute = (table: TableSchema): string => {
  const sym = safeName(table.name);
  const TitleCase = pascal(table.name);
  const createSymbol = `${sym}CreateSchema`;
  const updateSymbol = `${sym}UpdateSchema`;
  const querySymbol = `${sym}QuerySchema`;
  const orderableColumns = ["id", "createdAt", "updatedAt", ...table.columns.map((c) => c.name)];
  const orderableSet = JSON.stringify(orderableColumns);

  return `import { Router } from "express";
import { nanoid } from "nanoid";
import { z } from "zod";
import { getDb } from "../db";
import { requireApiKey } from "../auth";
import {
  tableByName,
  decodeRow,
  encodeRow,
  ${createSymbol},
  ${updateSymbol},
  ${querySymbol},
} from "../schema";

export const ${sym}Router = Router();
${sym}Router.use(requireApiKey);

const TABLE_NAME = ${JSON.stringify(table.name)};
const ORDERABLE = new Set<string>(${orderableSet});

const sortClause = (raw?: string): string => {
  if (!raw) return 'createdAt DESC';
  const parts = raw.split(',').map((p) => p.trim()).filter(Boolean);
  const out: string[] = [];
  for (const part of parts) {
    const desc = part.startsWith('-');
    const name = desc ? part.slice(1) : part;
    if (!ORDERABLE.has(name)) continue;
    out.push(\`"\${name}" \${desc ? 'DESC' : 'ASC'}\`);
  }
  return out.length > 0 ? out.join(', ') : 'createdAt DESC';
};

const projectFields = (raw: Record<string, unknown>, fields?: string): Record<string, unknown> => {
  if (!fields) return raw;
  const wanted = new Set(fields.split(',').map((f) => f.trim()).filter(Boolean));
  if (wanted.size === 0) return raw;
  wanted.add('id');
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(raw)) if (wanted.has(k)) out[k] = raw[k];
  return out;
};

${sym}Router.get("/", async (req, res, next) => {
  try {
    const meta = tableByName.get(TABLE_NAME)!;
    const query = ${querySymbol}.parse(req.query);
    const limit = query.limit ?? 25;
    const offset = query.offset ?? 0;
    const order = sortClause(query.sort);
    const db = await getDb();
    const rows = await db.all(\`SELECT * FROM "\${TABLE_NAME}" ORDER BY \${order} LIMIT ? OFFSET ?\`, limit, offset);
    const totalRow = await db.get<{ c: number }>(\`SELECT COUNT(*) as c FROM "\${TABLE_NAME}"\`);
    const data = rows.map((r) => projectFields(decodeRow(meta, r as Record<string, unknown>), query.fields));
    res.json({ ok: true, data: { data, meta: { limit, offset, total: totalRow?.c ?? 0 } } });
  } catch (err) { next(err); }
});

${sym}Router.post("/", async (req, res, next) => {
  try {
    const meta = tableByName.get(TABLE_NAME)!;
    const body = ${createSymbol}.parse(req.body ?? {});
    const id = nanoid();
    const now = new Date().toISOString();
    const encoded = encodeRow(meta, body);
    const columns = ['id', 'createdAt', 'updatedAt', ...Object.keys(encoded)];
    const placeholders = columns.map(() => '?').join(', ');
    const values = [id, now, now, ...Object.values(encoded)];
    const db = await getDb();
    await db.run(\`INSERT INTO "\${TABLE_NAME}" (\${columns.map((c) => '"' + c + '"').join(', ')}) VALUES (\${placeholders})\`, ...values);
    const created = await db.get(\`SELECT * FROM "\${TABLE_NAME}" WHERE id = ?\`, id);
    res.status(201).json({ ok: true, data: decodeRow(meta, created as Record<string, unknown>) });
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ ok: false, error: "validation_error", details: err.flatten(), code: ErrorCode.VALIDATION });
      return;
    }
    next(err);
  }
});

${sym}Router.get("/:id", async (req, res, next) => {
  try {
    const meta = tableByName.get(TABLE_NAME)!;
    const db = await getDb();
    const row = await db.get(\`SELECT * FROM "\${TABLE_NAME}" WHERE id = ?\`, req.params.id);
    if (!row) {
      res.status(404).json({ ok: false, error: "not_found", code: ErrorCode.NOT_FOUND });
      return;
    }
    res.json({ ok: true, data: decodeRow(meta, row as Record<string, unknown>) });
  } catch (err) { next(err); }
});

${sym}Router.patch("/:id", async (req, res, next) => {
  try {
    const meta = tableByName.get(TABLE_NAME)!;
    const body = ${updateSymbol}.parse(req.body ?? {});
    const encoded = encodeRow(meta, body);
    const keys = Object.keys(encoded);
    if (keys.length === 0) {
      const db0 = await getDb();
      const row = await db0.get(\`SELECT * FROM "\${TABLE_NAME}" WHERE id = ?\`, req.params.id);
      if (!row) {
        res.status(404).json({ ok: false, error: "not_found", code: ErrorCode.NOT_FOUND });
        return;
      }
      res.json({ ok: true, data: decodeRow(meta, row as Record<string, unknown>) });
      return;
    }
    const setClause = keys.map((k) => \`"\${k}" = ?\`).join(', ');
    const now = new Date().toISOString();
    const db = await getDb();
    const result = await db.run(
      \`UPDATE "\${TABLE_NAME}" SET \${setClause}, "updatedAt" = ? WHERE id = ?\`,
      ...Object.values(encoded),
      now,
      req.params.id,
    );
    if (!result.changes) {
      res.status(404).json({ ok: false, error: "not_found", code: ErrorCode.NOT_FOUND });
      return;
    }
    const updated = await db.get(\`SELECT * FROM "\${TABLE_NAME}" WHERE id = ?\`, req.params.id);
    res.json({ ok: true, data: decodeRow(meta, updated as Record<string, unknown>) });
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ ok: false, error: "validation_error", details: err.flatten(), code: ErrorCode.VALIDATION });
      return;
    }
    next(err);
  }
});

${sym}Router.delete("/:id", async (req, res, next) => {
  try {
    const db = await getDb();
    const result = await db.run(\`DELETE FROM "\${TABLE_NAME}" WHERE id = ?\`, req.params.id);
    if (!result.changes) {
      res.status(404).json({ ok: false, error: "not_found", code: ErrorCode.NOT_FOUND });
      return;
    }
    res.json({ ok: true, data: { id: req.params.id } });
  } catch (err) { next(err); }
});

export const ${sym}TableTitle = ${JSON.stringify(TitleCase)};
`;
};

const renderRoutesIndex = (tables: TableSchema[]): string => {
  if (tables.length === 0) {
    return `import { Router } from "express";

export const router = Router();
`;
  }
  const imports = tables
    .map((t) => `import { ${safeName(t.name)}Router } from "./${t.name}.routes";`)
    .join("\n");
  const mounts = tables
    .map((t) => `router.use("/${t.name}", ${safeName(t.name)}Router);`)
    .join("\n");
  return `import { Router } from "express";
${imports}

export const router = Router();
${mounts}
`;
};

const renderServer = (project: ProjectRuntimeSchema): string => {
  return `import express from "express";
import cors from "cors";
import morgan from "morgan";
import path from "path";
import fs from "fs";
import { env } from "./env";
import { router } from "./routes/index";
import { getDb } from "./db";

export const createApp = () => {
  const app = express();
  app.use(cors({ origin: env.corsOrigin }));
  app.use(morgan("tiny"));
  app.use(express.json({ limit: "1mb" }));

  app.get("/health", (_req, res) => {
    res.json({ ok: true, slug: ${JSON.stringify(project.slug)} });
  });

  app.get("/openapi.json", (_req, res) => {
    const specPath = path.resolve(__dirname, "../openapi.json");
    if (!fs.existsSync(specPath)) {
      res.status(404).json({ ok: false, error: "openapi_not_found", code: ErrorCode.NOT_FOUND });
      return;
    }
    res.type("application/json").send(fs.readFileSync(specPath, "utf-8"));
  });

  app.use("/", router);

  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error(err);
    res.status(500).json({ ok: false, error: "internal_error", code: ErrorCode.INTERNAL });
  });

  return app;
};

const start = async (): Promise<void> => {
  await getDb();
  const app = createApp();
  app.listen(env.port, () => {
    console.log(\`API running on http://localhost:\${env.port}\`);
  });
};

if (require.main === module) {
  start().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
`;
};

export const generateBackendProject = async (
  projectId: string,
  stack: CodegenStack,
): Promise<
  | { ok: true; data: CodegenResult }
  | { ok: false; reason: "project_not_found" | "unsupported_stack" }
> => {
  if (!SUPPORTED_STACKS.includes(stack)) {
    return { ok: false, reason: "unsupported_stack" };
  }
  const schema = await getRuntimeSchemaForProject(projectId);
  if (!schema) return { ok: false, reason: "project_not_found" };

  const openapi = buildRuntimeOpenApi(schema, { serverUrl: "/" });

  const files: GeneratedFile[] = [
    { path: "package.json", content: renderPackageJson(schema.slug) },
    { path: "tsconfig.json", content: renderTsconfig() },
    { path: ".env.example", content: renderEnvExample(schema.slug) },
    { path: ".gitignore", content: renderGitignore() },
    { path: "README.md", content: renderReadme(schema) },
    { path: "openapi.json", content: `${JSON.stringify(openapi, null, 2)}\n` },
    { path: "src/env.ts", content: renderEnv() },
    { path: "src/auth.ts", content: renderAuth() },
    { path: "src/db.ts", content: renderDb(schema.tables) },
    { path: "src/schema.ts", content: renderSchema(schema.tables) },
    { path: "src/server.ts", content: renderServer(schema) },
    { path: "src/routes/index.ts", content: renderRoutesIndex(schema.tables) },
    ...schema.tables.map((t) => ({
      path: `src/routes/${t.name}.routes.ts`,
      content: renderTableRoute(t),
    })),
  ];

  return {
    ok: true,
    data: { projectId, slug: schema.slug, stack, files },
  };
};
