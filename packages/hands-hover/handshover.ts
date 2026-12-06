import { GesturePipeline, type GestureEvent } from './gestures/gestures.ts';
import { POSE_LABELS, type PoseName } from './gestures/hands.ts';
import {
  autoConnect,
  createInitialState,
  hasSeededCamera,
  publishSceneOps,
  refreshSceneFromStatus,
  setStatusListener,
} from './hub.ts';
import {
  applyLookFromA,
  applyPan,
  applyRotate,
  applyZoom,
  buildCameraPutOps,
  cameraPoseFromSceneDoc,
  sceneDocWithCamera,
} from './scene-update.ts';
import { HandTracker, listVideoInputs } from './tracker.ts';
import { HANDSHOVER_ACTOR, LOG_PREFIX } from './config.ts';

const state = createInitialState();
const pipeline = new GesturePipeline();
let tracker: HandTracker | null = null;
let publishBusy = false;
const pendingOps: Array<Record<string, unknown>> = [];
/** Cap outbound scene-update publishes (absolute camera puts coalesce to latest). */
const SCENE_UPDATE_MAX_HZ = 5;
const MIN_PUBLISH_INTERVAL_MS = 1000 / SCENE_UPDATE_MAX_HZ;
let lastPublishAt = 0;
let flushTimer: ReturnType<typeof setTimeout> | null = null;
/** Last debounced control-hand pose from the pipeline (while tracking). */
let seenPose: PoseName | null = null;

const ACTION_LABELS: Record<string, string> = {
  rotate: 'Rotate',
  pan: 'Pan',
  zoom: 'Zoom',
  swipe: 'Swipe',
  scroll: 'Scroll',
  slice_zoom: 'Slice zoom',
  slice_pan: 'Slice pan',
};

const HOLD_LABELS: Record<string, string> = {
  pause: 'Pause',
  recenter: 'Reset view',
};

function $(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el;
}

function setText(id: string, text: string): void {
  $(id).textContent = text;
}

function capitalizePose(pose: PoseName): string {
  const label = POSE_LABELS[pose] || pose;
  return label.length ? label[0].toUpperCase() + label.slice(1) : label;
}

function gestureStatusText(): string {
  if (!state.tracking) return '';
  if (state.gesturePaused) return 'Paused';
  const prog = state.gestureProgress;
  if (prog.key) {
    const hold = HOLD_LABELS[prog.key] || prog.key;
    return `${hold} ${(prog.fraction * 100).toFixed(0)}%`;
  }
  if (state.gestureAction) {
    return ACTION_LABELS[state.gestureAction] || state.gestureAction;
  }
  if (seenPose) return capitalizePose(seenPose);
  return '—';
}

function blinkSceneLed(): void {
  const led = document.getElementById('sceneLed');
  if (!(led instanceof HTMLElement)) return;
  led.classList.remove('hh-led-blink');
  // Restart CSS animation when publishes arrive back-to-back.
  void led.offsetWidth;
  led.classList.add('hh-led-blink');
}

function render(): void {
  if (
    state.tracking &&
    hasSeededCamera(state) &&
    state.trackingDetail.startsWith('Waiting for Image Display')
  ) {
    state.trackingDetail = 'Tracking';
  }
  setText('trackingDetail', state.trackingDetail);
  const gestureEl = $('gestureStatus');
  const text = gestureStatusText();
  gestureEl.textContent = text;
  const engaged = Boolean(
    state.tracking &&
      !state.gesturePaused &&
      (state.gestureAction || state.gestureProgress.key)
  );
  gestureEl.dataset.active = engaged ? '1' : '0';
  gestureEl.dataset.paused = state.gesturePaused ? '1' : '0';
  ($('startBtn') as HTMLButtonElement).disabled = state.tracking;
  const pauseBtn = $('pauseBtn') as HTMLButtonElement;
  pauseBtn.disabled = !state.tracking;
  pauseBtn.textContent = state.gesturePaused ? 'Continue' : 'Pause';
  ($('stopBtn') as HTMLButtonElement).disabled = !state.tracking;
}

const MAX_SCENE_LOG_CHARS = 80_000;

function appendSceneUpdateLog(
  ops: Array<Record<string, unknown>>,
  ok: boolean
): void {
  const el = document.getElementById(
    'sceneUpdateLog'
  ) as HTMLTextAreaElement | null;
  if (!el) return;
  const message = {
    event: {
      'hub.topic': state.topic,
      'hub.event': 'scene-update',
      context: [{ key: 'scene', resource: { ops } }],
    },
    actor: HANDSHOVER_ACTOR,
    'target.actor': 'ID',
    'target.product.name': '*',
  };
  const stamp = new Date().toISOString().slice(11, 23);
  const block = `[${stamp}] ${ok ? 'ok' : 'fail'}\n${JSON.stringify(message, null, 2)}\n\n`;
  el.value = `${block}${el.value}`.slice(0, MAX_SCENE_LOG_CHARS);
  el.scrollTop = 0;
}

