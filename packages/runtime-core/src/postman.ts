type OpenApiDoc = {
  info?: { title?: string; description?: string; version?: string };
  servers?: Array<{ url?: string }>;
  paths?: Record<string, Record<string, OpenApiOperation>>;
};

type OpenApiOperation = {
  tags?: string[];
  summary?: string;
  description?: string;
  parameters?: Array<{
    name: string;
    in: "path" | "query" | "header" | "cookie";
    required?: boolean;
    description?: string;
    schema?: { type?: string };
  }>;
  requestBody?: {
    content?: Record<string, { schema?: unknown }>;
  };
};

type PostmanItem = {
  name: string;
  request: {
    method: string;
    header: Array<{ key: string; value: string; type?: string }>;
    url: {
      raw: string;
      host: string[];
      path: string[];
      query?: Array<{ key: string; value: string; description?: string; disabled?: boolean }>;
      variable?: Array<{ key: string; value: string; description?: string }>;
    };
    description?: string;
    body?: {
      mode: "raw" | "formdata";
      raw?: string;
      formdata?: Array<{ key: string; type: "file" | "text"; src?: string; value?: string }>;
      options?: { raw: { language: "json" } };
    };
  };
  response: unknown[];
};

export type PostmanAuthMode = "studio" | "runtime";

export type PostmanBuildOptions = {
  auth?: PostmanAuthMode;
  collectionId?: string;
  groupByTag?: boolean;
};

const authHeaders = (
  mode: PostmanAuthMode,
): Array<{ key: string; value: string; type?: string }> => {
  if (mode === "runtime") {
    return [
      { key: "Authorization", value: "Bearer {{token}}", type: "text" },
      { key: "x-api-token", value: "{{apiToken}}", type: "text" },
    ];
  }
  return [
    { key: "x-api-key", value: "{{apiKey}}", type: "text" },
    { key: "Authorization", value: "Bearer {{token}}", type: "text" },
  ];
};

const authVariables = (
  mode: PostmanAuthMode,
  baseUrl: string,
): Array<{ key: string; value: string; type: string }> => {
  if (mode === "runtime") {
    return [
      { key: "baseUrl", value: baseUrl, type: "string" },
      { key: "token", value: "", type: "string" },
      { key: "apiToken", value: "", type: "string" },
    ];
  }
  return [
    { key: "baseUrl", value: baseUrl, type: "string" },
    { key: "apiKey", value: "{{apiKey}}", type: "string" },
    { key: "token", value: "{{token}}", type: "string" },
  ];
};

export const buildPostmanCollection = (
  doc: OpenApiDoc,
  options: PostmanBuildOptions = {},
): unknown => {
  const auth = options.auth ?? "studio";
  const groupByTag = options.groupByTag ?? auth === "runtime";
  const baseUrl = doc.servers?.[0]?.url ?? "http://127.0.0.1:3000";
  const items: Array<PostmanItem | { name: string; item: PostmanItem[] }> = [];
  const folders = new Map<string, PostmanItem[]>();

  for (const [path, methods] of Object.entries(doc.paths ?? {})) {
    for (const [method, op] of Object.entries(methods)) {
      const verb = method.toUpperCase();
      if (!["GET", "POST", "PUT", "PATCH", "DELETE"].includes(verb)) continue;
      const item = buildItem(path, verb, op, auth);
      if (!groupByTag) {
        items.push(item);
        continue;
      }
      const tag = op.tags?.[0] ?? "Other";
      const folder = folders.get(tag) ?? [];
      folder.push(item);
      folders.set(tag, folder);
    }
  }

  if (groupByTag) {
    for (const [name, folderItems] of folders) {
      items.push({ name, item: folderItems });
    }
  }

  return {
    info: {
      name: doc.info?.title ?? "DBCreate API",
      _postman_id: options.collectionId ?? "dbcreate-collection",
      description: doc.info?.description ?? "",
      schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    },
    variable: authVariables(auth, baseUrl),
    item: items,
  };
};

const buildItem = (
  path: string,
  method: string,
  op: OpenApiOperation,
  auth: PostmanAuthMode,
): PostmanItem => {
  const pmPath = path
    .replace(/^\//, "")
    .split("/")
    .filter(Boolean)
    .map((seg) =>
      seg.startsWith("{") && seg.endsWith("}") ? `:${seg.slice(1, -1)}` : seg,
    );

  const queryParams = (op.parameters ?? [])
    .filter((p) => p.in === "query")
    .map((p) => ({
      key: p.name,
      value: "",
      description: p.description ?? "",
      disabled: !p.required,
    }));

  const pathVars = (op.parameters ?? [])
    .filter((p) => p.in === "path")
    .map((p) => ({
      key: p.name,
      value: "",
      description: p.description ?? "",
    }));

  const headers = [...authHeaders(auth)];
  const jsonSchema = op.requestBody?.content?.["application/json"]?.schema;
  const multipart = op.requestBody?.content?.["multipart/form-data"]?.schema;

  let body: PostmanItem["request"]["body"];
  if (multipart) {
    body = {
      mode: "formdata",
      formdata: [{ key: "file", type: "file", src: "" }],
    };
  } else if (jsonSchema) {
    body = {
      mode: "raw",
      raw: "{}",
      options: { raw: { language: "json" } },
    };
    headers.push({ key: "Content-Type", value: "application/json", type: "text" });
  }

  return {
    name: op.summary ?? `${method} ${path}`,
    request: {
      method,
      header: headers,
      url: {
        raw: `{{baseUrl}}/${pmPath.join("/")}`,
        host: ["{{baseUrl}}"],
        path: pmPath,
        ...(queryParams.length > 0 ? { query: queryParams } : {}),
        ...(pathVars.length > 0 ? { variable: pathVars } : {}),
      },
      ...(op.description ? { description: op.description } : {}),
      ...(body ? { body } : {}),
    },
    response: [],
  };
};
