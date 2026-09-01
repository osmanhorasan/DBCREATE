import { randomUUID } from "node:crypto";
import { getDb } from "../../db/sqlite";
import { logger } from "../../shared/logger";
import {
  type WebhookEvent,
  type WebhookRow,
  type WebhookLogRow,
  mapWebhook,
  type WebhookOutput,
} from "./webhooks.schema";

const WEBHOOK_SELECT = `SELECT w.*,
  (SELECT error FROM webhook_logs WHERE webhook_id = w.id ORDER BY created_at DESC LIMIT 1) AS last_error,
  (SELECT status_code FROM webhook_logs WHERE webhook_id = w.id ORDER BY created_at DESC LIMIT 1) AS last_status_code,
  (SELECT created_at FROM webhook_logs WHERE webhook_id = w.id ORDER BY created_at DESC LIMIT 1) AS last_attempt_at,
  (SELECT COUNT(*) FROM webhook_logs WHERE webhook_id = w.id AND (error IS NOT NULL OR status_code IS NULL OR status_code >= 400)) AS failure_count,
  (SELECT COUNT(*) FROM webhook_logs WHERE webhook_id = w.id) AS delivery_count
FROM webhooks w`;

export const listWebhooks = async (projectId: string): Promise<WebhookOutput[]> => {
  const db = await getDb();
  const rows = await db.all<WebhookRow[]>(
    `${WEBHOOK_SELECT} WHERE w.project_id = ? ORDER BY w.created_at DESC`,
    projectId,
  );
  return rows.map(mapWebhook);
};

export const getWebhook = async (projectId: string, webhookId: string): Promise<WebhookOutput | null> => {
  const db = await getDb();
  const row = await db.get<WebhookRow>(
    `${WEBHOOK_SELECT} WHERE w.id = ? AND w.project_id = ?`,
    webhookId,
    projectId,
  );
  return row ? mapWebhook(row) : null;
};

export const createWebhook = async (
  projectId: string,
  input: {
    tableId?: string | null | undefined;
    name: string;
    url: string;
    events: WebhookEvent[];
    secret?: string | undefined;
    active?: boolean | undefined;
  },
): Promise<WebhookOutput> => {
  const db = await getDb();
  const id = randomUUID();
  const now = new Date().toISOString();
  const active = input.active ?? true;
  await db.run(
    `INSERT INTO webhooks (id, project_id, table_id, name, url, events, secret, active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    projectId,
    input.tableId ?? null,
    input.name,
    input.url,
    JSON.stringify(input.events),
    input.secret ?? null,
    active ? 1 : 0,
    now,
    now,
  );
  return getWebhook(projectId, id) as Promise<WebhookOutput>;
};

export const updateWebhook = async (
  projectId: string,
  webhookId: string,
  input: {
    name?: string | undefined;
    url?: string | undefined;
    events?: WebhookEvent[] | undefined;
    secret?: string | null | undefined;
    active?: boolean | undefined;
  },
): Promise<WebhookOutput | null> => {
  const existing = await getWebhook(projectId, webhookId);
  if (!existing) return null;

  const db = await getDb();
  const now = new Date().toISOString();
  const name = input.name ?? existing.name;
  const url = input.url ?? existing.url;
  const events = input.events ?? existing.events;
  const secret = input.secret !== undefined ? input.secret : existing.secret;
  const active = input.active ?? existing.active;

  await db.run(
    `UPDATE webhooks SET name = ?, url = ?, events = ?, secret = ?, active = ?, updated_at = ?
     WHERE id = ? AND project_id = ?`,
    name,
    url,
    JSON.stringify(events),
    secret,
    active ? 1 : 0,
    now,
    webhookId,
    projectId,
  );

  return getWebhook(projectId, webhookId);
};

export const deleteWebhook = async (projectId: string, webhookId: string): Promise<boolean> => {
  const db = await getDb();
  const result = await db.run(
    "DELETE FROM webhooks WHERE id = ? AND project_id = ?",
    webhookId,
    projectId,
  );
  return (result.changes ?? 0) > 0;
};

export const listWebhookLogs = async (
  webhookId: string,
  limit = 50,
  offset = 0,
): Promise<{ rows: WebhookLogRow[]; total: number }> => {
  const db = await getDb();
  const totalRow = await db.get<{ total: number }>(
    "SELECT COUNT(*) AS total FROM webhook_logs WHERE webhook_id = ?",
    webhookId,
  );
  const rows = await db.all<WebhookLogRow[]>(
    "SELECT * FROM webhook_logs WHERE webhook_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?",
    webhookId,
    limit,
    offset,
  );
  return { rows, total: totalRow?.total ?? 0 };
};

type WebhookPayload = {
  event: WebhookEvent;
  tableId: string;
  rowId: string;
  data: Record<string, unknown> | null;
  previousData?: Record<string, unknown>;
  timestamp: string;
};

export const fireWebhooks = async (
  projectId: string,
  tableId: string,
  event: WebhookEvent,
  payload: WebhookPayload,
): Promise<void> => {
  try {
    const db = await getDb();
    const hooks = await db.all<WebhookRow[]>(
      `SELECT * FROM webhooks
       WHERE project_id = ? AND active = 1
         AND (table_id IS NULL OR table_id = ?)
         AND json_valid(events)`,
      projectId,
      tableId,
    );

    for (const hook of hooks) {
      const eventList = JSON.parse(hook.events) as string[];
      if (!eventList.includes(event)) continue;

      void fireSingle(hook, payload);
    }
  } catch (error) {
    logger.error({ err: error, projectId, tableId, event }, "webhook-fire-error");
  }
};

const fireSingle = async (hook: WebhookRow, payload: WebhookPayload): Promise<void> => {
  const logId = randomUUID();
  const body = JSON.stringify(payload);
  const headers: Record<string, string> = { "Content-Type": "application/json" };

  if (hook.secret) {
    headers["X-Webhook-Secret"] = hook.secret;
  }

  try {
    const response = await fetch(hook.url, {
      method: "POST",
      headers,
      body,
      signal: AbortSignal.timeout(10000),
    });

    const responseBody = await response.text();
    await logWebhookResult(logId, hook.id, payload.event, hook.url, response.status, body, responseBody, null);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    await logWebhookResult(logId, hook.id, payload.event, hook.url, null, body, null, message);
  }
};

const logWebhookResult = async (
  id: string,
  webhookId: string,
  event: string,
  url: string,
  statusCode: number | null,
  requestBody: string,
  responseBody: string | null,
  error: string | null,
): Promise<void> => {
  try {
    const db = await getDb();
    await db.run(
      `INSERT INTO webhook_logs (id, webhook_id, event, url, status_code, request_body, response_body, error, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      webhookId,
      event,
      url,
      statusCode,
      requestBody,
      responseBody,
      error,
      new Date().toISOString(),
    );
  } catch (logError) {
    logger.error({ err: logError, webhookId }, "webhook-log-write-error");
  }
};
