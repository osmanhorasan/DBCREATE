import { getAdminProjectByProjectId } from "../adminRuntime/adminRuntime.service";

export type AdminCodegenStack = "react-vite";

export const SUPPORTED_ADMIN_STACKS: AdminCodegenStack[] = ["react-vite"];

export type GeneratedAdminFile = {
  path: string;
  content: string;
};

export type AdminCodegenResult = {
  projectId: string;
  slug: string;
  title: string;
  stack: AdminCodegenStack;
  files: GeneratedAdminFile[];
};

export type AdminCodegenError =
  | { ok: false; reason: "project_not_found" }
  | { ok: false; reason: "unsupported_stack" };

export const generateAdminProject = async (
  projectId: string,
  stack: AdminCodegenStack = "react-vite",
): Promise<{ ok: true; data: AdminCodegenResult } | AdminCodegenError> => {
  if (!SUPPORTED_ADMIN_STACKS.includes(stack)) {
    return { ok: false, reason: "unsupported_stack" };
  }
  const admin = await getAdminProjectByProjectId(projectId);
  if (!admin) {
    return { ok: false, reason: "project_not_found" };
  }

  const files: GeneratedAdminFile[] = [];
  files.push({ path: "package.json", content: renderPackageJson(admin.slug) });
  files.push({ path: "tsconfig.json", content: renderTsconfigRoot() });
  files.push({ path: "tsconfig.app.json", content: renderTsconfigApp() });
  files.push({ path: "tsconfig.node.json", content: renderTsconfigNode() });
  files.push({ path: "vite.config.ts", content: renderViteConfig() });
  files.push({ path: "index.html", content: renderIndexHtml(admin.title) });
  files.push({ path: ".env.example", content: renderEnvExample() });
  files.push({ path: ".gitignore", content: renderGitignore() });
  files.push({ path: "README.md", content: renderReadme(admin) });
  files.push({ path: "src/main.tsx", content: renderMain() });
  files.push({ path: "src/index.css", content: renderIndexCss() });
  files.push({ path: "src/App.tsx", content: renderApp() });
  files.push({ path: "src/lib/config.ts", content: renderConfig(admin.slug) });
  files.push({ path: "src/lib/auth.ts", content: renderAuth() });
  files.push({ path: "src/lib/types.ts", content: renderTypes() });
  files.push({
    path: "src/lib/studioClient.ts",
    content: renderStudioClient(),
  });
  files.push({
    path: "src/lib/runtimeClient.ts",
    content: renderRuntimeClient(),
  });
  files.push({
    path: "src/lib/mappers.ts",
    content: renderMappers(),
  });
  files.push({
    path: "src/components/Shell.tsx",
    content: renderShell(),
  });
  files.push({
    path: "src/components/RequireAuth.tsx",
    content: renderRequireAuth(),
  });
  files.push({
    path: "src/components/FieldInput.tsx",
    content: renderFieldInput(),
  });
  files.push({
    path: "src/components/RichTextEditor.tsx",
    content: renderRichTextEditor(),
  });
  files.push({
    path: "src/components/MediaField.tsx",
    content: renderMediaField(),
  });
  files.push({
    path: "src/pages/LoginPage.tsx",
    content: renderLoginPage(),
  });
  files.push({
    path: "src/pages/DashboardPage.tsx",
    content: renderDashboardPage(),
  });
  files.push({
    path: "src/pages/ResourceListPage.tsx",
    content: renderResourceListPage(),
  });
  files.push({
    path: "src/pages/ResourceCreatePage.tsx",
    content: renderResourceCreatePage(),
  });
  files.push({
    path: "src/pages/ResourceEditPage.tsx",
    content: renderResourceEditPage(),
  });

  return {
    ok: true,
    data: {
      projectId,
      slug: admin.slug,
      title: admin.title,
      stack,
      files,
    },
  };
};

// =========================================================================
// File renderers
// =========================================================================

const renderPackageJson = (slug: string): string =>
  `${JSON.stringify(
    {
      name: `${slug}-admin`,
      private: true,
      version: "0.1.0",
      type: "module",
      description:
        "Generated DBCreate Admin Panel (React + Vite + TanStack Query).",
      scripts: {
        dev: "vite",
        build: "tsc -b && vite build",
        preview: "vite preview",
      },
      dependencies: {
        "@tailwindcss/vite": "^4.2.4",
        "@tanstack/react-query": "^5.100.9",
        react: "^19.2.5",
        "react-dom": "^19.2.5",
        "react-router-dom": "^7.15.0",
        tailwindcss: "^4.2.4",
      },
      devDependencies: {
        "@types/react": "^19.2.14",
        "@types/react-dom": "^19.2.3",
        "@vitejs/plugin-react": "^4.7.0",
        typescript: "~5.7.2",
        vite: "^7.3.3",
      },
    },
    null,
    2,
  )}\n`;

const renderTsconfigRoot = (): string =>
  `${JSON.stringify(
    {
      files: [],
      references: [
        { path: "./tsconfig.app.json" },
        { path: "./tsconfig.node.json" },
      ],
    },
    null,
    2,
  )}\n`;

const renderTsconfigApp = (): string =>
  `${JSON.stringify(
    {
      compilerOptions: {
        tsBuildInfoFile: "./node_modules/.tmp/tsconfig.app.tsbuildinfo",
        target: "es2023",
        lib: ["ES2023", "DOM"],
        module: "esnext",
        types: ["vite/client"],
        skipLibCheck: true,
        moduleResolution: "bundler",
        allowImportingTsExtensions: true,
        verbatimModuleSyntax: true,
        moduleDetection: "force",
        noEmit: true,
        jsx: "react-jsx",
        strict: true,
        noUnusedLocals: true,
        noUnusedParameters: true,
        erasableSyntaxOnly: true,
        noFallthroughCasesInSwitch: true,
      },
      include: ["src"],
    },
    null,
    2,
  )}\n`;

const renderTsconfigNode = (): string =>
  `${JSON.stringify(
    {
      compilerOptions: {
        tsBuildInfoFile: "./node_modules/.tmp/tsconfig.node.tsbuildinfo",
        target: "es2023",
        lib: ["ES2023"],
        module: "esnext",
        types: ["node"],
        skipLibCheck: true,
        moduleResolution: "bundler",
        allowImportingTsExtensions: true,
        verbatimModuleSyntax: true,
        moduleDetection: "force",
        noEmit: true,
        strict: true,
      },
      include: ["vite.config.ts"],
    },
    null,
    2,
  )}\n`;

const renderViteConfig = (): string =>
  `import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  server: { port: 3200, host: "127.0.0.1" },
});
`;

const renderIndexHtml = (title: string): string =>
  `<!doctype html>
<html lang="tr">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)}</title>
  </head>
  <body class="bg-background text-foreground antialiased">
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`;

const renderEnvExample = (): string =>
  `# DBCreate Studio backend (admin manifest source).
VITE_STUDIO_BASE_URL=http://127.0.0.1:3000

# DBCreate REST API runtime (login + CRUD source).
VITE_RUNTIME_BASE_URL=http://127.0.0.1:3100

# Optional: lock the app to a single admin panel slug. If empty, /a/:slug is read from URL.
# VITE_ADMIN_PANEL_SLUG=my-panel
`;

const renderGitignore = (): string =>
  `node_modules
dist
.env
.env.local
.DS_Store
`;

