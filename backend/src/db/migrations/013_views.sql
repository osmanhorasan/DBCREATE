-- Kaydedilmis search query'leri (goruntuler).

CREATE TABLE IF NOT EXISTS views (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  name TEXT NOT NULL,
  table_id TEXT,
  filter_json TEXT,
  sort_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (table_id) REFERENCES tables_meta(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_views_project ON views(project_id);
