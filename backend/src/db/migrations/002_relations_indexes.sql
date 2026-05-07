CREATE TABLE IF NOT EXISTS indexes_meta (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  table_id TEXT NOT NULL,
  name TEXT NOT NULL,
  column_ids_json TEXT NOT NULL,
  is_unique INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(table_id, name),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (table_id) REFERENCES tables_meta(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS relations_meta (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  source_table_id TEXT NOT NULL,
  source_column_id TEXT NOT NULL,
  target_table_id TEXT NOT NULL,
  target_column_id TEXT NOT NULL,
  on_delete_action TEXT NOT NULL DEFAULT 'NO ACTION',
  on_update_action TEXT NOT NULL DEFAULT 'NO ACTION',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (source_table_id) REFERENCES tables_meta(id) ON DELETE CASCADE,
  FOREIGN KEY (target_table_id) REFERENCES tables_meta(id) ON DELETE CASCADE,
  FOREIGN KEY (source_column_id) REFERENCES columns_meta(id) ON DELETE CASCADE,
  FOREIGN KEY (target_column_id) REFERENCES columns_meta(id) ON DELETE CASCADE
);
