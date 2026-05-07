export const openApiDocument = {
  openapi: "3.0.0",
  info: {
    title: "No-Code DB API",
    version: "1.0.0",
    description: "Local desktop-focused API for schema, data, and export operations.",
  },
  servers: [{ url: "http://127.0.0.1:3000" }],
  paths: {
    "/health": {
      get: {
        summary: "Health check",
        responses: { "200": { description: "Service is healthy" } },
      },
    },
    "/api/projects": {
      get: { summary: "List projects", responses: { "200": { description: "OK" } } },
      post: { summary: "Create project", responses: { "201": { description: "Created" } } },
    },
    "/api/projects/{projectId}/export/sql": {
      get: {
        summary: "Export SQL",
        parameters: [
          { name: "projectId", in: "path", required: true, schema: { type: "string", format: "uuid" } },
          { name: "dialect", in: "query", schema: { type: "string", enum: ["mysql", "postgres", "sqlite"] } },
          { name: "withData", in: "query", schema: { type: "boolean" } },
          { name: "dropIfExists", in: "query", schema: { type: "boolean" } },
          { name: "download", in: "query", schema: { type: "boolean" } },
        ],
        responses: { "200": { description: "OK" } },
      },
    },
  },
};