const renderReadme = (admin: { slug: string; title: string }): string =>
  `# ${admin.title} — Admin Panel

Standalone admin panel generated by DBCreate for project slug \`${admin.slug}\`.

## Quick start

\`\`\`bash
cp .env.example .env
# edit URLs if your Studio/runtime aren't on default ports
npm install
npm run dev
\`\`\`

Open http://127.0.0.1:3200/a/${admin.slug}

The panel reads its schema/resources from the Studio public manifest endpoint:

\`GET <VITE_STUDIO_BASE_URL>/api/admin-public/${admin.slug}/manifest\`

and authenticates + reads/writes records via the REST API runtime:

\`POST <VITE_RUNTIME_BASE_URL>/p/${admin.slug}/auth/login\`
\`GET|POST|PATCH|DELETE <VITE_RUNTIME_BASE_URL>/p/${admin.slug}/<table>\`

## Build

\`\`\`bash
npm run build
npm run preview
\`\`\`

## What's inside

- React 19 + Vite 7 + Tailwind v4 + TanStack Query.
- Auto-generated form fields (text / textarea / number / boolean / date / datetime /
  email / url / password / json / select / **relation** with select).
- All UI strings live in pages/components — edit freely after generation.
- Admin panel must be **enabled** in the Studio for the manifest endpoint to return 200.
`;

const renderMain = (): string =>
  `import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { App } from "./App";
import "./index.css";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>,
);
`;

const renderIndexCss = (): string =>
  `@import "tailwindcss";

@custom-variant dark (&:where(.dark, .dark *));

@theme {
  --color-background: oklch(0.985 0 0);
  --color-foreground: oklch(0.15 0 0);
  --color-card: oklch(1 0 0);
  --color-card-foreground: oklch(0.15 0 0);
  --color-muted: oklch(0.96 0 0);
  --color-muted-foreground: oklch(0.45 0 0);
  --color-border: oklch(0.9 0 0);
  --color-input: oklch(0.9 0 0);
  --color-primary: oklch(0.21 0.04 250);
  --color-primary-foreground: oklch(0.99 0 0);
  --color-accent: oklch(0.94 0.01 250);
  --color-accent-foreground: oklch(0.15 0 0);
  --color-destructive: oklch(0.577 0.245 27);
  --color-destructive-foreground: oklch(0.99 0 0);
  --color-ring: oklch(0.6 0.04 250);
  --radius: 0.5rem;
}

:root.dark {
  --color-background: oklch(0.13 0.01 250);
  --color-foreground: oklch(0.97 0 0);
  --color-card: oklch(0.17 0.01 250);
  --color-card-foreground: oklch(0.97 0 0);
  --color-muted: oklch(0.22 0.01 250);
  --color-muted-foreground: oklch(0.7 0 0);
  --color-border: oklch(0.27 0.01 250);
  --color-input: oklch(0.27 0.01 250);
  --color-primary: oklch(0.85 0.02 250);
  --color-primary-foreground: oklch(0.13 0.01 250);
  --color-accent: oklch(0.22 0.01 250);
  --color-accent-foreground: oklch(0.97 0 0);
  --color-ring: oklch(0.55 0.04 250);
}

body { background-color: var(--color-background); color: var(--color-foreground); }
* { border-color: var(--color-border); }
html, body, #root { height: 100%; margin: 0; font-family: ui-sans-serif, system-ui, sans-serif; }
`;

const renderApp = (): string =>
  `import { Navigate, Route, Routes } from "react-router-dom";
import { LoginPage } from "./pages/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { ResourceListPage } from "./pages/ResourceListPage";
import { ResourceCreatePage } from "./pages/ResourceCreatePage";
import { ResourceEditPage } from "./pages/ResourceEditPage";
import { FIXED_PANEL_SLUG } from "./lib/config";

export const App = () => (
  <Routes>
    <Route
      path="/"
      element={
        FIXED_PANEL_SLUG ? (
          <Navigate to={\`/a/\${FIXED_PANEL_SLUG}\`} replace />
        ) : (
          <SlugChooser />
        )
      }
    />
    <Route path="/a/:slug/login" element={<LoginPage />} />
    <Route path="/a/:slug" element={<DashboardPage />} />
    <Route path="/a/:slug/resources/:tableName" element={<ResourceListPage />} />
    <Route
      path="/a/:slug/resources/:tableName/new"
      element={<ResourceCreatePage />}
    />
    <Route
      path="/a/:slug/resources/:tableName/:rowId"
      element={<ResourceEditPage />}
    />
    <Route path="*" element={<NotFound />} />
  </Routes>
);

const SlugChooser = () => (
  <div className="flex min-h-screen items-center justify-center p-6">
    <div className="max-w-md text-center space-y-3">
      <h1 className="text-2xl font-semibold">Admin</h1>
      <p className="text-slate-600">
        URL'in sonuna panel slug'inizi ekleyin: <code>/a/&lt;slug&gt;</code>
      </p>
    </div>
  </div>
);

const NotFound = () => (
  <div className="flex min-h-screen items-center justify-center p-6">
    <div className="text-center space-y-2">
      <h1 className="text-3xl font-semibold">404</h1>
    </div>
  </div>
);
`;

const renderConfig = (slug: string): string =>
  `const env = (import.meta as unknown as { env: Record<string, string | undefined> }).env;

export const STUDIO_BASE_URL = env.VITE_STUDIO_BASE_URL ?? "http://127.0.0.1:3000";
export const RUNTIME_BASE_URL = env.VITE_RUNTIME_BASE_URL ?? "http://127.0.0.1:3100";
export const FIXED_PANEL_SLUG: string | null =
  env.VITE_ADMIN_PANEL_SLUG ?? ${JSON.stringify(slug)};
`;

const renderAuth = (): string =>
  `const TOKEN_KEY_PREFIX = "dbcreate.admin.token.";
const USER_KEY_PREFIX = "dbcreate.admin.user.";

export type AdminAuthState = { token: string; email: string };

export const getAuthState = (slug: string): AdminAuthState | null => {
  try {
    const token = localStorage.getItem(TOKEN_KEY_PREFIX + slug);
    const userJson = localStorage.getItem(USER_KEY_PREFIX + slug);
    if (!token || !userJson) return null;
    const user = JSON.parse(userJson) as { email: string };
    return { token, email: user.email };
  } catch {
    return null;
  }
};

export const setAuthState = (slug: string, state: AdminAuthState): void => {
  localStorage.setItem(TOKEN_KEY_PREFIX + slug, state.token);
  localStorage.setItem(
    USER_KEY_PREFIX + slug,
    JSON.stringify({ email: state.email }),
  );
};

export const clearAuthState = (slug: string): void => {
  localStorage.removeItem(TOKEN_KEY_PREFIX + slug);
  localStorage.removeItem(USER_KEY_PREFIX + slug);
};
`;

