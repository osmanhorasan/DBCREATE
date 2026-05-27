import { Router } from "express";
import { z } from "zod";
import {
  createWebhook,
  deleteWebhook,
  getWebhook,
  listWebhookLogs,
  listWebhooks,
  updateWebhook,
} from "./webhooks.service";
import {
  createWebhookSchema,
  paramsWebhookByIdSchema,
  paramsWebhookSchema,
  updateWebhookSchema,
} from "./webhooks.schema";
import { fail, ok } from "../../shared/response";
import { ErrorCode } from "../../shared/errorCodes";
import { requireProjectRole } from "../project/project.middleware";

export const webhooksRouter = Router({ mergeParams: true });

webhooksRouter.get("/", async (req, res, next) => {
  try {
    const { projectId } = paramsWebhookSchema.parse(req.params);
    const data = await listWebhooks(projectId);
    return res.json(ok(data));
  } catch (error) {
    return next(error);
  }
});

webhooksRouter.post("/", requireProjectRole("admin", "editor"), async (req, res, next) => {
  try {
    const { projectId } = paramsWebhookSchema.parse(req.params);
    const body = createWebhookSchema.parse(req.body);
    const data = await createWebhook(projectId, body);
    return res.status(201).json(ok(data));
  } catch (error) {
    return next(error);
  }
});

webhooksRouter.get("/:webhookId", async (req, res, next) => {
  try {
    const { projectId, webhookId } = paramsWebhookByIdSchema.parse(req.params);
    const data = await getWebhook(projectId, webhookId);
    if (!data) return res.status(404).json(fail("Webhook bulunamadi.", ErrorCode.NOT_FOUND));
    return res.json(ok(data));
  } catch (error) {
    return next(error);
  }
});

webhooksRouter.patch("/:webhookId", requireProjectRole("admin", "editor"), async (req, res, next) => {
  try {
    const { projectId, webhookId } = paramsWebhookByIdSchema.parse(req.params);
    const body = updateWebhookSchema.parse(req.body);
    const data = await updateWebhook(projectId, webhookId, body);
    if (!data) return res.status(404).json(fail("Webhook bulunamadi.", ErrorCode.NOT_FOUND));
    return res.json(ok(data));
  } catch (error) {
    return next(error);
  }
});

webhooksRouter.delete("/:webhookId", requireProjectRole("admin", "editor"), async (req, res, next) => {
  try {
    const { projectId, webhookId } = paramsWebhookByIdSchema.parse(req.params);
    const deleted = await deleteWebhook(projectId, webhookId);
    if (!deleted) return res.status(404).json(fail("Webhook bulunamadi.", ErrorCode.NOT_FOUND));
    return res.json(ok(null));
  } catch (error) {
    return next(error);
  }
});

const logsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

webhooksRouter.get("/:webhookId/logs", async (req, res, next) => {
  try {
    const { projectId, webhookId } = paramsWebhookByIdSchema.parse(req.params);
    const webhook = await getWebhook(projectId, webhookId);
    if (!webhook) return res.status(404).json(fail("Webhook bulunamadi.", ErrorCode.NOT_FOUND));
    const query = logsQuerySchema.parse(req.query);
    const result = await listWebhookLogs(webhookId, query.limit, query.offset);
    return res.json(ok({ logs: result.rows, total: result.total }));
  } catch (error) {
    return next(error);
  }
});
