import { Router } from "express";
import { z } from "zod";
import {
  applyUserTemplateToProject,
  captureSchemaFromTable,
  createUserTemplate,
  deleteUserTemplate,
  listUserTemplates,
  type UserTemplateSchema,
} from "./userTemplates.service";
import { getUserScope } from "../auth/auth.middleware";
import { fail, ok } from "../../shared/response";
import { ErrorCode } from "../../shared/errorCodes";

export const userTemplatesRouter = Router();
export const projectFromUserTemplateRouter = Router({ mergeParams: true });

const columnSchema = z.object({
  name: z.string().trim().min(1).max(120),
  type: z.string().trim().min(1).max(60),
  nullable: z.boolean().optional(),
  isPrimary: z.boolean().optional(),
  isUnique: z.boolean().optional(),
  defaultValue: z.string().nullable().optional(),
  sortOrder: z.number().int().min(0).optional(),
});

const indexSchema = z.object({
  name: z.string().trim().min(1).max(120),
  columnNames: z.array(z.string().trim().min(1)).min(1),
  isUnique: z.boolean().optional(),
});

const schemaInput = z.object({
  columns: z.array(columnSchema).min(1),
  indexes: z.array(indexSchema).default([]),
});

const createBody = z
  .object({
    name: z.string().trim().min(1).max(120),
    description: z.string().trim().max(500).optional().nullable(),
    schema: schemaInput.optional(),
    sourceProjectId: z.string().uuid().optional(),
    sourceTableId: z.string().uuid().optional(),
  })
  .refine(
    (v) => Boolean(v.schema) || (v.sourceProjectId && v.sourceTableId),
    {
      message: "schema veya (sourceProjectId, sourceTableId) gerekli.",
    },
  );

const idParam = z.object({ templateId: z.string().uuid() });

userTemplatesRouter.get("/", async (req, res, next) => {
  try {
    const scope = getUserScope(req);
    const data = await listUserTemplates(scope);
    return res.json(ok(data));
  } catch (error) {
    return next(error);
  }
});

userTemplatesRouter.post("/", async (req, res, next) => {
  try {
    const scope = getUserScope(req);
    const body = createBody.parse(req.body);

    let schema: UserTemplateSchema | null = body.schema ?? null;
    if (!schema && body.sourceProjectId && body.sourceTableId) {
      schema = await captureSchemaFromTable(body.sourceProjectId, body.sourceTableId);
      if (!schema) {
        return res.status(404).json(fail("Kaynak tablo bulunamadi.", ErrorCode.NOT_FOUND));
      }
    }
    if (!schema) {
      return res.status(400).json(fail("Sema bilgisi eksik.", ErrorCode.VALIDATION));
    }

    const result = await createUserTemplate(scope, {
      name: body.name,
      description: body.description ?? null,
      schema,
    });
    if (!result.ok) {
      return res.status(409).json(fail("Ayni isimli sablon mevcut.", ErrorCode.CONFLICT));
    }
    return res.status(201).json(ok(result.data));
  } catch (error) {
    return next(error);
  }
});

userTemplatesRouter.delete("/:templateId", async (req, res, next) => {
  try {
    const { templateId } = idParam.parse(req.params);
    const scope = getUserScope(req);
    const deleted = await deleteUserTemplate(scope, templateId);
    if (!deleted) return res.status(404).json(fail("Sablon bulunamadi.", ErrorCode.NOT_FOUND));
    return res.json(ok(null));
  } catch (error) {
    return next(error);
  }
});

const applyParams = z.object({
  projectId: z.string().uuid(),
  templateId: z.string().uuid(),
});

const applyBody = z.object({
  name: z.string().trim().min(1).max(120),
});

projectFromUserTemplateRouter.post(
  "/:templateId",
  async (req, res, next) => {
    try {
      const { projectId, templateId } = applyParams.parse(req.params);
      const body = applyBody.parse(req.body);
      const scope = getUserScope(req);
      const result = await applyUserTemplateToProject(
        scope,
        projectId,
        templateId,
        body.name,
      );
      if (!result.ok) {
        if (result.reason === "project_not_found") {
          return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));
        }
        if (result.reason === "template_not_found") {
          return res.status(404).json(fail("Sablon bulunamadi.", ErrorCode.NOT_FOUND));
        }
        return res.status(409).json(fail("Ayni isimli tablo zaten var.", ErrorCode.CONFLICT));
      }
      return res.status(201).json(ok(result.data));
    } catch (error) {
      return next(error);
    }
  },
);
