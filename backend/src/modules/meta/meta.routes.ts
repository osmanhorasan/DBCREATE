import { Router } from "express";
import { z } from "zod";
import { listSupportedTypes } from "../export/export.service";

const metaQuerySchema = z.object({
  dialect: z.enum(["mysql", "postgres", "sqlite"]).default("sqlite"),
});

export const metaRouter = Router();
const relationActions = ["NO ACTION", "RESTRICT", "CASCADE", "SET NULL", "SET DEFAULT"] as const;

metaRouter.get("/types", (req, res, next) => {
  try {
    const query = metaQuerySchema.parse(req.query);
    const data = listSupportedTypes(query.dialect);
    return res.json({ ok: true, dialect: query.dialect, data });
  } catch (error) {
    return next(error);
  }
});

metaRouter.get("/relation-actions", (_req, res) => {
  return res.json({ ok: true, data: relationActions });
});
