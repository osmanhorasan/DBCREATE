-- Admin Panel Create: her DBCreate projesi icin yonetilebilir admin paneli config'i.
-- Plan: docs/admin-panel-create.md

CREATE TABLE IF NOT EXISTS admin_projects (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  slug TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL,
  description TEXT,
  theme_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(project_id),
  UNIQUE(slug),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_admin_projects_slug ON admin_projects(slug);

-- Her tablo bir 'resource' olur. visible kapaliysa admin panelde gozukmez.
CREATE TABLE IF NOT EXISTS admin_resources (
  id TEXT PRIMARY KEY,
  admin_project_id TEXT NOT NULL,
  table_id TEXT NOT NULL,
  label TEXT NOT NULL,
  icon TEXT,
  visible INTEGER NOT NULL DEFAULT 1,
  list_config_json TEXT,
  form_config_json TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(admin_project_id, table_id),
  FOREIGN KEY (admin_project_id) REFERENCES admin_projects(id) ON DELETE CASCADE,
  FOREIGN KEY (table_id) REFERENCES tables_meta(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_admin_resources_project ON admin_resources(admin_project_id);
CREATE INDEX IF NOT EXISTS idx_admin_resources_table ON admin_resources(table_id);

-- Kolon bazli label / input / visibility override'lari.
CREATE TABLE IF NOT EXISTS admin_field_overrides (
  id TEXT PRIMARY KEY,
  admin_resource_id TEXT NOT NULL,
  column_id TEXT NOT NULL,
  label TEXT,
  help_text TEXT,
  input_type TEXT,
  visible_in_list INTEGER,
  visible_in_form INTEGER,
  readonly INTEGER,
  required INTEGER,
  options_json TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(admin_resource_id, column_id),
  FOREIGN KEY (admin_resource_id) REFERENCES admin_resources(id) ON DELETE CASCADE,
  FOREIGN KEY (column_id) REFERENCES columns_meta(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_admin_field_overrides_resource ON admin_field_overrides(admin_resource_id);