const renderTypes = (): string =>
  `export type AdminPanelProject = {
  id: string;
  projectId: string;
  slug: string;
  enabled: boolean;
  title: string;
  description: string | null;
  themeJson: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AdminFieldOverrideInputType =
  | "text" | "textarea" | "number" | "boolean" | "date" | "datetime"
  | "select" | "relation" | "json" | "password" | "email" | "url" | "media";

export type AdminFieldOverride = {
  id: string;
  adminResourceId: string;
  columnId: string;
  columnName: string;
  label: string | null;
  helpText: string | null;
  inputType: AdminFieldOverrideInputType | null;
  visibleInList: boolean | null;
  visibleInForm: boolean | null;
  readonly: boolean | null;
  required: boolean | null;
  optionsJson: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type ManifestColumn = {
  id: string;
  name: string;
  type: string;
  nullable: boolean;
  isPrimary: boolean;
  isUnique: boolean;
  defaultValue: string | null;
  sortOrder: number;
};

export type ManifestRelation = {
  id: string;
  fromTableId: string;
  fromColumnId: string;
  toTableId: string;
  toColumnId: string;
};

export type ManifestResource = {
  id: string;
  adminProjectId: string;
  tableId: string;
  tableName: string;
  label: string;
  icon: string | null;
  visible: boolean;
  sortOrder: number;
  listConfigJson: string | null;
  formConfigJson: string | null;
  createdAt: string;
  updatedAt: string;
  columns: ManifestColumn[];
  fieldOverrides: AdminFieldOverride[];
};

export type AdminManifest = {
  project: AdminPanelProject;
  resources: ManifestResource[];
  relations: ManifestRelation[];
};

export type ResourceField = {
  columnId: string;
  columnName: string;
  label: string;
  helpText: string | null;
  inputType: AdminFieldOverrideInputType;
  visibleInList: boolean;
  visibleInForm: boolean;
  readonly: boolean;
  required: boolean;
  autoFilledOnCreate: boolean;
  optionsJson: string | null;
  sortOrder: number;
  isPrimary: boolean;
  defaultValue: string | null;
  relation: { toTableId: string; toColumnId: string } | null;
};
`;

const renderStudioClient = (): string =>
  `import { STUDIO_BASE_URL } from "./config";
import type { AdminManifest } from "./types";

export const fetchManifest = async (slug: string): Promise<AdminManifest> => {
  const res = await fetch(
    \`\${STUDIO_BASE_URL}/api/admin-public/\${encodeURIComponent(slug)}/manifest\`,
  );
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(\`Admin manifest okunamadi (\${res.status}): \${text || "bilinmeyen hata"}\`);
  }
  const body = (await res.json()) as { ok: boolean; data: AdminManifest };
  return body.data;
};
`;

const renderRuntimeClient = (): string =>
  `import { RUNTIME_BASE_URL } from "./config";
import { getAuthState } from "./auth";

export type LoginResponse = {
  accessToken: string;
  refreshToken: string;
  tokenType: "Bearer";
  expiresIn: number;
  user: { id: string; email: string };
};

export type ListResponse<T = Record<string, unknown>> = {
  data: T[];
  meta: {
    total: number;
    limit: number;
    offset: number;
    hasNext: boolean;
  };
};

export class RuntimeError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const buildHeaders = (slug: string) => {
  const headers: Record<string, string> = { "content-type": "application/json" };
  const auth = getAuthState(slug);
  if (auth) headers.authorization = \`Bearer \${auth.token}\`;
  return headers;
};

const handle = async <T>(res: Response): Promise<T> => {
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    let message = res.statusText;
    try {
      const parsed = JSON.parse(text) as { error?: string };
      if (parsed.error) message = parsed.error;
    } catch {
      if (text) message = text;
    }
    throw new RuntimeError(message, res.status);
  }
  const body = (await res.json()) as { ok: boolean; data: T };
  return body.data;
};

export const login = async (slug: string, email: string, password: string) => {
  const res = await fetch(
    \`\${RUNTIME_BASE_URL}/p/\${encodeURIComponent(slug)}/auth/login\`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    },
  );
  return handle<LoginResponse>(res);
};

export const listRows = async <T = Record<string, unknown>>(
  slug: string,
  tableName: string,
  params: { limit?: number; offset?: number; sort?: string } = {},
): Promise<ListResponse<T>> => {
  const search = new URLSearchParams();
  if (params.limit !== undefined) search.set("limit", String(params.limit));
  if (params.offset !== undefined) search.set("offset", String(params.offset));
  if (params.sort) search.set("sort", params.sort);
  const qs = search.toString();
  const url = \`\${RUNTIME_BASE_URL}/p/\${encodeURIComponent(slug)}/\${encodeURIComponent(tableName)}\${qs ? \`?\${qs}\` : ""}\`;
  const res = await fetch(url, { headers: buildHeaders(slug) });
  return handle<ListResponse<T>>(res);
};

export const getRow = async <T = Record<string, unknown>>(
  slug: string,
  tableName: string,
  rowId: string,
): Promise<T> => {
  const res = await fetch(
    \`\${RUNTIME_BASE_URL}/p/\${encodeURIComponent(slug)}/\${encodeURIComponent(tableName)}/\${encodeURIComponent(rowId)}\`,
    { headers: buildHeaders(slug) },
  );
  return handle<T>(res);
};

export const createRow = async <T = Record<string, unknown>>(
  slug: string,
  tableName: string,
  data: Record<string, unknown>,
): Promise<T> => {
  const res = await fetch(
    \`\${RUNTIME_BASE_URL}/p/\${encodeURIComponent(slug)}/\${encodeURIComponent(tableName)}\`,
    { method: "POST", headers: buildHeaders(slug), body: JSON.stringify(data) },
  );
  return handle<T>(res);
};

export const updateRow = async <T = Record<string, unknown>>(
  slug: string,
  tableName: string,
  rowId: string,
  data: Record<string, unknown>,
): Promise<T> => {
  const res = await fetch(
    \`\${RUNTIME_BASE_URL}/p/\${encodeURIComponent(slug)}/\${encodeURIComponent(tableName)}/\${encodeURIComponent(rowId)}\`,
    { method: "PATCH", headers: buildHeaders(slug), body: JSON.stringify(data) },
  );
  return handle<T>(res);
};

export const deleteRow = async (slug: string, tableName: string, rowId: string) => {
  const res = await fetch(
    \`\${RUNTIME_BASE_URL}/p/\${encodeURIComponent(slug)}/\${encodeURIComponent(tableName)}/\${encodeURIComponent(rowId)}\`,
    { method: "DELETE", headers: buildHeaders(slug) },
  );
  if (!res.ok && res.status !== 204) {
    const text = await res.text().catch(() => "");
    throw new RuntimeError(text || res.statusText, res.status);
  }
};

export type FileRecord = {
  id: string;
  projectId: string;
  originalName: string;
  mime: string;
  size: number;
  createdAt: string;
  url: string;
};

const authOnly = (slug: string) => {
  const headers: Record<string, string> = {};
  const auth = getAuthState(slug);
  if (auth) headers.authorization = \`Bearer \${auth.token}\`;
  return headers;
};

export const uploadFile = async (slug: string, file: File): Promise<FileRecord> => {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(
    \`\${RUNTIME_BASE_URL}/p/\${encodeURIComponent(slug)}/files\`,
    { method: "POST", headers: authOnly(slug), body: form },
  );
  return handle<FileRecord>(res);
};

export const fetchFileBlob = async (slug: string, fileId: string): Promise<Blob> => {
  const res = await fetch(
    \`\${RUNTIME_BASE_URL}/p/\${encodeURIComponent(slug)}/files/\${encodeURIComponent(fileId)}\`,
    { headers: authOnly(slug) },
  );
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new RuntimeError(text || res.statusText, res.status);
  }
  return res.blob();
};
`;

