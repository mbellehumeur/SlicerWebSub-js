#!/usr/bin/env bash
# Verify Imaging report EU 2 web template + FLAT round-trip + AQL on demo EHRbase.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OPENEHR_DIR="$(cd "$SCRIPT_DIR/../../openehr" && pwd)"
HELPERS="$SCRIPT_DIR/_seed_helpers.py"
TEMPLATE_ID="Imaging report EU 2"

if [[ -f "$SCRIPT_DIR/.env" ]]; then
  # shellcheck disable=SC1091
  set -a
  source "$SCRIPT_DIR/.env"
  set +a
fi

EHRBASE_URL="${1:-${EHRBASE_URL:-https://imaging-openehr.fly.dev/ehrbase}}"
EHRBASE_URL="${EHRBASE_URL%/}"
REST="${EHRBASE_URL}/rest/openehr/v1"

# Use a path under the repo so Git Bash + Windows Python see the same files.
TMP_DIR="$SCRIPT_DIR/.verify-eu-tmp-$$"
mkdir -p "$TMP_DIR"
cleanup() { rm -rf "$TMP_DIR"; }
trap cleanup EXIT
# Windows Python needs a native path when SCRIPT_DIR is an MSYS path.
if command -v cygpath >/dev/null 2>&1; then
  TMP_DIR_WIN="$(cygpath -w "$TMP_DIR")"
else
  TMP_DIR_WIN="$TMP_DIR"
fi
export VERIFY_TMP_WIN="$TMP_DIR_WIN"

echo "EHRbase: ${EHRBASE_URL}"
echo "Fetching web template (JSON)..."
wt_code="$(curl -sS -o "$TMP_DIR/wt.json" -w "%{http_code}" \
  -H "Accept: application/openehr.wt+json" \
  "${REST}/definition/template/adl1.4/$(python -c "import urllib.parse; print(urllib.parse.quote('''$TEMPLATE_ID'''))")" || true)"
if [[ "$wt_code" != "200" ]]; then
  echo "Web template fetch failed (${wt_code})" >&2
  sed -n '1,40p' "$TMP_DIR/wt.json" >&2 || true
  exit 1
fi
echo "  OK (${wt_code})"

echo "Refreshing FLAT example fixture..."
ex_code="$(curl -sS -o "$OPENEHR_DIR/eu-flat-example.json" -w "%{http_code}" \
  -H "Accept: application/json" \
  "${REST}/definition/template/adl1.4/$(python -c "import urllib.parse; print(urllib.parse.quote('''$TEMPLATE_ID'''))")/example?format=FLAT" || true)"
if [[ "$ex_code" != "200" ]]; then
  echo "FLAT example fetch failed (${ex_code})" >&2
  exit 1
fi
echo "  Wrote ${OPENEHR_DIR}/eu-flat-example.json"

SUBJECT_NS="verify-eu"
SUBJECT_ID="verify-$(date +%s)"
echo "Creating throwaway EHR (${SUBJECT_NS}/${SUBJECT_ID})..."
cat >"$TMP_DIR/ehr-status.json" <<'EOF'
{
  "_type": "EHR_STATUS",
  "archetype_node_id": "openEHR-EHR-EHR_STATUS.generic.v1",
  "name": { "_type": "DV_TEXT", "value": "EHR Status" },
  "subject": { "_type": "PARTY_SELF" },
  "is_modifiable": true,
  "is_queryable": true
}
EOF
create_code="$(curl -sS -D "$TMP_DIR/ehr.hdr" -o "$TMP_DIR/ehr.json" -w "%{http_code}" \
  -X POST "${REST}/ehr?subject_id=${SUBJECT_ID}&subject_namespace=${SUBJECT_NS}" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  -H "Prefer: return=representation" \
  --data-binary @"$TMP_DIR/ehr-status.json" || true)"
if [[ "$create_code" != "201" && "$create_code" != "200" ]]; then
  echo "EHR create failed (${create_code})" >&2
  sed -n '1,80p' "$TMP_DIR/ehr.json" >&2 || true
  exit 1
fi
EHR_ID="$(python "$HELPERS" ehr-id "$TMP_DIR/ehr.json" 2>/dev/null || true)"
if [[ -z "$EHR_ID" ]]; then
  EHR_ID="$(python -c "import re,pathlib; h=pathlib.Path(r'''$TMP_DIR/ehr.hdr''').read_text(encoding='utf-8'); m=re.search(r'(?i)location:\\s*.*/ehr/(\\S+)', h); print(m.group(1).strip() if m else '')")"
