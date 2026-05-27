import { Router } from "express";
import { z } from "zod";
import { buildAdminManifest } from "./adminRuntime.service";
import { fail, ok } from "../../shared/response";
import { ErrorCode } from "../../shared/errorCodes";

export const adminPublicRouter = Router();

const slugSchema = z.string().trim().min(2).max(60);

adminPublicRouter.get("/:slug/manifest", async (req, res, next) => {
  try {
    const slug = slugSchema.parse(req.params.slug);
    const manifest = await buildAdminManifest(slug);
    if (!manifest) {
      return res.status(404).json(fail("Admin paneli bulunamadi.", ErrorCode.NOT_FOUND));
    }
    if (!manifest.project.enabled) {
      return res.status(404).json(fail("Admin paneli aktif degil.", ErrorCode.NOT_FOUND));
    }
    return res.json(ok(manifest));
  } catch (error) {
    return next(error);
  }
});
