import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { applyCam1ToOrbit } from './apply-scene-camera.ts';
import { LOG_PREFIX } from './config.ts';
import { setChromeButtonsEnabled, wireChrome } from './chrome.ts';
import {
  closeImagingStudyContext,
  connectHub,
  createInitialState,
  noteMeshesApplied,
  setStatusListener,
} from './hub.ts';
import { MeshScene } from './scene-mesh.ts';
import {
  WEBXR_EMPTY_HINT_IDLE,
  WEBXR_EMPTY_HINT_LOADING,
  renderWebxrContext,
  setWebxrEmptyHintText,
  setWebxrEmptyHintVisible,
  wireSegmeshProgressDismiss,
} from './webxr-ui.ts';
import { enterXr } from './xr/enter.ts';
import { browserXr, xrMode } from './xr/support.ts';

const state = createInitialState();
const hashToBytes = new Map<string, Uint8Array>();

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x070b14);
scene.add(new THREE.HemisphereLight(0xffffff, 0x202030, 1.1));
const dir = new THREE.DirectionalLight(0xffffff, 1.0);
dir.position.set(0.8, 1.2, 0.6);
scene.add(dir);

const camera = new THREE.PerspectiveCamera(65, 1, 0.01, 5000);
// Anatomical Z-up (superior) — matches OHIF volume3d / LiveSync RAS viewUp.
camera.up.set(0, 0, 1);
// Default: look from anterior (+Y in RAS) toward origin.
camera.position.set(0, 1.5, 0.4);
scene.add(camera);

const canvas = document.getElementById('view3d') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.xr.enabled = true;

const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 0, 0);
controls.update();

const meshScene = new MeshScene(hashToBytes);
scene.add(meshScene.root);

function fitRoot(): void {
  const box = new THREE.Box3().setFromObject(meshScene.root);
  if (box.isEmpty()) return;
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3()).length();
  controls.target.copy(center);
  if (!(size > 0)) return;
  const dist = Math.max(0.45, size * 0.9);
  // Z-up: stand off along +Y (anterior view in RAS), slight superior bias.
  camera.position.set(
    center.x + dist * 0.25,
    center.y + dist,
    center.z + dist * 0.35
  );
  controls.update();
}

function resize(): void {
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.floor(rect.width));
  const h = Math.max(1, Math.floor(rect.height));
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}

window.addEventListener('resize', resize);
resize();

const xrBtn = document.getElementById('xrBtn') as HTMLButtonElement | null;

function syncEmptyHint(s = state): void {
  const hasMeshes = meshScene.root.children.length > 0;
  if (hasMeshes) {
    setWebxrEmptyHintVisible(false);
    return;
  }
  setWebxrEmptyHintText(
    s.sceneLoading ? WEBXR_EMPTY_HINT_LOADING : WEBXR_EMPTY_HINT_IDLE
  );
  setWebxrEmptyHintVisible(true);
}

setStatusListener((s) => {
  setChromeButtonsEnabled(s.connection === 'connected', s);
  syncEmptyHint(s);
});

function clearMeshesAndBlobs(): void {
  meshScene.clear();
  hashToBytes.clear();
  syncEmptyHint();
}

document.getElementById('closeContextBtn')?.addEventListener('click', () => {
  void closeImagingStudyContext(state, clearMeshesAndBlobs);
});

wireSegmeshProgressDismiss(() => {
  state.pendingSegmeshWait = false;
});
renderWebxrContext(state);
syncEmptyHint();

async function bootHub(): Promise<void> {
  await connectHub(
    state,
    hashToBytes,
    (wire) => {
      if (!state.studyOpen) return;
      meshScene.applyWire(wire);
      fitRoot();
      noteMeshesApplied(state, meshScene.root.children.length);
      syncEmptyHint();
    },
    clearMeshesAndBlobs,
    (pose) => {
      applyCam1ToOrbit(camera, controls, pose);
    }
  );
}

renderer.setAnimationLoop(() => {
  controls.update();
  renderer.render(scene, camera);
});

async function initXrButton(): Promise<void> {
  if (!xrBtn) return;
  const xr = browserXr();
  const mode = await xrMode(xr);
  if (!xr || !mode) {
    xrBtn.disabled = true;
    xrBtn.textContent = 'WebXR unavailable';
    return;
  }
  xrBtn.disabled = false;
  xrBtn.removeAttribute('disabled');
  xrBtn.textContent = mode === 'immersive-ar' ? 'Enter XR (AR)' : 'Enter XR';
  xrBtn.addEventListener('click', () => {
    void (async () => {
      const ok = await enterXr(renderer, xr, mode, () => {
        renderer.setAnimationLoop(() => {
          controls.update();
          renderer.render(scene, camera);
        });
      });
      if (ok) {
        renderer.setAnimationLoop(() => {
          renderer.render(scene, camera);
        });
      } else {
        console.warn(`${LOG_PREFIX} XR session rejected by browser/runtime`);
      }
    })();
  });
}

wireChrome(state);
void initXrButton();
void bootHub().catch((err) => {
  console.error(`${LOG_PREFIX} auto-connect failed`, err);
});
