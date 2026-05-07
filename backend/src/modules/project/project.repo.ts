import { getDb } from "../../db/sqlite";
import { Project } from "./project.service";

export const projectRepo = {
  async list(): Promise<Project[]> {
    const db = await getDb();
    return db.all<Project[]>("SELECT * FROM projects ORDER BY updated_at DESC");
  },
  async getById(id: string): Promise<Project | null> {
    const db = await getDb();
    const project = await db.get<Project>("SELECT * FROM projects WHERE id = ?", id);
    return project ?? null;
  },
  async insert(project: Project): Promise<void> {
    const db = await getDb();
    await db.run(
      "INSERT INTO projects (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)",
      project.id,
      project.name,
      project.created_at,
      project.updated_at,
    );
  },
  async updateName(id: string, name: string, updatedAt: string): Promise<number> {
    const db = await getDb();
    const result = await db.run("UPDATE projects SET name = ?, updated_at = ? WHERE id = ?", name, updatedAt, id);
    return result.changes ?? 0;
  },
  async remove(id: string): Promise<number> {
    const db = await getDb();
    const result = await db.run("DELETE FROM projects WHERE id = ?", id);
    return result.changes ?? 0;
  },
};
