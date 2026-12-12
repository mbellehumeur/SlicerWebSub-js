#!/usr/bin/env bash
# Create / update imaging-xds (NIST XDS Toolkit) on Fly.io.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

if ! command -v fly >/dev/null 2>&1; then
  echo "flyctl (fly) is required: https://fly.io/docs/flyctl/install/" >&2
  exit 1
fi

: "${FLY_REGION:=fra}"
APP="imaging-xds"
VOLUME_NAME="xdstools_cache"

if fly status -a "$APP" >/dev/null 2>&1; then
  echo "App ${APP} already exists"
else
  echo "Creating app ${APP}..."
  fly apps create "$APP"
fi

if ! fly volumes list -a "$APP" 2>/dev/null | grep -q "$VOLUME_NAME"; then
  echo "Creating volume ${VOLUME_NAME} in ${FLY_REGION}..."
  fly volumes create "$VOLUME_NAME" --app "$APP" --region "$FLY_REGION" --size 3 -y
else
  echo "Volume ${VOLUME_NAME} already exists"
fi

echo "Deploying ${APP} (single machine, no HA)..."
fly deploy -c fly.toml -a "$APP" --ha=false

echo ""
echo "Done."
echo "  Toolkit UI: https://${APP}.fly.dev/xdstools6/"
echo "  Sign-in password (if prompted): easy"
echo "  Bootstrap simulators: see README.md, then ./seed-cda.sh"
echo "  Smoke: curl -sS -o /dev/null -w '%{http_code}\\n' https://${APP}.fly.dev/xdstools6/"
