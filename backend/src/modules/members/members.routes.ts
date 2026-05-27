import { Router } from "express";
import {
  addMemberSchema,
  paramsMemberSchema,
  paramsMemberByIdSchema,
  updateMemberRoleSchema,
} from "./members.schema";
import {
  listMembers,
  getMember,
  addMember,
  updateMemberRole,
  removeMember,
} from "./members.service";
import { fail, ok } from "../../shared/response";
import { ErrorCode } from "../../shared/errorCodes";
import { requireProjectRole } from "../project/project.middleware";

export const membersRouter = Router({ mergeParams: true });

membersRouter.get("/", async (req, res, next) => {
  try {
    const { projectId } = paramsMemberSchema.parse(req.params);
    const data = await listMembers(projectId);
    return res.json(ok(data));
  } catch (error) {
    return next(error);
  }
});

membersRouter.post("/", requireProjectRole("admin"), async (req, res, next) => {
  try {
    const { projectId } = paramsMemberSchema.parse(req.params);
    const body = addMemberSchema.parse(req.body);
    const result = await addMember(projectId, req.user?.id ?? null, body);
    if (!result.ok) return res.status(400).json(fail(result.error, ErrorCode.VALIDATION));
    return res.status(201).json(ok(result.data));
  } catch (error) {
    return next(error);
  }
});

membersRouter.get("/:memberId", async (req, res, next) => {
  try {
    const { projectId, memberId } = paramsMemberByIdSchema.parse(req.params);
    const data = await getMember(projectId, memberId);
    if (!data) return res.status(404).json(fail("Uye bulunamadi.", ErrorCode.NOT_FOUND));
    return res.json(ok(data));
  } catch (error) {
    return next(error);
  }
});

membersRouter.patch("/:memberId", requireProjectRole("admin"), async (req, res, next) => {
  try {
    const { projectId, memberId } = paramsMemberByIdSchema.parse(req.params);
    const { role } = updateMemberRoleSchema.parse(req.body);
    const data = await updateMemberRole(projectId, memberId, role);
    if (!data) return res.status(404).json(fail("Uye bulunamadi.", ErrorCode.NOT_FOUND));
    return res.json(ok(data));
  } catch (error) {
    return next(error);
  }
});

membersRouter.delete("/:memberId", requireProjectRole("admin"), async (req, res, next) => {
  try {
    const { projectId, memberId } = paramsMemberByIdSchema.parse(req.params);
    const deleted = await removeMember(projectId, memberId);
    if (!deleted) return res.status(404).json(fail("Uye bulunamadi.", ErrorCode.NOT_FOUND));
    return res.json(ok({ deleted: true }));
  } catch (error) {
    return next(error);
  }
});
