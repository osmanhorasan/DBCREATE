-- Column bazli validasyon kurallari.

CREATE TABLE IF NOT EXISTS column_validations (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  table_id TEXT NOT NULL,
  column_id TEXT NOT NULL,
  rule_type TEXT NOT NULL CHECK(rule_type IN ('regex','min','max','enum','email','url')),
  rule_value TEXT NOT NULL,
  error_message TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (table_id) REFERENCES tables_meta(id) ON DELETE CASCADE,
  FOREIGN KEY (column_id) REFERENCES columns_meta(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_colval_column ON column_validations(column_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_colval_unique ON column_validations(column_id, rule_type);
