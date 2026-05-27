import { getDb } from "../../db/sqlite";
import { Project } from "./project.service";

export type Scope = string | null;

export const projectRepo = {
  async list(scope: Scope): Promise<Project[]> {
    const db = await getDb();
    if (scope === null) {
      return db.all<Project[]>(
        "SELECT id, name, created_at, updated_at, user_id FROM projects WHERE user_id IS NULL ORDER BY updated_at DESC",
      );
    }
    return db.all<Project[]>(
      `SELECT DISTINCT p.id, p.name, p.created_at, p.updated_at, p.user_id FROM projects p
       LEFT JOIN project_members pm ON pm.project_id = p.id
       WHERE p.user_id = ? OR pm.user_id = ?
       ORDER BY p.updated_at DESC`,
      scope, scope,
    );
  },
  async getById(id: string, scope: Scope): Promise<Project | null> {
    const db = await getDb();
    if (scope === null) {
      return (await db.get<Project>(
        "SELECT id, name, created_at, updated_at, user_id FROM projects WHERE id = ? AND user_id IS NULL",
        id,
      )) ?? null;
    }
    return (await db.get<Project>(
      `SELECT p.id, p.name, p.created_at, p.updated_at, p.user_id FROM projects p
       LEFT JOIN project_members pm ON pm.project_id = p.id
       WHERE p.id = ? AND (p.user_id = ? OR pm.user_id = ?)`,
      id, scope, scope,
    )) ?? null;
  },
  async getRole(projectId: string, userId: string): Promise<string | null> {
    const db = await getDb();
    const project = await db.get<{ user_id: string | null }>(
      "SELECT user_id FROM projects WHERE id = ?",
      projectId,
    );
    if (!project) return null;
    if (project.user_id === userId) return "admin";
    const member = await db.get<{ role: string }>(
      "SELECT role FROM project_members WHERE project_id = ? AND user_id = ?",
      projectId, userId,
    );
    return member?.role ?? null;
  },
  async insert(project: Project): Promise<void> {
    const db = await getDb();
    await db.run(
      "INSERT INTO projects (id, name, created_at, updated_at, user_id) VALUES (?, ?, ?, ?, ?)",
      project.id,
      project.name,
      project.created_at,
      project.updated_at,
      project.user_id,
    );
  },
  async updateName(id: string, name: string, updatedAt: string, scope: Scope): Promise<number> {
    const db = await getDb();
    if (scope === null) {
      const result = await db.run(
        "UPDATE projects SET name = ?, updated_at = ? WHERE id = ? AND user_id IS NULL",
        name, updatedAt, id,
      );
      return result.changes ?? 0;
    }
    const result = await db.run(
      `UPDATE projects SET name = ?, updated_at = ? WHERE id = ? AND (user_id = ? OR id IN (SELECT project_id FROM project_members WHERE project_id = ? AND user_id = ? AND role = 'admin'))`,
      name, updatedAt, id, scope, id, scope,
    );
    return result.changes ?? 0;
  },
  async remove(id: string, scope: Scope): Promise<number> {
    const db = await getDb();
    if (scope === null) {
      const result = await db.run(
        "DELETE FROM projects WHERE id = ? AND user_id IS NULL",
        id,
      );
      return result.changes ?? 0;
    }
    const result = await db.run(
      `DELETE FROM projects WHERE id = ? AND (user_id = ? OR id IN (SELECT project_id FROM project_members WHERE project_id = ? AND user_id = ? AND role = 'admin'))`,
      id, scope, id, scope,
    );
    return result.changes ?? 0;
  },
};
