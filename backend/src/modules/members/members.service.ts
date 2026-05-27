import { randomUUID } from "node:crypto";
import { getDb } from "../../db/sqlite";
import { authRepo } from "../auth/auth.repo";
import type { ProjectMemberRow, ProjectMemberOutput, ProjectRole } from "./members.schema";
import { mapMember } from "./members.schema";

export const listMembers = async (projectId: string): Promise<ProjectMemberOutput[]> => {
  const db = await getDb();
  const rows: ProjectMemberRow[] = await db.all(
    "SELECT * FROM project_members WHERE project_id = ? ORDER BY created_at DESC",
    projectId,
  );
  return rows.map(mapMember);
};

export const getMember = async (projectId: string, memberId: string): Promise<ProjectMemberOutput | null> => {
  const db = await getDb();
  const row: ProjectMemberRow | undefined = await db.get(
    "SELECT * FROM project_members WHERE id = ? AND project_id = ?",
    memberId,
    projectId,
  );
  return row ? mapMember(row) : null;
};

export const getMemberByUser = async (projectId: string, userId: string): Promise<ProjectMemberOutput | null> => {
  const db = await getDb();
  const row: ProjectMemberRow | undefined = await db.get(
    "SELECT * FROM project_members WHERE project_id = ? AND user_id = ?",
    projectId,
    userId,
  );
  return row ? mapMember(row) : null;
};

export const addMember = async (
  projectId: string,
  invitedBy: string | null,
  input: { email: string; role: ProjectRole },
): Promise<{ ok: false; error: string } | { ok: true; data: ProjectMemberOutput }> => {
  const user = await authRepo.findUserByEmail(input.email);
  if (!user) return { ok: false, error: "Kullanici bulunamadi." };

  const existing = await getMemberByUser(projectId, user.id);
  if (existing) return { ok: false, error: "Kullanici zaten projeye ekli." };

  const db = await getDb();
  const id = randomUUID();
  const now = new Date().toISOString();
  await db.run(
    "INSERT INTO project_members (id, project_id, user_id, role, invited_by, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    id,
    projectId,
    user.id,
    input.role,
    invitedBy,
    now,
  );
  return { ok: true, data: (await getMember(projectId, id))! };
};

export const updateMemberRole = async (
  projectId: string,
  memberId: string,
  role: ProjectRole,
): Promise<ProjectMemberOutput | null> => {
  const db = await getDb();
  const existing = await getMember(projectId, memberId);
  if (!existing) return null;

  await db.run(
    "UPDATE project_members SET role = ? WHERE id = ? AND project_id = ?",
    role,
    memberId,
    projectId,
  );
  return getMember(projectId, memberId);
};

export const removeMember = async (projectId: string, memberId: string): Promise<boolean> => {
  const db = await getDb();
  const result = await db.run(
    "DELETE FROM project_members WHERE id = ? AND project_id = ?",
    memberId,
    projectId,
  );
  return (result.changes ?? 0) > 0;
};
