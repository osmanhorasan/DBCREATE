const uuid = { type: "string", format: "uuid" } as const;
const projectIdParam = { name: "projectId", in: "path", required: true, schema: uuid } as const;
const tableIdParam = { name: "tableId", in: "path", required: true, schema: uuid } as const;
const columnIdParam = { name: "columnId", in: "path", required: true, schema: uuid } as const;
const indexIdParam = { name: "indexId", in: "path", required: true, schema: uuid } as const;
const relationIdParam = { name: "relationId", in: "path", required: true, schema: uuid } as const;
const rowIdParam = { name: "rowId", in: "path", required: true, schema: uuid } as const;
const snapshotIdParam = { name: "snapshotId", in: "path", required: true, schema: uuid } as const;

const ok = (description: string) => ({ "200": { description } });
const created = (description: string) => ({ "201": { description } });

const securityAll = [{ ApiKeyAuth: [] }, { BearerAuth: [] }];

export const openApiDocument = {
  openapi: "3.0.0",
  info: {
    title: "No-Code DB API",
    version: "1.1.0",
    description: "Local desktop-focused API for schema, data, export, backup, snapshots and audit.",
  },
  servers: [{ url: "http://127.0.0.1:3000" }],
  components: {
    securitySchemes: {
      ApiKeyAuth: { type: "apiKey", in: "header", name: "x-api-key" },
      BearerAuth: { type: "http", scheme: "bearer" },
    },
    schemas: {
      Project: {
        type: "object",
        properties: {
          id: uuid,
          name: { type: "string" },
          user_id: { type: "string", nullable: true },
          created_at: { type: "string", format: "date-time" },
          updated_at: { type: "string", format: "date-time" },
        },
      },
      Table: {
        type: "object",
        properties: {
          id: uuid,
          projectId: uuid,
          name: { type: "string" },
          createdAt: { type: "string", format: "date-time" },
          updatedAt: { type: "string", format: "date-time" },
        },
      },
      Column: {
        type: "object",
        properties: {
          id: uuid,
          name: { type: "string" },
          type: { type: "string" },
          nullable: { type: "boolean" },
          isPrimary: { type: "boolean" },
          isUnique: { type: "boolean" },
          defaultValue: { type: "string", nullable: true },
          sortOrder: { type: "integer" },
        },
      },
      Row: {
        type: "object",
        properties: {
          id: uuid,
          projectId: uuid,
          tableId: uuid,
          data: { type: "object", additionalProperties: true },
          createdAt: { type: "string", format: "date-time" },
          updatedAt: { type: "string", format: "date-time" },
        },
      },
      FilterCondition: {
        type: "object",
        properties: {
          field: { type: "string" },
          op: {
            type: "string",
            enum: ["eq", "ne", "contains", "startsWith", "endsWith", "gt", "gte", "lt", "lte", "in", "isNull", "isNotNull"],
          },
          value: {},
        },
      },
      FilterGroup: {
        type: "object",
        properties: {
          logic: { type: "string", enum: ["and", "or"] },
          conditions: {
            type: "array",
            items: { oneOf: [{ $ref: "#/components/schemas/FilterCondition" }, { $ref: "#/components/schemas/FilterGroup" }] },
          },
        },
      },
      Token: {
        type: "object",
        properties: {
          user: { type: "object", properties: { id: uuid, email: { type: "string" } } },
          token: { type: "string" },
          expiresAt: { type: "string", format: "date-time" },
        },
      },
      ApiError: {
        type: "object",
        properties: { ok: { type: "boolean" }, error: { type: "string" } },
      },
    },
  },
  security: securityAll,
  paths: {
    "/health": { get: { summary: "Health check", security: [], responses: ok("OK") } },
    "/api/auth/register": {
      post: {
        summary: "Register new user",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "password"],
                properties: { email: { type: "string", format: "email" }, password: { type: "string", minLength: 8 } },
              },
            },
          },
        },
        responses: { "201": { description: "Token issued" }, "409": { description: "Email exists" } },
      },
    },
    "/api/auth/login": {
      post: {
        summary: "Login",
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", properties: { email: { type: "string" }, password: { type: "string" } } } } } },
        responses: { "200": { description: "Token issued" }, "401": { description: "Invalid credentials" } },
      },
    },
    "/api/auth/logout": {
      post: { summary: "Logout (invalidate token)", responses: ok("OK") },
    },
    "/api/auth/refresh": {
      post: { summary: "Refresh token", responses: { "200": { description: "Token issued" }, "401": { description: "Invalid token" } } },
    },
    "/api/auth/me": {
      get: { summary: "Current user", responses: { "200": { description: "User" }, "401": { description: "No token" } } },
    },
    "/api/auth/me/password": {
      patch: {
        summary: "Change own password (re-issues token)",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["currentPassword", "newPassword"],
                properties: {
                  currentPassword: { type: "string" },
                  newPassword: { type: "string", minLength: 8 },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "New token" },
          "400": { description: "Same password" },
          "401": { description: "Invalid current password" },
        },
      },
    },
    "/api/projects": {
      get: { summary: "List projects", responses: ok("Array of Project") },
      post: {
        summary: "Create project",
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", properties: { name: { type: "string" } } } } } },
        responses: created("Project"),
      },
    },
    "/api/projects/{projectId}": {
      get: { summary: "Get project", parameters: [projectIdParam], responses: ok("Project") },
      patch: {
        summary: "Rename project",
        parameters: [projectIdParam],
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", properties: { name: { type: "string" } } } } } },
        responses: ok("Project"),
      },
      delete: { summary: "Delete project", parameters: [projectIdParam], responses: ok("OK") },
    },
    "/api/projects/{projectId}/tables": {
      get: { summary: "List tables", parameters: [projectIdParam], responses: ok("Array of Table") },
      post: { summary: "Create table", parameters: [projectIdParam], responses: created("Table") },
    },
    "/api/projects/{projectId}/tables/{tableId}": {
      get: { summary: "Get table", parameters: [projectIdParam, tableIdParam], responses: ok("Table") },
      patch: { summary: "Rename table", parameters: [projectIdParam, tableIdParam], responses: ok("Table") },
      delete: { summary: "Delete table", parameters: [projectIdParam, tableIdParam], responses: ok("OK") },
    },
    "/api/projects/{projectId}/tables/{tableId}/columns": {
      get: { summary: "List columns", parameters: [projectIdParam, tableIdParam], responses: ok("Array of Column") },
      post: { summary: "Create column", parameters: [projectIdParam, tableIdParam], responses: created("Column") },
    },
    "/api/projects/{projectId}/tables/{tableId}/columns/{columnId}": {
      get: { summary: "Get column", parameters: [projectIdParam, tableIdParam, columnIdParam], responses: ok("Column") },
      patch: { summary: "Update column", parameters: [projectIdParam, tableIdParam, columnIdParam], responses: ok("Column") },
      delete: { summary: "Delete column", parameters: [projectIdParam, tableIdParam, columnIdParam], responses: ok("OK") },
    },
    "/api/projects/{projectId}/tables/{tableId}/indexes": {
      get: { summary: "List indexes", parameters: [projectIdParam, tableIdParam], responses: ok("OK") },
      post: { summary: "Create index", parameters: [projectIdParam, tableIdParam], responses: created("Index") },
    },
    "/api/projects/{projectId}/tables/{tableId}/indexes/{indexId}": {
      get: { summary: "Get index", parameters: [projectIdParam, tableIdParam, indexIdParam], responses: ok("Index") },
      patch: { summary: "Update index", parameters: [projectIdParam, tableIdParam, indexIdParam], responses: ok("Index") },
      delete: { summary: "Delete index", parameters: [projectIdParam, tableIdParam, indexIdParam], responses: ok("OK") },
    },
    "/api/projects/{projectId}/tables/relations/all": {
      get: { summary: "List relations", parameters: [projectIdParam], responses: ok("Array of Relation") },
      post: { summary: "Create relation", parameters: [projectIdParam], responses: created("Relation") },
    },
    "/api/projects/{projectId}/tables/relations/all/{relationId}": {
      get: { summary: "Get relation", parameters: [projectIdParam, relationIdParam], responses: ok("Relation") },
      patch: { summary: "Update relation", parameters: [projectIdParam, relationIdParam], responses: ok("Relation") },
      delete: { summary: "Delete relation", parameters: [projectIdParam, relationIdParam], responses: ok("OK") },
    },
    "/api/projects/{projectId}/tables/{tableId}/rows": {
      get: {
        summary: "List rows",
        parameters: [
          projectIdParam,
          tableIdParam,
          { name: "limit", in: "query", schema: { type: "integer" } },
          { name: "offset", in: "query", schema: { type: "integer" } },
          { name: "sortBy", in: "query", schema: { type: "string" } },
          { name: "sortDir", in: "query", schema: { type: "string", enum: ["asc", "desc"] } },
          { name: "filterField", in: "query", schema: { type: "string" } },
          { name: "filterOp", in: "query", schema: { type: "string" } },
          { name: "filterValue", in: "query", schema: { type: "string" } },
        ],
        responses: ok("Array of Row + meta"),
      },
      post: { summary: "Insert row", parameters: [projectIdParam, tableIdParam], responses: created("Row") },
    },
    "/api/projects/{projectId}/tables/{tableId}/rows/bulk": {
      post: {
        summary: "Bulk insert rows",
        parameters: [projectIdParam, tableIdParam],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  rows: { type: "array", items: { type: "object", additionalProperties: true } },
                  continueOnError: { type: "boolean" },
                },
              },
            },
          },
        },
        responses: created("Bulk insert result"),
      },
    },
    "/api/projects/{projectId}/tables/{tableId}/rows/bulk-delete": {
      post: {
        summary: "Bulk delete rows by ids",
        parameters: [projectIdParam, tableIdParam],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["ids"],
                properties: {
                  ids: { type: "array", items: { type: "string", format: "uuid" } },
                },
              },
            },
          },
        },
        responses: ok("Deleted count"),
      },
    },
    "/api/projects/{projectId}/tables/{tableId}/rows/search": {
      post: {
        summary: "Multi-condition search (AND/OR)",
        parameters: [projectIdParam, tableIdParam],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  limit: { type: "integer" },
                  offset: { type: "integer" },
                  sort: { type: "array", items: { type: "object", properties: { field: { type: "string" }, dir: { type: "string", enum: ["asc", "desc"] } } } },
                  filter: { $ref: "#/components/schemas/FilterGroup" },
                },
              },
            },
          },
        },
        responses: ok("Array of Row + meta"),
      },
    },
    "/api/projects/{projectId}/tables/{tableId}/rows/{rowId}": {
      get: { summary: "Get row", parameters: [projectIdParam, tableIdParam, rowIdParam], responses: ok("Row") },
      patch: { summary: "Update row", parameters: [projectIdParam, tableIdParam, rowIdParam], responses: ok("Row") },
      delete: { summary: "Delete row", parameters: [projectIdParam, tableIdParam, rowIdParam], responses: ok("OK") },
    },
    "/api/projects/{projectId}/snapshots": {
      get: { summary: "List snapshots", parameters: [projectIdParam], responses: ok("Array of Snapshot") },
      post: { summary: "Create snapshot", parameters: [projectIdParam], responses: created("Snapshot") },
    },
    "/api/projects/{projectId}/snapshots/{snapshotId}": {
      get: { summary: "Get snapshot", parameters: [projectIdParam, snapshotIdParam], responses: ok("Snapshot") },
      delete: { summary: "Delete snapshot", parameters: [projectIdParam, snapshotIdParam], responses: ok("OK") },
    },
    "/api/projects/{projectId}/snapshots/{snapshotId}/restore": {
      post: { summary: "Restore snapshot to a new project", parameters: [projectIdParam, snapshotIdParam], responses: created("Project ref") },
    },
    "/api/projects/{projectId}/backup": {
      get: {
        summary: "Project backup (JSON)",
        parameters: [projectIdParam, { name: "download", in: "query", schema: { type: "boolean" } }],
        responses: ok("Backup payload"),
      },
    },
    "/api/projects/restore": {
      post: { summary: "Restore from backup payload", responses: created("Project ref") },
    },
    "/api/templates": {
      get: { summary: "List available templates", responses: ok("Array of Template") },
    },
    "/api/templates/projects/from-template": {
      post: { summary: "Create project from template", responses: created("Project ref") },
    },
    "/api/projects/{projectId}/export/json": {
      get: { summary: "JSON export", parameters: [projectIdParam], responses: ok("Project schema + rows") },
    },
    "/api/projects/{projectId}/export/csv": {
      get: {
        summary: "CSV export (optional stream)",
        parameters: [
          projectIdParam,
          { name: "stream", in: "query", schema: { type: "boolean" } },
          { name: "download", in: "query", schema: { type: "boolean" } },
          { name: "tableId", in: "query", schema: uuid },
        ],
        responses: ok("CSV body"),
      },
    },
    "/api/projects/{projectId}/export/sql": {
      get: {
        summary: "SQL export (optional stream)",
        parameters: [
          projectIdParam,
          { name: "dialect", in: "query", schema: { type: "string", enum: ["mysql", "postgres", "sqlite"] } },
          { name: "withData", in: "query", schema: { type: "boolean" } },
          { name: "dropIfExists", in: "query", schema: { type: "boolean" } },
          { name: "stream", in: "query", schema: { type: "boolean" } },
          { name: "download", in: "query", schema: { type: "boolean" } },
        ],
        responses: ok("SQL body"),
      },
    },
    "/api/audit": {
      get: {
        summary: "Audit log (token required)",
        parameters: [
          { name: "limit", in: "query", schema: { type: "integer" } },
          { name: "offset", in: "query", schema: { type: "integer" } },
          { name: "projectId", in: "query", schema: uuid },
          { name: "resource", in: "query", schema: { type: "string" } },
          { name: "action", in: "query", schema: { type: "string" } },
        ],
        responses: ok("Audit entries"),
      },
    },
    "/api/meta/types": {
      get: {
        summary: "Supported types per dialect",
        parameters: [{ name: "dialect", in: "query", schema: { type: "string", enum: ["mysql", "postgres", "sqlite"] } }],
        responses: ok("Type list"),
      },
    },
    "/api/meta/relation-actions": {
      get: { summary: "Supported relation actions", responses: ok("Action list") },
    },
  },
};
