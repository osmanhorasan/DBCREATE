-- Row-based audit: her audit kaydina satir bazli degisiklik detayi.

ALTER TABLE audit_logs ADD COLUMN changes_json TEXT;
