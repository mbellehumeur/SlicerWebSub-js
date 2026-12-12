#!/usr/bin/env bash
# Bootstrap Registry/Repository simulators (when REST allows) and remind how to seed a CDA.
# After a successful Provide & Register in the Toolkit UI, paste documentUniqueId into
# seed-cda.example.json (and optionally seed-cda.json).
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

BASE_URL="${1:-https://imaging-xds.fly.dev/xdstools6}"
BASE_URL="${BASE_URL%/}"
REG_ID="default__testreg"
REPO_ID="default__testrepo"

echo "XDS base: ${BASE_URL}"

check_sim() {
  local id="$1"
  local code
  code="$(curl -sS -o /dev/null -w '%{http_code}' "${BASE_URL}/rest/simulators/${id}" || true)"
  echo "  ${id}: HTTP ${code}"
  [[ "$code" == "200" ]]
}

echo "Checking simulators…"
if check_sim "$REG_ID" && check_sim "$REPO_ID"; then
  echo "Registry + Repository already present."
else
  echo ""
  echo "Simulators missing. Create them once in the Toolkit UI:"
  echo "  1. Open ${BASE_URL}/"
  echo "  2. Sign in with password: easy (if prompted)"
  echo "  3. Simulators → Create Document Registry id=testReg"
  echo "  4. Simulators → Create Document Repository id=testRepo"
  echo "  5. System Configurations → Add TestSite (wire Register / Provide&Register / Retrieve / Stored Query)"
  echo "  6. Uncheck Validate Against Patient Identity Feed; save"
  echo "  7. Paste Repository Register endpoint into the Repository simulator; save"
  echo ""
  echo "Re-run this script after creating simulators."
  exit 1
fi

echo ""
echo "Seed a sample CDA (ITI-41 Provide & Register):"
echo "  Toolkit UI → Submit → XDS Provide & Register"
echo "  Document: ${SCRIPT_DIR}/sample-imaging-cda.xml"
echo "  Patient ID: EAY131-8931826^^^&1.3.6.1.4.1.21367.13.20.1000&ISO"
echo "  Target: TestSite"
echo ""
echo "Then copy XDSDocumentEntry.uniqueId into seed-cda.example.json → documentUniqueId"
echo "Smoke retrieve:"
echo "  curl -sS '${BASE_URL}/rest/simulators/${REPO_ID}/document/<DOCUMENT_UNIQUE_ID>'"
echo ""
echo "GetAllDocs:"
echo "  curl -sS '${BASE_URL}/rest/simulators/${REG_ID}/xds/GetAllDocs/EAY131-8931826^^^&1.3.6.1.4.1.21367.13.20.1000&ISO'"
