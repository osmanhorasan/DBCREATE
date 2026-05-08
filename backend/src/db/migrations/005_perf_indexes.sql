CREATE INDEX IF NOT EXISTS idx_tables_meta_project_id ON tables_meta(project_id);
CREATE INDEX IF NOT EXISTS idx_columns_meta_project_table ON columns_meta(project_id, table_id);
CREATE INDEX IF NOT EXISTS idx_columns_meta_table ON columns_meta(table_id);
CREATE INDEX IF NOT EXISTS idx_rows_meta_project_table ON rows_meta(project_id, table_id);
CREATE INDEX IF NOT EXISTS idx_rows_meta_updated_at ON rows_meta(updated_at);
CREATE INDEX IF NOT EXISTS idx_indexes_meta_project_table ON indexes_meta(project_id, table_id);
CREATE INDEX IF NOT EXISTS idx_relations_meta_project ON relations_meta(project_id);

CREATE INDEX IF NOT EXISTS idx_user_tokens_user_id ON user_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_user_tokens_expires_at ON user_tokens(expires_at);

CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_project_id ON audit_logs(project_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at);

CREATE INDEX IF NOT EXISTS idx_schema_snapshots_project_id ON schema_snapshots(project_id);
