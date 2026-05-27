import { z } from "zod";

export type JsonSchema = Record<string, unknown>;

export function zodToJsonSchema(schema: z.ZodType): JsonSchema {
  const result = z.toJSONSchema(schema) as JsonSchema;
  delete result.$schema;
  return result;
}

export function schemaRef(name: string): JsonSchema {
  return { $ref: `#/components/schemas/${name}` };
}

export function toOpenApiPath(expressPath: string): string {
  return expressPath.replace(/:([A-Za-z]\w+)/g, "{$1}");
}
