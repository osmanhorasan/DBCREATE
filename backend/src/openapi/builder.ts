import { z } from "zod";
import { zodToJsonSchema, JsonSchema, toOpenApiPath } from "./converter";

type HttpMethod = "get" | "post" | "patch" | "put" | "delete";

interface Parameter {
  name: string;
  in: "path" | "query" | "header";
  required: boolean;
  schema: JsonSchema;
  description?: string;
}

interface RequestBodyDef {
  required: boolean;
  content: Record<string, { schema: JsonSchema | Record<string, unknown> }>;
}

interface ResponseDef {
  description: string;
  content?: Record<string, { schema: JsonSchema | Record<string, unknown> }>;
}

interface RouteRegistration {
  method: HttpMethod;
  path: string;
  summary: string;
  tags?: string[];
  security?: Array<Record<string, string[]>> | null;
  parameters?: Parameter[];
  requestBody?: RequestBodyDef;
  responses: Record<string, ResponseDef>;
}

export class OpenApiBuilder {
  private routes: RouteRegistration[] = [];
  private schemas: Record<string, JsonSchema> = {};
  private info: { title: string; version: string; description: string };

  constructor(info: { title: string; version: string; description: string }) {
    this.info = info;
  }

  addRoute(route: RouteRegistration): this {
    this.routes.push(route);
    return this;
  }

  addSchema(name: string, schema: z.ZodType | JsonSchema): this {
    if (schema instanceof z.ZodType) {
      this.schemas[name] = zodToJsonSchema(schema);
    } else {
      this.schemas[name] = schema;
    }
    return this;
  }

  build(): Record<string, unknown> {
    const paths: Record<string, Record<string, unknown>> = {};

    for (const route of this.routes) {
      const openApiPath = toOpenApiPath(route.path);
      if (!paths[openApiPath]) {
        paths[openApiPath] = {};
      }

      const entry: Record<string, unknown> = {
        summary: route.summary,
      };

      if (route.tags && route.tags.length > 0) {
        entry.tags = route.tags;
      }

      if (route.security !== undefined) {
        entry.security = route.security;
      }

      if (route.parameters && route.parameters.length > 0) {
        entry.parameters = route.parameters;
      }

      if (route.requestBody) {
        entry.requestBody = route.requestBody;
      }

      entry.responses = route.responses;

      paths[openApiPath][route.method] = entry;
    }

    return {
      openapi: "3.0.0",
      info: {
        title: this.info.title,
        version: this.info.version,
        description: this.info.description,
      },
      servers: [{ url: "http://127.0.0.1:3000" }],
      components: {
        securitySchemes: {
          ApiKeyAuth: { type: "apiKey", in: "header", name: "x-api-key" },
          BearerAuth: { type: "http", scheme: "bearer" },
        },
        schemas: this.schemas,
      },
      security: [{ ApiKeyAuth: [] }, { BearerAuth: [] }],
      paths,
    };
  }
}

export const uuidSchema = { type: "string", format: "uuid" } as const;

export function param(
  name: string,
  inType: "path" | "query",
  schema: JsonSchema,
  description?: string,
): Parameter {
  return {
    name,
    in: inType,
    required: inType === "path",
    schema,
    ...(description ? { description } : {}),
  };
}

export function okResp(description: string): Record<string, ResponseDef> {
  return { "200": { description } };
}

export function createdResp(description: string): Record<string, ResponseDef> {
  return { "201": { description } };
}
