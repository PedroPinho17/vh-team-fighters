#!/usr/bin/env bash
# Compress Postgres dump (pg_dump) and optionally upload to S3-compatible storage (R2 / Garage).
# Requires: pg_dump, gzip. Optional upload: AWS CLI v2 (`aws`).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_DIR="${BACKUP_DIR:-$ROOT/backups}"
FILE="$OUT_DIR/vh_team_${STAMP}.sql.gz"

mkdir -p "$OUT_DIR"

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "DATABASE_URL is required" >&2
  exit 1
fi

# Strip Prisma-style ?schema= for pg_dump
DUMP_URL="$(node -e "const u=new URL(process.env.DATABASE_URL); u.searchParams.delete('schema'); process.stdout.write(u.toString())")"

echo "Dumping to $FILE ..."
pg_dump --no-owner --format=plain "$DUMP_URL" | gzip -9 > "$FILE"
echo "Created $(du -h "$FILE" | awk '{print $1}')"

if [[ "${BACKUP_UPLOAD:-}" == "1" || "${BACKUP_UPLOAD:-}" == "true" ]]; then
  : "${S3_BUCKET:?S3_BUCKET required for upload}"
  : "${S3_ENDPOINT:?S3_ENDPOINT required for upload}"
  KEY="${BACKUP_S3_PREFIX:-backups/db}/$(basename "$FILE")"
  echo "Uploading s3://${S3_BUCKET}/${KEY} via ${S3_ENDPOINT} ..."
  AWS_ACCESS_KEY_ID="${S3_ACCESS_KEY:-${AWS_ACCESS_KEY_ID:-}}" \
  AWS_SECRET_ACCESS_KEY="${S3_SECRET_KEY:-${AWS_SECRET_ACCESS_KEY:-}}" \
  aws --endpoint-url "$S3_ENDPOINT" s3 cp "$FILE" "s3://${S3_BUCKET}/${KEY}" \
    ${S3_REGION:+--region "$S3_REGION"}
  echo "Upload complete."
else
  echo "Skipping upload (set BACKUP_UPLOAD=1 to push to S3-compatible storage)."
fi
