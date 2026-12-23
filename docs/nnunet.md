# nnU-Net Hub service provider

Product **`NNUNET`**: official [nnU-Net Model Hub](https://github.com/MIC-DKFZ/nnUNet)
inference (v2.9.0). The Evidence Creator contract matches mHub / FennecSeg:
checkbox catalog, `context.models`, one SEG per selected model, final status
**`Job complete`**.

v1 is **single-channel only** (one CT or one MRI series). 66 official hub
models. Multi-channel ids such as `brats2021` are rejected.

Inference runs in Docker (`websub/nnunet:cu128`, PyTorch **cu128** for
Blackwell / RTX 50). Weights are **not** in the image; the first job for a
model downloads into `/var/lib/websub-workers/models/nnunet`.

DICOM conversion uses the shared CPU sidecar `websub/tools:cpu`.

Worker source of truth:
[SlicerWebSub-workers/nnunet](https://github.com/mbellehumeur/SlicerWebSub-workers/tree/main/nnunet).

## Build images

From the workers repo root:

```bash
docker build -t websub/nnunet:cu128 \
  -f nnunet/docker/Dockerfile \
  nnunet/docker

docker build -t websub/tools:cpu \
  -f tools/docker/Dockerfile \
  tools/docker
```

See workers [`nnunet/docker/README.md`](https://github.com/mbellehumeur/SlicerWebSub-workers/blob/main/nnunet/docker/README.md).
The first job needs outbound Hugging Face access. Later jobs reuse the host cache.

## Evidence Creator dialog — SlicerWebSub-js

Reuse the **shared mHub/EUCAIM/FennecSeg picker** (`createPicker` in
[`packages/websub-worker-clients/src/evidenceCreatorsDialog.js`](../packages/websub-worker-clients/src/evidenceCreatorsDialog.js)
and the OHIF twin). nnU-Net contributes the **catalog contents**
(66 tickable single-channel models); mHub contributes the **dialog chrome**
(Body part, Find anatomy, checkbox list, “Select at least one model”,
`context.models`).

Match product name **`NNUNET` exactly**. EUCAIM already uses `NNUNET_EUCAIM` /
`NNUNET-EUCAIM`. A `startsWith('NNUNET')` matcher would classify EUCAIM as
nnU-Net.

### 1. Sync product card

Add to `packages/client/tools/sync_inference_info.js`:

```js
{ name: 'nnunet.info.json', srcRel: path.join('nnunet', 'nnunet.info.json') },
```

Strip `localCapable` after copy. The worker card sets `"localCapable": true`;
there is no browser runtime.

```bash
node packages/client/tools/sync_inference_info.js
```

### 2. Catalog / protocol wiring

- `packages/client/src/inferenceServers.js` — import info JSON; append to
  `HUB_INFERENCE_SERVERS`; in `buildInferenceRunContextExtras`, if
  `id === 'nnunet'` return `{ models }` like mhub/eucaim/fennecseg
- `packages/client/src/statusProtocol.js` —
  `NNUNET_PRODUCT_ALIASES = ['NNUNET']`; include in `isInferenceProduct`
- `packages/websub-worker-clients/src/nnunet-models.ts` — slim catalog
  derived from workers `nnunet/models.json` → `models[]` only (skip
  `deferredMultiChannel`)
- `packages/websub-worker-clients/src/modality.js` — CT/MR gate (`Needs CT/MR`);
  CBCT stays gated
- `evidenceCreatorsDialog.js` + OHIF `EvidenceCreatorsDialog.tsx` — register
  `nnunet` in `pickers` / `activeModelPicker`; Run requires ≥1 selected
  model; publish `{ models }`; treat **`Job complete`** as done and load every
  published SEG
- Multi-instance: existing picker (`target.product.name=NNUNET` +
  `target.subscriber.name`)

Dialog UX:

- Title **nnU-Net**
- Blurb: Official nnU-Net Model Hub — tick one or more single-channel models.
  Research use only; weight licenses vary.
- CT or MR enables Run; CR/DX/PT/CBCT gated
- Per-model filter: keep models whose catalog `modalities` include the open
  study. Mixed ids `amos2022`, `care2025-whs`, `topcow2024` list CT and MR.
- Default: no model pre-checked
- On success: load each published DICOM SEG; keep dialog open

## Citation

Isensee, F., et al. (2021). nnU-Net: a self-configuring method for deep
learning-based biomedical image segmentation. Nature Methods.
https://doi.org/10.1038/s41592-020-01008-z
