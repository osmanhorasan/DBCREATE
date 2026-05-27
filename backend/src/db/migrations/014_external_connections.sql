-- Harici veritabani baglantilari.

CREATE TABLE IF NOT EXISTS external_connections (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  name TEXT NOT NULL,
  db_type TEXT NOT NULL CHECK(db_type IN ('postgresql', 'mysql', 'sqlite')),
  host TEXT,
  port INTEGER,
  database TEXT,
  username TEXT,
  password TEXT,
  ssl_enabled INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_extconn_project ON external_connections(project_id);