const renderMappers = (): string =>
  `import type {
  AdminFieldOverride,
  AdminFieldOverrideInputType,
  ManifestColumn,
  ManifestRelation,
  ManifestResource,
  ResourceField,
} from "./types";

const humanize = (snakeOrKebab: string): string => {
  const cleaned = snakeOrKebab.replace(/[_-]+/g, " ").trim();
  if (!cleaned) return snakeOrKebab;
  return cleaned
    .split(/\\s+/)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(" ");
};

export const inferInputType = (
  column: ManifestColumn,
  hasRelation: boolean,
): AdminFieldOverrideInputType => {
  if (hasRelation) return "relation";
  const t = column.type.toLowerCase();
  if (t === "boolean" || t === "bool") return "boolean";
  if (["int","integer","number","float","double","decimal","numeric"].includes(t)) return "number";
  if (t === "date") return "date";
  if (t === "datetime" || t === "timestamp") return "datetime";
  if (t === "json") return "json";
  if (t === "media") return "media";
  if (t === "text") return "textarea";
  const name = column.name.toLowerCase();
  if (name === "email" || name.endsWith("_email")) return "email";
  if (name === "password" || name.endsWith("_password")) return "password";
  if (name === "url" || name.endsWith("_url")) return "url";
  if (["description","body","content"].includes(name) || name.endsWith("_description")) return "textarea";
  return "text";
};

export const buildResourceFields = (
  resource: ManifestResource,
  relations: ManifestRelation[],
): ResourceField[] => {
  const overrideByColumn = new Map<string, AdminFieldOverride>(
    resource.fieldOverrides.map((o) => [o.columnId, o]),
  );
  const relationByFromColumn = new Map<string, ManifestRelation>(
    relations.map((r) => [r.fromColumnId, r]),
  );

  return [...resource.columns]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((column) => {
      const o = overrideByColumn.get(column.id);
      const rel = relationByFromColumn.get(column.id) ?? null;
      const inferred = inferInputType(column, Boolean(rel));
      const inputType = o?.inputType ?? inferred;
      const stampNames = new Set(["created_at", "updated_at", "createdAt", "updatedAt"]);
      const isStamp = stampNames.has(column.name) && ["datetime", "date", "timestamp"].includes(column.type);
      const autoFilledOnCreate = Boolean(rel) ? false : column.isPrimary || column.name === "id" || isStamp;
      const visibleInList =
        o?.visibleInList ?? !["password", "textarea", "json"].includes(inputType);
      const visibleInForm = o?.visibleInForm ?? (!column.isPrimary && column.name !== "updated_at" && column.name !== "updatedAt");
      const readonly = o?.readonly ?? (column.isPrimary || column.name === "id" || column.name === "created_at" || column.name === "createdAt");
      const required =
        o?.required ??
        (!column.nullable && !autoFilledOnCreate && column.defaultValue === null);
      const field: ResourceField = {
        columnId: column.id,
        columnName: column.name,
        label: o?.label ?? humanize(column.name),
        helpText: o?.helpText ?? null,
        inputType,
        visibleInList,
        visibleInForm,
        readonly,
        required,
        autoFilledOnCreate,
        optionsJson: o?.optionsJson ?? null,
        sortOrder: o?.sortOrder ?? column.sortOrder,
        isPrimary: column.isPrimary,
        defaultValue: column.defaultValue,
        relation: rel ? { toTableId: rel.toTableId, toColumnId: rel.toColumnId } : null,
      };
      return field;
    })
    .sort((a, b) => a.sortOrder - b.sortOrder);
};
`;

const renderShell = (): string =>
  `import { Link, NavLink, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { fetchManifest } from "../lib/studioClient";
import { clearAuthState, getAuthState } from "../lib/auth";

export const Shell = ({ children }: { children: ReactNode }) => {
  const { slug = "" } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const auth = getAuthState(slug);

  const { data: manifest } = useQuery({
    queryKey: ["manifest", slug],
    queryFn: () => fetchManifest(slug),
    enabled: Boolean(slug),
  });

  const onLogout = () => {
    clearAuthState(slug);
    navigate(\`/a/\${slug}/login\`, { replace: true });
  };

  return (
    <div className="flex h-full bg-background text-foreground">
      <aside className="flex w-60 flex-col border-r bg-card p-4">
        <div className="mb-6 px-2">
          <Link to={\`/a/\${slug}\`} className="block">
            <div className="text-base font-semibold leading-tight">
              {manifest?.project.title ?? "Admin"}
            </div>
            <div className="text-[11px] text-muted-foreground">Admin paneli</div>
          </Link>
        </div>
        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto">
          <NavLink
            to={\`/a/\${slug}\`}
            end
            className={({ isActive }) =>
              \`flex items-center gap-2 rounded-md px-3 py-2 text-sm \${
                isActive
                  ? "bg-accent font-medium text-accent-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              }\`
            }
          >
            Anasayfa
          </NavLink>
          <div className="px-3 pt-4 pb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Kaynaklar
          </div>
          {manifest?.resources
            .filter((r) => r.visible)
            .map((r) => (
              <NavLink
                key={r.id}
                to={\`/a/\${slug}/resources/\${r.tableName}\`}
                className={({ isActive }) =>
                  \`flex items-center gap-2 rounded-md px-3 py-2 text-sm \${
                    isActive
                      ? "bg-accent font-medium text-accent-foreground"
                      : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                  }\`
                }
              >
                {r.label}
              </NavLink>
            ))}
        </nav>
        <div className="mt-4 border-t pt-4 text-sm">
          <div className="truncate px-3 text-xs text-muted-foreground">{auth?.email ?? "—"}</div>
          <button
            type="button"
            onClick={onLogout}
            className="mt-2 px-3 text-xs text-muted-foreground hover:text-foreground"
          >
            Cikis yap
          </button>
        </div>
      </aside>
      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-6xl px-6 py-6">{children}</div>
      </main>
    </div>
  );
};
`;

const renderRequireAuth = (): string =>
  `import { Navigate, useParams } from "react-router-dom";
import type { ReactNode } from "react";
import { getAuthState } from "../lib/auth";

export const RequireAuth = ({ children }: { children: ReactNode }) => {
  const { slug = "" } = useParams<{ slug: string }>();
  const auth = getAuthState(slug);
  if (!auth) {
    return <Navigate to={\`/a/\${slug}/login\`} replace />;
  }
  return <>{children}</>;
};
`;

