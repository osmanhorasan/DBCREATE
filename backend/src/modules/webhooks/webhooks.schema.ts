import { z } from "zod";

export const paramsWebhookSchema = z.object({
  projectId: z.string().uuid(),
});

export const paramsWebhookByIdSchema = z.object({
  projectId: z.string().uuid(),
  webhookId: z.string().uuid(),
});

export const createWebhookSchema = z.object({
  tableId: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(1).max(120),
  url: z.string().url().max(2000),
  events: z.array(z.enum(["create", "update", "delete"])).min(1).max(10),
  secret: z.string().max(500).optional(),
  active: z.boolean().optional(),
});

export const updateWebhookSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  url: z.string().url().max(2000).optional(),
  events: z.array(z.enum(["create", "update", "delete"])).min(1).max(10).optional(),
  secret: z.string().max(500).nullable().optional(),
  active: z.boolean().optional(),
});

export type WebhookEvent = "create" | "update" | "delete";

export type WebhookRow = {
  id: string;
  project_id: string;
  table_id: string | null;
  name: string;
  url: string;
  events: string;
  secret: string | null;
  active: number;
  created_at: string;
  updated_at: string;
  last_error?: string | null;
  last_status_code?: number | null;
  last_attempt_at?: string | null;
  failure_count?: number | null;
  delivery_count?: number | null;
};

export type WebhookLogRow = {
  id: string;
  webhook_id: string;
  event: string;
  url: string;
  status_code: number | null;
  request_body: string | null;
  response_body: string | null;
  error: string | null;
  created_at: string;
};

export const mapWebhook = (row: WebhookRow) => ({
  id: row.id,
  projectId: row.project_id,
  tableId: row.table_id,
  name: row.name,
  url: row.url,
  events: JSON.parse(row.events) as WebhookEvent[],
  secret: row.secret,
  active: row.active === 1,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  lastError: row.last_error ?? null,
  lastStatusCode: row.last_status_code ?? null,
  lastAttemptAt: row.last_attempt_at ?? null,
  failedDeliveries: Number(row.failure_count ?? 0),
  deliveryCount: Number(row.delivery_count ?? 0),
});

export type WebhookOutput = ReturnType<typeof mapWebhook>;
