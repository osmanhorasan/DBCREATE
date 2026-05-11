import { z } from "zod";

export const createApiKeySchema = z.object({
  name: z.string().trim().min(1, "Isim gerekli.").max(64),
});

export type CreateApiKeyInput = z.infer<typeof createApiKeySchema>;

export const apiKeyIdParams = z.object({
  keyId: z.string().uuid(),
});
