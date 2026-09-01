ALTER TABLE api_projects ADD COLUMN published INTEGER NOT NULL DEFAULT 0;
ALTER TABLE api_projects ADD COLUMN published_at TEXT;
ALTER TABLE api_projects ADD COLUMN published_slug TEXT;
