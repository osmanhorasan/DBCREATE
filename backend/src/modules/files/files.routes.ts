import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { resolveMaxUploadBytes } from "@dbcreate/runtime-core";
import { fail, ok } from "../../shared/response";
import { ErrorCode } from "../../shared/errorCodes";
import { requireProjectRole } from "../project/project.middleware";
import { getStoredFile, saveUploadedFile } from "./files.service";

const paramsProjectSchema = z.object({
  projectId: z.string().uuid(),
});

const paramsFileSchema = z.object({
  projectId: z.string().uuid(),
  fileId: z.string().uuid(),
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: resolveMaxUploadBytes(process.env.MAX_UPLOAD_BYTES) },
});

const handleUpload = (req: Request, res: Response, next: NextFunction) => {
  upload.single("file")(req, res, (err: unknown) => {
    if (
      err &&
      typeof err === "object" &&
      "code" in err &&
      (err as { code: string }).code === "LIMIT_FILE_SIZE"
    ) {
      const maxMb = Math.floor(resolveMaxUploadBytes(process.env.MAX_UPLOAD_BYTES) / (1024 * 1024));
      return res
        .status(400)
        .json(fail(`Dosya ${maxMb} MB sinirini asiyor.`, ErrorCode.VALIDATION));
    }
    return next(err as Error | undefined);
  });
};

export const filesRouter = Router({ mergeParams: true });

filesRouter.post("/", requireProjectRole("admin", "editor"), handleUpload, async (req, res, next) => {
  try {
    const { projectId } = paramsProjectSchema.parse(req.params);
    const file = req.file;
    if (!file) {
      return res.status(400).json(fail("Dosya gerekli (alan adi: file).", ErrorCode.VALIDATION));
    }
    const result = await saveUploadedFile(projectId, {
      buffer: file.buffer,
      originalName: file.originalname || "file",
      mime: file.mimetype || "application/octet-stream",
    });
    if (!result.ok) {
      return res.status(result.status).json(fail(result.error, ErrorCode.VALIDATION));
    }
    return res.status(201).json(ok(result.file));
  } catch (error) {
    return next(error);
  }
});

filesRouter.get("/:fileId", async (req, res, next) => {
  try {
    const { projectId, fileId } = paramsFileSchema.parse(req.params);
    const stored = await getStoredFile(projectId, fileId);
    if (!stored) {
      return res.status(404).json(fail("Dosya bulunamadi.", ErrorCode.NOT_FOUND));
    }
    res.setHeader("Content-Type", stored.file.mime);
    res.setHeader("Content-Length", String(stored.bytes.length));
    res.setHeader(
      "Content-Disposition",
      `inline; filename="${encodeURIComponent(stored.file.originalName)}"`,
    );
    res.setHeader("Cache-Control", "private, max-age=86400");
    return res.status(200).send(stored.bytes);
  } catch (error) {
    return next(error);
  }
});