const renderMediaField = (): string =>
  `import { useEffect, useRef, useState, type DragEvent } from "react";

type MediaRef = { kind: "local"; fileId: string } | { kind: "url"; url: string };

const MEDIA_PREFIX = "media://";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IMAGE_EXT = /\\.(png|jpe?g|gif|webp|bmp|svg|avif|ico)(\\?.*)?$/i;

const parseMediaRef = (value: string): MediaRef | null => {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith(MEDIA_PREFIX)) {
    const fileId = trimmed.slice(MEDIA_PREFIX.length);
    return UUID_RE.test(fileId) ? { kind: "local", fileId } : null;
  }
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") return { kind: "url", url: trimmed };
    } catch {
      return null;
    }
  }
  return null;
};

type Props = {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  compact?: boolean;
  onUpload: (file: File) => Promise<{ url: string }>;
  onFetchBlob: (fileId: string) => Promise<Blob>;
};

export const MediaField = ({ value, onChange, disabled, compact, onUpload, onFetchBlob }: Props) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [urlDraft, setUrlDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const parsed = parseMediaRef(value);

  useEffect(() => {
    if (!blob) {
      setObjectUrl(null);
      return;
    }
    const next = URL.createObjectURL(blob);
    setObjectUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);

  useEffect(() => {
    let cancelled = false;
    setBlob(null);
    if (!parsed || parsed.kind !== "local") return;
    void onFetchBlob(parsed.fileId)
      .then((next) => { if (!cancelled) setBlob(next); })
      .catch(() => { if (!cancelled) setBlob(null); });
    return () => { cancelled = true; };
  }, [parsed?.kind, parsed && parsed.kind === "local" ? parsed.fileId : "", onFetchBlob]);

  const isImage =
    (parsed?.kind === "url" && IMAGE_EXT.test(parsed.url)) ||
    (blob !== null && blob.type.startsWith("image/"));
  const previewSrc = parsed?.kind === "url" ? parsed.url : objectUrl;
  const label = parsed?.kind === "url" ? parsed.url.replace(/^https?:\\/\\//, "").slice(0, 40) : parsed ? "Dosya" : "";

  const handleFile = async (file: File) => {
    setError(null);
    setBusy(true);
    try {
      const result = await onUpload(file);
      onChange(result.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Yukleme basarisiz.");
    } finally {
      setBusy(false);
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    if (disabled || busy) return;
    const file = e.dataTransfer.files[0];
    if (file) void handleFile(file);
  };

  if (compact) {
    if (!parsed) return <span className="text-slate-400">—</span>;
    if (isImage && previewSrc) {
      return <img src={previewSrc} alt="" className="h-8 w-8 rounded object-cover border border-slate-200" />;
    }
    return <span className="text-xs text-slate-500">{label || "Dosya"}</span>;
  }

  return (
    <div className="space-y-2">
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={onDrop}
        className={"flex items-center gap-3 rounded-md border border-dashed border-slate-300 bg-white px-3 py-2" + (disabled ? " opacity-60" : "")}
      >
        {isImage && previewSrc ? (
          <img src={previewSrc} alt="" className="h-12 w-12 rounded object-cover border border-slate-200" />
        ) : (
          <div className="flex h-12 w-12 items-center justify-center rounded border border-slate-200 bg-slate-50 text-xs text-slate-500">
            {parsed ? "dosya" : "+"}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm">{parsed ? label || "Dosya" : "Dosya secin veya surukleyin"}</p>
          <div className="mt-1 flex gap-2">
            <button type="button" disabled={disabled || busy} onClick={() => inputRef.current?.click()} className="text-xs font-medium text-slate-800 underline disabled:opacity-50">
              {busy ? "Yukleniyor..." : "Dosya sec"}
            </button>
            {parsed && (
              <button type="button" disabled={disabled || busy} onClick={() => onChange("")} className="text-xs text-slate-500 underline disabled:opacity-50">
                Temizle
              </button>
            )}
          </div>
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*,video/mp4,video/webm,application/pdf"
        className="hidden"
        disabled={disabled || busy}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void handleFile(file);
        }}
      />
      <input
        type="url"
        placeholder="veya URL yapistir"
        value={urlDraft}
        disabled={disabled || busy}
        onChange={(e) => setUrlDraft(e.target.value)}
        onBlur={() => { const next = urlDraft.trim(); if (next) onChange(next); }}
        className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
      />
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
};
`;

const renderRichTextEditor = (): string =>
  `import { useEffect, useRef } from "react";

type Props = {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  placeholder?: string;
};

const escapeHtml = (value: string): string =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const toEditorHtml = (value: string): string => {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/<[a-z][\\s\\S]*>/i.test(trimmed)) return value;
  return \`<p>\${escapeHtml(value).replace(/\\n/g, "<br>")}</p>\`;
};

const stripHtml = (value: string): string =>
  value.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\\s+/g, " ").trim();

const normalizeHtml = (html: string): string => (stripHtml(html) ? html : "");

export const RichTextEditor = ({ value, onChange, disabled, placeholder = "Metin yazin..." }: Props) => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const next = toEditorHtml(value);
    if (document.activeElement === el) return;
    if (el.innerHTML !== next) el.innerHTML = next;
  }, [value]);

  const apply = (command: string, arg?: string) => {
    if (disabled) return;
    ref.current?.focus();
    document.execCommand(command, false, arg);
    onChange(normalizeHtml(ref.current?.innerHTML ?? ""));
  };

  return (
    <div className={"overflow-hidden rounded-md border border-slate-300 bg-white" + (disabled ? " opacity-60" : "")}>
      <div className="flex flex-wrap gap-1 border-b border-slate-200 bg-slate-50 px-1 py-1">
        {[
          { cmd: "bold", label: "B" },
          { cmd: "italic", label: "I" },
          { cmd: "underline", label: "U" },
          { cmd: "insertUnorderedList", label: "•" },
          { cmd: "insertOrderedList", label: "1." },
        ].map((btn) => (
          <button
            key={btn.cmd}
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => apply(btn.cmd)}
            className="h-7 min-w-7 rounded px-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-50"
          >
            {btn.label}
          </button>
        ))}
        <button
          type="button"
          disabled={disabled}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => apply("formatBlock", "h2")}
          className="h-7 rounded px-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-50"
        >
          H
        </button>
        <button
          type="button"
          disabled={disabled}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            const url = window.prompt("Baglanti URL", "https://");
            if (url) apply("createLink", url);
          }}
          className="h-7 rounded px-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-50"
        >
          Link
        </button>
      </div>
      <div
        ref={ref}
        contentEditable={!disabled}
        suppressContentEditableWarning
        data-placeholder={placeholder}
        onInput={() => onChange(normalizeHtml(ref.current?.innerHTML ?? ""))}
        className="min-h-[160px] px-3 py-2 text-sm leading-relaxed outline-none empty:before:text-slate-400 empty:before:content-[attr(data-placeholder)]"
      />
    </div>
  );
};
`;

