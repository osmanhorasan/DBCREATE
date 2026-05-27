CREATE TABLE IF NOT EXISTS plugins (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  code TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  hook TEXT NOT NULL CHECK(hook IN ('beforeInsert','afterInsert','beforeUpdate','afterUpdate','beforeDelete','afterDelete','validate')),
  order_num INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_plugins_project_hook ON plugins(project_id, hook);
