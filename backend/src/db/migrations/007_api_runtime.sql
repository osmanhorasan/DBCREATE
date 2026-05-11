CREATE TABLE IF NOT EXISTS api_projects (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  slug TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 0,
  base_path TEXT,
  jwt_secret TEXT NOT NULL,
  description TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(project_id),
  UNIQUE(slug),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_api_projects_slug ON api_projects(slug);

CREATE TABLE IF NOT EXISTS api_clients (
  id TEXT PRIMARY KEY,
  api_project_id TEXT NOT NULL,
  name TEXT NOT NULL,
  prefix TEXT NOT NULL,
  secret_hash TEXT NOT NULL,
  last_used_at TEXT,
  revoked_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (api_project_id) REFERENCES api_projects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_api_clients_project ON api_clients(api_project_id);
CREATE INDEX IF NOT EXISTS idx_api_clients_prefix ON api_clients(prefix);

CREATE TABLE IF NOT EXISTS api_users (
  id TEXT PRIMARY KEY,
  api_project_id TEXT NOT NULL,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(api_project_id, email),
  FOREIGN KEY (api_project_id) REFERENCES api_projects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_api_users_project ON api_users(api_project_id);

CREATE TABLE IF NOT EXISTS api_user_tokens (
  token TEXT PRIMARY KEY,
  api_user_id TEXT NOT NULL,
  api_project_id TEXT NOT NULL,
  expires_at TEXT,
  last_used_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (api_user_id) REFERENCES api_users(id) ON DELETE CASCADE,
  FOREIGN KEY (api_project_id) REFERENCES api_projects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_api_user_tokens_user ON api_user_tokens(api_user_id);
CREATE INDEX IF NOT EXISTS idx_api_user_tokens_project ON api_user_tokens(api_project_id);

CREATE TABLE IF NOT EXISTS api_roles (
  id TEXT PRIMARY KEY,
  api_project_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(api_project_id, name),
  FOREIGN KEY (api_project_id) REFERENCES api_projects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_api_roles_project ON api_roles(api_project_id);

CREATE TABLE IF NOT EXISTS api_user_roles (
  api_user_id TEXT NOT NULL,
  role_id TEXT NOT NULL,
  PRIMARY KEY (api_user_id, role_id),
  FOREIGN KEY (api_user_id) REFERENCES api_users(id) ON DELETE CASCADE,
  FOREIGN KEY (role_id) REFERENCES api_roles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS api_client_roles (
  api_client_id TEXT NOT NULL,
  role_id TEXT NOT NULL,
  PRIMARY KEY (api_client_id, role_id),
  FOREIGN KEY (api_client_id) REFERENCES api_clients(id) ON DELETE CASCADE,
  FOREIGN KEY (role_id) REFERENCES api_roles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS api_permissions (
  id TEXT PRIMARY KEY,
  api_project_id TEXT NOT NULL,
  role_id TEXT NOT NULL,
  table_id TEXT,
  action TEXT NOT NULL,
  condition_json TEXT,
  field_mask_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (api_project_id) REFERENCES api_projects(id) ON DELETE CASCADE,
  FOREIGN KEY (role_id) REFERENCES api_roles(id) ON DELETE CASCADE,
  FOREIGN KEY (table_id) REFERENCES tables_meta(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_api_permissions_role ON api_permissions(role_id);
CREATE INDEX IF NOT EXISTS idx_api_permissions_table ON api_permissions(table_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_api_permissions_unique
  ON api_permissions(role_id, IFNULL(table_id, ''), action);

CREATE TABLE IF NOT EXISTS api_audit_logs (
  id TEXT PRIMARY KEY,
  api_project_id TEXT NOT NULL,
  actor_kind TEXT NOT NULL,
  actor_id TEXT,
  actor_label TEXT,
  method TEXT NOT NULL,
  path TEXT NOT NULL,
  table_name TEXT,
  action TEXT,
  status_code INTEGER NOT NULL,
  ip TEXT,
  user_agent TEXT,
  duration_ms INTEGER,
  created_at TEXT NOT NULL,
  FOREIGN KEY (api_project_id) REFERENCES api_projects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_api_audit_project_created
  ON api_audit_logs(api_project_id, created_at DESC);
