#!/usr/bin/env bash
# Phase 2A smoke test against a REAL running API + PostgreSQL (CI compose-smoke).
# Exercises what unit tests can only mock: the bulk INSERT … ON CONFLICT DO NOTHING
# RETURNING (+ cuid BeforeInsert hook), FOR UPDATE row locks under concurrency, the
# summary / overdue SQL, transactional audit rows, voiding and member archiving.
#
# Requires: curl, node. Env: API_URL (default http://127.0.0.1:3001),
# SMOKE_EMAIL / SMOKE_PASSWORD (a SUPER_ADMIN that does not need a password change),
# SMOKE_TOTP_URI_FILE (optional: otpauth URI of that admin's second factor) and
# SMOKE_AUTH_ORIGIN (Origin sent to Better Auth with cookies; default http://localhost:3000).
set -euo pipefail

API_URL="${API_URL:-http://127.0.0.1:3001}"
: "${SMOKE_EMAIL:?SMOKE_EMAIL is required}"
: "${SMOKE_PASSWORD:?SMOKE_PASSWORD is required}"

WORK="$(mktemp -d)"
JAR="$WORK/cookies.txt"
trap 'rm -rf "$WORK"' EXIT

fail() {
  echo "::error::Billing smoke failed: $*" >&2
  exit 1
}

# api METHOD PATH [JSON] → prints the HTTP status; body in $WORK/body.json
api() {
  local method="$1" path="$2" data="${3:-}"
  local args=(-sS -o "$WORK/body.json" -w '%{http_code}' -b "$JAR" -c "$JAR" -X "$method")
  if [[ -n "$data" ]]; then args+=(-H 'content-type: application/json' -d "$data"); fi
  curl "${args[@]}" "$API_URL$path"
}

# json 'JS expression on b' → evaluates it on the last response body and prints it
json() {
  node -e '
    const b = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
    const v = new Function("b", "return (" + process.argv[2] + ");")(b);
    console.log(typeof v === "string" ? v : JSON.stringify(v));
  ' "$WORK/body.json" "$1"
}

expect_status() {
  local got="$1" want="$2" what="$3"
  if [[ "$got" != "$want" ]]; then
    echo "--- response body:" >&2
    cat "$WORK/body.json" >&2 || true
    fail "$what: expected HTTP $want, got $got"
  fi
  echo "ok  $what ($got)"
}

# ── login ──────────────────────────────────────────────────────────────────────
code=$(api POST /api/auth/sign-in/email "{\"email\":\"$SMOKE_EMAIL\",\"password\":\"$SMOKE_PASSWORD\"}")
expect_status "$code" 200 "sign-in"

# ── second factor (management roles): finish the sign-in with the TOTP code ────
if [[ "$(json 'b.twoFactorRedirect === true')" == "true" ]]; then
  : "${SMOKE_TOTP_URI_FILE:?SMOKE_TOTP_URI_FILE is required when the account has a second factor}"
  totp_code=$(node "$(dirname "$0")/smoke-totp.mjs" "$SMOKE_TOTP_URI_FILE")
  code=$(curl -sS -o "$WORK/body.json" -w '%{http_code}' -b "$JAR" -c "$JAR" -X POST \
    -H 'content-type: application/json' -H "Origin: ${SMOKE_AUTH_ORIGIN:-http://localhost:3000}" \
    -d "{\"code\":\"$totp_code\"}" "$API_URL/api/auth/two-factor/verify-totp")
  expect_status "$code" 200 "second factor"
fi

# ── enable the payments module (SUPER_ADMIN) ───────────────────────────────────
code=$(api PATCH /api/admin/modules/payments '{"enabled":true}')
expect_status "$code" 200 "enable payments module"

