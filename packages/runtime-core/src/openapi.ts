import type { ColumnSchema, ProjectRuntimeSchema, TableSchema } from "./types";

type Schema = Record<string, unknown>;

const columnToSchema = (column: ColumnSchema): Schema => {
  const base: Schema = (() => {
    switch (column.type) {
      case "int":
      case "bigint":
        return { type: "integer" };
      case "decimal":
        return { type: "number" };
      case "bool":
        return { type: "boolean" };
      case "json":
        return { type: "object", additionalProperties: true };
      case "date":
        return { type: "string", format: "date" };
      case "datetime":
        return { type: "string", format: "date-time" };
      case "uuid":
        return { type: "string", format: "uuid" };
      case "media":
        return {
          type: "string",
          description: "media://{fileId} or http(s) URL",
        };
      default:
        return { type: "string" };
    }
  })();
  if (column.nullable) {
    return { ...base, nullable: true };
  }
  return base;
};

const recordSchemaFor = (table: TableSchema): Schema => {
  const properties: Record<string, Schema> = {
    id: { type: "string", format: "uuid" },
    createdAt: { type: "string", format: "date-time" },
    updatedAt: { type: "string", format: "date-time" },
  };
  for (const column of table.columns) {
    properties[column.name] = columnToSchema(column);
  }
  return { type: "object", properties, additionalProperties: false };
};

const createSchemaFor = (table: TableSchema): Schema => {
  const properties: Record<string, Schema> = {};
  const required: string[] = [];
  for (const column of table.columns) {
    properties[column.name] = columnToSchema(column);
    if (!column.nullable && column.defaultValue === null) {
      required.push(column.name);
    }
  }
  const out: Schema = { type: "object", properties, additionalProperties: false };
  if (required.length > 0) out.required = required;
  return out;
};

const updateSchemaFor = (table: TableSchema): Schema => {
  const properties: Record<string, Schema> = {};
  for (const column of table.columns) {
    properties[column.name] = columnToSchema(column);
  }
  return { type: "object", properties, additionalProperties: false };
};

const okResponse = (schemaRef: string): Schema => ({
  description: "Basarili",
  content: {
    "application/json": {
      schema: {
        type: "object",
        properties: {
          ok: { type: "boolean", const: true },
          data: { $ref: schemaRef },
        },
      },
    },
  },
});

const errorResponse = (description: string): Schema => ({
  description,
  content: {
    "application/json": {
      schema: {
        type: "object",
        properties: {
          ok: { type: "boolean", const: false },
          error: { type: "string" },
        },
      },
    },
  },
});

const pascal = (name: string): string =>
  name
    .replace(/[^a-zA-Z0-9]+(.)/g, (_, ch: string) => ch.toUpperCase())
    .replace(/^[a-z]/, (ch) => ch.toUpperCase());

