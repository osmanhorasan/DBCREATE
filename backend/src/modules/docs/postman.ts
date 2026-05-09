type OpenApiDoc = {
  info?: { title?: string; description?: string; version?: string };
  servers?: Array<{ url?: string }>;
  paths?: Record<string, Record<string, OpenApiOperation>>;
};

type OpenApiOperation = {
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
      mode: "raw";
      raw: string;
      options: { raw: { language: "json" } };
    };
  };
  response: unknown[];
};

export const buildPostmanCollection = (doc: OpenApiDoc): unknown => {
  const baseUrl = doc.servers?.[0]?.url ?? "http://127.0.0.1:3000";
  const items: PostmanItem[] = [];

  for (const [path, methods] of Object.entries(doc.paths ?? {})) {
    for (const [method, op] of Object.entries(methods)) {
      const verb = method.toUpperCase();
      if (!["GET", "POST", "PUT", "PATCH", "DELETE"].includes(verb)) continue;
      items.push(buildItem(baseUrl, path, verb, op));
    }
  }

  return {
    info: {
      name: doc.info?.title ?? "DBCreate API",
      _postman_id: "dbcreate-collection",
      description: doc.info?.description ?? "",
      schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    },
    variable: [
      { key: "baseUrl", value: baseUrl, type: "string" },
      { key: "apiKey", value: "{{apiKey}}", type: "string" },
      { key: "token", value: "{{token}}", type: "string" },
    ],
    item: items,
  };
};

const buildItem = (
  baseUrl: string,
  path: string,
  method: string,
  op: OpenApiOperation,
): PostmanItem => {
  const pmPath = path.replace(/^\//, "").split("/").map((seg) =>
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

  const headers = [
    { key: "x-api-key", value: "{{apiKey}}", type: "text" },
    { key: "Authorization", value: "Bearer {{token}}", type: "text" },
  ];

  const requestBodySchema = op.requestBody?.content?.["application/json"]?.schema;
  const body = requestBodySchema
    ? {
        mode: "raw" as const,
        raw: "{}",
        options: { raw: { language: "json" as const } },
      }
    : undefined;

  if (body) {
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