const renderFieldInput = (): string =>
  `import { useCallback } from "react";
import { useParams } from "react-router-dom";
import type { ResourceField } from "../lib/types";
import { fetchFileBlob, uploadFile } from "../lib/runtimeClient";
import { MediaField } from "./MediaField";
import { RichTextEditor } from "./RichTextEditor";

type Props = {
  field: ResourceField;
  value: unknown;
  onChange: (next: unknown) => void;
  options?: { value: string; label: string }[];
};

const baseClass =
  "w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/10";

export const FieldInput = ({ field, value, onChange, options }: Props) => {
  const { slug = "" } = useParams<{ slug: string }>();
  const onUpload = useCallback((file: File) => uploadFile(slug, file), [slug]);
  const onFetchBlob = useCallback((fileId: string) => fetchFileBlob(slug, fileId), [slug]);

  if (field.inputType === "media") {
    return (
      <MediaField
        value={value == null ? "" : String(value)}
        onChange={(next) => onChange(next || null)}
        disabled={field.readonly}
        onUpload={onUpload}
        onFetchBlob={onFetchBlob}
      />
    );
  }

  if (field.inputType === "textarea") {
    return (
      <RichTextEditor
        value={value == null ? "" : String(value)}
        onChange={(next) => onChange(next || null)}
        disabled={field.readonly}
      />
    );
  }

  if (field.readonly) {
    return (
      <input
        type="text"
        value={value == null ? "" : String(value)}
        readOnly
        className={\`\${baseClass} bg-slate-100 text-slate-500\`}
      />
    );
  }

  if (field.inputType === "boolean") {
    return (
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={Boolean(value)}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span>{field.label}</span>
      </label>
    );
  }

  if (field.inputType === "json") {
    return (
      <textarea
        value={
          value == null
            ? ""
            : typeof value === "string"
              ? value
              : JSON.stringify(value, null, 2)
        }
        onChange={(e) => onChange(e.target.value)}
        rows={6}
        className={\`\${baseClass} font-mono text-xs\`}
      />
    );
  }

  if (field.inputType === "number") {
    return (
      <input
        type="number"
        value={value == null || value === "" ? "" : Number(value as number)}
        onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
        className={baseClass}
      />
    );
  }

  if (field.inputType === "date" || field.inputType === "datetime") {
    return (
      <input
        type={field.inputType === "date" ? "date" : "datetime-local"}
        value={
          value == null
            ? ""
            : String(value).slice(0, field.inputType === "date" ? 10 : 16)
        }
        onChange={(e) => onChange(e.target.value || null)}
        className={baseClass}
      />
    );
  }

  if (field.inputType === "relation") {
    return (
      <select
        value={value == null ? "" : String(value)}
        onChange={(e) => onChange(e.target.value || null)}
        className={baseClass}
      >
        <option value="">— sec —</option>
        {(options ?? []).map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    );
  }

  if (field.inputType === "select" && field.optionsJson) {
    let parsed: { value: string; label?: string }[] = [];
    try {
      parsed = JSON.parse(field.optionsJson) as { value: string; label?: string }[];
    } catch {
      parsed = [];
    }
    return (
      <select
        value={value == null ? "" : String(value)}
        onChange={(e) => onChange(e.target.value || null)}
        className={baseClass}
      >
        <option value="">— sec —</option>
        {parsed.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label ?? opt.value}
          </option>
        ))}
      </select>
    );
  }

  return (
    <input
      type={
        field.inputType === "password"
          ? "password"
          : field.inputType === "email"
            ? "email"
            : field.inputType === "url"
              ? "url"
              : "text"
      }
      value={value == null ? "" : String(value)}
      onChange={(e) => onChange(e.target.value)}
      className={baseClass}
    />
  );
};
`;

const renderLoginPage = (): string =>
  `import { useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { fetchManifest } from "../lib/studioClient";
import { login } from "../lib/runtimeClient";
import { setAuthState } from "../lib/auth";

export const LoginPage = () => {
  const { slug = "" } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: manifest } = useQuery({
    queryKey: ["manifest", slug],
    queryFn: () => fetchManifest(slug),
    enabled: Boolean(slug),
  });

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!slug) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await login(slug, email, password);
      setAuthState(slug, { token: res.accessToken, email: res.user.email });
      navigate(\`/a/\${slug}\`, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Giris yapilamadi.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 px-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-sm bg-white border border-slate-200 rounded-lg shadow-sm p-6 space-y-4"
      >
        <div className="space-y-1 text-center">
          <h1 className="text-xl font-semibold">
            {manifest?.project.title ?? "Admin"}
          </h1>
          <p className="text-sm text-slate-500">Hesabinizla giris yapin.</p>
        </div>
        {error && (
          <div className="text-sm rounded-md bg-red-50 border border-red-200 text-red-700 px-3 py-2">
            {error}
          </div>
        )}
        <div className="space-y-1">
          <label className="text-xs font-medium uppercase text-slate-500">E-posta</label>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium uppercase text-slate-500">Sifre</label>
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-md bg-slate-900 text-white text-sm font-medium px-3 py-2 disabled:opacity-50 hover:bg-slate-800"
        >
          {submitting ? "Giris yapiliyor…" : "Giris yap"}
        </button>
      </form>
    </div>
  );
};
`;

const renderDashboardPage = (): string =>
  `import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { fetchManifest } from "../lib/studioClient";
import { Shell } from "../components/Shell";
import { RequireAuth } from "../components/RequireAuth";

const Inner = () => {
  const { slug = "" } = useParams<{ slug: string }>();
  const { data: manifest, isLoading, error } = useQuery({
    queryKey: ["manifest", slug],
    queryFn: () => fetchManifest(slug),
    enabled: Boolean(slug),
  });

  if (isLoading) return <div className="text-sm text-slate-500">Yukleniyor…</div>;
  if (error)
    return (
      <div className="text-sm rounded-md bg-red-50 border border-red-200 text-red-700 px-3 py-2">
        {error instanceof Error ? error.message : String(error)}
      </div>
    );
  if (!manifest) return null;
  const visible = manifest.resources.filter((r) => r.visible);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold">{manifest.project.title}</h1>
        {manifest.project.description && (
          <p className="text-sm text-slate-600">{manifest.project.description}</p>
        )}
      </header>
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {visible.map((r) => (
          <Link
            key={r.id}
            to={\`/a/\${slug}/resources/\${r.tableName}\`}
            className="block rounded-lg border border-slate-200 bg-white p-4 hover:shadow-sm"
          >
            <div className="text-sm font-medium text-slate-700">{r.label}</div>
            <div className="text-xs text-slate-500">
              {r.columns.length} kolon
            </div>
          </Link>
        ))}
        {visible.length === 0 && (
          <div className="text-sm text-slate-500">Henuz gorunur kaynak yok.</div>
        )}
      </section>
    </div>
  );
};

export const DashboardPage = () => (
  <RequireAuth>
    <Shell>
      <Inner />
    </Shell>
  </RequireAuth>
);
`;