function scheduleFlush(delayMs: number): void {
  if (flushTimer != null) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void flushPublish();
  }, delayMs);
}

async function flushPublish(): Promise<void> {
  if (publishBusy || !pendingOps.length) return;
  const now = performance.now();
  const wait = lastPublishAt + MIN_PUBLISH_INTERVAL_MS - now;
  if (wait > 0) {
    scheduleFlush(wait);
    return;
  }
  publishBusy = true;
  try {
    while (pendingOps.length) {
      const elapsed = performance.now() - lastPublishAt;
      if (lastPublishAt > 0 && elapsed < MIN_PUBLISH_INTERVAL_MS) {
        scheduleFlush(MIN_PUBLISH_INTERVAL_MS - elapsed);
        break;
      }
      const batch = pendingOps.splice(0, pendingOps.length);
      const lastPut = [...batch].reverse().find((op) => op.op === 'put');
      const ops = lastPut ? [lastPut] : batch;
      lastPublishAt = performance.now();
      const ok = await publishSceneOps(state, ops);
      appendSceneUpdateLog(ops, ok);
      if (ok) blinkSceneLed();
    }
  } finally {
    publishBusy = false;
    if (pendingOps.length && flushTimer == null) void flushPublish();
  }
}

function queueCameraPublish(): void {
  // Only absolute puts composed from a STATUS/scene-seeded cam1 (never synthetic default).
  if (!state.cameraPose || !hasSeededCamera(state)) return;
  if (state.connection !== 'connected') return;
  const ops = buildCameraPutOps(state.cameraPose);
  pendingOps.push(...ops);
  void flushPublish();
}

/**
 * Seed from STATUS/scene cam1 only. Returns false when Image Display camera is unknown
 * so callers skip absolute puts that would jump the 3D view.
 */
function ensureCameraPose(): boolean {
  if (state.cameraPose) return true;
  const fromScene = cameraPoseFromSceneDoc(state.sceneDoc);
  if (fromScene) {
    state.cameraPose = fromScene;
    return true;
  }
  return false;
}

function handleEvents(events: GestureEvent[]): void {
  for (const ev of events) {
    const kind = ev[0];
    if (kind === 'mode') {
      state.gestureMode = ev[1];
      state.gesturePaused = ev[2];
    } else if (kind === 'progress') {
      state.gestureProgress = { key: ev[1], fraction: ev[2] };
    } else if (kind === 'action') {
      state.gestureAction = ev[1];
    } else if (kind === 'rotate') {
      if (state.gesturePaused || state.gestureMode !== '3D') continue;
      if (!ensureCameraPose()) continue;
      state.cameraPose = applyRotate(state.cameraPose!, ev[1], ev[2]);
      state.sceneDoc = sceneDocWithCamera(state.sceneDoc, state.cameraPose);
      queueCameraPublish();
    } else if (kind === 'pan') {
      if (state.gesturePaused || state.gestureMode !== '3D') continue;
      if (!ensureCameraPose()) continue;
      state.cameraPose = applyPan(state.cameraPose!, ev[1], ev[2]);
      state.sceneDoc = sceneDocWithCamera(state.sceneDoc, state.cameraPose);
      queueCameraPublish();
    } else if (kind === 'zoom') {
      if (state.gesturePaused || state.gestureMode !== '3D') continue;
      if (!ensureCameraPose()) continue;
      state.cameraPose = applyZoom(state.cameraPose!, ev[1]);
      state.sceneDoc = sceneDocWithCamera(state.sceneDoc, state.cameraPose);
      queueCameraPublish();
    } else if (kind === 'recenter') {
      if (state.gesturePaused) continue;
      if (!ensureCameraPose()) continue;
      // Same cam1 pose as IRA 3D compass "A" (look-from Anterior).
      state.cameraPose = applyLookFromA(state.cameraPose!, state.sceneDoc);
      state.sceneDoc = sceneDocWithCamera(state.sceneDoc, state.cameraPose);
      queueCameraPublish();
    }
  }
  render();
}

