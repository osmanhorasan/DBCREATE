import { z } from "zod";

export const paramsProjectSchema = z.object({
  projectId: z.string().uuid(),
});

export const paramsTableSchema = z.object({
  projectId: z.string().uuid(),
  tableId: z.string().uuid(),
});

export const paramsColumnSchema = z.object({
  projectId: z.string().uuid(),
  tableId: z.string().uuid(),
  columnId: z.string().uuid(),
});

export const paramsRelationSchema = z.object({
  projectId: z.string().uuid(),
  relationId: z.string().uuid(),
});

export const paramsIndexSchema = z.object({
  projectId: z.string().uuid(),
  tableId: z.string().uuid(),
  indexId: z.string().uuid(),
});

const identifierRegex = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

export const createTableSchema = z.object({
  name: z.string().trim().min(1).max(64).regex(identifierRegex, "Gecersiz tablo adi."),
});

export const updateTableSchema = z.object({
  name: z.string().trim().min(1).max(64).regex(identifierRegex, "Gecersiz tablo adi."),
});

const columnTypeEnum = z.enum([
  "string",
  "text",
  "int",
  "bigint",
  "decimal",
  "bool",
  "date",
  "datetime",
  "json",
  "uuid",
  "media",
]);

export const createColumnSchema = z.object({
  name: z.string().trim().min(1).max(64).regex(identifierRegex, "Gecersiz alan adi."),
  type: columnTypeEnum,
  nullable: z.boolean().optional(),
  isPrimary: z.boolean().optional(),
  isUnique: z.boolean().optional(),
  defaultValue: z.string().nullable().optional(),
  sortOrder: z.number().int().min(0).optional(),
});

export const updateColumnSchema = createColumnSchema.partial().extend({
  name: z.string().trim().min(1).max(64).regex(identifierRegex, "Gecersiz alan adi.").optional(),
  type: columnTypeEnum.optional(),
});

const relationActionEnum = z.enum(["NO ACTION", "RESTRICT", "CASCADE", "SET NULL", "SET DEFAULT"]);

export const createRelationSchema = z.object({
  sourceTableId: z.string().uuid(),
  sourceColumnId: z.string().uuid(),
  targetTableId: z.string().uuid(),
  targetColumnId: z.string().uuid(),
  onDeleteAction: relationActionEnum.optional(),
  onUpdateAction: relationActionEnum.optional(),
});

export const updateRelationSchema = z.object({
  onDeleteAction: relationActionEnum.optional(),
  onUpdateAction: relationActionEnum.optional(),
});

export const createIndexSchema = z.object({
  name: z.string().trim().min(1).max(64).regex(identifierRegex, "Gecersiz index adi."),
  columnIds: z.array(z.string().uuid()).min(1),
  isUnique: z.boolean().optional(),
});

export const updateIndexSchema = z.object({
  name: z.string().trim().min(1).max(64).regex(identifierRegex, "Gecersiz index adi.").optional(),
  columnIds: z.array(z.string().uuid()).min(1).optional(),
  isUnique: z.boolean().optional(),
});
