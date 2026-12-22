#!/usr/bin/env bash
# Wipe all EHRs + templates on demo EHRbase, then re-seed OPTs only.
# Requires Admin API (ADMINAPI_ACTIVE + ADMINAPI_ALLOWDELETEALL) on the target.
# Compositions are created by the reporting app on Sync (use seed-composition.sh for manual smoke tests).
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HELPERS="$SCRIPT_DIR/_seed_helpers.py"

YES=0
URL_ARG=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    -y|--yes)
      YES=1
      shift
      ;;
    -h|--help)
      echo "Usage: $0 [-y|--yes] [EHRBASE_URL]"
      echo "  Deletes every EHR and template, then runs seed-templates.sh."
      exit 0
      ;;
    *)
      if [[ -n "$URL_ARG" ]]; then
        echo "Unexpected argument: $1" >&2
        exit 1
      fi
      URL_ARG="$1"
      shift
      ;;
  esac
done

if [[ -f "$SCRIPT_DIR/.env" ]]; then
  # shellcheck disable=SC1091
  set -a
  source "$SCRIPT_DIR/.env"
  set +a
fi

EHRBASE_URL="${URL_ARG:-${EHRBASE_URL:-https://imaging-openehr.fly.dev/ehrbase}}"
EHRBASE_URL="${EHRBASE_URL%/}"
REST="${EHRBASE_URL}/rest/openehr/v1"
ADMIN="${EHRBASE_URL}/rest/admin"

if [[ "$YES" -ne 1 ]]; then
  echo "This will DELETE all EHRs and templates on:"
  echo "  ${EHRBASE_URL}"
  read -r -p "Type 'yes' to continue: " confirm
  if [[ "$confirm" != "yes" ]]; then
    echo "Aborted."
    exit 1
  fi
fi

TMP_DIR="${TMPDIR:-/tmp}/ehrbase-reset-$$"
mkdir -p "$TMP_DIR"
cleanup() { rm -rf "$TMP_DIR"; }
trap cleanup EXIT

echo "Listing EHRs via AQL..."
aql_code="$(curl -sS -o "$TMP_DIR/aql.json" -w "%{http_code}" \
  -X POST "${REST}/query/aql" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  --data '{"q":"SELECT e/ehr_id/value FROM EHR e"}' || true)"
if [[ "$aql_code" != "200" ]]; then
  echo "AQL EHR list failed (${aql_code})" >&2
  sed -n '1,80p' "$TMP_DIR/aql.json" >&2 || true
  exit 1
fi

mapfile -t EHR_IDS < <(python "$HELPERS" list-ehr-ids "$TMP_DIR/aql.json" | tr -d '\r')
echo "  Found ${#EHR_IDS[@]} EHR(s)"

for ehr_id in "${EHR_IDS[@]}"; do
  ehr_id="${ehr_id//$'\r'/}"
  [[ -z "$ehr_id" ]] && continue
  echo -n "  DELETE EHR ${ehr_id} ... "
  code="$(curl -sS -o "$TMP_DIR/del-ehr.json" -w "%{http_code}" \
    -X DELETE "${ADMIN}/ehr/${ehr_id}" \
    -H "Accept: application/json" || true)"
  case "$code" in
    200|204)
      echo "OK (${code})"
      ;;
    404)
      echo "gone (404)"
      ;;
    *)
      echo "FAILED (${code})" >&2
      sed -n '1,40p' "$TMP_DIR/del-ehr.json" >&2 || true
      exit 1
      ;;
  esac
done

echo -n "DELETE all templates ... "
tpl_code="$(curl -sS -o "$TMP_DIR/del-tpl.json" -w "%{http_code}" \
  -X DELETE "${ADMIN}/template/all" \
  -H "Accept: application/json" || true)"
case "$tpl_code" in
  200|204)
    echo "OK (${tpl_code})"
    if [[ -s "$TMP_DIR/del-tpl.json" ]]; then
      sed -n '1,5p' "$TMP_DIR/del-tpl.json" || true
    fi
    ;;
  *)
    echo "FAILED (${tpl_code})" >&2
    sed -n '1,80p' "$TMP_DIR/del-tpl.json" >&2 || true
    exit 1
    ;;
esac

echo "Re-seeding templates..."
"$SCRIPT_DIR/seed-templates.sh" "$EHRBASE_URL"

echo ""
echo "Reset complete (templates only; compositions are created on Sync): ${EHRBASE_URL}"
curl -sS -H "Accept: application/json" \
  "${REST}/definition/template/adl1.4" | head -c 4000
echo ""