fi
EHR_ID="${EHR_ID//$'\r'/}"
if [[ -z "$EHR_ID" ]]; then
  echo "Could not resolve EHR id" >&2
  exit 1
fi
echo "  EHR id: ${EHR_ID}"

NOW="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
export VERIFY_FLAT_NOW="$NOW"
python - <<'PY'
import json, os
from pathlib import Path
now = os.environ["VERIFY_FLAT_NOW"]
out = Path(os.environ["VERIFY_TMP_WIN"]) / "flat.json"
flat = {
  "imaging_report/composer|name": "verify-eu-flat",
  "imaging_report/language|code": "en",
  "imaging_report/language|terminology": "ISO_639-1",
  "imaging_report/territory|code": "US",
  "imaging_report/territory|terminology": "ISO_3166-1",
  "imaging_report/category|code": "433",
  "imaging_report/category|value": "event",
  "imaging_report/category|terminology": "openehr",
  "imaging_report/context/start_time": now,
  "imaging_report/context/setting|code": "228",
  "imaging_report/context/setting|value": "primary medical care",
  "imaging_report/context/setting|terminology": "openehr",
  "imaging_report/examination:0/imaging_examination_result:0/language|code": "en",
  "imaging_report/examination:0/imaging_examination_result:0/language|terminology": "ISO_639-1",
  "imaging_report/examination:0/imaging_examination_result:0/encoding|code": "UTF-8",
  "imaging_report/examination:0/imaging_examination_result:0/encoding|terminology": "IANA_character-sets",
  "imaging_report/examination:0/imaging_examination_result:0/any_event:0/time": now,
  "imaging_report/examination:0/imaging_examination_result:0/any_event:0/confounding_factors": "",
  "imaging_report/examination:0/imaging_examination_result:0/any_event:0/study_name": "Verify EU FLAT",
  "imaging_report/examination:0/imaging_examination_result:0/any_event:0/modality:0": "CT",
  "imaging_report/examination:0/imaging_examination_result:0/any_event:0/imaging_findings": "Verification findings",
  "imaging_report/examination:0/imaging_examination_result:0/any_event:0/overall_impression": "Verification impression",
  "imaging_report/impression:0/imaging_diagnosis:0/problem_diagnosis_name": "Verification diagnosis",
  "imaging_report/impression:0/imaging_diagnosis:0/language|code": "en",
  "imaging_report/impression:0/imaging_diagnosis:0/language|terminology": "ISO_639-1",
  "imaging_report/impression:0/imaging_diagnosis:0/encoding|code": "UTF-8",
  "imaging_report/impression:0/imaging_diagnosis:0/encoding|terminology": "IANA_character-sets",
  "imaging_report/impression:0/imaging_diagnosis:0/subject|id": "verify-eu",
  "imaging_report/impression:0/imaging_diagnosis:0/subject|id_scheme": "id",
  "imaging_report/impression:0/imaging_diagnosis:0/subject|id_namespace": "verify-eu",
  "imaging_report/impression:0/imaging_diagnosis:0/last_updated": now,
  "imaging_report/recommendation:0/recommendation:0/recommendation:0": "Verification recommendation",
  "imaging_report/recommendation:0/recommendation:0/language|code": "en",
  "imaging_report/recommendation:0/recommendation:0/language|terminology": "ISO_639-1",
  "imaging_report/recommendation:0/recommendation:0/encoding|code": "UTF-8",
  "imaging_report/recommendation:0/recommendation:0/encoding|terminology": "IANA_character-sets",
  "imaging_report/recommendation:0/recommendation:0/subject|id": "verify-eu",
  "imaging_report/recommendation:0/recommendation:0/subject|id_scheme": "id",
  "imaging_report/recommendation:0/recommendation:0/subject|id_namespace": "verify-eu",
  "imaging_report/recommendation:0/recommendation:0/last_updated": now,
  "imaging_report/examination:0/imaging_examination_result:0/study_instance_identifier/identifier_value|id": "1.2.840.10008.1.2.3.verify",
  "imaging_report/examination:0/imaging_examination_result:0/study_end_point/text_value": "https://example.test/dicomweb/studies/1.2.840.10008.1.2.3.verify",
  "imaging_report/examination:0/imaging_examination_result:0/key_image:0/content_name": "verify-snapshot.png",
  "imaging_report/examination:0/imaging_examination_result:0/key_image:0/content": "idc://snapshot/verify",
  "imaging_report/examination:0/imaging_examination_result:0/key_image:0/content|mediatype": "image/png",
  "imaging_report/examination:0/imaging_examination_result:0/key_image:0/content|size": 1,
  "imaging_report/examination:0/imaging_examination_result:0/lesion_anomaly:0/label": "Verify lesion",
  "imaging_report/examination:0/imaging_examination_result:0/lesion_anomaly:0/type": "nodule",
  "imaging_report/examination:0/imaging_examination_result:0/lesion_anomaly:0/body_site": "Liver",
  "imaging_report/examination:0/imaging_examination_result:0/lesion_anomaly:0/imaging_findings": "Verification anomaly",
  "imaging_report/examination:0/imaging_examination_result:0/imaging_selection:0/anchor_identifier": "series-1.2.840.10008.1.2.3.verify.1",
  "imaging_report/examination:0/imaging_examination_result:0/imaging_selection:0/label": "Verify selection",
  "imaging_report/examination:0/imaging_examination_result:0/imaging_selection:0/selection_purpose|code": "at0006",
  "imaging_report/examination:0/imaging_examination_result:0/imaging_selection:0/selection_purpose|value": "Measurement",
  "imaging_report/examination:0/imaging_examination_result:0/imaging_selection:0/selection_purpose|terminology": "local",
  "imaging_report/examination:0/imaging_examination_result:0/imaging_selection:0/study_instance_uid|id": "1.2.840.10008.1.2.3.verify",
  "imaging_report/examination:0/imaging_examination_result:0/imaging_selection:0/series_instance_uid|id": "1.2.840.10008.1.2.3.verify.1",
  "imaging_report/examination:0/imaging_examination_result:0/imaging_selection:0/modality": "SEG",
  "imaging_report/examination:0/imaging_examination_result:0/imaging_selection:0/retrieve_uri:0": "https://example.test/dicomweb/studies/1.2.840.10008.1.2.3.verify/series/1.2.840.10008.1.2.3.verify.1",
  "imaging_report/examination:0/imaging_examination_result:0/imaging_selection:0/instance:0/sop_instance_uid|id": "1.2.840.10008.1.2.3.verify.1.1",
  "imaging_report/examination:0/imaging_examination_result:0/imaging_selection:0/instance:0/segment_number:0": 1,
  "imaging_report/examination:0/imaging_examination_result:0/imaging_selection:0/measurement:0/measurement_name": "Volume",
  "imaging_report/examination:0/imaging_examination_result:0/imaging_selection:0/measurement:0/value/quantity_value|magnitude": 12.5,
  "imaging_report/examination:0/imaging_examination_result:0/imaging_selection:0/measurement:0/value/quantity_value|unit": "ml",
}
out.write_text(json.dumps(flat), encoding="utf-8")
PY

