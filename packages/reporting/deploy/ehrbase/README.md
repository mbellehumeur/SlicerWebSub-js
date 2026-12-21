# EHRbase on Fly.io (`imaging-openehr`)

Demo EHRbase + preconfigured Postgres for Hub reporting / openEHR templates.

| App | URL |
|---|---|
| EHRbase | https://imaging-openehr.fly.dev/ehrbase |
| Postgres | `imaging-openehr-db.internal:5432` (private only) |

No auth (local profile). Do not put PHI on this instance.

## Prerequisites

- [flyctl](https://fly.io/docs/flyctl/install/) installed and `fly auth login`
- Copy `.env.example` → `.env` and set strong passwords

## Deploy

```bash
cd packages/reporting/deploy/ehrbase
cp .env.example .env   # edit passwords
chmod +x deploy.sh seed-templates.sh
./deploy.sh
```

Creates apps/volume if missing, sets secrets, deploys both images.

## Seed templates

Uploads production `../../openehr/templates/*.opt` (skips `_*.opt` scratch files): Observation JM + COMPOSITION v1 + rich v2 + rich anomaly (`Imaging examination result report rich anomaly`).

```bash
chmod +x seed-templates.sh seed-composition.sh
# Rebuild rich OPT if needed:
python ../../openehr/templates/_build_opt_v2.py
python ../../openehr/templates/_build_opt_anomaly.py
./seed-templates.sh
# or
./seed-templates.sh https://imaging-openehr.fly.dev/ehrbase
```

## Seed demo composition

Creates EHR subject `idc` / `EAY131-8931826` + rich FLAT composition (Study/Series WADO + IDC S3) and writes `seed-demo.json` / `seed-demo.example.json`:

```bash
./seed-composition.sh
```

Re-seed after OPT changes (new template id required if the previous rich OPT is already on Fly — template DELETE is not supported).

## Smoke checks

```bash
curl -sS https://imaging-openehr.fly.dev/ehrbase
curl -sS -H "Accept: application/json" \
  https://imaging-openehr.fly.dev/ehrbase/rest/openehr/v1/definition/template/adl1.4
```

## Notes

- Region defaults to `iad` (see `fly.*.toml` / `FLY_REGION`).
- EHRbase: one machine kept running (`min_machines_running = 1`, `auto_stop_machines = off`, deploy `--ha=false`).
- EHRbase Machine: shared-cpu-2x / 2GB. Postgres: shared-cpu-1x / 512MB + 3GB volume.
- Swagger: https://imaging-openehr.fly.dev/ehrbase/swagger-ui/index.html
- Demo CORS: `WEB_CORS_ALLOWEDORIGINS=*` (no PHI).
- Reporting client loads `seed-demo.example.json` (or `?ehrId=` / `?compositionUid=`) into the right-hand openEHR panel.
