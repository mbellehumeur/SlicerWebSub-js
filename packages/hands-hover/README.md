# HandsHover (Hub)

Browser app that captures hand gestures with a webcam (MediaPipe Hand Landmarker)
and publishes **3D camera** updates to Image Display via Hub `scene-update`
(`target.actor: ID`, node `cam1`).

**Research tool. Not a medical device.** Camera frames are processed locally in
the browser; they are not uploaded.

## Credit

Gesture engine adapted from
[HandsHover](https://github.com/PaulMLH/HandsHover) by **Dr Paul Martre**
(Apache 2.0). Upstream controls 3D Slicer views directly; this package ports the
pure-Python engine to TypeScript and drives IRA / Image Display over Hub.

## v1 scope

| Gesture | Effect |
|---|---|
| Pinch + move (3D viewport) | Rotate 3D camera (`cam1`) |
| Pinch + move (stack viewport) | Scroll slices (`iraSlice-*` or OHIF `{op:scroll}`) |
| Index + move | Pan (3D cam1, or OHIF stack `{op:pan}`) |
| Fist + up/down | Zoom (3D cam1, or OHIF stack `{op:zoom}`) |
| V + horizontal swipe | OHIF: next/prev grid viewport (`activateViewport`); IRA: cycle local view mode |
| Thumb up (1 s) | Recenter on volume (3D) |
| Two fists (1 s) | Pause / resume |

Active viewport comes from Image Display **STATUS** `sceneview` on connect/Start
(camera + mode seed). When both OHIF and IRA answer, HandsHover locks to that
OHIF subscriber until Hub `subscription-removed`. While tracking, OHIF pushes
`sceneview` on Hub `scene-update` when the active viewport or hanging protocol
changes.

## Run

```bash
# from SlicerWebSub-js root
npm install
npm run serve:hands-hover
```

Open http://localhost:8180/

1. Connect to a Hub (local default `127.0.0.1:2018`).
2. Set the same **topic** as your Image Display / worklist study.
3. Open a volume in IRA (SlicerLive) Image Display.
4. **Refresh scene** to adopt `cam1` from STATUS.
5. **Start gesture control** and use one hand ~40–80 cm from the camera.

## Build

```bash
npm run build -w @slicer-hub/hands-hover
```

## Tests

```bash
node --experimental-strip-types --test Testing/hands-hover/test_gestures.ts
```

## License

- Hub package sources: MIT (same as sibling `@slicer-hub/*` apps).
- Ported gesture / filter / synthetic hand code: Apache 2.0, © Paul Martre
  (HandsHover).
- MediaPipe models: © Google, Apache 2.0.
