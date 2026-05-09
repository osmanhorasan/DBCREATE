CREATE TABLE IF NOT EXISTS user_table_templates (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  name TEXT NOT NULL,
  description TEXT,
  schema_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_user_table_templates_user_id
  ON user_table_templates(user_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_table_templates_user_name
  ON user_table_templates(IFNULL(user_id, ''), name);
