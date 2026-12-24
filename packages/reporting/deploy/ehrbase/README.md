# EHRbase on Fly.io (`imaging-openehr`)

Demo EHRbase + preconfigured Postgres for the openEHR reporting app / openEHR templates.

| App | URL |
|---|---|
| EHRbase | https://imaging-openehr.fly.dev/ehrbase |
| Postgres | `imaging-openehr-db.internal:5432` (private only) |

No auth (local profile). Do not put PHI on this instance.

Admin API + template overwrite are enabled on this demo so `./reset-db.sh` can wipe EHRs/templates and re-upload revised OPTs. Do not enable those flags on a PHI-bearing instance.

## Prerequisites

- [flyctl](https://fly.io/docs/flyctl/install/) installed and `fly auth login`
- Copy `.env.example` → `.env` and set strong passwords

## Deploy

```bash
cd packages/reporting/deploy/ehrbase
cp .env.example .env   # edit passwords
chmod +x deploy.sh seed-templates.sh seed-composition.sh reset-db.sh
./deploy.sh
```

Creates apps/volume if missing, sets secrets, deploys both images.

## Reset DB / re-seed

Deletes **all** EHRs and templates via Admin API, then re-uploads every production OPT (no demo composition — the reporting app creates drafts locally and persists on **Sync to openEHR**):

```bash
chmod +x reset-db.sh
./reset-db.sh -y
# or
./reset-db.sh -y https://imaging-openehr.fly.dev/ehrbase
```

Use this when iterating on a same-`template_id` OPT (including `Imaging_report_EU.opt`). Without a wipe, EHRbase returns `409` on re-upload.

## Seed templates

Uploads production `../../openehr/templates/*.opt` (skips `_*.opt` scratch files): Observation JM + COMPOSITION v1 + rich v2 + rich anomaly + **Imaging report EU** + **Imaging report EU 2**.

```bash
chmod +x seed-templates.sh seed-composition.sh
# Rebuild OPTs if needed:
python ../../openehr/templates/_build_opt_v2.py
python ../../openehr/templates/_build_opt_anomaly.py
python ../../openehr/templates/_build_opt_eu.py
./seed-templates.sh
# or
./seed-templates.sh https://imaging-openehr.fly.dev/ehrbase
```

## Seed demo composition (optional smoke test)

Not part of `reset-db.sh`. Creates EHR subject `idc` / `EAY131-8931826` + rich FLAT composition and writes `seed-demo.json` for deep-link testing (`?ehrId=&compositionUid=`):

```bash
./seed-composition.sh
```

The openEHR reporting app boots an in-memory draft from the open study and only writes compositions on Sync.

## Verify Imaging report EU 2 FLAT

```bash
chmod +x verify-eu-flat.sh
./verify-eu-flat.sh
```

Refreshes `../../openehr/eu-flat-example.json`, creates a throwaway EHR + composition (including `key_image`, `lesion_anomaly`, and `imaging_selection`), runs AQL, asserts Hub FLAT paths.

## Smoke checks

```bash
curl -sS https://imaging-openehr.fly.dev/ehrbase
curl -sS -H "Accept: application/json" \
  https://imaging-openehr.fly.dev/ehrbase/rest/openehr/v1/definition/template/adl1.4
```

FHIR facade (P1): see [`../fhir-facade/README.md`](../fhir-facade/README.md) → https://imaging-fhir.fly.dev/fhir

## Notes

- Region defaults to `iad` (see `fly.*.toml` / `FLY_REGION`).
- EHRbase: one machine kept running (`min_machines_running = 1`, `auto_stop_machines = off`, deploy `--ha=false`).
- EHRbase Machine: shared-cpu-2x / 2GB. Postgres: shared-cpu-1x / 512MB + 3GB volume.
- Swagger: https://imaging-openehr.fly.dev/ehrbase/swagger-ui/index.html
- Demo CORS: `WEB_CORS_ALLOWEDORIGINS=*` (no PHI).
- Demo Admin flags in `fly.ehrbase.toml`: `ADMINAPI_ACTIVE`, `ADMINAPI_ALLOWDELETEALL`, `EHRBASE_TEMPLATE_ALLOWOVERWRITE`.
- Reporting client loads `seed-demo.example.json` (or `?ehrId=` / `?compositionUid=`) into the right-hand openEHR panel.
