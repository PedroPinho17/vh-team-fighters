#!/usr/bin/env bash
# Postgres backup: pg_dump custom format (-Fc, already compressed; restore with pg_restore),
# optional encryption (age / gpg) and optional upload to a PRIVATE S3-compatible bucket.
#
# Required: DATABASE_URL, pg_dump (major version = BACKUP_PG_MAJOR, default 16), node.
# Optional upload (BACKUP_UPLOAD=1): AWS CLI v2 + BACKUP_S3_BUCKET, BACKUP_S3_ENDPOINT,
#   BACKUP_S3_ACCESS_KEY_ID, BACKUP_S3_SECRET_ACCESS_KEY [, BACKUP_S3_REGION, BACKUP_S3_PREFIX].
#   BACKUP_S3_BUCKET must be private and must NOT be the public media bucket (S3_BUCKET).
# Optional encryption: BACKUP_AGE_RECIPIENT (age) or BACKUP_GPG_RECIPIENT (gpg).
set -euo pipefail
umask 077 # dumps contain password hashes, sessions and personal data

die() {
  echo "backup-db: $*" >&2
  exit 1
}

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_DIR="${BACKUP_DIR:-$ROOT/backups}"
FILE="$OUT_DIR/vh_team_${STAMP}.dump"
PG_MAJOR_REQUIRED="${BACKUP_PG_MAJOR:-16}"

UPLOAD=0
if [[ "${BACKUP_UPLOAD:-}" == "1" || "${BACKUP_UPLOAD:-}" == "true" ]]; then
  UPLOAD=1
fi

# --- Validate everything before touching the database ------------------------------------
[[ -n "${DATABASE_URL:-}" ]] || die "DATABASE_URL is required."
command -v pg_dump >/dev/null || die "pg_dump not found."
command -v node >/dev/null || die "node not found (used to parse DATABASE_URL)."

PG_MAJOR="$(pg_dump --version | sed -E 's/[^0-9]*([0-9]+).*/\1/')"
if [[ "$PG_MAJOR" != "$PG_MAJOR_REQUIRED" && "${BACKUP_ALLOW_PG_MISMATCH:-}" != "1" ]]; then
  die "pg_dump major $PG_MAJOR != server major $PG_MAJOR_REQUIRED. A newer client writes dumps the
server cannot restore (e.g. transaction_timeout). Use postgresql-client-$PG_MAJOR_REQUIRED or
docker run postgres:$PG_MAJOR_REQUIRED-alpine (set BACKUP_ALLOW_PG_MISMATCH=1 to override)."
fi

if [[ "$UPLOAD" == "1" ]]; then
  [[ -n "${BACKUP_S3_BUCKET:-}" ]] || die "BACKUP_S3_BUCKET is required for upload (private bucket, never the media bucket)."
  if [[ -n "${S3_BUCKET:-}" && "$BACKUP_S3_BUCKET" == "$S3_BUCKET" ]]; then
    die "BACKUP_S3_BUCKET equals S3_BUCKET (public media bucket). Refusing to upload the database there."
  fi
  [[ -n "${BACKUP_S3_ENDPOINT:-}" ]] || die "BACKUP_S3_ENDPOINT is required for upload."
  [[ -n "${BACKUP_S3_ACCESS_KEY_ID:-}" ]] || die "BACKUP_S3_ACCESS_KEY_ID is required for upload."
  [[ -n "${BACKUP_S3_SECRET_ACCESS_KEY:-}" ]] || die "BACKUP_S3_SECRET_ACCESS_KEY is required for upload."
  command -v aws >/dev/null || die "aws CLI not found (required for upload)."
fi

if [[ -n "${BACKUP_AGE_RECIPIENT:-}" ]]; then
  command -v age >/dev/null || die "BACKUP_AGE_RECIPIENT is set but age is not installed."
elif [[ -n "${BACKUP_GPG_RECIPIENT:-}" ]]; then
  command -v gpg >/dev/null || die "BACKUP_GPG_RECIPIENT is set but gpg is not installed."
fi

# --- Temporary files, always cleaned up ------------------------------------------------------
mkdir -p "$OUT_DIR"
WORK_DIR="$(mktemp -d)"
PARTIAL="$FILE.partial"
cleanup() {
  rm -f "$PARTIAL" "$PARTIAL.enc"
  rm -rf "$WORK_DIR"
}
trap cleanup EXIT