export const buildRuntimeOpenApi = (
  project: ProjectRuntimeSchema,
  options: { serverUrl?: string } = {},
): Schema => {
  const schemas: Record<string, Schema> = {
    LoginRequest: {
      type: "object",
      required: ["email", "password"],
      properties: {
        email: { type: "string", format: "email" },
        password: { type: "string" },
      },
    },
    LoginResponse: {
      type: "object",
      properties: {
        accessToken: { type: "string" },
        refreshToken: { type: "string" },
        tokenType: { type: "string", const: "Bearer" },
        expiresIn: { type: "integer" },
        user: {
          type: "object",
          properties: {
            id: { type: "string", format: "uuid" },
            email: { type: "string", format: "email" },
          },
        },
      },
    },
    RefreshRequest: {
      type: "object",
      required: ["refreshToken"],
      properties: { refreshToken: { type: "string" } },
    },
    RefreshResponse: {
      type: "object",
      properties: {
        accessToken: { type: "string" },
        tokenType: { type: "string", const: "Bearer" },
        expiresIn: { type: "integer" },
      },
    },
    MeResponse: {
      oneOf: [
        {
          type: "object",
          properties: {
            kind: { type: "string", const: "user" },
            id: { type: "string", format: "uuid" },
            email: { type: "string", format: "email" },
            roles: { type: "array", items: { type: "string" } },
          },
        },
        {
          type: "object",
          properties: {
            kind: { type: "string", const: "client" },
            id: { type: "string", format: "uuid" },
            name: { type: "string" },
            roles: { type: "array", items: { type: "string" } },
          },
        },
      ],
    },
  };

  const paths: Record<string, Schema> = {
    "/auth/login": {
      post: {
        tags: ["Auth"],
        summary: "Login with email/password",
        requestBody: {
          required: true,
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/LoginRequest" } },
          },
        },
        responses: {
          "200": okResponse("#/components/schemas/LoginResponse"),
          "401": errorResponse("Gecersiz kimlik bilgileri"),
        },
      },
    },
    "/auth/refresh": {
      post: {
        tags: ["Auth"],
        summary: "Refresh access token",
        requestBody: {
          required: true,
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/RefreshRequest" } },
          },
        },
        responses: {
          "200": okResponse("#/components/schemas/RefreshResponse"),
          "401": errorResponse("Token gecersiz"),
        },
      },
    },
    "/me": {
      get: {
        tags: ["Auth"],
        summary: "Mevcut kullanici/client bilgisi",
        security: [{ bearerAuth: [] }, { apiToken: [] }],
        responses: {
          "200": okResponse("#/components/schemas/MeResponse"),
          "401": errorResponse("Yetkisiz"),
        },
      },
    },
  };

  for (const table of project.tables) {
    const recordName = `${pascal(table.name)}Record`;
    const createName = `${pascal(table.name)}Create`;
    const updateName = `${pascal(table.name)}Update`;
    schemas[recordName] = recordSchemaFor(table);
    schemas[createName] = createSchemaFor(table);
    schemas[updateName] = updateSchemaFor(table);

    const basePath = `/${encodeURIComponent(table.name)}`;
    const detailPath = `${basePath}/{rowId}`;
    paths[basePath] = {
      get: {
        tags: [table.name],
        summary: `${table.name} listesi`,
        security: [{ bearerAuth: [] }, { apiToken: [] }],
        parameters: [
          { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 200 } },
          { name: "offset", in: "query", schema: { type: "integer", minimum: 0 } },
          { name: "sort", in: "query", schema: { type: "string" } },
          { name: "fields", in: "query", schema: { type: "string" } },
        ],
        responses: {
          "200": {
            description: "Liste",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    ok: { type: "boolean", const: true },
                    data: {
                      type: "object",
                      properties: {
                        data: {
                          type: "array",
                          items: { $ref: `#/components/schemas/${recordName}` },
                        },
                        meta: { type: "object" },
                      },
                    },
                  },
                },
              },
            },
          },
          "401": errorResponse("Yetkisiz"),
          "403": errorResponse("Yetkisiz"),
        },
      },
      post: {
        tags: [table.name],
        summary: `${table.name} olustur`,
        security: [{ bearerAuth: [] }, { apiToken: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": { schema: { $ref: `#/components/schemas/${createName}` } },
          },
        },
        responses: {
          "201": okResponse(`#/components/schemas/${recordName}`),
          "400": errorResponse("Validation hatasi"),
          "401": errorResponse("Yetkisiz"),
          "403": errorResponse("Yetkisiz"),
        },
      },
    };
    paths[detailPath] = {
      get: {
        tags: [table.name],
        summary: `${table.name} detay`,
        security: [{ bearerAuth: [] }, { apiToken: [] }],
        parameters: [
          { name: "rowId", in: "path", required: true, schema: { type: "string" } },
        ],
        responses: {
          "200": okResponse(`#/components/schemas/${recordName}`),
          "404": errorResponse("Kayit bulunamadi"),
        },
      },
      patch: {
        tags: [table.name],
        summary: `${table.name} guncelle`,
        security: [{ bearerAuth: [] }, { apiToken: [] }],
        parameters: [
          { name: "rowId", in: "path", required: true, schema: { type: "string" } },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": { schema: { $ref: `#/components/schemas/${updateName}` } },
          },
        },
        responses: {
          "200": okResponse(`#/components/schemas/${recordName}`),
          "400": errorResponse("Validation hatasi"),
          "404": errorResponse("Kayit bulunamadi"),
        },
      },
      delete: {
        tags: [table.name],
        summary: `${table.name} sil`,
        security: [{ bearerAuth: [] }, { apiToken: [] }],
        parameters: [
          { name: "rowId", in: "path", required: true, schema: { type: "string" } },
        ],
        responses: {
          "200": { description: "Silindi" },
          "404": errorResponse("Kayit bulunamadi"),
        },
      },
    };
  }

  paths["/files"] = {
    post: {
      tags: ["Files"],
      summary: "Dosya yukle",
      security: [{ bearerAuth: [] }, { apiToken: [] }],
      requestBody: {
        required: true,
        content: {
          "multipart/form-data": {
            schema: {
              type: "object",
              required: ["file"],
              properties: {
                file: { type: "string", format: "binary" },
              },
            },
          },
        },
      },
      responses: {
        "201": {
          description: "Yuklendi",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  ok: { type: "boolean", const: true },
                  data: {
                    type: "object",
                    properties: {
                      id: { type: "string", format: "uuid" },
                      originalName: { type: "string" },
                      mime: { type: "string" },
                      size: { type: "integer" },
                      url: { type: "string" },
                    },
                  },
                },
              },
            },
          },
        },
        "400": errorResponse("Validation hatasi"),
        "401": errorResponse("Yetkisiz"),
      },
    },
  };
  paths["/files/{fileId}"] = {
    get: {
      tags: ["Files"],
      summary: "Dosyayi indir",
      security: [{ bearerAuth: [] }, { apiToken: [] }],
      parameters: [
        { name: "fileId", in: "path", required: true, schema: { type: "string", format: "uuid" } },
      ],
      responses: {
        "200": {
          description: "Dosya icerigi",
          content: {
            "application/octet-stream": {
              schema: { type: "string", format: "binary" },
            },
          },
        },
        "401": errorResponse("Yetkisiz"),
        "404": errorResponse("Dosya bulunamadi"),
      },
    },
  };

  const server = options.serverUrl ?? `/p/${project.slug}`;
  return {
    openapi: "3.0.3",
    info: {
      title: `${project.slug} REST API`,
      version: "1.0.0",
      description: "DBCreate ile uretilen calisma zamani REST API.",
    },
    servers: [{ url: server }],
    components: {
      securitySchemes: {
        bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
        apiToken: { type: "apiKey", in: "header", name: "x-api-token" },
      },
      schemas,
    },
    paths,
  };
};
