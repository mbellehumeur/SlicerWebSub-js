#!/usr/bin/env bash
# Upload every OPT under packages/reporting/openehr/templates/ to EHRbase.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TEMPLATES_DIR="$(cd "$SCRIPT_DIR/../../openehr/templates" && pwd)"

if [[ -f "$SCRIPT_DIR/.env" ]]; then
  # shellcheck disable=SC1091
  set -a
  source "$SCRIPT_DIR/.env"
  set +a
fi

EHRBASE_URL="${1:-${EHRBASE_URL:-https://imaging-openehr.fly.dev/ehrbase}}"
# Strip trailing slash
EHRBASE_URL="${EHRBASE_URL%/}"
UPLOAD_URL="${EHRBASE_URL}/rest/openehr/v1/definition/template/adl1.4"

shopt -s nullglob
# Skip scratch / bisect OPTs (_test_*, _up_*); upload production *.opt only.
opts=()
for opt in "$TEMPLATES_DIR"/*.opt; do
  name="$(basename "$opt")"
  if [[ "$name" == _* ]]; then
    continue
  fi
  opts+=("$opt")
done
if [[ ${#opts[@]} -eq 0 ]]; then
  echo "No production .opt files in ${TEMPLATES_DIR}" >&2
  exit 1
fi

BODY_OUT="${TMPDIR:-/tmp}/ehrbase-seed-body.txt"
echo "Uploading ${#opts[@]} template(s) to ${UPLOAD_URL}"
ok=0
fail=0
for opt in "${opts[@]}"; do
  name="$(basename "$opt")"
  echo -n "  ${name} ... "
  code="$(curl -sS -o "$BODY_OUT" -w "%{http_code}" \
    -X POST "$UPLOAD_URL" \
    -H "Content-Type: application/xml" \
    -H "Accept: application/xml" \
    --data-binary @"$opt" || true)"
  case "$code" in
    200|201|204)
      echo "OK (${code})"
      ok=$((ok + 1))
      ;;
    409)
      # With EHRBASE_TEMPLATE_ALLOWOVERWRITE + Admin wipe, POST must not 409.
      echo "FAILED (409 already exists — run ./reset-db.sh -y)"
      sed -n '1,40p' "$BODY_OUT" >&2 || true
      fail=$((fail + 1))
      ;;
    *)
      echo "FAILED (${code})"
      sed -n '1,40p' "$BODY_OUT" >&2 || true
      fail=$((fail + 1))
      ;;
  esac
done

echo "Uploaded/ok: ${ok}, failed: ${fail}"
echo "List templates:"
curl -sS -H "Accept: application/json" \
  "${EHRBASE_URL}/rest/openehr/v1/definition/template/adl1.4" | head -c 4000
echo ""

[[ "$fail" -eq 0 ]]
