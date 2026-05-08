import { z } from "zod";

export const paramsExportSchema = z.object({
  projectId: z.string().uuid(),
});

export const sqlExportQuerySchema = z.object({
  dialect: z.enum(["mysql", "postgres", "sqlite"]).default("sqlite"),
  withData: z.coerce.boolean().optional(),
  download: z.coerce.boolean().optional(),
  dropIfExists: z.coerce.boolean().optional(),
  stream: z.coerce.boolean().optional(),
});

export const csvExportQuerySchema = z.object({
  download: z.coerce.boolean().optional(),
  stream: z.coerce.boolean().optional(),
  tableId: z.string().uuid().optional(),
});