echo "Creating EU composition..."
comp_code="$(curl -sS -D "$TMP_DIR/comp.hdr" -o "$TMP_DIR/comp.json" -w "%{http_code}" \
  -X POST "${REST}/ehr/${EHR_ID}/composition?templateId=$(python -c "import urllib.parse; print(urllib.parse.quote('''$TEMPLATE_ID'''))")&format=FLAT" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  -H "Prefer: return=representation" \
  --data-binary @"$TMP_DIR/flat.json" || true)"
if [[ "$comp_code" != "201" && "$comp_code" != "200" ]]; then
  echo "Composition create failed (${comp_code})" >&2
  sed -n '1,120p' "$TMP_DIR/comp.json" >&2 || true
  exit 1
fi
COMP_UID="$(python -c "
import json,re,os
from pathlib import Path
base=Path(os.environ['VERIFY_TMP_WIN'])
data=json.load(open(base/'comp.json',encoding='utf-8'))
uid=data.get('_uid') or data.get('uid') or ''
if isinstance(uid,dict): uid=uid.get('value') or ''
if not uid:
  h=(base/'comp.hdr').read_text(encoding='utf-8')
  m=re.search(r'(?i)location:\\s*.*/composition/([^\\s]+)', h)
  uid=m.group(1).strip() if m else ''