async function startTracking(): Promise<void> {
  const video = $('previewVideo') as HTMLVideoElement;
  const canvas = $('previewOverlay') as HTMLCanvasElement;
  const deviceId = ($('cameraSelect') as HTMLSelectElement).value || undefined;

  state.trackingDetail = 'Syncing Image Display camera…';
  render();
  if (state.connection === 'connected') {
    const ok = await refreshSceneFromStatus(state);
    if (!ok && !hasSeededCamera(state)) {
      state.trackingDetail = 'Waiting for Image Display camera…';
      render();
    }
  }

  tracker = new HandTracker({
    onStatus: (detail) => {
      state.trackingDetail = hasSeededCamera(state)
        ? detail
        : 'Waiting for Image Display camera…';
      render();
    },
    onError: (err) => {
      state.trackingDetail = err.message;
      state.tracking = false;
      render();
    },
    onFrame: (frame) => {
      const { events, info } = pipeline.process(frame.t, frame.hands);
      seenPose = (info.C?.pose as PoseName | null | undefined) ?? null;
      if (events.length) handleEvents(events);
      else render();
    },
  });
  pipeline.reset();
  state.gestureMode = '3D';
  state.gesturePaused = false;
  state.gestureAction = null;
  state.gestureProgress = { key: null, fraction: 0 };
  seenPose = null;
  state.tracking = true;
  if (hasSeededCamera(state)) {
    state.trackingDetail = 'Opening camera…';
  } else {
    state.trackingDetail = 'Waiting for Image Display camera…';
  }
  render();
  try {
    await tracker.start({ video, canvas, deviceId });
  } catch (err) {
    console.error(`${LOG_PREFIX} camera start failed`, err);
    state.tracking = false;
    state.trackingDetail =
      err instanceof Error ? err.message : 'Camera start failed';
    seenPose = null;
    render();
  }
}

async function stopTracking(): Promise<void> {
  await tracker?.stop();
  tracker = null;
  state.tracking = false;
  state.trackingDetail = 'Camera idle';
  state.gestureAction = null;
  state.gestureProgress = { key: null, fraction: 0 };
  state.gesturePaused = false;
  seenPose = null;
  if (flushTimer != null) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  pendingOps.length = 0;
  render();
}

async function refreshCameras(): Promise<void> {
  const select = $('cameraSelect') as HTMLSelectElement;
  const prev = select.value;
  let devices: MediaDeviceInfo[] = [];
  try {
    if (!state.tracking) {
      const tmp = await navigator.mediaDevices.getUserMedia({ video: true });
      for (const t of tmp.getTracks()) t.stop();
    }
    devices = await listVideoInputs();
  } catch {
    devices = await listVideoInputs();
  }
  select.innerHTML = '';
  if (!devices.length) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = 'Default camera';
    select.appendChild(opt);
    return;
  }
  for (const d of devices) {
    const opt = document.createElement('option');
    opt.value = d.deviceId;
    opt.textContent = d.label || `Camera ${d.deviceId.slice(0, 6)}`;
    select.appendChild(opt);
  }
  if (prev && devices.some((d) => d.deviceId === prev)) select.value = prev;
}

function wireMenus(): void {
  const settingsBtn = document.getElementById('castSettingsBtn');
  const menu = document.getElementById('castSettingsMenu');
  const aboutModal = document.getElementById('aboutModal') as HTMLElement | null;
  settingsBtn?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (!menu) return;
    const open = menu.hasAttribute('hidden');
    if (open) menu.removeAttribute('hidden');
    else menu.setAttribute('hidden', '');
    settingsBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  document.getElementById('castAboutBtn')?.addEventListener('click', () => {
    menu?.setAttribute('hidden', '');
    settingsBtn?.setAttribute('aria-expanded', 'false');
    if (aboutModal) aboutModal.hidden = false;
  });
  aboutModal?.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      aboutModal.hidden = true;
    });
  });
  aboutModal?.addEventListener('click', (ev) => {
    if (ev.target === aboutModal) aboutModal.hidden = true;
  });
  document.addEventListener('click', () => {
    menu?.setAttribute('hidden', '');
    settingsBtn?.setAttribute('aria-expanded', 'false');
  });
}

function togglePause(): void {
  if (!state.tracking) return;
  pipeline.engine.paused = !pipeline.engine.paused;
  handleEvents([
    ...pipeline.engine.release(),
    ['mode', pipeline.engine.mode, pipeline.engine.paused],
  ]);
}

function wireUi(): void {
  $('startBtn').addEventListener('click', () => void startTracking());
  $('pauseBtn').addEventListener('click', () => togglePause());
  $('stopBtn').addEventListener('click', () => void stopTracking());
  $('refreshCamerasBtn').addEventListener('click', () => void refreshCameras());
  $('clearSceneLogBtn').addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    ($('sceneUpdateLog') as HTMLTextAreaElement).value = '';
  });

  wireMenus();
  setStatusListener(() => render());
  render();
  void refreshCameras();

  console.info(
    `${LOG_PREFIX} boot hub=`,
    state.hubKey,
    'topic=',
    state.topic || '(from token)'
  );
  autoConnect(state).catch((err) => {
    console.error(`${LOG_PREFIX} auto-connect error`, err);
  });
}

wireUi();
