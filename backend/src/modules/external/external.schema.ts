import { z } from "zod";

export const dbTypeEnum = z.enum(["postgresql", "mysql", "sqlite"]);

export const paramsExternalSchema = z.object({
  projectId: z.string().uuid(),
});

export const paramsExternalByIdSchema = z.object({
  projectId: z.string().uuid(),
  connectionId: z.string().uuid(),
});

export const createConnectionSchema = z.object({
  name: z.string().trim().min(1).max(120),
  dbType: dbTypeEnum,
  host: z.string().trim().min(1).optional(),
  port: z.coerce.number().int().min(1).max(65535).optional(),
  database: z.string().trim().min(1),
  username: z.string().trim().min(1).optional(),
  password: z.string().optional(),
  sslEnabled: z.boolean().optional(),
});

export const updateConnectionSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  host: z.string().trim().min(1).nullable().optional(),
  port: z.coerce.number().int().min(1).max(65535).nullable().optional(),
  database: z.string().trim().min(1).optional(),
  username: z.string().trim().min(1).nullable().optional(),
  password: z.string().nullable().optional(),
  sslEnabled: z.boolean().optional(),
});

export const importSchema = z.object({
  tableNames: z.array(z.string().trim().min(1)).min(1).max(100).optional(),
});

export type ExternalConnectionRow = {
  id: string;
  project_id: string;
  name: string;
  db_type: string;
  host: string | null;
  port: number | null;
  database: string;
  username: string | null;
  password: string | null;
  ssl_enabled: number;
  created_at: string;
  updated_at: string;
};

export const mapConnection = (row: ExternalConnectionRow) => ({
  id: row.id,
  projectId: row.project_id,
  name: row.name,
  dbType: row.db_type,
  host: row.host,
  port: row.port,
  database: row.database,
  username: row.username,
  sslEnabled: row.ssl_enabled === 1,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export type ExternalConnectionOutput = ReturnType<typeof mapConnection>;

export type IntrospectedColumn = {
  name: string;
  type: string;
  nullable: boolean;
  isPrimary: boolean;
  isUnique: boolean;
  defaultValue: string | null;
};

export type IntrospectedTable = {
  name: string;
  columns: IntrospectedColumn[];
};
