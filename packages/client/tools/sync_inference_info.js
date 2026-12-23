/**
 * Copy <name>/<name>.info.json from SlicerWebSub-workers into src/inferenceInfo/.
 * Non-fatal if workers dir is missing and src/inferenceInfo already has files.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(clientRoot, '../..');
const candidates = [
  path.resolve(repoRoot, '../SlicerWebSub-workers'),
  // Legacy fallbacks
  path.resolve(repoRoot, '../SlicerWebSub/WebSubInterface/service_providers/products'),
  path.resolve(repoRoot, '../slicer-cast-extension/CastInterface/cast_resource_servers/products'),
  path.resolve(repoRoot, '../cast-interface/slicer-cast-extension/CastInterface/cast_resource_servers/products'),
];
const productsDir = candidates.find((p) => fs.existsSync(p));
const outDir = path.join(clientRoot, 'src', 'inferenceInfo');

/** @type {Array<{ name: string, srcRel: string }>} */
const FILES = [
  { name: 'mhub.info.json', srcRel: path.join('mhub', 'mhub.info.json') },
  { name: 'eucaim.info.json', srcRel: path.join('eucaim', 'eucaim.info.json') },
  { name: 'vox2seglam.info.json', srcRel: path.join('vox2seglam', 'vox2seglam.info.json') },
  { name: 'total_segmentator.info.json', srcRel: path.join('total_segmentator', 'total_segmentator.info.json') },
  { name: 'dental_segmentator.info.json', srcRel: path.join('dental_segmentator', 'dental_segmentator.info.json') },
  { name: 'torchxrayvision.info.json', srcRel: path.join('torchxrayvision', 'torchxrayvision.info.json') },
  { name: 'flexray.info.json', srcRel: path.join('flexray', 'flexray.info.json') },
  { name: 'tangerine.info.json', srcRel: path.join('tangerine', 'tangerine.info.json') },
  { name: 'impactseg.info.json', srcRel: path.join('impactseg', 'impactseg.info.json') },
  { name: 'fennecseg.info.json', srcRel: path.join('fennecseg', 'fennecseg.info.json') },
  { name: 'nnunet.info.json', srcRel: path.join('nnunet', 'nnunet.info.json') },
];

function hasExistingOutputs() {
  return FILES.every(({ name }) => fs.existsSync(path.join(outDir, name)));
}

if (!productsDir) {
  if (hasExistingOutputs()) {
    console.warn('Products dir not found; keeping existing src/inferenceInfo/.');
    process.exit(0);
  }
  console.error('No SlicerWebSub-workers (or legacy products) directory found.');
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });
for (const { name, srcRel } of FILES) {
  const src = path.join(productsDir, srcRel);
  const dest = path.join(outDir, name);
  if (!fs.existsSync(src)) {
    console.warn(`skip missing ${srcRel}`);
    continue;
  }
  fs.copyFileSync(src, dest);
  // Worker card is localCapable, but FennecSeg / nnU-Net have no browser runtime.
  if (name === 'fennecseg.info.json' || name === 'nnunet.info.json') {
    const raw = JSON.parse(fs.readFileSync(dest, 'utf8'));
    if (raw && typeof raw === 'object' && 'localCapable' in raw) {
      delete raw.localCapable;
      fs.writeFileSync(dest, `${JSON.stringify(raw, null, 2)}\n`);
    }
  }
  console.log(`synced ${name}`);
}
