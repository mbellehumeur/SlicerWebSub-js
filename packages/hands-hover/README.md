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
| Pinch + move | Rotate 3D camera |
| Index + move | Pan |
| Fist + up/down | Zoom |
| Thumb up (1 s) | Recenter on volume |
| Two fists (1 s) | Pause / resume |

Slice scroll / zoom / pan and V-swipe view switching are implemented in the
engine (and covered by tests) but **not published** yet.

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
