import { z } from "zod";

export const projectRoleEnum = z.enum(["admin", "editor", "viewer"]);
export type ProjectRole = z.infer<typeof projectRoleEnum>;

export const paramsMemberSchema = z.object({
  projectId: z.string().uuid(),
});

export const paramsMemberByIdSchema = z.object({
  projectId: z.string().uuid(),
  memberId: z.string().uuid(),
});

export const addMemberSchema = z.object({
  email: z.string().trim().email().min(1),
  role: projectRoleEnum,
});

export const updateMemberRoleSchema = z.object({
  role: projectRoleEnum,
});

export type ProjectMemberRow = {
  id: string;
  project_id: string;
  user_id: string;
  role: string;
  invited_by: string | null;
  created_at: string;
};

export const mapMember = (row: ProjectMemberRow) => ({
  id: row.id,
  projectId: row.project_id,
  userId: row.user_id,
  role: row.role as ProjectRole,
  invitedBy: row.invited_by,
  createdAt: row.created_at,
});

export type ProjectMemberOutput = ReturnType<typeof mapMember>;
