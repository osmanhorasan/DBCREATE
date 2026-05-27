import { registerSchema, loginSchema, changePasswordSchema } from "./modules/auth/auth.schema";
import { createProjectSchema, updateProjectSchema } from "./modules/project/project.schema";
import { OpenApiBuilder, uuidSchema, param, okResp, createdResp, zodToJsonSchema, schemaRef } from "./openapi/index";

const uuid = uuidSchema;

const projectIdParam = param("projectId", "path", uuid);
const tableIdParam = param("tableId", "path", uuid);
const columnIdParam = param("columnId", "path", uuid);
const indexIdParam = param("indexId", "path", uuid);
const relationIdParam = param("relationId", "path", uuid);
const rowIdParam = param("rowId", "path", uuid);
const snapshotIdParam = param("snapshotId", "path", uuid);

const builder = new OpenApiBuilder({
  title: "No-Code DB API",
  version: "1.1.0",
  description: "Local desktop-focused API for schema, data, export, backup, snapshots and audit.",
});

builder
  .addSchema("Token", {
    type: "object",
    properties: {
      user: { type: "object", properties: { id: uuid, email: { type: "string" } } },
      token: { type: "string" },
      expiresAt: { type: "string", format: "date-time" },
    },
  })
  .addSchema("ApiError", {
    type: "object",
    properties: {
      ok: { type: "boolean" },
      error: { type: "string" },
      code: { type: "string", description: "Standard error code: ERR_VALIDATION, ERR_NOT_FOUND, ERR_CONFLICT, ERR_UNAUTHORIZED, etc." },
    },
  })
  .addSchema("Project", {
    type: "object",
    properties: {
      id: uuid,
      name: { type: "string" },
      user_id: { type: "string", nullable: true },
      created_at: { type: "string", format: "date-time" },
      updated_at: { type: "string", format: "date-time" },
    },
  })
  .addSchema("Table", {
    type: "object",
    properties: {
      id: uuid,
      projectId: uuid,
      name: { type: "string" },
      createdAt: { type: "string", format: "date-time" },
      updatedAt: { type: "string", format: "date-time" },
    },
  })
  .addSchema("Column", {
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
  })
  .addSchema("Row", {
    type: "object",
    properties: {
      id: uuid,
      projectId: uuid,
      tableId: uuid,
      data: { type: "object", additionalProperties: true },
      createdAt: { type: "string", format: "date-time" },
      updatedAt: { type: "string", format: "date-time" },
    },
  })
  .addSchema("FilterCondition", {
    type: "object",
    properties: {
      field: { type: "string" },
      op: {
        type: "string",
        enum: ["eq", "ne", "contains", "startsWith", "endsWith", "gt", "gte", "lt", "lte", "in", "isNull", "isNotNull"],
      },
      value: {},
    },
  })
  .addSchema("FilterGroup", {
    type: "object",
    properties: {
      logic: { type: "string", enum: ["and", "or"] },
      conditions: {
        type: "array",
        items: { oneOf: [{ $ref: "#/components/schemas/FilterCondition" }, { $ref: "#/components/schemas/FilterGroup" }] },
      },
    },
  })
  .addRoute({
    method: "get", path: "/health", summary: "Health check", security: null,
    responses: { "200": { description: "OK" } },
  })
  .addRoute({
    method: "post", path: "/api/auth/register", summary: "Register new user",
    requestBody: { required: true, content: { "application/json": { schema: zodToJsonSchema(registerSchema) } } },
    responses: { "201": { description: "Token issued" }, "409": { description: "Email exists" } },
  })
  .addRoute({
    method: "post", path: "/api/auth/login", summary: "Login",
    requestBody: { required: true, content: { "application/json": { schema: zodToJsonSchema(loginSchema) } } },
    responses: { "200": { description: "Token issued" }, "401": { description: "Invalid credentials" } },
  })
  .addRoute({
    method: "post", path: "/api/auth/logout", summary: "Logout (invalidate token)",
    responses: okResp("OK"),
  })
  .addRoute({
    method: "post", path: "/api/auth/refresh", summary: "Refresh token",
    responses: { "200": { description: "Token issued" }, "401": { description: "Invalid token" } },
  })
  .addRoute({
    method: "get", path: "/api/auth/me", summary: "Current user",
    responses: { "200": { description: "User" }, "401": { description: "No token" } },
  })
  .addRoute({
    method: "patch", path: "/api/auth/me/password", summary: "Change own password (re-issues token)",
    requestBody: { required: true, content: { "application/json": { schema: zodToJsonSchema(changePasswordSchema) } } },
    responses: { "200": { description: "New token" }, "400": { description: "Same password" }, "401": { description: "Invalid current password" } },
  })
  .addRoute({
    method: "get", path: "/api/projects", summary: "List projects",
    responses: okResp("Array of Project"),
  })
  .addRoute({
    method: "post", path: "/api/projects", summary: "Create project",
    requestBody: { required: true, content: { "application/json": { schema: zodToJsonSchema(createProjectSchema) } } },
    responses: createdResp("Project"),
  })
  .addRoute({
    method: "get", path: "/api/projects/{projectId}", summary: "Get project",
    parameters: [projectIdParam], responses: okResp("Project"),
  })
  .addRoute({
    method: "patch", path: "/api/projects/{projectId}", summary: "Rename project",
    parameters: [projectIdParam],
    requestBody: { required: true, content: { "application/json": { schema: zodToJsonSchema(updateProjectSchema) } } },
    responses: okResp("Project"),
  })
  .addRoute({
    method: "delete", path: "/api/projects/{projectId}", summary: "Delete project",
    parameters: [projectIdParam], responses: okResp("OK"),
  })
  .addRoute({
    method: "get", path: "/api/projects/{projectId}/tables", summary: "List tables",
    parameters: [projectIdParam], responses: okResp("Array of Table"),
  })
  .addRoute({
    method: "post", path: "/api/projects/{projectId}/tables", summary: "Create table",
    parameters: [projectIdParam], responses: createdResp("Table"),
  })
  .addRoute({
    method: "get", path: "/api/projects/{projectId}/tables/{tableId}", summary: "Get table",
    parameters: [projectIdParam, tableIdParam], responses: okResp("Table"),
  })
  .addRoute({
    method: "patch", path: "/api/projects/{projectId}/tables/{tableId}", summary: "Rename table",
    parameters: [projectIdParam, tableIdParam], responses: okResp("Table"),
  })
  .addRoute({
    method: "delete", path: "/api/projects/{projectId}/tables/{tableId}", summary: "Delete table",
    parameters: [projectIdParam, tableIdParam], responses: okResp("OK"),
  })
  .addRoute({
    method: "get", path: "/api/projects/{projectId}/tables/{tableId}/columns", summary: "List columns",
    parameters: [projectIdParam, tableIdParam], responses: okResp("Array of Column"),
  })
  .addRoute({
    method: "post", path: "/api/projects/{projectId}/tables/{tableId}/columns", summary: "Create column",
    parameters: [projectIdParam, tableIdParam], responses: createdResp("Column"),
  })
  .addRoute({
    method: "get", path: "/api/projects/{projectId}/tables/{tableId}/columns/{columnId}", summary: "Get column",
    parameters: [projectIdParam, tableIdParam, columnIdParam], responses: okResp("Column"),
  })
  .addRoute({
    method: "patch", path: "/api/projects/{projectId}/tables/{tableId}/columns/{columnId}", summary: "Update column",
    parameters: [projectIdParam, tableIdParam, columnIdParam], responses: okResp("Column"),
  })
  .addRoute({
    method: "delete", path: "/api/projects/{projectId}/tables/{tableId}/columns/{columnId}", summary: "Delete column",
    parameters: [projectIdParam, tableIdParam, columnIdParam], responses: okResp("OK"),
  })
  .addRoute({
    method: "get", path: "/api/projects/{projectId}/tables/{tableId}/indexes", summary: "List indexes",
    parameters: [projectIdParam, tableIdParam], responses: okResp("OK"),
  })
  .addRoute({
    method: "post", path: "/api/projects/{projectId}/tables/{tableId}/indexes", summary: "Create index",
    parameters: [projectIdParam, tableIdParam], responses: createdResp("Index"),
  })
  .addRoute({
    method: "get", path: "/api/projects/{projectId}/tables/{tableId}/indexes/{indexId}", summary: "Get index",
    parameters: [projectIdParam, tableIdParam, indexIdParam], responses: okResp("Index"),
  })
  .addRoute({
    method: "patch", path: "/api/projects/{projectId}/tables/{tableId}/indexes/{indexId}", summary: "Update index",
    parameters: [projectIdParam, tableIdParam, indexIdParam], responses: okResp("Index"),
  })
  .addRoute({
    method: "delete", path: "/api/projects/{projectId}/tables/{tableId}/indexes/{indexId}", summary: "Delete index",
    parameters: [projectIdParam, tableIdParam, indexIdParam], responses: okResp("OK"),
  })
  .addRoute({
    method: "get", path: "/api/projects/{projectId}/tables/relations/all", summary: "List relations",
    parameters: [projectIdParam], responses: okResp("Array of Relation"),
  })
  .addRoute({
    method: "post", path: "/api/projects/{projectId}/tables/relations/all", summary: "Create relation",
    parameters: [projectIdParam], responses: createdResp("Relation"),
  })
  .addRoute({
    method: "get", path: "/api/projects/{projectId}/tables/relations/all/{relationId}", summary: "Get relation",
    parameters: [projectIdParam, relationIdParam], responses: okResp("Relation"),
  })
  .addRoute({
    method: "patch", path: "/api/projects/{projectId}/tables/relations/all/{relationId}", summary: "Update relation",
    parameters: [projectIdParam, relationIdParam], responses: okResp("Relation"),
  })
  .addRoute({
    method: "delete", path: "/api/projects/{projectId}/tables/relations/all/{relationId}", summary: "Delete relation",
    parameters: [projectIdParam, relationIdParam], responses: okResp("OK"),
  })
  .addRoute({
    method: "get", path: "/api/projects/{projectId}/tables/{tableId}/rows", summary: "List rows",
    parameters: [
      projectIdParam, tableIdParam,
      { name: "limit", in: "query", required: false, schema: { type: "integer" } },
      { name: "offset", in: "query", required: false, schema: { type: "integer" } },
      { name: "sortBy", in: "query", required: false, schema: { type: "string" } },
      { name: "sortDir", in: "query", required: false, schema: { type: "string", enum: ["asc", "desc"] } },
      { name: "filterField", in: "query", required: false, schema: { type: "string" } },
      { name: "filterOp", in: "query", required: false, schema: { type: "string" } },
      { name: "filterValue", in: "query", required: false, schema: { type: "string" } },
    ],
    responses: okResp("Array of Row + meta"),
  })
  .addRoute({
    method: "post", path: "/api/projects/{projectId}/tables/{tableId}/rows", summary: "Insert row",
    parameters: [projectIdParam, tableIdParam], responses: createdResp("Row"),
  })
  .addRoute({
    method: "post", path: "/api/projects/{projectId}/tables/{tableId}/rows/bulk", summary: "Bulk insert rows",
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
    responses: createdResp("Bulk insert result"),
  })
  .addRoute({
    method: "post", path: "/api/projects/{projectId}/tables/{tableId}/rows/import", summary: "Import rows from JSON array or CSV",
    parameters: [
      projectIdParam, tableIdParam,
      { name: "continueOnError", in: "query", required: false, schema: { type: "boolean" } },
      { name: "format", in: "query", required: false, schema: { type: "string", enum: ["json", "csv"] }, description: "Response format: json (default) or csv report download" },
    ],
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
        "text/csv": {
          schema: { type: "string", description: "CSV with header row as column names" },
        },
      },
    },
    responses: {
      ...createdResp("Import result"),
      "400": { description: "Validation error (invalid format, too many rows, empty)" },
    },
  })
  .addRoute({
    method: "post", path: "/api/projects/{projectId}/tables/{tableId}/rows/bulk-delete", summary: "Bulk delete rows by ids",
    parameters: [projectIdParam, tableIdParam],
    requestBody: {
      required: true,
      content: {
        "application/json": {
          schema: {
            type: "object",
            required: ["ids"],
            properties: { ids: { type: "array", items: { type: "string", format: "uuid" } } },
          },
        },
      },
    },
    responses: okResp("Deleted count"),
  })
  .addRoute({
    method: "post", path: "/api/projects/{projectId}/tables/{tableId}/rows/search", summary: "Multi-condition search (AND/OR)",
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
              filter: schemaRef("FilterGroup"),
            },
          },
        },
      },
    },
    responses: okResp("Array of Row + meta"),
  })
  .addRoute({
    method: "get", path: "/api/projects/{projectId}/tables/{tableId}/rows/{rowId}", summary: "Get row",
    parameters: [projectIdParam, tableIdParam, rowIdParam], responses: okResp("Row"),
  })
  .addRoute({
    method: "patch", path: "/api/projects/{projectId}/tables/{tableId}/rows/{rowId}", summary: "Update row",
    parameters: [projectIdParam, tableIdParam, rowIdParam], responses: okResp("Row"),
  })
  .addRoute({
    method: "delete", path: "/api/projects/{projectId}/tables/{tableId}/rows/{rowId}", summary: "Delete row",
    parameters: [projectIdParam, tableIdParam, rowIdParam], responses: okResp("OK"),
  })
  .addRoute({
    method: "get", path: "/api/projects/{projectId}/snapshots", summary: "List snapshots",
    parameters: [projectIdParam], responses: okResp("Array of Snapshot"),
  })
  .addRoute({
    method: "post", path: "/api/projects/{projectId}/snapshots", summary: "Create snapshot",
    parameters: [projectIdParam], responses: createdResp("Snapshot"),
  })
  .addRoute({
    method: "get", path: "/api/projects/{projectId}/snapshots/{snapshotId}", summary: "Get snapshot",
    parameters: [projectIdParam, snapshotIdParam], responses: okResp("Snapshot"),
  })
  .addRoute({
    method: "delete", path: "/api/projects/{projectId}/snapshots/{snapshotId}", summary: "Delete snapshot",
    parameters: [projectIdParam, snapshotIdParam], responses: okResp("OK"),
  })
  .addRoute({
    method: "post", path: "/api/projects/{projectId}/snapshots/{snapshotId}/restore", summary: "Restore snapshot to a new project",
    parameters: [projectIdParam, snapshotIdParam], responses: createdResp("Project ref"),
  })
  .addRoute({
    method: "get", path: "/api/projects/{projectId}/backup", summary: "Project backup (JSON)",
    parameters: [projectIdParam, { name: "download", in: "query", required: false, schema: { type: "boolean" } }],
    responses: okResp("Backup payload"),
  })
  .addRoute({
    method: "post", path: "/api/projects/restore", summary: "Restore from backup payload",
    responses: createdResp("Project ref"),
  })
  .addRoute({
    method: "get", path: "/api/templates", summary: "List available templates",
    responses: okResp("Array of Template"),
  })
  .addRoute({
    method: "post", path: "/api/templates/projects/from-template", summary: "Create project from template",
    responses: createdResp("Project ref"),
  })
  .addRoute({
    method: "get", path: "/api/projects/{projectId}/export/json", summary: "JSON export",
    parameters: [projectIdParam], responses: okResp("Project schema + rows"),
  })
  .addRoute({
    method: "get", path: "/api/projects/{projectId}/export/csv", summary: "CSV export (optional stream)",
    parameters: [
      projectIdParam,
      { name: "stream", in: "query", required: false, schema: { type: "boolean" } },
      { name: "download", in: "query", required: false, schema: { type: "boolean" } },
      { name: "tableId", in: "query", required: false, schema: uuid },
    ],
    responses: okResp("CSV body"),
  })
  .addRoute({
    method: "get", path: "/api/projects/{projectId}/export/sql", summary: "SQL export (optional stream)",
    parameters: [
      projectIdParam,
      { name: "dialect", in: "query", required: false, schema: { type: "string", enum: ["mysql", "postgres", "sqlite"] } },
      { name: "withData", in: "query", required: false, schema: { type: "boolean" } },
      { name: "dropIfExists", in: "query", required: false, schema: { type: "boolean" } },
      { name: "stream", in: "query", required: false, schema: { type: "boolean" } },
      { name: "download", in: "query", required: false, schema: { type: "boolean" } },
    ],
    responses: okResp("SQL body"),
  })
  .addRoute({
    method: "get", path: "/api/audit", summary: "Audit log (token required)",
    parameters: [
      { name: "limit", in: "query", required: false, schema: { type: "integer" } },
      { name: "offset", in: "query", required: false, schema: { type: "integer" } },
      { name: "projectId", in: "query", required: false, schema: uuid },
      { name: "resource", in: "query", required: false, schema: { type: "string" } },
      { name: "action", in: "query", required: false, schema: { type: "string" } },
    ],
    responses: okResp("Audit entries"),
  })
  .addRoute({
    method: "get", path: "/api/meta/types", summary: "Supported types per dialect",
    parameters: [{ name: "dialect", in: "query", required: false, schema: { type: "string", enum: ["mysql", "postgres", "sqlite"] } }],
    responses: okResp("Type list"),
  })
  .addRoute({
    method: "get", path: "/api/meta/relation-actions", summary: "Supported relation actions",
    responses: okResp("Action list"),
  });

export const openApiDocument = builder.build();
export const openApiDocumentV1 = builder.build();
// Set v1 version info override
(openApiDocumentV1.info as Record<string, unknown>).version = "1.0.0";
