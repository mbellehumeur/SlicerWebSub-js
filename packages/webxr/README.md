# WebXR WebSub client

Quest Browser-oriented WebXR client for Slicer Hub LiveSync (`@slicer-hub/webxr`).

This app:

- Auto-connects with `@slicer-hub/client` (Worklist deep-link: `topic` + `id-token`)
- Reporting-style header chrome (Worklist, status capsule, Enter XR, conference, language, theme/About)
- Subscribes as Image Display (`ID`) + `WEBXR_CLIENT`; hydrates Current context via STATUS on connect
- Listens to `imagingstudy-open`, `scene-update`, and (when `MESH_SOURCE=segmesh`) inbound SEG `dicom-send`
- Ingests LiveSync `HubBlobs` + `Snapshot` (meshes from OHIF or SEGMESH per `MESH_SOURCE` in `config.ts`)
- Full-bleed Three.js desktop preview (orbit); immersive XR when the browser supports it

## Run

From repo root:

```bash
npm run serve:webxr
```

Open `http://127.0.0.1:8190`, or use Worklist **Image Displays → WebXR**.

Optional query params:

- `topic=<hub-topic>`
- `id-token=<hub-token>`
- `userName=<display-name>`

Hub mount after `build_all_clients`: `/webxr-client/`.

## Expected mesh source

Controlled by `MESH_SOURCE` in `config.ts` (keep in sync with ohif-extension). Default **`ohif`**:

| `MESH_SOURCE` | Mesh producer |
|---------------|---------------|
| `ohif` (default) | OHIF Labelmap→Surface, then LiveSync `scene-update` to product `WEBXR` |
| `segmesh` | This client `dicom-send`s SEG → **SEGMESH**; worker publishes LiveSync |

1. Worklist / STATUS / EC SEG (`target.actor: ID`) brings study + SEG onto the topic.
2. Producer publishes HubBlobs then Snapshot.
3. Surfaces appear in the canvas (headset optional).
