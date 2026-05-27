import { Router } from "express";
import { z } from "zod";
import { createViewSchema, updateViewSchema, paramsViewsSchema, paramsViewByIdSchema } from "./views.schema";
import { listViews, getView, createView, updateView, deleteView, executeView } from "./views.service";
import { fail, ok } from "../../shared/response";
import { ErrorCode } from "../../shared/errorCodes";
import { requireProjectRole } from "../project/project.middleware";

export const viewsRouter = Router({ mergeParams: true });

viewsRouter.get("/", async (req, res, next) => {
  try {
    const { projectId } = paramsViewsSchema.parse(req.params);
    const data = await listViews(projectId);
    return res.json(ok(data));
  } catch (error) {
    return next(error);
  }
});

viewsRouter.post("/", requireProjectRole("admin", "editor"), async (req, res, next) => {
  try {
    const { projectId } = paramsViewsSchema.parse(req.params);
    const body = createViewSchema.parse(req.body);
    const view = await createView(projectId, body);
    return res.status(201).json(ok(view));
  } catch (error) {
    return next(error);
  }
});

viewsRouter.get("/:viewId", async (req, res, next) => {
  try {
    const { projectId, viewId } = paramsViewByIdSchema.parse(req.params);
    const view = await getView(projectId, viewId);
    if (!view) return res.status(404).json(fail("Goruntu bulunamadi.", ErrorCode.NOT_FOUND));
    return res.json(ok(view));
  } catch (error) {
    return next(error);
  }
});

viewsRouter.patch("/:viewId", requireProjectRole("admin", "editor"), async (req, res, next) => {
  try {
    const { projectId, viewId } = paramsViewByIdSchema.parse(req.params);
    const body = updateViewSchema.parse(req.body);
    const view = await updateView(projectId, viewId, body);
    if (!view) return res.status(404).json(fail("Goruntu bulunamadi.", ErrorCode.NOT_FOUND));
    return res.json(ok(view));
  } catch (error) {
    return next(error);
  }
});

viewsRouter.delete("/:viewId", requireProjectRole("admin", "editor"), async (req, res, next) => {
  try {
    const { projectId, viewId } = paramsViewByIdSchema.parse(req.params);
    const deleted = await deleteView(projectId, viewId);
    if (!deleted) return res.status(404).json(fail("Goruntu bulunamadi.", ErrorCode.NOT_FOUND));
    return res.json(ok({ deleted: true }));
  } catch (error) {
    return next(error);
  }
});

viewsRouter.get("/:viewId/rows", async (req, res, next) => {
  try {
    const { projectId, viewId } = paramsViewByIdSchema.parse(req.params);
    const query = z.object({
      limit: z.coerce.number().int().min(1).max(1000).optional(),
      offset: z.coerce.number().int().min(0).optional(),
    }).parse(req.query);
    const result = await executeView(projectId, viewId, query.limit ?? 50, query.offset ?? 0);
    if (!result) return res.status(404).json(fail("Goruntu bulunamadi.", ErrorCode.NOT_FOUND));
    if ("ok" in result && !result.ok) {
      return res.status(404).json(fail("Tablo bulunamadi.", ErrorCode.NOT_FOUND));
    }
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});
