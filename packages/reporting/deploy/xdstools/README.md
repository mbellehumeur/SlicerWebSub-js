# NIST XDS Toolkit on Fly.io (`imaging-xds`)

Demo XDS Registry + Repository (XDS-I.b document exchange) for openEHR reporting CDA mode (`?format=cda`).

Vendored from [medblocks/xds-starter](https://github.com/medblocks/xds-starter) (based on [ahdis/xdstools-docker](https://github.com/ahdis/xdstools-docker)).

| | |
|---|---|
| Toolkit UI | https://imaging-xds.fly.dev/xdstools6/ |
| Sign-in | password `easy` (if prompted) |
| Cache volume | `xdstools_cache` → `/your/external/cache/location` |

No auth beyond the toolkit gate. Do not put PHI on this instance. Demo CORS (`*`) is enabled for the reporting SPA.

## Local

```bash
cd packages/reporting/deploy/xdstools
docker build -t xdstools .
docker run --rm -it -p 8080:8080 -p 8888:8888 -p 8443:8443 \
  -v "$PWD/cache:/your/external/cache/location" xdstools
# UI: http://localhost:8080/xdstools6/
```

If cache permission errors appear after first run: `chown -R "$USER" cache/` (or equivalent on Windows).

## Fly deploy

```bash
cd packages/reporting/deploy/xdstools
chmod +x deploy.sh seed-cda.sh
./deploy.sh
```

Creates the app + volume if missing, builds the Dockerfile on Fly, keeps one machine running.

## Bootstrap simulators + seed CDA

One-time (UI or after deploy):

1. Open the Toolkit UI → Simulators → Document Registry `testReg`, Document Repository `testRepo`
2. System Configurations → `TestSite` (wire non-TLS endpoints; uncheck Patient Identity Feed)
3. `./seed-cda.sh` (checks REST) then Provide & Register `sample-imaging-cda.xml`
4. Put the resulting `documentUniqueId` in `seed-cda.example.json`

Reporting client loads that seed (or `?documentUniqueId=` / `?xdsUrl=`) into the CDA right panel.

## Smoke

```bash
curl -sS -o /dev/null -w '%{http_code}\n' https://imaging-xds.fly.dev/xdstools6/
curl -sS https://imaging-xds.fly.dev/xdstools6/rest/simulators/default__testreg
curl -sS https://imaging-xds.fly.dev/xdstools6/rest/simulators/default__testrepo
```

## Notes

- Region defaults to `fra` (Frankfurt).
- Ports 8888 / 8443 are local-only (not exposed on Fly).
- Postman reference: `postman/XDS_Tutorial.postman_collection.json`
