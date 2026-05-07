import { randomUUID } from "node:crypto";
import { projectRepo } from "./project.repo";

export type Project = {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
};

export const listProjects = async (): Promise<Project[]> => {
  return projectRepo.list();
};

export const getProjectById = async (id: string): Promise<Project | null> => {
  return projectRepo.getById(id);
};

export const createProject = async (name: string): Promise<Project> => {
  const now = new Date().toISOString();
  const id = randomUUID();
  const project: Project = {
    id,
    name,
    created_at: now,
    updated_at: now,
  };
  await projectRepo.insert(project);
  return project;
};

export const updateProjectName = async (id: string, name: string): Promise<boolean> => {
  const now = new Date().toISOString();
  const changes = await projectRepo.updateName(id, name, now);
  return changes > 0;
};

export const deleteProject = async (id: string): Promise<boolean> => {
  const changes = await projectRepo.remove(id);
  return changes > 0;
};
