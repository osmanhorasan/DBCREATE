import { Router } from "express";
import { z } from "zod";
import { createPluginSchema, updatePluginSchema } from "./plugins.schema";
import {
  listPlugins,
  getPlugin,
  createPlugin,
  updatePlugin,
  deletePlugin,
} from "./plugins.service";
import { ok, fail } from "../../shared/response";
import { ErrorCode } from "../../shared/errorCodes";
import { requireProjectRole } from "../project/project.middleware";

const paramsSchema = z.object({
  projectId: z.string().uuid(),
});

const paramsWithIdSchema = z.object({
  projectId: z.string().uuid(),
  pluginId: z.string().uuid(),
});

export const pluginsRouter = Router({ mergeParams: true });

pluginsRouter.get("/", async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const plugins = await listPlugins(projectId);
    return res.json(ok(plugins));
  } catch (error) {
    return next(error);
  }
});

pluginsRouter.get("/:pluginId", async (req, res, next) => {
  try {
    const { projectId, pluginId } = paramsWithIdSchema.parse(req.params);
    const plugin = await getPlugin(projectId, pluginId);
    if (!plugin) return res.status(404).json(fail("Plugin bulunamadi.", ErrorCode.NOT_FOUND));
    return res.json(ok(plugin));
  } catch (error) {
    return next(error);
  }
});

pluginsRouter.post("/", requireProjectRole("admin"), async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const body = createPluginSchema.parse(req.body);
    const plugin = await createPlugin(projectId, body);
    return res.status(201).json(ok(plugin));
  } catch (error) {
    return next(error);
  }
});

pluginsRouter.patch("/:pluginId", requireProjectRole("admin"), async (req, res, next) => {
  try {
    const { projectId, pluginId } = paramsWithIdSchema.parse(req.params);
    const body = updatePluginSchema.parse(req.body);
    const plugin = await updatePlugin(projectId, pluginId, body);
    if (!plugin) return res.status(404).json(fail("Plugin bulunamadi.", ErrorCode.NOT_FOUND));
    return res.json(ok(plugin));
  } catch (error) {
    return next(error);
  }
});

pluginsRouter.delete("/:pluginId", requireProjectRole("admin"), async (req, res, next) => {
  try {
    const { projectId, pluginId } = paramsWithIdSchema.parse(req.params);
    const deleted = await deletePlugin(projectId, pluginId);
    if (!deleted) return res.status(404).json(fail("Plugin bulunamadi.", ErrorCode.NOT_FOUND));
    return res.json(ok({ deleted: true }));
  } catch (error) {
    return next(error);
  }
});
