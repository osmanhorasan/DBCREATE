#!/usr/bin/env bash
set -euo pipefail
# Wrapper around the Node backup helper. See scripts/backup-sqlite.mjs.
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export SQLITE_PATH="${SQLITE_PATH:-$ROOT/backend/data/nocode.db}"
export BACKUP_DIR="${BACKUP_DIR:-/var/backups/dbcreate}"
exec node "$ROOT/scripts/backup-sqlite.mjs" "$@"
