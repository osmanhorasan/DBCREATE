import { z } from "zod";

export const adminProjectPatchSchema = z.object({
  enabled: z.boolean().optional(),
  slug: z.string().trim().min(2).max(60).optional(),
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  themeJson: z.string().max(20_000).nullable().optional(),
});

export const adminResourcePatchSchema = z.object({
  label: z.string().trim().min(1).max(120).optional(),
  icon: z.string().trim().max(64).nullable().optional(),
  visible: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
  listConfigJson: z.string().max(50_000).nullable().optional(),
  formConfigJson: z.string().max(50_000).nullable().optional(),
});

export const adminFieldOverrideUpsertSchema = z.object({
  columnId: z.string().uuid(),
  label: z.string().trim().max(120).nullable().optional(),
  helpText: z.string().trim().max(500).nullable().optional(),
  inputType: z
    .enum([
      "text",
      "textarea",
      "number",
      "boolean",
      "date",
      "datetime",
      "select",
      "relation",
      "json",
      "password",
      "email",
      "url",
      "media",
    ])
    .nullable()
    .optional(),
  visibleInList: z.boolean().nullable().optional(),
  visibleInForm: z.boolean().nullable().optional(),
  readonly: z.boolean().nullable().optional(),
  required: z.boolean().nullable().optional(),
  optionsJson: z.string().max(20_000).nullable().optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
});

export type AdminProjectPatch = z.infer<typeof adminProjectPatchSchema>;
export type AdminResourcePatch = z.infer<typeof adminResourcePatchSchema>;
export type AdminFieldOverrideUpsert = z.infer<
  typeof adminFieldOverrideUpsertSchema
>;