# Split DATABASE_URL into PG* variables and a chmod-600 .pgpass, so the password never
# appears on a command line (visible in `ps`) or in logs.
PGPASS_FILE="$WORK_DIR/pgpass"
CONN_FILE="$WORK_DIR/conn"
# node writes the .pgpass (mode 600) and prints host, port, db, user, sslmode NUL-separated.
PGPASS_FILE="$PGPASS_FILE" node -e '
const fs = require("node:fs");
const url = new URL(process.env.DATABASE_URL);
if (!/^postgres(ql)?:$/.test(url.protocol)) throw new Error("DATABASE_URL must be postgres://");
const dec = (v) => decodeURIComponent(v || "");
const host = url.hostname || "127.0.0.1";
const port = url.port || "5432";
const db = dec(url.pathname.replace(/^\//, ""));
const user = dec(url.username);
const esc = (v) => v.replace(/\\/g, "\\\\").replace(/:/g, "\\:");
fs.writeFileSync(process.env.PGPASS_FILE,
  [host, port, db, user, dec(url.password)].map(esc).join(":") + "\n", { mode: 0o600 });
process.stdout.write([host, port, db, user, url.searchParams.get("sslmode") || ""].join("\0") + "\0");
' >"$CONN_FILE"
{
  IFS= read -r -d '' PGHOST
  IFS= read -r -d '' PGPORT
  IFS= read -r -d '' PGDATABASE
  IFS= read -r -d '' PGUSER
  IFS= read -r -d '' sslmode
} <"$CONN_FILE"
export PGHOST PGPORT PGDATABASE PGUSER
if [[ -n "$sslmode" ]]; then export PGSSLMODE="$sslmode"; fi
export PGPASSFILE="$PGPASS_FILE"
unset PGPASSWORD

# --- Dump --------------------------------------------------------------------------------------
echo "Dumping $PGDATABASE@$PGHOST:$PGPORT to $FILE ..."
pg_dump --format=custom --compress=9 --no-owner --no-acl --file="$PARTIAL"
[[ -s "$PARTIAL" ]] || die "pg_dump produced an empty file."

if [[ -n "${BACKUP_AGE_RECIPIENT:-}" ]]; then
  age --encrypt --recipient "$BACKUP_AGE_RECIPIENT" --output "$PARTIAL.enc" "$PARTIAL"
  mv -f "$PARTIAL.enc" "$PARTIAL"
  FILE="$FILE.age"
elif [[ -n "${BACKUP_GPG_RECIPIENT:-}" ]]; then
  gpg --batch --yes --encrypt --recipient "$BACKUP_GPG_RECIPIENT" --output "$PARTIAL.enc" "$PARTIAL"
  mv -f "$PARTIAL.enc" "$PARTIAL"
  FILE="$FILE.gpg"
fi

mv -f "$PARTIAL" "$FILE" # atomic: a complete file or nothing
echo "Created $FILE ($(du -h "$FILE" | awk '{print $1}'))"

# --- Optional upload to the PRIVATE backup bucket --------------------------------------------
if [[ "$UPLOAD" == "1" ]]; then
  KEY="${BACKUP_S3_PREFIX:-db}/$(basename "$FILE")"
  echo "Uploading to s3://${BACKUP_S3_BUCKET}/${KEY} ..."
  region_args=()
  if [[ -n "${BACKUP_S3_REGION:-}" ]]; then region_args=(--region "$BACKUP_S3_REGION"); fi
  AWS_ACCESS_KEY_ID="$BACKUP_S3_ACCESS_KEY_ID" \
    AWS_SECRET_ACCESS_KEY="$BACKUP_S3_SECRET_ACCESS_KEY" \
    aws --endpoint-url "$BACKUP_S3_ENDPOINT" s3 cp "$FILE" "s3://${BACKUP_S3_BUCKET}/${KEY}" \
    ${region_args[@]+"${region_args[@]}"} --only-show-errors
  echo "Upload complete."
else
  echo "Skipping upload (set BACKUP_UPLOAD=1 and BACKUP_S3_* to push to a private bucket)."
fi
