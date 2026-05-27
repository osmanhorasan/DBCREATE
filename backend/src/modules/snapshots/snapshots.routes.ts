import { Router } from "express";
import { z } from "zod";
import {
  createSnapshot,
  deleteSnapshot,
  diffSnapshots,
  getSnapshot,
  listSnapshots,
  restoreSnapshot,
} from "./snapshots.service";
import { getUserScope } from "../auth/auth.middleware";
import { fail, ok } from "../../shared/response";
import { ErrorCode } from "../../shared/errorCodes";
import { requireProjectRole } from "../project/project.middleware";

export const snapshotsRouter = Router({ mergeParams: true });

const paramsProject = z.object({ projectId: z.string().uuid() });
const paramsSnapshot = z.object({
  projectId: z.string().uuid(),
  snapshotId: z.string().uuid(),
});

const createBody = z.object({
  name: z.string().trim().min(1).max(120),
});

const restoreBody = z.object({
  newName: z.string().trim().min(1).max(120).optional(),
});

snapshotsRouter.get("/", async (req, res, next) => {
  try {
    const { projectId } = paramsProject.parse(req.params);
    const data = await listSnapshots(projectId);
    return res.json(ok(data));
  } catch (error) {
    return next(error);
  }
});

snapshotsRouter.post("/", requireProjectRole("admin", "editor"), async (req, res, next) => {
  try {
    const { projectId } = paramsProject.parse(req.params);
    const body = createBody.parse(req.body);
    const scope = getUserScope(req);
    const result = await createSnapshot(projectId, scope, body.name);
    if (!result.ok) {
      return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));
    }
    return res.status(201).json(ok(result.data));
  } catch (error) {
    return next(error);
  }
});

snapshotsRouter.get("/:snapshotId", async (req, res, next) => {
  try {
    const { projectId, snapshotId } = paramsSnapshot.parse(req.params);
    const snap = await getSnapshot(projectId, snapshotId);
    if (!snap) return res.status(404).json(fail("Snapshot bulunamadi.", ErrorCode.NOT_FOUND));
    return res.json(ok(snap));
  } catch (error) {
    return next(error);
  }
});

snapshotsRouter.delete("/:snapshotId", requireProjectRole("admin", "editor"), async (req, res, next) => {
  try {
    const { projectId, snapshotId } = paramsSnapshot.parse(req.params);
    const deleted = await deleteSnapshot(projectId, snapshotId);
    if (!deleted) return res.status(404).json(fail("Snapshot bulunamadi.", ErrorCode.NOT_FOUND));
    return res.json(ok(null));
  } catch (error) {
    return next(error);
  }
});

const diffQuery = z.object({
  compareTo: z.union([z.string().uuid(), z.literal("current")]).default("current"),
  dialect: z.enum(["sqlite", "postgres", "mysql"]).default("sqlite"),
});

snapshotsRouter.get("/:snapshotId/diff", async (req, res, next) => {
  try {
    const { projectId, snapshotId } = paramsSnapshot.parse(req.params);
    const query = diffQuery.parse(req.query);
    const scope = getUserScope(req);
    const result = await diffSnapshots(
      projectId,
      scope,
      snapshotId,
      query.compareTo,
      query.dialect,
    );
    if (!result.ok) {
      if (result.reason === "snapshot_not_found") {
        return res.status(404).json(fail("Snapshot bulunamadi.", ErrorCode.NOT_FOUND));
      }
      return res.status(404).json(fail("Proje bulunamadi.", ErrorCode.NOT_FOUND));
    }
    return res.json(ok(result.data));
  } catch (error) {
    return next(error);
  }
});

snapshotsRouter.post("/:snapshotId/restore", requireProjectRole("admin", "editor"), async (req, res, next) => {
  try {
    const { projectId, snapshotId } = paramsSnapshot.parse(req.params);
    const body = restoreBody.parse(req.body ?? {});
    const scope = getUserScope(req);
    const result = await restoreSnapshot(projectId, snapshotId, scope, body.newName);
    if (!result.ok) {
      if (result.reason === "snapshot_not_found") {
        return res.status(404).json(fail("Snapshot bulunamadi.", ErrorCode.NOT_FOUND));
      }
      return res.status(400).json(fail("Snapshot geri yuklenemedi.", ErrorCode.VALIDATION));
    }
    return res.status(201).json(ok(result.data));
  } catch (error) {
    return next(error);
  }
});
