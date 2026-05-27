import { randomUUID } from "node:crypto";
import { getDb } from "../../db/sqlite";
import { projectRepo, Scope } from "./project.repo";

export type Project = {
  id: string;
  name: string;
  user_id: string | null;
  created_at: string;
  updated_at: string;
};

export const listProjects = async (scope: Scope): Promise<Project[]> => {
  return projectRepo.list(scope);
};

export const getProjectById = async (id: string, scope: Scope): Promise<Project | null> => {
  return projectRepo.getById(id, scope);
};

export const createProject = async (name: string, scope: Scope): Promise<Project> => {
  const now = new Date().toISOString();
  const id = randomUUID();
  const project: Project = {
    id,
    name,
    user_id: scope,
    created_at: now,
    updated_at: now,
  };
  await projectRepo.insert(project);

  if (scope !== null) {
    const db = await getDb();
    const memberId = randomUUID();
    await db.run(
      "INSERT INTO project_members (id, project_id, user_id, role, created_at) VALUES (?, ?, ?, 'admin', ?)",
      memberId, id, scope, now,
    );
  }

  return project;
};

export const updateProjectName = async (id: string, name: string, scope: Scope): Promise<boolean> => {
  const now = new Date().toISOString();
  const changes = await projectRepo.updateName(id, name, now, scope);
  return changes > 0;
};

export const deleteProject = async (id: string, scope: Scope): Promise<boolean> => {
  const changes = await projectRepo.remove(id, scope);
  return changes > 0;
};
