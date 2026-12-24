# Imaging FHIR facade (`imaging-fhir`)

Read-only **P1** HL7 Europe Imaging Report (R4) facade over demo EHRbase (`imaging-openehr`).

| | |
|---|---|
| FHIR base | https://imaging-fhir.fly.dev/fhir |
| EHRbase | https://imaging-openehr.fly.dev/ehrbase |
| Template | Imaging report EU 2 |

## Endpoints

| Method | Path |
|---|---|
| GET | `/fhir/metadata` |
| GET | `/fhir/health` |
| GET | `/fhir/DiagnosticReport/{compositionObjectUid}` |
| GET | `/fhir/DocumentReference/{id}` |
| GET | `/fhir/Composition/{compositionObjectUid}/$document` |

`$document` returns a `Bundle.type=document` (Composition + DiagnosticReport + DocumentReference + Patient stub + ImagingStudy). Regenerated on each call from live openEHR FLAT (P1; frozen signed Bundles are P2).

## Mappings

FHIRconnect-style YAML contracts live in `mappings/p1/`. Runtime mapping is `src/mapEuFlatToP1.ts`.

## Local

```bash
cd packages/reporting/deploy/fhir-facade
npm install
npx esbuild src/server.ts --bundle --platform=node --format=esm --outfile=dist/server.js \
  --banner:js="import { createRequire } from 'module'; const require = createRequire(import.meta.url);"
EHRBASE_URL=https://imaging-openehr.fly.dev/ehrbase node dist/server.js
```

```bash
npm run validate
# optional full IG check:
# FHIR_VALIDATOR_JAR=/path/to/validator_cli.jar npm run validate
```

## Deploy (Fly)

```bash
fly apps create imaging-fhir   # once
fly deploy -c fly.toml -a imaging-fhir --ha=false
```

One machine kept running (`min_machines_running = 1`, `auto_stop_machines = off`, deploy `--ha=false`). CORS is open for the demo openEHR reporting SPA.