print(uid)
")"
COMP_UID="${COMP_UID//$'\r'/}"
OBJ_UID="${COMP_UID%%::*}"
echo "  Composition UID: ${COMP_UID}"

echo "AQL lookup..."
aql_code="$(curl -sS -o "$TMP_DIR/aql.json" -w "%{http_code}" \
  -X POST "${REST}/query/aql" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  --data "{\"q\":\"SELECT c/uid/value FROM EHR e[ehr_id/value='${EHR_ID}'] CONTAINS COMPOSITION c\"}" || true)"
if [[ "$aql_code" != "200" ]]; then
  echo "AQL failed (${aql_code})" >&2
  sed -n '1,80p' "$TMP_DIR/aql.json" >&2 || true
  exit 1
fi
export VERIFY_WANT_UID="$COMP_UID"
export VERIFY_OBJ_UID="$OBJ_UID"
python - <<'PY'
import json, os
from pathlib import Path
data=json.load(open(Path(os.environ['VERIFY_TMP_WIN'])/'aql.json',encoding='utf-8'))
rows=data.get('rows') or []
uids=[]
for row in rows:
  if not row: continue
  cell=row[0]
  if isinstance(cell, dict):
    uids.append(str(cell.get('value') or ''))
  else:
    uids.append(str(cell or ''))
want=os.environ['VERIFY_WANT_UID']
obj=os.environ['VERIFY_OBJ_UID']
ok=any(u==want or u.startswith(obj+'::') or u==obj for u in uids)
print('  AQL rows:', len(uids))
if not ok:
  raise SystemExit(f'Composition not found in AQL: want={want!r} got={uids!r}')
print('  AQL OK')
PY

echo "GET composition FLAT + assert paths..."
get_code="$(curl -sS -o "$TMP_DIR/get-flat.json" -w "%{http_code}" \
  -H "Accept: application/json" \
  "${REST}/ehr/${EHR_ID}/composition/$(python -c "import urllib.parse; print(urllib.parse.quote('''$OBJ_UID'''))")?format=FLAT" || true)"
if [[ "$get_code" != "200" ]]; then
  echo "GET FLAT failed (${get_code})" >&2
  sed -n '1,80p' "$TMP_DIR/get-flat.json" >&2 || true
  exit 1
fi
python - <<'PY'
import json, os
from pathlib import Path
data=json.load(open(Path(os.environ['VERIFY_TMP_WIN'])/'get-flat.json', encoding='utf-8'))
required = [
  'imaging_report/examination:0/imaging_examination_result:0/any_event:0/study_name',
  'imaging_report/examination:0/imaging_examination_result:0/any_event:0/modality:0',
  'imaging_report/examination:0/imaging_examination_result:0/any_event:0/imaging_findings',
  'imaging_report/examination:0/imaging_examination_result:0/study_instance_identifier/identifier_value|id',
  'imaging_report/examination:0/imaging_examination_result:0/key_image:0/content_name',
  'imaging_report/examination:0/imaging_examination_result:0/lesion_anomaly:0/label',
  'imaging_report/examination:0/imaging_examination_result:0/imaging_selection:0/anchor_identifier',
  'imaging_report/examination:0/imaging_examination_result:0/imaging_selection:0/measurement:0/measurement_name',
  'imaging_report/impression:0/imaging_diagnosis:0/problem_diagnosis_name',
  'imaging_report/recommendation:0/recommendation:0/recommendation:0',
]
missing=[p for p in required if p not in data]
if missing:
  raise SystemExit('Missing FLAT paths:\n  ' + '\n  '.join(missing))
blocked = [
  'imaging_report/examination:0/imaging_examination_result:0/any_event:0/imaging_diagnosis:0',
  'imaging_report/examination:0/imaging_examination_result:0/any_event:0/recommendation:0',
]
present=[p for p in blocked if p in data]
if present:
  raise SystemExit('Exam duplicate paths should be absent:\n  ' + '\n  '.join(present))
print('  Asserted', len(required), 'FLAT paths OK')
print('  study_name=', data.get(required[0]))
PY

echo ""
echo "verify-eu-flat: OK"
echo "  ehrId=${EHR_ID}"
echo "  compositionUid=${COMP_UID}"
