#!/usr/bin/env bash
# Create / update imaging-openehr-db + imaging-openehr on Fly.io.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

if ! command -v fly >/dev/null 2>&1; then
  echo "flyctl (fly) is required: https://fly.io/docs/flyctl/install/" >&2
  exit 1
fi

if [[ -f .env ]]; then
  # shellcheck disable=SC1091
  set -a
  source .env
  set +a
else
  echo "No .env found — copy .env.example to .env and set passwords first." >&2
  exit 1
fi

: "${POSTGRES_PASSWORD:?Set POSTGRES_PASSWORD in .env}"
: "${EHRBASE_PASSWORD:?Set EHRBASE_PASSWORD in .env}"
: "${EHRBASE_PASSWORD_ADMIN:?Set EHRBASE_PASSWORD_ADMIN in .env}"
: "${EHRBASE_USER:=ehrbase_restricted}"
: "${EHRBASE_USER_ADMIN:=ehrbase}"
: "${FLY_REGION:=iad}"

EHRBASE_APP="imaging-openehr"
DB_APP="imaging-openehr-db"
VOLUME_NAME="ehrbase_pg_data"

ensure_app() {
  local app="$1"
  if fly status -a "$app" >/dev/null 2>&1; then
    echo "App ${app} already exists"
  else
    echo "Creating app ${app}..."
    fly apps create "$app"
  fi
}

ensure_app "$DB_APP"
ensure_app "$EHRBASE_APP"

if ! fly volumes list -a "$DB_APP" 2>/dev/null | grep -q "$VOLUME_NAME"; then
  echo "Creating volume ${VOLUME_NAME} in ${FLY_REGION}..."
  fly volumes create "$VOLUME_NAME" --app "$DB_APP" --region "$FLY_REGION" --size 3 -y
else
  echo "Volume ${VOLUME_NAME} already exists"
fi

echo "Setting Postgres secrets on ${DB_APP}..."
fly secrets set -a "$DB_APP" \
  POSTGRES_PASSWORD="$POSTGRES_PASSWORD" \
  PASSWORD="$POSTGRES_PASSWORD" \
  EHRBASE_USER="$EHRBASE_USER" \
  EHRBASE_PASSWORD="$EHRBASE_PASSWORD" \
  EHRBASE_USER_ADMIN="$EHRBASE_USER_ADMIN" \
  EHRBASE_PASSWORD_ADMIN="$EHRBASE_PASSWORD_ADMIN"

echo "Deploying ${DB_APP}..."
fly deploy -c fly.postgres.toml -a "$DB_APP" --image ehrbase/ehrbase-v2-postgres:16.2

echo "Setting EHRbase secrets on ${EHRBASE_APP}..."
fly secrets set -a "$EHRBASE_APP" \
  DB_PASS="$EHRBASE_PASSWORD" \
  DB_PASS_ADMIN="$EHRBASE_PASSWORD_ADMIN"

echo "Deploying ${EHRBASE_APP} (single machine, no HA)..."
fly deploy -c fly.ehrbase.toml -a "$EHRBASE_APP" --image ehrbase/ehrbase --ha=false

echo ""
echo "Done."
echo "  EHRbase: https://${EHRBASE_APP}.fly.dev/ehrbase"
echo "  Swagger: https://${EHRBASE_APP}.fly.dev/ehrbase/swagger-ui/index.html"
echo "  Seed templates: ./seed-templates.sh"
echo "  Smoke: curl -sS https://${EHRBASE_APP}.fly.dev/ehrbase/rest/openehr/v1/definition/template/adl1.4"
