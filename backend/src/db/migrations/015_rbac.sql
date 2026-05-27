CREATE TABLE IF NOT EXISTS project_members (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK(role IN ('admin', 'editor', 'viewer')),
  invited_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL,
  UNIQUE(project_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_project_members_project_id ON project_members(project_id);
CREATE INDEX IF NOT EXISTS idx_project_members_user_id ON project_members(user_id);

-- Seed existing project owners as admin members
INSERT OR IGNORE INTO project_members (id, project_id, user_id, role, created_at)
  SELECT hex(randomblob(8) || randomblob(8)) & 'ffffffff-ffff-4fff-bfff-ffffffffffff', id, user_id, 'admin', created_at
  FROM projects
  WHERE user_id IS NOT NULL;
