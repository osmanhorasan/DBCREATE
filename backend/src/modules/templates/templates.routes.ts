import { Router } from "express";
import { z } from "zod";
import { listTemplates, TEMPLATES } from "./templates.catalog";
import { restoreBackup } from "../backup/backup.service";
import { getUserScope } from "../auth/auth.middleware";
import { fail, ok } from "../../shared/response";
import { ErrorCode } from "../../shared/errorCodes";

export const templatesRouter = Router();

templatesRouter.get("/", (_req, res) => {
  res.json(ok(listTemplates()));
});

const fromTemplateSchema = z.object({
  template: z.string().trim().min(1),
  name: z.string().trim().min(1).max(120),
});

templatesRouter.post("/projects/from-template", async (req, res, next) => {
  try {
    const body = fromTemplateSchema.parse(req.body);
    const tpl = TEMPLATES[body.template];
    if (!tpl) {
      return res.status(404).json(fail("Sablon bulunamadi.", ErrorCode.NOT_FOUND));
    }
    const payload = tpl.build();
    const scope = getUserScope(req);
    const result = await restoreBackup(payload, scope, body.name);
    if (!result.ok) {
      return res.status(400).json(fail("Sablon yuklenemedi.", ErrorCode.VALIDATION));
    }
    return res.status(201).json(ok(result.data));
  } catch (error) {
    return next(error);
  }
});
