/**
 * Header Current context + SEGMESH progress dialog.
 */

import type { AppState } from './hub.ts';

/** Prefer study/scene resource.description from ImagingStudy-open (reporting parity). */
function imagingStudyContextDescription(ctx: unknown[]): string {
  if (!Array.isArray(ctx)) return '';
  for (const item of ctx) {
    if (!item || typeof item !== 'object') continue;
    const row = item as { key?: unknown; resource?: Record<string, unknown> };
    const key = String(row.key || '');
    if (key !== 'study' && key !== 'scene') continue;
    const description = String(row.resource?.description ?? '').trim();
    if (description) return description;
  }
  return '';
}

function contextFileCount(ctx: unknown[]): number {
  let n = 0;
  for (const item of ctx) {
    if (!item || typeof item !== 'object') continue;
    const row = item as { key?: unknown; resource?: { files?: unknown } };
    if (String(row.key || '') !== 'study' && String(row.key || '') !== 'scene') {
      continue;
    }
    const files = row.resource?.files;
    if (Array.isArray(files)) n += files.length;
  }
  return n;
}

export const WEBXR_EMPTY_HINT_IDLE =
  'Open a label map segmentation in OHIF 3D viewer to have the surfaces (mesh) calculated and transferred to WebXR.';

export const WEBXR_EMPTY_HINT_LOADING =
  'Receiving scene… downloading mesh data and preparing the display.';

/** Empty canvas hint when no LiveSync meshes are present. */
export function setWebxrEmptyHintVisible(visible: boolean): void {
  const el = document.getElementById('wxEmptyHint');
  if (!el) return;
  el.hidden = !visible;
}

/** Update the empty-canvas status copy (idle vs loading). */
export function setWebxrEmptyHintText(text: string): void {
  const el = document.getElementById('wxEmptyHint');
  if (!el) return;
  el.textContent = String(text || '').trim() || WEBXR_EMPTY_HINT_IDLE;
}

/** Worklist/reporting-style Current context capsule. */
export function renderWebxrContext(state: AppState): void {
  const el = document.getElementById('webxrContext');
  if (!el) return;
  const capsule = el.closest('.rp-capsule');
  const open = state.lastImagingStudyOpenContext.length > 0;
  const fromContext = open
    ? imagingStudyContextDescription(state.lastImagingStudyOpenContext)
    : '';
  const fileCount = open ? contextFileCount(state.lastImagingStudyOpenContext) : 0;
  const fallback =
    open && !fromContext
      ? fileCount > 0
        ? `Study open · ${fileCount} file${fileCount === 1 ? '' : 's'}`
        : 'Study open'
      : '';
  const description = fromContext || fallback;
  const hasContext = Boolean(open && description);
  capsule?.classList.toggle('is-open', hasContext);

  el.replaceChildren();
  const label = document.createElement('span');
  label.className = 'rp-context-label';
  label.textContent = 'Current context:';
  const value = document.createElement('span');
  value.className = 'rp-context-value';
  value.textContent = hasContext ? description : 'none';
  value.title = description || '';
  el.append(label, ' ', value);

  const closeBtn = document.getElementById(
    'closeContextBtn'
  ) as HTMLButtonElement | null;
  if (closeBtn) {
    closeBtn.hidden = !hasContext;
    closeBtn.disabled = !hasContext;
  }
}

function stampLine(line: string): string {
  const text = String(line || '').replace(/\s+$/, '');
  if (!text) return '';
  if (/^\[[^\]]+\]\s/.test(text)) return text;
  return `[${new Date().toLocaleTimeString()}] ${text}`;
}

export function openSegmeshProgressDialog(): void {
  const root = document.getElementById('segmeshProgressDialog');
  const log = document.getElementById('segmeshProgressLog');
  const dismiss = document.getElementById(
    'segmeshProgressDismiss'
  ) as HTMLButtonElement | null;
  if (log) log.textContent = '';
  if (dismiss) {
    dismiss.disabled = true;
    dismiss.setAttribute('disabled', '');
  }
  if (root) root.hidden = false;
}

export function appendSegmeshProgress(line: string): void {
  const log = document.getElementById('segmeshProgressLog');
  if (!log) return;
  const stamped = stampLine(line);
  if (!stamped) return;
  log.textContent = log.textContent
    ? `${log.textContent}\n${stamped}`
    : stamped;
  log.scrollTop = log.scrollHeight;
}

export function setSegmeshProgressDismissEnabled(enabled: boolean): void {
  const dismiss = document.getElementById(
    'segmeshProgressDismiss'
  ) as HTMLButtonElement | null;
  if (!dismiss) return;
  dismiss.disabled = !enabled;
  if (enabled) dismiss.removeAttribute('disabled');
  else dismiss.setAttribute('disabled', '');
}

export function closeSegmeshProgressDialog(): void {
  const root = document.getElementById('segmeshProgressDialog');
  if (root) root.hidden = true;
}

/** Wire dismiss controls; `onDismiss` clears pending SEGMESH wait. */
export function wireSegmeshProgressDismiss(onDismiss?: () => void): void {
  const dismiss = () => {
    onDismiss?.();
    closeSegmeshProgressDialog();
  };
  document
    .getElementById('segmeshProgressDismiss')
    ?.addEventListener('click', dismiss);
  document
    .querySelector('#segmeshProgressDialog [data-close-modal]')
    ?.addEventListener('click', dismiss);
}