# ── modality with a price group (athletes have no plan: the fee comes from it) ──
code=$(api GET /api/admin/modalities)
expect_status "$code" 200 "list modalities"
MODALITY_ID=$(json 'b.find((m) => m.priceGroupId).id')
GROUP_ID=$(json 'b.find((m) => m.priceGroupId).priceGroupId')
[[ "$MODALITY_ID" != "undefined" && -n "$MODALITY_ID" ]] || fail "no modality linked to a price group"

code=$(api GET /api/admin/price-groups)
expect_status "$code" 200 "list price groups"
FEE_CENTS=$(json "b.items.find((g) => g.id === \"${GROUP_ID}\").monthlyPriceCents")
[[ "$FEE_CENTS" =~ ^[0-9]+$ && "$FEE_CENTS" -ge 1 ]] || fail "price group fee '$FEE_CENTS'"
echo "    modality $MODALITY_ID group $GROUP_ID ($FEE_CENTS cents)"

# ── active athlete enrolled in that modality ──────────────────────────────────
code=$(api POST /api/admin/members "{\"fullName\":\"CI Smoke Atleta\",\"isAthlete\":true,\"email\":\"ci.smoke.atleta@vhteamfighters.pt\",\"modalityIds\":[\"$MODALITY_ID\"]}")
expect_status "$code" 201 "create athlete"
MEMBER_ID=$(json 'b.id')
[[ ${#MEMBER_ID} -ge 20 ]] || fail "member id '$MEMBER_ID' does not look like a cuid"

# ── generate (bulk INSERT … ON CONFLICT DO NOTHING RETURNING + cuid hook) ──────
PERIOD="2020-01" # in the past → the charge is overdue
code=$(api POST /api/admin/charges/generate "{\"period\":\"$PERIOD\",\"kind\":\"TRAINING\"}")
expect_status "$code" 201 "generate charges"
CREATED1=$(json 'b.created'); SKIPPED1=$(json 'b.skipped')
[[ "$CREATED1" -ge 1 ]] || fail "first generate created $CREATED1 charges (expected >= 1)"

code=$(api POST /api/admin/charges/generate "{\"period\":\"$PERIOD\",\"kind\":\"TRAINING\"}")
expect_status "$code" 201 "generate charges again (idempotent)"
CREATED2=$(json 'b.created'); SKIPPED2=$(json 'b.skipped')
[[ "$CREATED2" == "0" ]] || fail "second generate created $CREATED2 charges (expected 0)"
[[ "$SKIPPED2" == "$((CREATED1 + SKIPPED1))" ]] || fail "second generate skipped $SKIPPED2 (expected $((CREATED1 + SKIPPED1)))"
echo "    generate: created=$CREATED1 then created=0 skipped=$SKIPPED2"

code=$(api GET "/api/admin/charges?memberId=$MEMBER_ID&period=$PERIOD")
expect_status "$code" 200 "list the member's charge"
[[ "$(json 'b.total')" == "1" ]] || fail "expected exactly 1 charge for the member"
CHARGE_ID=$(json 'b.items[0].id')
[[ ${#CHARGE_ID} -ge 20 ]] || fail "charge id '$CHARGE_ID' does not look like a cuid (BeforeInsert hook)"
[[ "$(json 'b.items[0].remainingCents')" == "$FEE_CENTS" ]] || fail "remaining should be $FEE_CENTS"
# Due date is max(8th, today), so a past period is not overdue until the date moves back.
code=$(api PATCH "/api/admin/charges/$CHARGE_ID" '{"dueDate":"2020-01-08"}')
expect_status "$code" 200 "move due date into the past"
code=$(api GET "/api/admin/charges?memberId=$MEMBER_ID&period=$PERIOD")
expect_status "$code" 200 "reload charge after due date"
[[ "$(json 'b.items[0].isOverdue')" == "true" ]] || fail "charge for $PERIOD should be overdue"

# ── partial payment (FOR UPDATE) ───────────────────────────────────────────────
code=$(api POST "/api/admin/charges/$CHARGE_ID/payments" '{"method":"CASH","amountCents":1000}')
expect_status "$code" 201 "record partial payment"
[[ "$(json 'b.charge.status')" == "PARTIAL" ]] || fail "charge should be PARTIAL"
REMAINING=$(json 'b.charge.remainingCents')

# ── two concurrent payments that would overpay together: the lock lets one win ─
HALF_PLUS=$(( REMAINING / 2 + 1 ))
for i in 1 2; do
  curl -sS -o "$WORK/race$i.json" -w '%{http_code}' -b "$JAR" -X POST \
    -H 'content-type: application/json' \
    -d "{\"method\":\"MBWAY\",\"amountCents\":$HALF_PLUS}" \
    "$API_URL/api/admin/charges/$CHARGE_ID/payments" >"$WORK/race$i.code" &
done
wait
RACE="$(cat "$WORK/race1.code") $(cat "$WORK/race2.code")"
case "$RACE" in
  "201 400" | "400 201") echo "ok  concurrent overpayment blocked by the row lock ($RACE)" ;;
  *) fail "concurrent payments returned '$RACE' (expected one 201 and one 400)" ;;
esac

# ── summary / overdue SQL ──────────────────────────────────────────────────────
code=$(api GET "/api/admin/charges/summary?period=$PERIOD&kind=TRAINING")
expect_status "$code" 200 "charges summary"
[[ "$(json 'b.totals.overdueCount >= 1')" == "true" ]] || fail "summary overdueCount should be >= 1"
PAID=$(json 'b.byStatus.PARTIAL.paidCents')
[[ "$PAID" == "$((1000 + HALF_PLUS))" ]] || fail "summary PARTIAL paidCents=$PAID (expected $((1000 + HALF_PLUS)))"

code=$(api GET "/api/admin/charges?overdueOnly=true&memberId=$MEMBER_ID")
expect_status "$code" 200 "overdueOnly filter"
[[ "$(json 'b.total')" == "1" ]] || fail "overdueOnly should return the member's charge"

# ── export header ──────────────────────────────────────────────────────────────
HEADERS=$(curl -sS -D - -o /dev/null -b "$JAR" "$API_URL/api/admin/charges/export?format=csv&memberId=$MEMBER_ID")
echo "$HEADERS" | grep -qi '^x-export-truncated: false' || fail "missing X-Export-Truncated: false"
echo "ok  CSV export (X-Export-Truncated: false)"

# ── audit rows were written (in the same transaction as the payments) ─────────
code=$(api GET "/api/admin/audit-logs?action=PAYMENT_RECORDED")
expect_status "$code" 200 "audit log"
[[ "$(json 'b.total >= 2')" == "true" ]] || fail "expected >= 2 PAYMENT_RECORDED audit rows"

# ── void every payment → PENDING again ─────────────────────────────────────────
code=$(api GET "/api/admin/payments?chargeId=$CHARGE_ID")
expect_status "$code" 200 "list payments"
PAYMENT_IDS=$(json 'b.items.map((p) => p.id).join(" ")')
PAYMENT_ID=""
for PAYMENT_ID in $PAYMENT_IDS; do
  code=$(api DELETE "/api/admin/payments/$PAYMENT_ID")
  expect_status "$code" 200 "void payment $PAYMENT_ID"
done
[[ -n "$PAYMENT_ID" ]] || fail "no payments to void"
[[ "$(json 'b.charge.status')" == "PENDING" ]] || fail "charge should be PENDING after voiding"
code=$(api DELETE "/api/admin/payments/$PAYMENT_ID")
expect_status "$code" 404 "voiding the same payment twice"

# ── cleanup: a member with history is archived (never deleted) ─────────────────
code=$(api DELETE "/api/admin/members/$MEMBER_ID")
expect_status "$code" 200 "archive member"
[[ "$(json 'b.status')" == "LEFT" ]] || fail "member with billing history should be archived as LEFT"

code=$(api PATCH /api/admin/modules/payments '{"enabled":false}')
expect_status "$code" 200 "disable payments module again"

echo "Billing smoke OK"