const renderResourceListPage = (): string =>
  `import { Link, useParams } from "react-router-dom";
import { useCallback, useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { fetchManifest } from "../lib/studioClient";
import { deleteRow, fetchFileBlob, listRows } from "../lib/runtimeClient";
import { buildResourceFields } from "../lib/mappers";
import { Shell } from "../components/Shell";
import { RequireAuth } from "../components/RequireAuth";
import { MediaField } from "../components/MediaField";

const PAGE_SIZE = 20;

const Inner = () => {
  const { slug = "", tableName = "" } = useParams<{ slug: string; tableName: string }>();
  const qc = useQueryClient();
  const [offset, setOffset] = useState(0);

  const manifestQ = useQuery({
    queryKey: ["manifest", slug],
    queryFn: () => fetchManifest(slug),
    enabled: Boolean(slug),
  });

  const rowsQ = useQuery({
    queryKey: ["rows", slug, tableName, offset],
    queryFn: () => listRows(slug, tableName, { limit: PAGE_SIZE, offset }),
    enabled: Boolean(slug && tableName),
  });

  const del = useMutation({
    mutationFn: (rowId: string) => deleteRow(slug, tableName, rowId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["rows", slug, tableName] });
    },
  });

  const resource = manifestQ.data?.resources.find((r) => r.tableName === tableName);
  const fields = useMemo(
    () =>
      resource ? buildResourceFields(resource, manifestQ.data?.relations ?? []) : [],
    [resource, manifestQ.data?.relations],
  );
  const listFields = fields.filter((f) => f.visibleInList);
  const onFetchBlob = useCallback((fileId: string) => fetchFileBlob(slug, fileId), [slug]);
  const noopUpload = useCallback(async () => ({ url: "" }), []);

  if (manifestQ.isLoading || rowsQ.isLoading)
    return <div className="text-sm text-slate-500">Yukleniyor…</div>;
  if (manifestQ.error)
    return (
      <div className="text-sm text-red-700">
        {manifestQ.error instanceof Error ? manifestQ.error.message : "Hata."}
      </div>
    );
  if (!resource) return <div className="text-sm text-slate-600">Kaynak bulunamadi.</div>;

  const total = rowsQ.data?.meta?.total ?? 0;
  const items = rowsQ.data?.data ?? [];

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{resource.label}</h1>
          <p className="text-xs text-slate-500">{total} kayit</p>
        </div>
        <Link
          to={\`/a/\${slug}/resources/\${tableName}/new\`}
          className="inline-flex items-center rounded-md bg-slate-900 text-white text-sm px-3 py-1.5 hover:bg-slate-800"
        >
          + Yeni
        </Link>
      </header>

      {rowsQ.error && (
        <div className="text-sm rounded-md bg-red-50 border border-red-200 text-red-700 px-3 py-2">
          {rowsQ.error instanceof Error ? rowsQ.error.message : "Hata."}
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              {listFields.map((f) => (
                <th key={f.columnId} className="px-3 py-2 text-left text-xs font-semibold uppercase">
                  {f.label}
                </th>
              ))}
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {items.map((row) => {
              const r = row as Record<string, unknown>;
              const rowId = String(r.id ?? "");
              return (
                <tr key={rowId} className="hover:bg-slate-50">
                  {listFields.map((f) => (
                    <td key={f.columnId} className="px-3 py-2">
                      {f.inputType === "media" ? (
                        <MediaField
                          compact
                          value={r[f.columnName] == null ? "" : String(r[f.columnName])}
                          onChange={() => undefined}
                          disabled
                          onUpload={noopUpload}
                          onFetchBlob={onFetchBlob}
                        />
                      ) : (
                        <span className="block max-w-[260px] truncate">{format(r[f.columnName])}</span>
                      )}
                    </td>
                  ))}
                  <td className="px-3 py-2 text-right whitespace-nowrap space-x-2">
                    <Link
                      to={\`/a/\${slug}/resources/\${tableName}/\${rowId}\`}
                      className="text-xs text-slate-700 hover:underline"
                    >
                      Duzenle
                    </Link>
                    <button
                      type="button"
                      disabled={del.isPending}
                      onClick={() => {
                        if (confirm("Bu kaydi silmek istediginize emin misiniz?")) del.mutate(rowId);
                      }}
                      className="text-xs text-red-600 hover:underline disabled:opacity-50"
                    >
                      Sil
                    </button>
                  </td>
                </tr>
              );
            })}
            {items.length === 0 && (
              <tr>
                <td colSpan={listFields.length + 1} className="px-3 py-6 text-center text-slate-500 text-sm">
                  Henuz kayit yok.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-sm">
        <button
          type="button"
          disabled={offset === 0}
          onClick={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
          className="rounded-md border border-slate-300 px-3 py-1.5 disabled:opacity-50"
        >
          Onceki
        </button>
        <span className="text-slate-500 text-xs">
          {offset + 1}–{Math.min(offset + items.length, total)} / {total}
        </span>
        <button
          type="button"
          disabled={offset + PAGE_SIZE >= total}
          onClick={() => setOffset((o) => o + PAGE_SIZE)}
          className="rounded-md border border-slate-300 px-3 py-1.5 disabled:opacity-50"
        >
          Sonraki
        </button>
      </div>
    </div>
  );
};

const format = (value: unknown): string => {
  if (value == null) return "—";
  if (typeof value === "boolean") return value ? "evet" : "hayir";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

export const ResourceListPage = () => (
  <RequireAuth>
    <Shell>
      <Inner />
    </Shell>
  </RequireAuth>
);
`;

const renderResourceCreatePage = (): string =>
  `import { useMemo, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueries } from "@tanstack/react-query";
import { fetchManifest } from "../lib/studioClient";
import { createRow, listRows } from "../lib/runtimeClient";
import { buildResourceFields } from "../lib/mappers";
import { Shell } from "../components/Shell";
import { RequireAuth } from "../components/RequireAuth";
import { FieldInput } from "../components/FieldInput";

const Inner = () => {
  const { slug = "", tableName = "" } = useParams<{ slug: string; tableName: string }>();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, unknown>>({});

  const manifestQ = useQuery({
    queryKey: ["manifest", slug],
    queryFn: () => fetchManifest(slug),
    enabled: Boolean(slug),
  });

  const resource = manifestQ.data?.resources.find((r) => r.tableName === tableName);
  const fields = useMemo(
    () =>
      resource ? buildResourceFields(resource, manifestQ.data?.relations ?? []) : [],
    [resource, manifestQ.data?.relations],
  );
  const formFields = fields.filter((f) => {
    if (!f.visibleInForm || f.autoFilledOnCreate || f.isPrimary) return false;
    const name = f.columnName;
    if (name === "id" || name === "created_at" || name === "updated_at" || name === "createdAt" || name === "updatedAt") {
      return false;
    }
    return true;
  });

  const relationOpts = useQueries({
    queries: formFields
      .filter((f) => f.inputType === "relation" && f.relation)
      .map((f) => {
        const target = manifestQ.data?.resources.find((r) => r.tableId === f.relation!.toTableId);
        const t = target?.tableName ?? "";
        return {
          queryKey: ["relation-options", slug, t],
          enabled: Boolean(slug && t),
          queryFn: () => listRows(slug, t, { limit: 200 }),
        };
      }),
  });

  const optionsByColumn = useMemo(() => {
    const map = new Map<string, { value: string; label: string }[]>();
    let idx = 0;
    for (const f of formFields) {
      if (f.inputType !== "relation" || !f.relation) continue;
      const q = relationOpts[idx];
      idx += 1;
      if (!q?.data) continue;
      const target = manifestQ.data?.resources.find((r) => r.tableId === f.relation!.toTableId);
      const tCol = target?.columns.find((c) => c.id === f.relation!.toColumnId);
      const lblCol = target?.columns.find(
        (c) => !c.isPrimary && (c.type === "string" || c.name === "name" || c.name === "title"),
      );
      const rows = ((q.data.data ?? []) as Record<string, unknown>[]);
      map.set(
        f.columnId,
        rows.map((it) => ({
          value: String(it[tCol?.name ?? "id"] ?? ""),
          label: String(it[lblCol?.name ?? tCol?.name ?? "id"] ?? ""),
        })),
      );
    }
    return map;
  }, [formFields, relationOpts, manifestQ.data]);

  if (!resource) return <div className="text-sm text-slate-600">Kaynak bulunamadi.</div>;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const data: Record<string, unknown> = {};
      for (const f of formFields) {
        const v = values[f.columnName];
        if (v === undefined) continue;
        data[f.columnName] = v;
      }
      await createRow(slug, tableName, data);
      navigate(\`/a/\${slug}/resources/\${tableName}\`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kaydedilemedi.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="space-y-4 max-w-2xl">
      <header>
        <h1 className="text-2xl font-semibold">Yeni {resource.label}</h1>
      </header>
      {error && (
        <div className="text-sm rounded-md bg-red-50 border border-red-200 text-red-700 px-3 py-2">
          {error}
        </div>
      )}
      {formFields.map((f) => (
        <div key={f.columnId} className="space-y-1">
          <label className="text-xs font-medium uppercase text-slate-500">
            {f.label}
            {f.required && <span className="text-red-600 ml-1">*</span>}
          </label>
          <FieldInput
            field={f}
            value={values[f.columnName]}
            onChange={(v) => setValues((prev) => ({ ...prev, [f.columnName]: v }))}
            options={optionsByColumn.get(f.columnId)}
          />
          {f.helpText && <p className="text-xs text-slate-500">{f.helpText}</p>}
        </div>
      ))}
      <div className="flex gap-3 pt-2">
        <button
          type="submit"
          disabled={submitting}
          className="rounded-md bg-slate-900 text-white text-sm px-3 py-1.5 hover:bg-slate-800 disabled:opacity-50"
        >
          {submitting ? "Kaydediliyor…" : "Kaydet"}
        </button>
        <button
          type="button"
          onClick={() => navigate(\`/a/\${slug}/resources/\${tableName}\`)}
          className="rounded-md border border-slate-300 text-sm px-3 py-1.5 hover:bg-slate-50"
        >
          Vazgec
        </button>
      </div>
    </form>
  );
};

export const ResourceCreatePage = () => (
  <RequireAuth>
    <Shell>
      <Inner />
    </Shell>
  </RequireAuth>
);
`;

