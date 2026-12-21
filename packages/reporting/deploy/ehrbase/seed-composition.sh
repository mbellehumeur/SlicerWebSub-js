#!/usr/bin/env bash
# Create demo EHR + rich imaging composition (FLAT) for EAY131-8931826.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TEMPLATES_DIR="$(cd "$SCRIPT_DIR/../../openehr/templates" && pwd)"
HELPERS="$SCRIPT_DIR/_seed_helpers.py"
TEMPLATE_ID="Imaging examination result report rich anomaly"
SUBJECT_NS="idc"
SUBJECT_ID="EAY131-8931826"

if [[ -f "$SCRIPT_DIR/.env" ]]; then
  # shellcheck disable=SC1091
  set -a
  source "$SCRIPT_DIR/.env"
  set +a
fi

EHRBASE_URL="${1:-${EHRBASE_URL:-https://imaging-openehr.fly.dev/ehrbase}}"
EHRBASE_URL="${EHRBASE_URL%/}"
REST="${EHRBASE_URL}/rest/openehr/v1"

COMPOSITION_OPT="${TEMPLATES_DIR}/Imaging_examination_result_report.anomaly.opt"
if [[ ! -f "$COMPOSITION_OPT" ]]; then
  echo "Missing COMPOSITION OPT: ${COMPOSITION_OPT}" >&2
  echo "Run: python ${TEMPLATES_DIR}/_build_opt_anomaly.py" >&2
  exit 1
fi

echo "Ensuring templates are uploaded..."
"$SCRIPT_DIR/seed-templates.sh" "$EHRBASE_URL"

TMP_DIR="${TMPDIR:-/tmp}/ehrbase-seed-$$"
mkdir -p "$TMP_DIR"
cleanup() { rm -rf "$TMP_DIR"; }
trap cleanup EXIT

echo "Resolving demo EHR (namespace=${SUBJECT_NS} id=${SUBJECT_ID})..."
curl -sS -o "$TMP_DIR/ehr-by-subject.json" -w "%{http_code}" \
  -H "Accept: application/json" \
  "${REST}/ehr?subject_id=${SUBJECT_ID}&subject_namespace=${SUBJECT_NS}" \
  >"$TMP_DIR/ehr-by-subject.code" || true

EHR_ID="$(python "$HELPERS" ehr-id "$TMP_DIR/ehr-by-subject.json" 2>/dev/null || true)"

if [[ -z "$EHR_ID" ]]; then
  echo "Creating EHR..."
  cat > "$TMP_DIR/ehr-status.json" <<'EOF'
{
  "_type": "EHR_STATUS",
  "archetype_node_id": "openEHR-EHR-EHR_STATUS.generic.v1",
  "name": { "_type": "DV_TEXT", "value": "EHR Status" },
  "subject": { "_type": "PARTY_SELF" },
  "is_modifiable": true,
  "is_queryable": true
}
EOF
  create_code="$(curl -sS -D "$TMP_DIR/ehr-create.hdr" -o "$TMP_DIR/ehr-create.json" -w "%{http_code}" \
    -X POST "${REST}/ehr?subject_id=${SUBJECT_ID}&subject_namespace=${SUBJECT_NS}" \
    -H "Content-Type: application/json" \
    -H "Accept: application/json" \
    -H "Prefer: return=representation" \
    --data-binary @"$TMP_DIR/ehr-status.json" || true)"
  if [[ "$create_code" != "201" && "$create_code" != "200" ]]; then
    echo "EHR create failed (${create_code})" >&2
    sed -n '1,80p' "$TMP_DIR/ehr-create.json" >&2 || true
    exit 1
  fi
  EHR_ID="$(python "$HELPERS" ehr-id "$TMP_DIR/ehr-create.json")"
  if [[ -z "$EHR_ID" ]]; then
    EHR_ID="$(python -c "import re,pathlib; h=pathlib.Path(r'''$TMP_DIR/ehr-create.hdr''').read_text(encoding='utf-8'); m=re.search(r'(?i)location:\\s*.*/ehr/(\\S+)', h); print(m.group(1) if m else '')")"
  fi
fi

if [[ -z "$EHR_ID" ]]; then
  echo "Could not resolve EHR id" >&2
  exit 1
fi
echo "  EHR id: ${EHR_ID}"

ENC_TEMPLATE_ID="$(python -c "import urllib.parse; print(urllib.parse.quote('''${TEMPLATE_ID}'''))")"

echo "Fetching FLAT example for template..."
ex_code="$(curl -sS -o "$TMP_DIR/example.json" -w "%{http_code}" \
  -H "Accept: application/json" \
  "${REST}/definition/template/adl1.4/${ENC_TEMPLATE_ID}/example?format=FLAT" || true)"
if [[ "$ex_code" != "200" ]]; then
  echo "Example FLAT failed (${ex_code})" >&2
  sed -n '1,120p' "$TMP_DIR/example.json" >&2 || true
  exit 1
fi

echo "Patching EAY131-8931826 demo values..."
python "$HELPERS" patch-flat "$TMP_DIR/example.json"

echo "Creating composition..."
comp_code="$(curl -sS -D "$TMP_DIR/comp-headers.txt" -o "$TMP_DIR/comp-body.json" -w "%{http_code}" \
  -X POST "${REST}/ehr/${EHR_ID}/composition?templateId=${ENC_TEMPLATE_ID}&format=FLAT" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  -H "Prefer: return=representation" \
  --data-binary @"$TMP_DIR/example.json" || true)"

if [[ "$comp_code" != "201" && "$comp_code" != "200" ]]; then
  echo "Composition create failed (${comp_code})" >&2
  sed -n '1,200p' "$TMP_DIR/comp-body.json" >&2 || true
  exit 1
fi

COMPOSITION_UID="$(python "$HELPERS" composition-uid "$TMP_DIR/comp-body.json" "$TMP_DIR/comp-headers.txt")"
if [[ -z "$COMPOSITION_UID" ]]; then
  echo "Composition created but UID not parsed; headers:" >&2
  cat "$TMP_DIR/comp-headers.txt" >&2
  exit 1
fi
echo "  Composition UID: ${COMPOSITION_UID}"

python "$HELPERS" write-demo \
  "$SCRIPT_DIR/seed-demo.json" \
  "$SCRIPT_DIR/seed-demo.example.json" \
  "$EHRBASE_URL" \
  "$EHR_ID" \
  "$COMPOSITION_UID" \
  "$TEMPLATE_ID"

echo ""
echo "Done. Reporting client can open:"
echo "  ?ehrId=${EHR_ID}&compositionUid=${COMPOSITION_UID}"
