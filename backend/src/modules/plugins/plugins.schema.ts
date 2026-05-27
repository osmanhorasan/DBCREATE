import { z } from "zod";

export const paramsPluginsSchema = z.object({
  projectId: z.string().uuid(),
  pluginId: z.string().uuid(),
});

export const hooksEnum = z.enum([
  "beforeInsert",
  "afterInsert",
  "beforeUpdate",
  "afterUpdate",
  "beforeDelete",
  "afterDelete",
  "validate",
  "afterRead",
]);
export type PluginHook = z.infer<typeof hooksEnum>;

export const createPluginSchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().max(500).optional(),
  code: z.string().min(1),
  active: z.boolean().optional(),
  hook: hooksEnum,
  order: z.number().int().min(0).optional(),
});

export const updatePluginSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  description: z.string().max(500).optional(),
  code: z.string().min(1).optional(),
  active: z.boolean().optional(),
  hook: hooksEnum.optional(),
  order: z.number().int().min(0).optional(),
});

export type PluginRow = {
  id: string;
  project_id: string;
  name: string;
  description: string;
  code: string;
  active: number;
  hook: PluginHook;
  order_num: number;
  created_at: string;
  updated_at: string;
};