const renderResourceEditPage = (): string =>
  `import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueries } from "@tanstack/react-query";
import { fetchManifest } from "../lib/studioClient";
import { getRow, listRows, updateRow } from "../lib/runtimeClient";
import { buildResourceFields } from "../lib/mappers";
import { Shell } from "../components/Shell";
import { RequireAuth } from "../components/RequireAuth";
import { FieldInput } from "../components/FieldInput";

const Inner = () => {
  const { slug = "", tableName = "", rowId = "" } = useParams<{
    slug: string;
    tableName: string;
    rowId: string;
  }>();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, unknown>>({});

  const manifestQ = useQuery({
    queryKey: ["manifest", slug],
    queryFn: () => fetchManifest(slug),
    enabled: Boolean(slug),
  });

  const rowQ = useQuery({
    queryKey: ["row", slug, tableName, rowId],
    queryFn: () => getRow(slug, tableName, rowId),
    enabled: Boolean(slug && tableName && rowId),
  });

  useEffect(() => {
    if (rowQ.data) setValues(rowQ.data as Record<string, unknown>);
  }, [rowQ.data]);

  const resource = manifestQ.data?.resources.find((r) => r.tableName === tableName);
  const fields = useMemo(
    () =>
      resource ? buildResourceFields(resource, manifestQ.data?.relations ?? []) : [],
    [resource, manifestQ.data?.relations],
  );
  const formFields = fields.filter((f) => (f.visibleInForm || f.isPrimary) && f.columnName !== "updated_at" && f.columnName !== "updatedAt");

  const relationOpts = useQueries({
    queries: formFields
      .filter((f) => f.inputType === "relation" && f.relation)
      .map((f) => {
        const target = manifestQ.data?.resources.find((r) => r.tableId === f.relation!.toTableId);
        const t = target?.tableName ?? "";
        return {
          queryKey: ["relation-options", slug, t],
          enabled: Boolean(slug && t),
          queryFn: () => listRows(slug, t, { limit: 200 }),
        };
      }),
  });

  const optionsByColumn = useMemo(() => {
    const map = new Map<string, { value: string; label: string }[]>();
    let idx = 0;
    for (const f of formFields) {
      if (f.inputType !== "relation" || !f.relation) continue;
      const q = relationOpts[idx];
      idx += 1;
      if (!q?.data) continue;
      const target = manifestQ.data?.resources.find((r) => r.tableId === f.relation!.toTableId);
      const tCol = target?.columns.find((c) => c.id === f.relation!.toColumnId);
      const lblCol = target?.columns.find(
        (c) => !c.isPrimary && (c.type === "string" || c.name === "name" || c.name === "title"),
      );
      const rows = ((q.data.data ?? []) as Record<string, unknown>[]);
      map.set(
        f.columnId,
        rows.map((it) => ({
          value: String(it[tCol?.name ?? "id"] ?? ""),
          label: String(it[lblCol?.name ?? tCol?.name ?? "id"] ?? ""),
        })),
      );
    }
    return map;
  }, [formFields, relationOpts, manifestQ.data]);

  if (manifestQ.isLoading || rowQ.isLoading)
    return <div className="text-sm text-slate-500">Yukleniyor…</div>;
  if (rowQ.error)
    return (
      <div className="text-sm text-red-700">
        {rowQ.error instanceof Error ? rowQ.error.message : "Hata."}
      </div>
    );
  if (!resource) return <div className="text-sm text-slate-600">Kaynak bulunamadi.</div>;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const data: Record<string, unknown> = {};
      for (const f of formFields) {
        if (f.isPrimary || f.readonly) continue;
        const v = values[f.columnName];
        if (v === undefined) continue;
        data[f.columnName] = v;
      }
      await updateRow(slug, tableName, rowId, data);
      navigate(\`/a/\${slug}/resources/\${tableName}\`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kaydedilemedi.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="space-y-4 max-w-2xl">
      <header>
        <h1 className="text-2xl font-semibold">{resource.label} duzenle</h1>
        <p className="text-xs text-slate-500">id: {rowId}</p>
      </header>
      {error && (
        <div className="text-sm rounded-md bg-red-50 border border-red-200 text-red-700 px-3 py-2">
          {error}
        </div>
      )}
      {formFields.map((f) => (
        <div key={f.columnId} className="space-y-1">
          <label className="text-xs font-medium uppercase text-slate-500">
            {f.label}
            {f.required && <span className="text-red-600 ml-1">*</span>}
          </label>
          <FieldInput
            field={f}
            value={values[f.columnName]}
            onChange={(v) => setValues((prev) => ({ ...prev, [f.columnName]: v }))}
            options={optionsByColumn.get(f.columnId)}
          />
          {f.helpText && <p className="text-xs text-slate-500">{f.helpText}</p>}
        </div>
      ))}
      <div className="flex gap-3 pt-2">
        <button
          type="submit"
          disabled={submitting}
          className="rounded-md bg-slate-900 text-white text-sm px-3 py-1.5 hover:bg-slate-800 disabled:opacity-50"
        >
          {submitting ? "Kaydediliyor…" : "Kaydet"}
        </button>
        <button
          type="button"
          onClick={() => navigate(\`/a/\${slug}/resources/\${tableName}\`)}
          className="rounded-md border border-slate-300 text-sm px-3 py-1.5 hover:bg-slate-50"
        >
          Vazgec
        </button>
      </div>
    </form>
  );
};

export const ResourceEditPage = () => (
  <RequireAuth>
    <Shell>
      <Inner />
    </Shell>
  </RequireAuth>
);
`;

// =========================================================================
// Helpers
// =========================================================================

const escapeHtml = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// ZIP builder (uses JSZip from the codegen module).
export const buildAdminCodegenZip = async (
  result: AdminCodegenResult,
): Promise<Buffer> => {
  const JSZip = (await import("jszip")).default;
  const zip = new JSZip();
  const root = `${result.slug}-admin-${result.stack}`;
  const folder = zip.folder(root) ?? zip;
  for (const file of result.files) {
    folder.file(file.path, file.content);
  }
  return zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
};
