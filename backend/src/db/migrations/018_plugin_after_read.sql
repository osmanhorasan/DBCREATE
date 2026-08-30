-- afterRead hook'unu CHECK listesine ekle (SQLite ALTER CHECK yok).

CREATE TABLE IF NOT EXISTS plugins_018 (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  code TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  hook TEXT NOT NULL CHECK(hook IN (
    'beforeInsert','afterInsert','beforeUpdate','afterUpdate',
    'beforeDelete','afterDelete','validate','afterRead'
  )),
  order_num INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

INSERT INTO plugins_018
  SELECT id, project_id, name, description, code, active, hook, order_num, created_at, updated_at
  FROM plugins;

DROP TABLE plugins;
ALTER TABLE plugins_018 RENAME TO plugins;

CREATE INDEX IF NOT EXISTS idx_plugins_project_hook ON plugins(project_id, hook);
