import { getDb } from "../../db/sqlite";
import { Project } from "./project.service";

export type Scope = string | null;

const scopeClause = (scope: Scope) => (scope === null ? "user_id IS NULL" : "user_id = ?");
const scopeArgs = (scope: Scope): unknown[] => (scope === null ? [] : [scope]);

export const projectRepo = {
  async list(scope: Scope): Promise<Project[]> {
    const db = await getDb();
    return db.all<Project[]>(
      `SELECT id, name, created_at, updated_at, user_id FROM projects
       WHERE ${scopeClause(scope)}
       ORDER BY updated_at DESC`,
      ...scopeArgs(scope),
    );
  },
  async getById(id: string, scope: Scope): Promise<Project | null> {
    const db = await getDb();
    const project = await db.get<Project>(
      `SELECT id, name, created_at, updated_at, user_id FROM projects
       WHERE id = ? AND ${scopeClause(scope)}`,
      id,
      ...scopeArgs(scope),
    );
    return project ?? null;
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
    const result = await db.run(
      `UPDATE projects SET name = ?, updated_at = ? WHERE id = ? AND ${scopeClause(scope)}`,
      name,
      updatedAt,
      id,
      ...scopeArgs(scope),
    );
    return result.changes ?? 0;
  },
  async remove(id: string, scope: Scope): Promise<number> {
    const db = await getDb();
    const result = await db.run(
      `DELETE FROM projects WHERE id = ? AND ${scopeClause(scope)}`,
      id,
      ...scopeArgs(scope),
    );
    return result.changes ?? 0;
  },
};
