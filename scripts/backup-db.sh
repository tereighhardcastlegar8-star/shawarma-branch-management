#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/var/backups/shawarma}"
RETENTION_BACKUP_DAYS="${RETENTION_BACKUP_DAYS:-14}"
CONTAINER_NAME="${CONTAINER_NAME:-shawarma-postgres}"
DB_USER="${POSTGRES_USER:-shawarma}"
DB_NAME="${POSTGRES_DB:-shawarma_db}"

mkdir -p "$BACKUP_DIR"
TIMESTAMP=$(date +"%Y-%m-%d_%H-%M-%S")
OUT_FILE="$BACKUP_DIR/${DB_NAME}_${TIMESTAMP}.sql.gz"

docker exec "$CONTAINER_NAME" pg_dump -U "$DB_USER" "$DB_NAME" | gzip > "$OUT_FILE"
find "$BACKUP_DIR" -name "*.sql.gz" -type f -mtime +"$RETENTION_BACKUP_DAYS" -delete

echo "✅ Backup created: $OUT_FILE"
