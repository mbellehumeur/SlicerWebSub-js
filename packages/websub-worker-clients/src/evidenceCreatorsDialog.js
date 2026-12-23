/**
 * Shared Evidence Creators floating dialog (vanilla DOM).
 * Used by the worklist and IRA; mirrors the IRA "Medical Inference" window.
 *
 * State / eligibility logic lives in `./evidenceCreatorsController.js`;
 * this file only binds it to DOM.
 */
import {
  buildInferenceRunContextExtras,
  extractDicomSeriesUid,
  extractDicomStudyUid,
  extractImagingStudyFiles,
  isLocalCapableInferenceServer,
  probeCastInferenceServers,
  renderInferenceServerInfoCardHtml,
} from '@slicer-hub/client';
import {
  applyEvidenceCreatorProbes,
  createEvidenceCreatorsState,
  evidenceCreatorModalityGate,
  evidenceCreatorRunEligibility,
  formatProductInstanceLabel,
  orderedEvidenceCreatorRows,
  preferredEvidenceCreatorId,
  rememberProductSubscriber,
  selectedEvidenceCreatorRow,
  selectEvidenceCreator,
  selectEvidenceCreatorInstance,
  setEvidenceCreatorsSession,
  setEvidenceCreatorsStudyModality,
} from './evidenceCreatorsController.js';
import { modalityFromImagingStudyContext } from './modality.js';
import {
  eucaimContextHintsFromImagingStudy,
  findEucaimModelsForAnatomy,
  listEucaimBodyPartsForModels,
  listEucaimModelsForBodyPart,
  listEucaimModelsForModality,
} from './eucaim-models.ts';
import {
  findMhubModelsForAnatomy,
  formatModelModalities,
  listMhubBodyPartsForModels,
  listMhubModelsForBodyPart,
  listMhubModelsForModality,
  mhubContextHintsFromImagingStudy,
} from './mhub-models.ts';
import {
  fennecsegContextHintsFromImagingStudy,
  findFennecsegModelsForAnatomy,
  listFennecsegBodyPartsForModels,
  listFennecsegModelsForBodyPart,
  listFennecsegModelsForModality,
} from './fennecseg-models.ts';
import {
  nnunetContextHintsFromImagingStudy,
  findNnunetModelsForAnatomy,
  listNnunetBodyPartsForModels,
  listNnunetModelsForBodyPart,
  listNnunetModelsForModality,
} from './nnunet-models.ts';
import {
  TOTAL_SEG_GROUP_LABELS,
  defaultTaskId,
  getTotalSegTask,
  groupsForModality,
  searchClasses,
  taskOptionLabel,
  taskSupportsFast,
  tasksInGroup,
} from './totalseg-tasks.ts';

/**
 * @typedef {import('@slicer-hub/client').HubInferenceServerDef} HubInferenceServerDef
 * @typedef {import('@slicer-hub/client').CastProductStatusProbe} CastProductStatusProbe
 */

/**
 * @typedef {{
 *   connected: boolean,
 *   client: object | null,
 *   subscriberName?: string,
 *   subscriberProductName?: string,
 *   subscriberActor?: string,
 *   topic?: string,
 * }} EvidenceCreatorsSession
 */

/**
 * @typedef {{ url: string, fileName: string }} EvidenceCreatorsVolumeFile
 */

/**
 * @typedef {{
 *   product: string,
 *   hubEvent: string,
 *   files: EvidenceCreatorsVolumeFile[],
 *   contextExtras: Record<string, unknown>,
 *   targetSubscriberName: string,
 * }} EvidenceCreatorsPublishJobArgs
 */

/**
 * @typedef {{
 *   root: HTMLElement,
 *   getSession: () => EvidenceCreatorsSession,
 *   getImagingStudyContext?: () => unknown[] | null,
 *   getStudyModality?: () => string,
 *   probeServers?: (
 *     client: object,
 *     session?: EvidenceCreatorsSession
 *   ) => Promise<Array<{ server: HubInferenceServerDef, probe: CastProductStatusProbe }>>,
 *   resolveVolumeFiles?: (
 *     context: unknown[] | null
 *   ) => Promise<EvidenceCreatorsVolumeFile[]> | EvidenceCreatorsVolumeFile[],
 *   publishJob?: (
 *     args: EvidenceCreatorsPublishJobArgs
 *   ) => Promise<{ ok: boolean, detail?: string }>,
 *   getFlexrayChoices?: () => Promise<unknown[]> | unknown[],
 *   onOpen?: () => void,
 *   onClose?: () => void,
 *   classPrefix?: string,
 * }} EvidenceCreatorsDialogOptions
 */

/**
 * Keep in sync with `evidenceCreatorsDialog.css` (embedded as a string so the
 * Vite library build needs no CSS pipeline).
 */
const STYLES = `/* Shared Evidence Creators floating dialog (hub-ec-*)
 * Size tokens (override per host): --hub-ec-width, --hub-ec-max-height,
 * --hub-ec-min-width, --hub-ec-min-height, --hub-ec-layout-min-height,
 * --hub-ec-log-max-height
 */
.hub-ec-root {
  position: fixed;
  inset: auto;
  top: 56px;
  right: 88px;
  left: auto;
  bottom: auto;
  z-index: 60;
  padding: 0;
  margin: 0;
  background: transparent;
  display: block;
  pointer-events: none;
}
.hub-ec-root[hidden] {
  display: none !important;
}
.hub-ec-panel {
  pointer-events: auto;
  display: flex;
  flex-direction: column;
  width: var(--hub-ec-width, min(560px, calc(100vw - 24px)));
  min-width: var(--hub-ec-min-width, 280px);
  min-height: var(--hub-ec-min-height, 200px);
  max-width: calc(100vw - 16px);
  max-height: min(
    var(--hub-ec-max-height, min(72vh, 640px)),
    calc(100vh - 16px)
  );
  overflow: hidden;
  resize: both;
  background: var(--hub-ec-surface, #1e1e24);
  color: var(--hub-ec-fg, #f4f4f5);
  border: 1px solid var(--hub-ec-border, #3f3f46);
  border-radius: 8px;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.45);
}
.hub-ec-panel.is-minimized {
  width: var(--hub-ec-width, min(560px, calc(100vw - 24px)));
  min-height: 0;
  max-height: none;
  height: auto !important;
  overflow: hidden;
  resize: none;
}
.hub-ec-panel.is-minimized .hub-ec-body {
  display: none;
}
.hub-ec-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--hub-ec-border, #3f3f46);
  cursor: grab;
  user-select: none;
  touch-action: none;
}
.hub-ec-header.is-dragging {
  cursor: grabbing;
}
.hub-ec-header-titles {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  flex: 1;
}
.hub-ec-title {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
}
.hub-ec-disclaimer {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 0;
  font-size: 12px;
  font-weight: 400;
  line-height: 1.4;
  color: var(--hub-ec-muted, #a1a1aa);
}
.hub-ec-header-actions {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}
.hub-ec-icon-btn {
  border: 0;
  background: transparent;
  color: var(--hub-ec-muted, #a1a1aa);
  font-size: 16px;
  line-height: 1;
  width: 1.75rem;
  height: 1.75rem;
  cursor: pointer;
  border-radius: 4px;
}
.hub-ec-icon-btn:hover {
  color: var(--hub-ec-fg, #f4f4f5);
  background: var(--hub-ec-surface-2, #2a2a32);
}
.hub-ec-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 10px 14px 14px;
}
.hub-ec-layout {
  display: grid;
  grid-template-columns: minmax(10rem, 0.85fr) minmax(14rem, 1.2fr);
  gap: 10px;
  flex: 1;
  min-height: var(--hub-ec-layout-min-height, 0);
  align-items: stretch;
}
.hub-ec-left {
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.hub-ec-right {
  min-height: 0;
  overflow: auto;
}
.hub-ec-toolbar {
  margin-bottom: 8px;
  flex-shrink: 0;
}
.hub-ec-text-btn {
  border: 1px solid var(--hub-ec-border, #3f3f46);
  border-radius: 6px;
  background: var(--hub-ec-surface-2, #2a2a32);
  color: var(--hub-ec-fg, #f4f4f5);
  padding: 4px 10px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.hub-ec-text-btn:hover:not(:disabled) {
  background: var(--hub-ec-surface-3, #35353f);
}
.hub-ec-text-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.hub-ec-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1;
  min-height: 0;
  overflow: auto;
}
.hub-ec-row {
  display: block;
  width: 100%;
  text-align: left;
  cursor: pointer;
  border: 1px solid var(--hub-ec-border, #3f3f46);
  border-radius: 6px;
  background: var(--hub-ec-surface, #1e1e24);
  color: var(--hub-ec-fg, #f4f4f5);
  padding: 8px 10px;
  font: inherit;
}
.hub-ec-row:hover {
  background: var(--hub-ec-surface-2, #2a2a32);
}
.hub-ec-row.is-selected {
  border-color: var(--hub-ec-accent, #60a5fa);
  background: color-mix(in srgb, var(--hub-ec-accent, #60a5fa) 14%, var(--hub-ec-surface, #1e1e24));
}
.hub-ec-row-title {
  font-weight: 700;
  font-size: 13px;
}
.hub-ec-row-desc {
  margin-top: 2px;
  font-size: 11px;
  color: var(--hub-ec-muted, #a1a1aa);
  line-height: 1.35;
}
.hub-ec-row-meta {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-top: 4px;
  font-size: 11px;
}
.hub-ec-avail {
  color: var(--hub-ec-muted, #a1a1aa);
}
.hub-ec-avail.is-online {
  color: #4ade80;
}
.hub-ec-avail.is-offline {
  color: #f87171;
}
.hub-ec-avail.is-inapplicable {
  color: #60a5fa;
}
.hub-ec-detail,
.hub-ec-log {
  margin: 0;
  padding: 10px 12px;
  border-radius: 6px;
  border: 1px solid var(--hub-ec-border, #3f3f46);
  background: var(--hub-ec-surface, #1e1e24);
  color: var(--hub-ec-fg, #f4f4f5);
  font: 12px/1.4 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
.hub-ec-detail {
  min-height: 6rem;
  white-space: pre-wrap;
  word-break: break-word;
}
.hub-ec-detail.is-card {
  font: 13px/1.45 -apple-system, system-ui, sans-serif;
  white-space: normal;
}
.hub-ec-instance {
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.hub-ec-instance[hidden] {
  display: none !important;
}
.hub-ec-instance label {
  font-size: 12px;
  color: var(--hub-ec-muted, #a1a1aa);
}
.hub-ec-instance select {
  width: 100%;
  border: 1px solid var(--hub-ec-border, #3f3f46);
  border-radius: 6px;
  background: var(--hub-ec-surface-2, #2a2a32);
  color: var(--hub-ec-fg, #f4f4f5);
  padding: 6px 8px;
  font: inherit;
  font-size: 12px;
}
.hub-ec-note {
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--hub-ec-muted, #a1a1aa);
  line-height: 1.4;
}
.hub-ec-options {
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.hub-ec-options[hidden] {
  display: none !important;
}
.hub-ec-opt-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 12px;
}
.hub-ec-opt-row label {
  font-weight: 600;
  min-width: 4.5rem;
}
.hub-ec-opt-row input,
.hub-ec-opt-row select {
  flex: 1;
  min-width: 8rem;
  background: var(--hub-ec-surface-2, #2a2a32);
  border: 1px solid var(--hub-ec-border, #3f3f46);
  border-radius: 6px;
  color: var(--hub-ec-fg, #f4f4f5);
  padding: 4px 8px;
  font-size: 12px;
}
.hub-ec-model-list {
  max-height: 10rem;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 6px;
  border: 1px solid var(--hub-ec-border, #3f3f46);
  border-radius: 6px;
}
.hub-ec-model-list label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  cursor: pointer;
}
.hub-ec-run-row {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-top: 8px;
}
.hub-ec-run-btn {
  min-width: 4.5rem;
}
.hub-ec-log {
  margin-top: 10px;
  max-height: var(--hub-ec-log-max-height, 10rem);
  overflow: auto;
  color: var(--hub-ec-muted, #a1a1aa);
  white-space: pre;
}
.hub-ec-flexray-select[hidden] {
  display: none !important;
}

/* --- additions used by evidenceCreatorsDialog.js (keep in sync with STYLES) --- */
.hub-ec-location {
  color: var(--hub-ec-muted, #a1a1aa);
}
.hub-ec-row.is-modality-blocked {
  opacity: 0.72;
}
.hub-ec-disclaimer-icon {
  flex-shrink: 0;
  width: 14px;
  height: 14px;
  margin-top: 1px;
}
.hub-ec-note:empty {
  display: none;
}
.hub-ec-opt-row[hidden] {
  display: none !important;
}
.hub-ec-opt-value {
  font-size: 12px;
  font-weight: 600;
}
.hub-ec-hits {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 10rem;
  overflow: auto;
  padding: 4px;
  border: 1px solid var(--hub-ec-border, #3f3f46);
  border-radius: 6px;
}
.hub-ec-hits[hidden] {
  display: none !important;
}
.hub-ec-hit {
  display: block;
  width: 100%;
  text-align: left;
  cursor: pointer;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: inherit;
  padding: 4px 6px;
  font: inherit;
}
.hub-ec-hit:hover {
  background: var(--hub-ec-surface-2, #2a2a32);
}
.hub-ec-hit-class {
  font-size: 12px;
  font-weight: 600;
}
.hub-ec-hit-task {
  font-size: 11px;
  color: var(--hub-ec-muted, #a1a1aa);
}
.hub-ec-model-list label.hub-ec-model {
  align-items: flex-start;
}
.hub-ec-model-body {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
}
.hub-ec-model-label {
  font-weight: 600;
}
.hub-ec-model-mods {
  margin-left: 6px;
  font-weight: 500;
  font-size: 11px;
  color: var(--hub-ec-muted, #a1a1aa);
}
.hub-ec-model-desc {
  margin-top: 2px;
  font-size: 11px;
  color: var(--hub-ec-muted, #a1a1aa);
}
.hub-ec-model-links {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-top: 4px;
}
.hub-ec-model-link,
.hub-ec-model-cite {
  font-size: 11px;
  font-weight: 600;
  color: var(--hub-ec-accent, #60a5fa);
  text-decoration: none;
}
.hub-ec-model-link:hover {
  text-decoration: underline;
}
.hub-ec-model-cite {
  cursor: help;
  border-bottom: 1px dotted var(--hub-ec-accent, #60a5fa);
}
.hub-ec-empty {
  margin: 0;
  padding: 6px;
  font-size: 12px;
  color: var(--hub-ec-muted, #a1a1aa);
}
.hub-ec-op-notes {
  margin: 8px 0 0;
  font: 11px/1.4 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  white-space: pre-wrap;
  color: var(--hub-ec-muted, #a1a1aa);
}
.hub-ec-flexray-select {
  flex: 1;
  min-width: 8rem;
  background: var(--hub-ec-surface-2, #2a2a32);
  border: 1px solid var(--hub-ec-border, #3f3f46);
  border-radius: 6px;
  color: var(--hub-ec-fg, #f4f4f5);
  padding: 4px 8px;
  font-size: 12px;
}
.hub-ec-text-btn.hub-ec-run-btn {
  background: var(--hub-ec-accent, #60a5fa);
  border-color: var(--hub-ec-accent, #60a5fa);
  color: #0b1220;
  font-weight: 700;
}
.hub-ec-text-btn.hub-ec-run-btn:disabled {
  background: var(--hub-ec-surface-2, #2a2a32);
  border-color: var(--hub-ec-border, #3f3f46);
  color: var(--hub-ec-muted, #a1a1aa);
}
.hub-inference-info-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.hub-inference-info-heading {
  display: flex;
  align-items: center;
  gap: 10px;
}
.hub-inference-info-icon {
  width: 28px;
  height: 28px;
  border-radius: 6px;
  object-fit: cover;
  flex-shrink: 0;
}
.hub-inference-info-title {
  font-weight: 700;
  font-size: 14px;
}
.hub-inference-info-summary,
.hub-inference-info-citation,
.hub-inference-info-license {
  margin: 0;
  font-size: 12px;
  color: var(--hub-ec-muted, #a1a1aa);
}
.hub-inference-info-restriction {
  font-weight: 400;
  color: var(--hub-ec-muted, #a1a1aa);
}
.hub-inference-info-license-link,
.hub-inference-info-link,
.hub-inference-info-coffee {
  color: var(--hub-ec-accent, #60a5fa);
  text-decoration: none;
  font-size: 12px;
  font-weight: 600;
}
.hub-inference-info-links {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
@media (max-width: 720px) {
  .hub-ec-layout {
    grid-template-columns: 1fr;
  }
}
`;

const STYLE_ELEMENT_ID = 'hub-ec-dialog-styles';

/**
 * Inject the dialog stylesheet once (`<style id="hub-ec-dialog-styles">`).
 * Safe to call repeatedly. Styles target the default `hub-ec` class prefix.
 * @param {Document} [doc]
 * @returns {HTMLStyleElement | null}
 */
export function ensureEvidenceCreatorsDialogStyles(
  doc = typeof document !== 'undefined' ? document : undefined
) {
  if (!doc) return null;
  const existing = doc.getElementById(STYLE_ELEMENT_ID);
  if (existing) return /** @type {HTMLStyleElement} */ (existing);
  const style = doc.createElement('style');
  style.id = STYLE_ELEMENT_ID;
  style.textContent = STYLES;
  (doc.head || doc.documentElement).appendChild(style);
  return style;
}

const MAX_LOG_CHARS = 200000;
let instanceCounter = 0;

/**
 * @param {string} text
 * @returns {string}
 */
function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * @param {unknown} err
 * @returns {string}
 */
function errorMessage(err) {
  return err instanceof Error ? err.message : String(err);
}

/**
 * @param {string} line
 * @returns {string}
 */
function stampLogLine(line) {
  const text = String(line || '').replace(/\s+$/, '');
  if (!text) return '';
  // Server status-update lines already include ``[HH:MM:SS]``.
  if (/^\[[^\]]+\]\s/.test(text)) return text;
  return `[${new Date().toLocaleTimeString()}] ${text}`;
}

/**
 * @param {unknown} file
 * @returns {EvidenceCreatorsVolumeFile | null}
 */
function normalizeVolumeFile(file) {
  if (!file || typeof file !== 'object') return null;
  const f = /** @type {Record<string, unknown>} */ (file);
  if (String(f.role || '').toLowerCase() === 'seg') return null;
  const url = String(f.url || '').trim();
  if (!url) return null;
  const fileName = String(f.fileName || f.name || 'volume').trim() || 'volume';
  return { url, fileName };
}

/**
 * @param {unknown} files
 * @returns {EvidenceCreatorsVolumeFile[]}
 */
function normalizeVolumeFiles(files) {
  if (!Array.isArray(files)) return [];
  /** @type {EvidenceCreatorsVolumeFile[]} */
  const out = [];
  for (const file of files) {
    const hit = normalizeVolumeFile(file);
    if (hit) out.push(hit);
  }
  return out;
}

/**
 * Default volume resolver: files listed on the ImagingStudy open context.
 * @param {unknown[] | null} context
 * @returns {EvidenceCreatorsVolumeFile[]}
 */
function defaultResolveVolumeFiles(context) {
  return normalizeVolumeFiles(extractImagingStudyFiles(context));
}

/**
 * @param {EvidenceCreatorsVolumeFile} file
 * @returns {boolean}
 */
function looksLikeNiftiFile(file) {
  return (
    /\.nii(\.gz)?$/i.test(file.fileName) || /\.nii(\.gz)?(\?|$)/i.test(file.url)
  );
}

/**
 * Prefer nifti-send when the open study is NIfTI; else the catalog event.
 * @param {string} catalogEvent
 * @param {EvidenceCreatorsVolumeFile[]} files
 * @returns {string}
 */
function hubEventForJob(catalogEvent, files) {
  if (files.some(looksLikeNiftiFile)) return 'nifti-send';
  return catalogEvent === 'nifti-send' ? 'nifti-send' : 'dicom-send';
}

/**
 * @param {HubInferenceServerDef} server
 * @param {CastProductStatusProbe | null} probe
 * @param {boolean} probing
 * @returns {string}
 */
function availabilityLabel(server, probe, probing) {
  if (probing) return 'Checking…';
  const p =
    probe && typeof probe === 'object'
      ? /** @type {{ online?: boolean, error?: string, job?: string }} */ (probe)
      : null;
  if (p?.online) return `Online${p.job ? ` · job ${p.job}` : ''}`;
  if (isLocalCapableInferenceServer(server)) return 'Available (local)';
  if (!probe) return 'Unknown';
  if (p?.error) return 'Error';
  return 'Offline';
}

/** @type {Record<string, string>} */
const MODALITY_BLOCK_LABELS = {
  flexray: 'Needs CR/DX',
  txrv: 'Needs CR/DX',
  tangerine: 'Needs CT',
  impactseg: 'Needs CT / CBCT / MR',
  dental: 'Needs CT/CBCT',
  vox2seglam: 'Needs MR',
  totalseg: 'Needs CT/MR',
  eucaim: 'Needs CT/MR/PT',
  mhub: 'Needs CT/MR/PT/CR/SM',
  fennecseg: 'Needs CT',
  nnunet: 'Needs CT/MR',
};

/** @type {Array<{ value: string, label: string }>} */
const TANGERINE_EMBEDDING_CHOICES = [
  { value: 'pre_logits', label: 'Pre-logits' },
  { value: 'class', label: 'Class' },
  { value: 'pooled', label: 'Pooled' },
  { value: 'concat', label: 'Concat' },
];

/** @type {Array<{ value: string, label: string }>} */
const IMPACTSEG_MODEL_CHOICES = [
  { value: 'fine-3d', label: 'Fine 3D' },
  { value: 'fine-2.5d', label: 'Fine 2.5D' },
  { value: 'coarse', label: 'Coarse' },
];

/** @type {Array<{ value: string, label: string }>} */
const IMPACTSEG_ENSEMBLE_CHOICES = [
  { value: '1', label: '1 fold' },
  { value: '5', label: '5 folds' },
];

/**
 * @param {unknown} raw
 * @returns {Array<{ value: string, label: string }>}
 */
function normalizeFlexrayChoices(raw) {
  if (!Array.isArray(raw)) return [];
  /** @type {Array<{ value: string, label: string }>} */
  const out = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const e = /** @type {Record<string, unknown>} */ (entry);
    const value = String(e.value ?? e.id ?? '').trim();
    if (!value) continue;
    const label = String(e.label ?? e.optionLabel ?? value).trim() || value;
    out.push({ value, label });
  }
  return out;
}

const DEFAULT_FLEXRAY_CHOICES = [
  { value: 'low', label: 'Low' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
  { value: 'xhigh', label: 'X-High' },
];

/**
 * Create the Evidence Creators floating dialog.
 *
 * @param {EvidenceCreatorsDialogOptions} options
 * @returns {{
 *   open: (anchor?: HTMLElement | { left: number, top: number } | null) => void,
 *   close: () => void,
 *   appendLog: (line: string) => void,
 *   isOpen: () => boolean,
 *   refresh: () => void,
 *   destroy: () => void,
 *   el: HTMLElement,
 * }}
 */
export function createEvidenceCreatorsDialog(options) {
  const host = options?.root;
  if (!host || typeof host.appendChild !== 'function') {
    throw new Error('createEvidenceCreatorsDialog: options.root is required');
  }
  const doc = host.ownerDocument || document;
  const win = doc.defaultView || window;
  ensureEvidenceCreatorsDialogStyles(doc);

  const prefix = String(options.classPrefix || 'hub-ec').trim() || 'hub-ec';
  const c = (/** @type {string} */ name) => `${prefix}-${name}`;
  const uid = `${prefix}-${++instanceCounter}`;

  const customResolveFiles = typeof options.resolveVolumeFiles === 'function';
  const resolveVolumeFiles = customResolveFiles
    ? /** @type {NonNullable<typeof options.resolveVolumeFiles>} */ (
        options.resolveVolumeFiles
      )
    : defaultResolveVolumeFiles;

  // ---------------------------------------------------------------- state --
  let state = createEvidenceCreatorsState();
  /** @type {unknown[] | null} */
  let studyContext = null;
  let opened = false;
  let destroyed = false;
  let jobRunning = false;
  let minimized = false;
  let probeToken = 0;
  /** User-dragged position; survives close / open. */
  let userPos = /** @type {{ left: number, top: number } | null} */ (null);

  const flexray = {
    /** @type {Array<{ value: string, label: string }>} */
    choices: [],
    loading: false,
    loaded: false,
  };

  // ------------------------------------------------------------------ dom --
  /**
   * @param {string} tag
   * @param {string} [className]
   * @param {{ text?: string, ec?: string, attrs?: Record<string, string> }} [opts]
   * @returns {HTMLElement}
   */
  function h(tag, className, opts) {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (opts) {
      if (opts.text != null) node.textContent = opts.text;
      if (opts.ec) node.dataset.ec = opts.ec;
      if (opts.attrs) {
        for (const [k, v] of Object.entries(opts.attrs)) node.setAttribute(k, v);
      }
    }
    return node;
  }

  /**
   * @param {string} label
   * @param {HTMLElement} control
   * @param {string} idSuffix
   * @param {string} [ec]
   * @returns {HTMLElement}
   */
  function optRow(label, control, idSuffix, ec) {
    const row = h('div', c('opt-row'), ec ? { ec } : undefined);
    const lab = /** @type {HTMLLabelElement} */ (h('label', '', { text: label }));
    const id = `${uid}-${idSuffix}`;
    control.id = id;
    lab.htmlFor = id;
    row.append(lab, control);
    return row;
  }

  const rootEl = h('div', c('root'), { ec: 'root' });
  rootEl.hidden = true;
  const panel = h('div', c('panel'), {
    ec: 'panel',
    attrs: { role: 'dialog', 'aria-label': 'Evidence Creators' },
  });
  rootEl.append(panel);

  // Header ------------------------------------------------------------------
  const header = h('div', c('header'), { ec: 'drag' });
  const titles = h('div', c('header-titles'));
  titles.append(h('h2', c('title'), { text: 'Evidence Creators' }));
  const disclaimer = h('p', c('disclaimer'));
  const svgNs = 'http://www.w3.org/2000/svg';
  const icon = doc.createElementNS(svgNs, 'svg');
  icon.setAttribute('class', c('disclaimer-icon'));
  icon.setAttribute('viewBox', '0 0 16 16');
  icon.setAttribute('width', '14');
  icon.setAttribute('height', '14');
  icon.setAttribute('aria-hidden', 'true');
  icon.setAttribute('focusable', 'false');
  const tri = doc.createElementNS(svgNs, 'path');
  tri.setAttribute('fill', '#EAB308');
  tri.setAttribute(
    'd',
    'M8.87 1.5a1 1 0 0 0-1.74 0L.68 13.02A1 1 0 0 0 1.55 14.5h12.9a1 1 0 0 0 .87-1.48L8.87 1.5z'
  );
  const bang = doc.createElementNS(svgNs, 'path');
  bang.setAttribute('fill', '#1c1917');
  bang.setAttribute('d', 'M7.25 5.75h1.5v4h-1.5v-4zm0 5h1.5v1.5h-1.5V10.75z');
  icon.append(tri, bang);
  disclaimer.append(
    icon,
    h('span', '', {
      text:
        'Please follow the licensing rules of each organization. ' +
        'All research models are for investigational use only.',
    })
  );
  titles.append(disclaimer);

  const actions = h('div', c('header-actions'));
  const minimizeBtn = /** @type {HTMLButtonElement} */ (
    h('button', c('icon-btn'), {
      ec: 'minimize',
      text: '−',
      attrs: {
        type: 'button',
        title: 'Minimize',
        'aria-label': 'Minimize',
        'aria-expanded': 'true',
      },
    })
  );
  const closeBtn = /** @type {HTMLButtonElement} */ (
    h('button', c('icon-btn'), {
      ec: 'close',
      text: '×',
      attrs: { type: 'button', title: 'Close', 'aria-label': 'Close' },
    })
  );
  actions.append(minimizeBtn, closeBtn);
  header.append(titles, actions);

  // Body --------------------------------------------------------------------
  const body = h('div', c('body'), { ec: 'body' });
  const layout = h('div', c('layout'));

  const left = h('div', c('left'));
  const toolbar = h('div', c('toolbar'));
  const refreshBtn = /** @type {HTMLButtonElement} */ (
    h('button', c('text-btn'), {
      ec: 'refresh',
      text: 'Refresh status',
      attrs: { type: 'button' },
    })
  );
  toolbar.append(refreshBtn);
  const listEl = h('div', c('list'), {
    ec: 'list',
    attrs: { role: 'listbox', 'aria-label': 'Evidence Creators' },
  });
  left.append(toolbar, listEl);

  const right = h('div', c('right'));
  const detailEl = h('div', `${c('detail')} is-card`, { ec: 'detail' });
  const noteEl = h('p', c('note'), { ec: 'note' });

  // Multi-instance worker picker (contact.md).
  const instancePanel = h('div', c('instance'), { ec: 'instance' });
  instancePanel.hidden = true;
  const instanceSelect = /** @type {HTMLSelectElement} */ (
    h('select', '', { ec: 'instance-select' })
  );
  instancePanel.append(
    optRow('Instance', instanceSelect, 'instance', 'instance-row')
  );

  // TotalSegmentator options.
  const tsPanel = h('div', c('options'), { ec: 'totalseg' });
  tsPanel.hidden = true;
  const tsModalityEl = h('span', c('opt-value'), { ec: 'totalseg-modality' });
  const tsFind = /** @type {HTMLInputElement} */ (
    h('input', '', {
      ec: 'totalseg-find',
      attrs: {
        type: 'search',
        placeholder: 'Structure name (e.g. liver)',
        autocomplete: 'off',
      },
    })
  );
  const tsHits = h('div', c('hits'), {
    ec: 'totalseg-hits',
    attrs: { role: 'listbox' },
  });
  tsHits.hidden = true;
  const tsGroup = /** @type {HTMLSelectElement} */ (
    h('select', '', { ec: 'totalseg-group' })
  );
  const tsTask = /** @type {HTMLSelectElement} */ (
    h('select', '', { ec: 'totalseg-task' })
  );
  const tsModalityRow = h('div', c('opt-row'));
  tsModalityRow.append(h('label', '', { text: 'Modality' }), tsModalityEl);
  const tsTaskRow = optRow('Task', tsTask, 'ts-task');
  tsPanel.append(
    tsModalityRow,
    optRow('Find', tsFind, 'ts-find'),
    tsHits,
    optRow('Group', tsGroup, 'ts-group'),
    tsTaskRow
  );

  // Run row (FleXray / TANGERINE / IMPACT-Seg option selects + Run).
  const runRow = h('div', c('run-row'));
  const flexraySelect = /** @type {HTMLSelectElement} */ (
    h('select', c('flexray-select'), {
      ec: 'flexray',
      attrs: { 'aria-label': 'FleXray model' },
    })
  );
  flexraySelect.hidden = true;
  const tangerineSelect = /** @type {HTMLSelectElement} */ (
    h('select', c('flexray-select'), {
      ec: 'tangerine',
      attrs: { 'aria-label': 'TANGERINE embedding type' },
    })
  );
  tangerineSelect.hidden = true;
  for (const choice of TANGERINE_EMBEDDING_CHOICES) {
    const opt = doc.createElement('option');
    opt.value = choice.value;
    opt.textContent = choice.label;
    tangerineSelect.append(opt);
  }
  tangerineSelect.value = 'pre_logits';
  const impactsegModelSelect = /** @type {HTMLSelectElement} */ (
    h('select', c('flexray-select'), {
      ec: 'impactseg-model',
      attrs: { 'aria-label': 'IMPACT-Seg model' },
    })
  );
  impactsegModelSelect.hidden = true;
  for (const choice of IMPACTSEG_MODEL_CHOICES) {
    const opt = doc.createElement('option');
    opt.value = choice.value;
    opt.textContent = choice.label;
    impactsegModelSelect.append(opt);
  }
  impactsegModelSelect.value = 'fine-3d';
  const impactsegEnsembleSelect = /** @type {HTMLSelectElement} */ (
    h('select', c('flexray-select'), {
      ec: 'impactseg-ensemble',
      attrs: { 'aria-label': 'IMPACT-Seg ensemble' },
    })
  );
  impactsegEnsembleSelect.hidden = true;
  for (const choice of IMPACTSEG_ENSEMBLE_CHOICES) {
    const opt = doc.createElement('option');
    opt.value = choice.value;
    opt.textContent = choice.label;
    impactsegEnsembleSelect.append(opt);
  }
  impactsegEnsembleSelect.value = '5';
  const runBtn = /** @type {HTMLButtonElement} */ (
    h('button', `${c('text-btn')} ${c('run-btn')}`, {
      ec: 'run',
      text: 'Run',
      attrs: { type: 'button' },
    })
  );
  runBtn.disabled = true;
  runRow.append(
    flexraySelect,
    tangerineSelect,
    impactsegModelSelect,
    impactsegEnsembleSelect,
    runBtn
  );

  const logEl = h('pre', c('log'), {
    ec: 'log',
    attrs: { 'aria-live': 'polite' },
  });

  // Pickers are appended between the note and the run row below.
  right.append(detailEl, instancePanel, noteEl, tsPanel);

  // ------------------------------------------------------------ pickers ----
  /**
   * Browse UI modality: when the selected (or given) server is modality-
   * inapplicable, treat as no study context so catalogs show in full.
   * Run eligibility still uses the real study modality.
   * @param {string} [serverId]
   * @returns {string}
   */
  function browseStudyModality(serverId) {
    const id = String(serverId || state.selectedId || '').trim();
    const study = state.studyModality || '';
    if (!id) return study;
    return evidenceCreatorModalityGate(id, study).ok ? study : '';
  }

  /**
   * MHub / EUCAIM share one panel implementation.
   * @param {{
   *   id: 'mhub' | 'eucaim' | 'fennecseg' | 'nnunet',
   *   brand: string,
   *   modalitySummary: string,
   *   listForModality: (m: string | null) => any[],
   *   listBodyParts: (models: any[]) => string[],
   *   listForBodyPart: (models: any[], bodyPart: string) => any[],
   *   findByAnatomy: (query: string, models: any[]) => any[],
   *   contextHints: (ctx: unknown[] | null) => { bodyPart: string },
   * }} cfg
   */
  function createPicker(cfg) {
    const selected = new Set(/** @type {string[]} */ ([]));
    const pk = {
      id: cfg.id,
      brand: cfg.brand,
      /** @type {any[]} */
      filtered: /** @type {any[]} */ ([]),
      modalityNote: '',
      bodyPart: '',
      findQuery: '',
      userSet: false,
      autoBodyPart: '',
      lastKey: '',
    };

    const panelEl = h('div', c('options'), { ec: `${cfg.id}-options` });
    panelEl.hidden = true;
    const modalityEl = h('span', c('opt-value'), { ec: `${cfg.id}-modality` });
    const modalityRow = h('div', c('opt-row'));
    modalityRow.append(h('label', '', { text: 'Modality' }), modalityEl);
    const bodyPartSel = /** @type {HTMLSelectElement} */ (
      h('select', '', { ec: `${cfg.id}-bodypart` })
    );
    const findInput = /** @type {HTMLInputElement} */ (
      h('input', '', {
        ec: `${cfg.id}-find`,
        attrs: {
          type: 'search',
          placeholder: 'Anatomy (e.g. liver, lung)',
          autocomplete: 'off',
        },
      })
    );
    const ctxNote = h('p', c('note'), { ec: `${cfg.id}-note` });
    ctxNote.hidden = true;
    const listBox = h('div', c('model-list'), { ec: `${cfg.id}-models` });
    panelEl.append(
      modalityRow,
      optRow('Body part', bodyPartSel, `${cfg.id}-bp`),
      optRow('Find', findInput, `${cfg.id}-find`),
      ctxNote,
      listBox
    );

    /** @param {string} bp */
    const bodyPartLabel = (bp) => (bp === 'WHOLEBODY' ? 'Whole body' : bp);

    function selectedNames() {
      return pk.filtered.map((m) => m.name).filter((n) => selected.has(n));
    }

    /**
     * @param {HTMLElement} parent
     * @param {string} href
     * @param {string} text
     * @param {string} [title]
     */
    function appendLink(parent, href, text, title) {
      const a = /** @type {HTMLAnchorElement} */ (
        h('a', c('model-link'), { text })
      );
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      if (title) a.title = title;
      parent.append(a);
    }

    /** @param {boolean} [force] */
    function refresh(force) {
      const modality = browseStudyModality(cfg.id);
      const hints = cfg.contextHints(studyContext);
      pk.autoBodyPart = hints?.bodyPart || '';
      const key = `${modality}|${pk.autoBodyPart}|${pk.bodyPart}|${pk.findQuery}`;
      if (!force && key === pk.lastKey) return;

      const modalityModels = cfg.listForModality(modality || null);
      if (modality) {
        modalityEl.textContent = modality;
        pk.modalityNote = '';
      } else {
        modalityEl.textContent = `none (showing all · ${cfg.modalitySummary})`;
        pk.modalityNote = `No open-study modality — showing all ${cfg.brand} models (${cfg.modalitySummary}).`;
      }

      const bodyParts = cfg.listBodyParts(modalityModels);
      const prev = pk.bodyPart || String(bodyPartSel.value || '').trim();
      bodyPartSel.replaceChildren();
      const all = doc.createElement('option');
      all.value = '';
      all.textContent = 'All body parts';
      bodyPartSel.append(all);
      for (const bp of bodyParts) {
        const opt = doc.createElement('option');
        opt.value = bp;
        opt.textContent = bodyPartLabel(bp);
        bodyPartSel.append(opt);
      }
      let keep = prev && bodyParts.includes(prev) ? prev : '';
      if (
        !pk.userSet &&
        !keep &&
        pk.autoBodyPart &&
        bodyParts.includes(pk.autoBodyPart)
      ) {
        keep = pk.autoBodyPart;
      }
      pk.bodyPart = keep;
      bodyPartSel.value = keep;
      bodyPartSel.disabled = bodyParts.length === 0;

      let filtered = cfg.listForBodyPart(modalityModels, pk.bodyPart);
      if (pk.findQuery) filtered = cfg.findByAnatomy(pk.findQuery, filtered);
      pk.filtered = filtered;

      const bits = [];
      if (modality) bits.push(modality);
      if (pk.bodyPart) bits.push(bodyPartLabel(pk.bodyPart));
      if (pk.findQuery) bits.push(`anatomy “${pk.findQuery}”`);
      if (bits.length) {
        const fromCtx =
          !pk.userSet && pk.bodyPart && pk.bodyPart === pk.autoBodyPart;
        ctxNote.hidden = false;
        ctxNote.textContent = fromCtx
          ? `Filtered for ${bits.join(' · ')} (from open study).`
          : `Filtered for ${bits.join(' · ')}.`;
      } else {
        ctxNote.hidden = true;
        ctxNote.textContent = '';
      }

      const allowed = new Set(filtered.map((m) => m.name));
      for (const name of [...selected]) {
        if (!allowed.has(name)) selected.delete(name);
      }

      listBox.replaceChildren();
      if (!modalityModels.length || !filtered.length) {
        const empty = h('p', c('empty'));
        empty.textContent = !modalityModels.length
          ? modality
            ? `No ${cfg.brand} models support ${modality} for the open study.`
            : `No ${cfg.brand} models in catalog.`
          : pk.findQuery
            ? `No ${cfg.brand} models match anatomy “${pk.findQuery}”.`
            : pk.bodyPart
              ? `No ${cfg.brand} models for body part “${pk.bodyPart}”.`
              : `No ${cfg.brand} models match the current filters.`;
        listBox.append(empty);
        pk.lastKey = key;
        return;
      }

      for (const model of filtered) {
        const row = h('label', c('model'));
        const cb = /** @type {HTMLInputElement} */ (doc.createElement('input'));
        cb.type = 'checkbox';
        cb.value = model.name;
        cb.checked = selected.has(model.name);
        cb.addEventListener('change', () => {
          if (cb.checked) selected.add(model.name);
          else selected.delete(model.name);
          updateRun();
        });

        const bodyEl = h('span', c('model-body'));
        const labelRow = h('span', c('model-label'));
        labelRow.append(doc.createTextNode(String(model.label || '')));
        const mods = formatModelModalities(model.modalities);
        if (mods) {
          labelRow.append(
            h('span', c('model-mods'), { text: mods })
          );
        }
        bodyEl.append(labelRow);
        const desc = String(model.description || '').trim();
        if (desc) bodyEl.append(h('span', c('model-desc'), { text: desc }));

        const links = h('span', c('model-links'));
        links.addEventListener('click', (ev) => ev.stopPropagation());
        links.addEventListener('mousedown', (ev) => ev.stopPropagation());
        const github = String(model.githubUrl || '').trim();
        if (github) appendLink(links, github, 'GitHub');
        const website = String(model.websiteUrl || '').trim();
        if (website) appendLink(links, website, 'Website');
        const cite = String(model.cite || '').trim();
        const citeUrl = String(model.citeUrl || '').trim();
        if (citeUrl) {
          appendLink(links, citeUrl, 'Cite', cite || undefined);
        } else if (cite) {
          const span = h('span', c('model-cite'), { text: 'Cite' });
          span.title = cite;
          links.append(span);
        }
        if (links.childNodes.length) bodyEl.append(links);

        row.append(cb, bodyEl);
        listBox.append(row);
      }
      pk.lastKey = key;
    }

    bodyPartSel.addEventListener('change', () => {
      pk.bodyPart = String(bodyPartSel.value || '').trim();
      pk.userSet = true;
      refresh(true);
      updateRun();
    });
    findInput.addEventListener('input', () => {
      pk.findQuery = String(findInput.value || '').trim();
      refresh(true);
      updateRun();
    });

    function reset() {
      selected.clear();
      pk.filtered = [];
      pk.modalityNote = '';
      pk.bodyPart = '';
      pk.findQuery = '';
      pk.userSet = false;
      pk.autoBodyPart = '';
      pk.lastKey = '';
      findInput.value = '';
    }

    return { pk, panelEl, refresh, reset, selectedNames };
  }

  const mhub = createPicker({
    id: 'mhub',
    brand: 'MHub',
    modalitySummary: 'CT/MR/PT/CR/SM',
    listForModality: listMhubModelsForModality,
    listBodyParts: listMhubBodyPartsForModels,
    listForBodyPart: listMhubModelsForBodyPart,
    findByAnatomy: findMhubModelsForAnatomy,
    contextHints: mhubContextHintsFromImagingStudy,
  });
  const eucaim = createPicker({
    id: 'eucaim',
    brand: 'EUCAIM',
    modalitySummary: 'CT/MR/PT',
    listForModality: listEucaimModelsForModality,
    listBodyParts: listEucaimBodyPartsForModels,
    listForBodyPart: listEucaimModelsForBodyPart,
    findByAnatomy: findEucaimModelsForAnatomy,
    contextHints: eucaimContextHintsFromImagingStudy,
  });
  const fennecseg = createPicker({
    id: 'fennecseg',
    brand: 'FennecSeg',
    modalitySummary: 'CT',
    listForModality: listFennecsegModelsForModality,
    listBodyParts: listFennecsegBodyPartsForModels,
    listForBodyPart: listFennecsegModelsForBodyPart,
    findByAnatomy: findFennecsegModelsForAnatomy,
    contextHints: fennecsegContextHintsFromImagingStudy,
  });
  const nnunet = createPicker({
    id: 'nnunet',
    brand: 'nnU-Net',
    modalitySummary: 'CT/MR',
    listForModality: listNnunetModelsForModality,
    listBodyParts: listNnunetBodyPartsForModels,
    listForBodyPart: listNnunetModelsForBodyPart,
    findByAnatomy: findNnunetModelsForAnatomy,
    contextHints: nnunetContextHintsFromImagingStudy,
  });
  /** @type {Record<string, typeof mhub>} */
  const pickers = { mhub, eucaim, fennecseg, nnunet };

  right.append(mhub.panelEl, eucaim.panelEl, fennecseg.panelEl, nnunet.panelEl, runRow);
  layout.append(left, right);
  body.append(layout, logEl);
  panel.append(header, body);
  host.appendChild(rootEl);

  // ------------------------------------------------------------ TotalSeg ---
  const ts = {
    /** @type {'CT' | 'MR' | null} */
    modality: /** @type {'CT' | 'MR' | null} */ ('CT'),
    assumed: false,
    unsupported: '',
  };

  function resolveTotalSegModality() {
    // Inapplicable selection browses like no context (CT assumed).
    const m = browseStudyModality('totalseg');
    if (!m) return { modality: 'CT', assumed: true, reason: '' };
    if (m === 'CT' || m === 'CBCT') return { modality: 'CT', assumed: false, reason: '' };
    if (m === 'MR') return { modality: 'MR', assumed: false, reason: '' };
    return {
      modality: null,
      assumed: false,
      reason: `TotalSegmentator requires a CT or MR study (open study modality: ${m}).`,
    };
  }

  /**
   * @param {HTMLSelectElement} select
   * @param {Array<{ value: string, label: string }>} opts
   * @param {string} selectedValue
   */
  function fillSelect(select, opts, selectedValue) {
    select.replaceChildren();
    for (const opt of opts) {
      const el = doc.createElement('option');
      el.value = opt.value;
      el.textContent = opt.label;
      if (opt.value === selectedValue) el.selected = true;
      select.append(el);
    }
    if (!select.value && opts[0]) select.value = opts[0].value;
  }

  /** @param {string} [preferredTaskId] */
  function syncTotalSegTasks(preferredTaskId) {
    if (!ts.modality) {
      tsTask.replaceChildren();
      return;
    }
    const group = tsGroup.value || 'total';
    const tasks = tasksInGroup(group, ts.modality);
    const preferred =
      preferredTaskId && tasks.some((t) => t.id === preferredTaskId)
        ? preferredTaskId
        : tasks[0]?.id || '';
    fillSelect(
      tsTask,
      tasks.map((t) => ({ value: t.id, label: taskOptionLabel(t) })),
      preferred
    );
    tsTaskRow.hidden = tasks.length <= 1;
  }

  /** @param {string} [preferredTaskId] */
  function syncTotalSegGroups(preferredTaskId) {
    if (!ts.modality) {
      tsGroup.replaceChildren();
      return;
    }
    const groups = groupsForModality(ts.modality);
    const preferredTask = preferredTaskId
      ? getTotalSegTask(preferredTaskId)
      : undefined;
    const preferredGroup =
      preferredTask && preferredTask.modality === ts.modality
        ? preferredTask.group
        : groups.includes('total')
          ? 'total'
          : groups[0] || '';
    fillSelect(
      tsGroup,
      groups.map((g) => ({ value: g, label: TOTAL_SEG_GROUP_LABELS[g] || g })),
      preferredGroup
    );
    syncTotalSegTasks(preferredTaskId || defaultTaskId(ts.modality));
  }

  function clearTotalSegHits() {
    tsHits.replaceChildren();
    tsHits.hidden = true;
  }

  /** @param {import('./totalseg-tasks.ts').TotalSegTask} task */
  function pickTotalSegTask(task) {
    if (!ts.modality || task.modality !== ts.modality) return;
    syncTotalSegGroups(task.id);
    clearTotalSegHits();
    tsFind.value = '';
    updateRun();
  }

  /** @param {string} query */
  function renderTotalSegHits(query) {
    if (!ts.modality) {
      clearTotalSegHits();
      return;
    }
    const hits = searchClasses(query, ts.modality);
    tsHits.replaceChildren();
    if (!hits.length) {
      tsHits.hidden = true;
      return;
    }
    for (const hit of hits) {
      const btn = h('button', c('hit'), { attrs: { type: 'button', role: 'option' } });
      btn.append(
        h('div', c('hit-class'), { text: hit.className }),
        h('div', c('hit-task'), {
          text: `${TOTAL_SEG_GROUP_LABELS[hit.task.group] || hit.task.group} · ${taskOptionLabel(hit.task)} (${hit.task.id})`,
        })
      );
      btn.addEventListener('click', () => pickTotalSegTask(hit.task));
      tsHits.append(btn);
    }
    tsHits.hidden = false;
  }

  /** @param {{ reset?: boolean }} [opts] */
  function refreshTotalSegUi(opts) {
    const prevModality = ts.modality;
    const prevTask = String(tsTask.value || '').trim();
    const resolved = resolveTotalSegModality();
    ts.unsupported = '';
    ts.assumed = false;
    if (resolved.modality) {
      ts.modality = /** @type {'CT' | 'MR'} */ (resolved.modality);
      ts.assumed = Boolean(resolved.assumed);
    } else {
      ts.modality = null;
      ts.unsupported = resolved.reason;
    }
    tsModalityEl.textContent = ts.modality
      ? ts.assumed
        ? `${ts.modality} (assumed)`
        : ts.modality
      : 'unsupported';

    tsFind.disabled = !ts.modality;
    if (prevModality !== ts.modality || opts?.reset) {
      tsFind.value = '';
      clearTotalSegHits();
    }

    if (ts.modality) {
      const keep =
        !opts?.reset &&
        prevTask &&
        getTotalSegTask(prevTask)?.modality === ts.modality
          ? prevTask
          : defaultTaskId(ts.modality);
      syncTotalSegGroups(keep);
    } else {
      tsGroup.replaceChildren();
      tsTask.replaceChildren();
    }
  }

  function readTotalSegOptions() {
    const fallback = ts.modality ? defaultTaskId(ts.modality) : 'total';
    const raw = String(tsTask.value || fallback).trim();
    const task = getTotalSegTask(raw) ? raw : fallback;
    // Prefer --fast when TotalSeg allows it for this task.
    return { task, fast: taskSupportsFast(task) };
  }

  tsGroup.addEventListener('change', () => {
    syncTotalSegTasks();
    updateRun();
  });
  tsTask.addEventListener('change', () => updateRun());
  tsFind.addEventListener('input', () => renderTotalSegHits(tsFind.value));
  tsFind.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') clearTotalSegHits();
  });

  // ------------------------------------------------------------- session ---
  /** @returns {EvidenceCreatorsSession} */
  function readSession() {
    try {
      const s = options.getSession?.();
      if (s && typeof s === 'object') return s;
    } catch {
      /* fall through */
    }
    return { connected: false, client: null };
  }

  /**
   * @param {unknown[] | null} ctx
   * @returns {boolean}
   */
  function hasOpenStudy(ctx) {
    if (!Array.isArray(ctx) || !ctx.length) return false;
    if (customResolveFiles) return true;
    try {
      return defaultResolveVolumeFiles(ctx).length > 0;
    } catch {
      return false;
    }
  }

  /** Pull session + study context + modality into controller state. */
  function refreshSession() {
    const session = readSession();
    let ctx = null;
    try {
      ctx = options.getImagingStudyContext?.() ?? null;
    } catch {
      ctx = null;
    }
    studyContext = Array.isArray(ctx) ? ctx : null;
    let modality = '';
    try {
      modality =
        (typeof options.getStudyModality === 'function'
          ? options.getStudyModality()
          : '') || '';
    } catch {
      modality = '';
    }
    if (!modality) modality = modalityFromImagingStudyContext(studyContext);
    state = setEvidenceCreatorsStudyModality(state, modality);
    state = setEvidenceCreatorsSession(
      state,
      Boolean(session.connected && session.client),
      hasOpenStudy(studyContext)
    );
  }

  function isAvailableRow(
    /** @type {import('./evidenceCreatorsController.js').EvidenceCreatorRow} */ row
  ) {
    return isLocalCapableInferenceServer(row.server) || Boolean(row.probe?.online);
  }

  /**
   * Keep the current pick when still available (browse-friendly, even if
   * modality-ineligible); else the first available eligible server. Never
   * defaults to an ineligible server.
   */
  function selectPreferredServer() {
    const available = orderedEvidenceCreatorRows(state)
      .filter(isAvailableRow)
      .map((r) => r.server.id);
    if (!available.length) return;
    const next = preferredEvidenceCreatorId(
      available,
      state.studyModality,
      state.selectedId
    );
    if (next) state = selectEvidenceCreator(state, next);
  }

  // --------------------------------------------------------------- render --
  function renderList() {
    listEl.replaceChildren();
    for (const row of orderedEvidenceCreatorRows(state)) {
      const { server } = row;
      const gate = evidenceCreatorModalityGate(server.id, state.studyModality);
      const btn = h('button', c('row'), {
        attrs: {
          type: 'button',
          role: 'option',
          'aria-selected': server.id === state.selectedId ? 'true' : 'false',
        },
      });
      btn.dataset.id = server.id;
      if (server.id === state.selectedId) btn.classList.add('is-selected');
      if (!gate.ok) {
        btn.classList.add('is-modality-blocked');
        btn.title = gate.reason;
      }
      btn.append(h('div', c('row-title'), { text: server.title }));
      const desc = server.summary || server.capabilities || '';
      if (desc) btn.append(h('div', c('row-desc'), { text: desc }));

      const meta = h('div', c('row-meta'));
      const online = isAvailableRow(row);
      const status = h('span', c('avail'));
      if (!gate.ok) {
        status.textContent = MODALITY_BLOCK_LABELS[server.id] || 'Not applicable';
        if (online) status.classList.add('is-inapplicable');
        else if (row.probe && !row.probing) status.classList.add('is-offline');
      } else {
        if (online) status.classList.add('is-online');
        else if (row.probe && !row.probing) status.classList.add('is-offline');
        status.textContent = availabilityLabel(server, row.probe, row.probing);
      }
      meta.append(status);
      const instanceCount = (row.instances || []).filter((inst) => inst.online)
        .length;
      if (instanceCount > 1) {
        meta.append(
          h('span', c('location'), {
            text: `${instanceCount} instances`,
          })
        );
      } else if (server.location) {
        meta.append(h('span', c('location'), { text: server.location }));
      }
      btn.append(meta);
      btn.addEventListener('click', () => {
        state = selectEvidenceCreator(state, server.id);
        renderAll();
      });
      listEl.append(btn);
    }
    if (!listEl.childNodes.length) {
      listEl.append(h('p', c('note'), { text: 'No Evidence Creators enabled.' }));
    }
    refreshBtn.disabled = state.probing || !state.wsConnected;
    refreshBtn.textContent = state.probing ? 'Checking…' : 'Refresh status';
  }

  function renderDetail() {
    const row = selectedEvidenceCreatorRow(state);
    if (!row) {
      detailEl.className = c('detail');
      detailEl.textContent = 'Select an Evidence Creator.';
      return;
    }
    const probe = /** @type {{ error?: string, items?: unknown[] } | null} */ (
      row.probe
    );
    /** Identity / routing keys — not useful as user-facing detail. */
    const HIDDEN_PROBE_KEYS = new Set([
      'availability',
      'subscriber_name',
      'display_name',
      'priority',
    ]);
    const lines = [];
    if (probe?.error) lines.push(`Probe error: ${probe.error}`);
    if (probe?.items?.length) {
      for (const it of probe.items) {
        const k = String(/** @type {{ key?: unknown }} */ (it).key ?? '').trim();
        const v = String(/** @type {{ value?: unknown }} */ (it).value ?? '').trim();
        if (k && v && !HIDDEN_PROBE_KEYS.has(k)) lines.push(`${k}: ${v}`);
      }
    }
    detailEl.className = `${c('detail')} is-card`;
    detailEl.innerHTML =
      renderInferenceServerInfoCardHtml(row.server) +
      (lines.length
        ? `<pre class="${c('op-notes')}">${lines.map(escapeHtml).join('\n')}</pre>`
        : '');
  }

  function populateFlexraySelect() {
    const show = state.selectedId === 'flexray';
    flexraySelect.hidden = !show;
    if (!show) return;
    const prev = flexraySelect.value;
    flexraySelect.replaceChildren();
    if (!flexray.choices.length) {
      const opt = doc.createElement('option');
      opt.value = '';
      opt.textContent = flexray.loading ? 'Loading models…' : 'No models listed';
      flexraySelect.append(opt);
      flexraySelect.disabled = true;
      return;
    }
    flexraySelect.disabled = false;
    for (const choice of flexray.choices) {
      const opt = doc.createElement('option');
      opt.value = choice.value;
      opt.textContent = choice.label;
      flexraySelect.append(opt);
    }
    if (prev && flexray.choices.some((ch) => ch.value === prev)) {
      flexraySelect.value = prev;
    } else if (flexray.choices.some((ch) => ch.value === 'low')) {
      flexraySelect.value = 'low';
    }
  }

  function populateTangerineSelect() {
    const show = state.selectedId === 'tangerine';
    tangerineSelect.hidden = !show;
  }

  function syncImpactsegEnsembleLock() {
    const model = String(impactsegModelSelect.value || '').trim() || 'fine-3d';
    if (model === 'coarse') {
      impactsegEnsembleSelect.value = '1';
      impactsegEnsembleSelect.disabled = true;
    } else {
      impactsegEnsembleSelect.disabled = false;
    }
  }

  function populateImpactsegSelects() {
    const show = state.selectedId === 'impactseg';
    impactsegModelSelect.hidden = !show;
    impactsegEnsembleSelect.hidden = !show;
    if (show) syncImpactsegEnsembleLock();
  }

  async function ensureFlexrayChoices() {
    populateFlexraySelect();
    if (state.selectedId !== 'flexray' || flexray.loaded || flexray.loading) {
      return;
    }
    flexray.loading = true;
    populateFlexraySelect();
    try {
      const raw =
        typeof options.getFlexrayChoices === 'function'
          ? await options.getFlexrayChoices()
          : DEFAULT_FLEXRAY_CHOICES;
      flexray.choices = normalizeFlexrayChoices(raw);
    } catch (err) {
      flexray.choices = [];
      appendLog(`FleXray model list: ${errorMessage(err)}`);
    } finally {
      // Mark loaded even on failure; retried on next open.
      flexray.loaded = true;
      flexray.loading = false;
      if (!destroyed) populateFlexraySelect();
    }
  }

  /** Populate / show the multi-instance worker picker for the selected product. */
  function syncInstancePanel() {
    const row = selectedEvidenceCreatorRow(state);
    const localCapable = row && isLocalCapableInferenceServer(row.server);
    const hubOnline = Boolean(row?.probe?.online);
    const instances = row?.instances || [];
    // Local-only (no Hub worker): hide pin. Hub online: show instances like other products.
    if (!row || !instances.length || (localCapable && !hubOnline)) {
      instancePanel.hidden = true;
      instanceSelect.replaceChildren();
      return;
    }
    instancePanel.hidden = false;
    const prev = String(row.selectedSubscriberName || '').trim();
    instanceSelect.replaceChildren();
    for (const inst of instances) {
      const opt = doc.createElement('option');
      opt.value = inst.subscriberName;
      opt.textContent = formatProductInstanceLabel(inst);
      opt.disabled = !inst.online;
      instanceSelect.append(opt);
    }
    if (prev && instances.some((inst) => inst.subscriberName === prev)) {
      instanceSelect.value = prev;
    } else if (instances[0]) {
      instanceSelect.value = instances[0].subscriberName;
    }
  }

  /** Show / hide per-server option panels and refresh their contents. */
  function syncOptionPanels() {
    const id = state.selectedId;
    syncInstancePanel();
    tsPanel.hidden = id !== 'totalseg';
    if (id === 'totalseg') refreshTotalSegUi();
    for (const [key, picker] of Object.entries(pickers)) {
      const show = id === key;
      picker.panelEl.hidden = !show;
      if (show) picker.refresh(false);
    }
    void ensureFlexrayChoices();
    populateTangerineSelect();
    populateImpactsegSelects();
  }

  /**
   * Extra (server-specific) reason the Run button is blocked, or ''.
   * @param {import('./evidenceCreatorsController.js').EvidenceCreatorRow} row
   * @returns {string}
   */
  function extraRunReason(row) {
    if (typeof options.publishJob !== 'function') {
      return 'Publishing is not available in this host.';
    }
    const id = row.server.id;
    if (row.server.hubEvent === 'nifti-send' && !customResolveFiles) {
      try {
        const files = defaultResolveVolumeFiles(studyContext);
        if (files.length && !files.some(looksLikeNiftiFile)) {
          return 'This server expects NIfTI; the open study only has DICOM / prefix URLs.';
        }
      } catch {
        /* ignore */
      }
    }
    if (id === 'totalseg' && !ts.modality) {
      return ts.unsupported || 'TotalSegmentator requires a CT or MR study.';
    }
    const picker = pickers[id];
    if (picker) {
      if (!picker.pk.filtered.length) {
        return (
          picker.pk.modalityNote ||
          `No applicable ${picker.pk.brand} models for this study.`
        );
      }
      if (!picker.selectedNames().length) {
        return `Select at least one ${picker.pk.brand} model.`;
      }
    }
    return '';
  }

  function updateRun() {
    const row = selectedEvidenceCreatorRow(state);
    if (!row) {
      runBtn.disabled = true;
      runBtn.textContent = 'Run';
      noteEl.textContent = 'Select an Evidence Creator.';
      return;
    }
    const extraReason = extraRunReason(row);
    const elig = evidenceCreatorRunEligibility(state, {
      extraReason: extraReason || undefined,
    });
    runBtn.disabled = jobRunning || !elig.canRun;
    runBtn.textContent = jobRunning ? 'Running…' : 'Run';
    runBtn.title = jobRunning ? 'Running…' : elig.reason || `Run ${row.server.title}`;

    if (elig.reason) {
      noteEl.textContent = elig.reason;
      return;
    }
    const id = row.server.id;
    const picker = pickers[id];
    if (picker) {
      const n = picker.selectedNames().length;
      const ready = `Ready to run ${n} model${n === 1 ? '' : 's'} on the open study.`;
      noteEl.textContent = picker.pk.modalityNote
        ? `${picker.pk.modalityNote} ${ready}`
        : ready;
    } else if (id === 'totalseg') {
      noteEl.textContent = ts.assumed
        ? 'Assuming CT — open an MR study for MR tasks.'
        : '';
    } else if (row.server.id === 'flexray') {
      noteEl.textContent = row.probe?.online
        ? 'Hub worker online — will run remotely.'
        : 'No Hub worker — host will use browser local when available.';
    } else if (isLocalCapableInferenceServer(row.server)) {
      noteEl.textContent = row.probe?.online
        ? 'Hub worker online — will run remotely.'
        : 'Available (local) — no Hub worker online.';
    } else {
      noteEl.textContent = 'Ready to run on the open study.';
    }
  }

  function renderAll() {
    renderList();
    renderDetail();
    syncOptionPanels();
    updateRun();
  }

  // ---------------------------------------------------------------- probe --
  /**
   * @param {string} error
   */
  function applyProbeFailure(error) {
    state = applyEvidenceCreatorProbes(
      state,
      state.rows.map((r) => ({
        server: r.server,
        probe: /** @type {CastProductStatusProbe} */ (
          /** @type {unknown} */ ({ online: false, items: [], error })
        ),
      }))
    );
  }

  async function probeAll() {
    const token = ++probeToken;
    refreshSession();
    const session = readSession();
    const client = session.client;

    if (!state.wsConnected || !client) {
      applyProbeFailure('Not connected to the hub');
      selectPreferredServer();
      renderAll();
      appendLog('Not connected — cannot probe remote Evidence Creators.');
      return;
    }

    state = {
      ...state,
      probing: true,
      rows: state.rows.map((r) =>
        isLocalCapableInferenceServer(r.server)
          ? { ...r, probe: { online: true, items: [] }, probing: false }
          : { ...r, probe: null, probing: true }
      ),
    };
    selectPreferredServer();
    renderAll();

    try {
      const results =
        typeof options.probeServers === 'function'
          ? await options.probeServers(client, session)
          : await probeCastInferenceServers(
              /** @type {any} */ (client),
              {
                subscriberName: String(
                  session.subscriberName ||
                    /** @type {any} */ (client)._session?.subscriberName ||
                    ''
                ),
                subscriberProductName: session.subscriberProductName,
                subscriberActor: session.subscriberActor || 'ID',
                topic: session.topic || undefined,
              }
            );
      if (token !== probeToken || destroyed) return;
      state = applyEvidenceCreatorProbes(
        state,
        Array.isArray(results) ? results : []
      );
    } catch (err) {
      if (token !== probeToken || destroyed) return;
      const message = errorMessage(err);
      applyProbeFailure(message);
      appendLog(`Probe error: ${message}`);
    }
    selectPreferredServer();
    renderAll();
  }

  // ------------------------------------------------------------------ log --
  /** @param {string} line */
  function appendLog(line) {
    const stamped = stampLogLine(line);
    if (!stamped) return;
    let text = `${logEl.textContent || ''}${logEl.textContent ? '\n' : ''}${stamped}`;
    if (text.length > MAX_LOG_CHARS) text = text.slice(text.length - MAX_LOG_CHARS);
    logEl.textContent = text;
    logEl.scrollTop = logEl.scrollHeight;
  }

  // ------------------------------------------------------------------ run --
  async function runSelected() {
    refreshSession();
    const row = selectedEvidenceCreatorRow(state);
    if (!row || jobRunning) return;
    const extraReason = extraRunReason(row);
    const elig = evidenceCreatorRunEligibility(state, {
      extraReason: extraReason || undefined,
    });
    if (!elig.canRun) {
      appendLog(elig.reason);
      updateRun();
      return;
    }
    const publishJob = /** @type {NonNullable<typeof options.publishJob>} */ (
      options.publishJob
    );

    jobRunning = true;
    updateRun();
    const { server } = row;
    appendLog(`Running ${server.title} (${server.product})…`);
    try {
      const files = normalizeVolumeFiles(await resolveVolumeFiles(studyContext));
      if (!files.length) throw new Error('No volume files in the open study.');
      const hubEvent = hubEventForJob(server.hubEvent, files);
      if (server.hubEvent === 'nifti-send' && hubEvent !== 'nifti-send') {
        throw new Error(
          'This server expects NIfTI; the open study only has DICOM / prefix URLs.'
        );
      }
      appendLog(`Publishing ${files.length} file(s) as ${hubEvent}…`);

      const studyInstanceUID = extractDicomStudyUid(studyContext);
      const seriesInstanceUID = extractDicomSeriesUid(studyContext);
      if (studyInstanceUID || seriesInstanceUID) {
        appendLog(
          `Cache keys: study=${studyInstanceUID || '—'} series=${seriesInstanceUID || '—'}`
        );
      }

      /** @type {Record<string, unknown>} */
      const contextExtras = {
        ...(studyInstanceUID ? { studyInstanceUID } : {}),
        ...(seriesInstanceUID ? { seriesInstanceUID } : {}),
      };

      if (server.id === 'totalseg') {
        const opts = readTotalSegOptions();
        appendLog(`TotalSeg options: task=${opts.task}, fast=${opts.fast}`);
        Object.assign(
          contextExtras,
          // Hub catalog format ({ totalSegmentator }) …
          buildInferenceRunContextExtras(server, {
            totalSegmentator: {
              task: opts.task,
              quality: opts.fast ? 'fast' : 'normal',
            },
          }),
          // … plus flat task / fast read by the TotalSegmentator worker.
          { task: opts.task, fast: opts.fast }
        );
      } else if (pickers[server.id]) {
        const picker = pickers[server.id];
        const models = picker.selectedNames();
        appendLog(`${picker.pk.brand} models: ${models.join(', ')}`);
        Object.assign(
          contextExtras,
          buildInferenceRunContextExtras(server, { models })
        );
      } else if (server.id === 'flexray') {
        const quality = String(flexraySelect.value || '').trim() || 'low';
        appendLog(`FleXray quality: ${quality}`);
        Object.assign(
          contextExtras,
          buildInferenceRunContextExtras(server, { quality })
        );
      } else if (server.id === 'tangerine') {
        const embeddingType =
          String(tangerineSelect.value || '').trim() || 'pre_logits';
        appendLog(`TANGERINE embedding type: ${embeddingType}`);
        Object.assign(
          contextExtras,
          buildInferenceRunContextExtras(server, { embeddingType })
        );
      } else if (server.id === 'impactseg') {
        syncImpactsegEnsembleLock();
        const model =
          String(impactsegModelSelect.value || '').trim() || 'fine-3d';
        const ensemble = Number(impactsegEnsembleSelect.value) === 5 ? 5 : 1;
        appendLog(`IMPACT-Seg model: ${model}, ensemble: ${ensemble}`);
        Object.assign(
          contextExtras,
          buildInferenceRunContextExtras(server, { model, ensemble })
        );
      } else {
        Object.assign(contextExtras, buildInferenceRunContextExtras(server, null));
      }

      const targetSubscriberName = String(
        row.selectedSubscriberName || ''
      ).trim();
      if (!isLocalCapableInferenceServer(server) && !targetSubscriberName) {
        throw new Error('No worker instance selected — refresh status.');
      }
      const result = await publishJob({
        product: server.product,
        hubEvent,
        files,
        contextExtras,
        targetSubscriberName,
      });
      if (result?.ok) {
        if (targetSubscriberName) {
          rememberProductSubscriber(server.product, targetSubscriberName);
        }
        appendLog(
          targetSubscriberName
            ? `Published ${hubEvent} → ${server.product} (${targetSubscriberName})`
            : `Published ${hubEvent} → ${server.product}`
        );
        appendLog('Watch this log for status-update lines from the server.');
      } else {
        appendLog(`Publish failed: ${result?.detail || 'unknown error'}`);
      }
    } catch (err) {
      appendLog(`Run error: ${errorMessage(err)}`);
    } finally {
      jobRunning = false;
      if (!destroyed) updateRun();
    }
  }

  // ------------------------------------------------------- window / drag ---
  /**
   * @param {number} left
   * @param {number} top
   * @returns {{ left: number, top: number }}
   */
  function clampPos(left, top) {
    const margin = 8;
    const w = panel.offsetWidth || 560;
    const hgt = panel.offsetHeight || 320;
    const maxL = Math.max(margin, win.innerWidth - w - margin);
    const maxT = Math.max(margin, win.innerHeight - hgt - margin);
    return {
      left: Math.min(maxL, Math.max(margin, left)),
      top: Math.min(maxT, Math.max(margin, top)),
    };
  }

  /** @param {{ left: number, top: number } | null} pos */
  function applyPos(pos) {
    if (!pos) {
      rootEl.style.left = '';
      rootEl.style.top = '';
      rootEl.style.right = '';
      return;
    }
    const next = clampPos(pos.left, pos.top);
    rootEl.style.left = `${next.left}px`;
    rootEl.style.top = `${next.top}px`;
    rootEl.style.right = 'auto';
  }

  /**
   * @param {HTMLElement | { left: number, top: number } | null | undefined} anchor
   * @returns {{ left: number, top: number } | null}
   */
  function anchorPos(anchor) {
    if (!anchor || typeof anchor !== 'object') return null;
    if (typeof (/** @type {HTMLElement} */ (anchor).getBoundingClientRect) === 'function') {
      const r = /** @type {HTMLElement} */ (anchor).getBoundingClientRect();
      const w = panel.offsetWidth || 560;
      return { left: r.right - w, top: r.bottom + 6 };
    }
    const p = /** @type {{ left?: unknown, top?: unknown }} */ (anchor);
    if (Number.isFinite(p.left) && Number.isFinite(p.top)) {
      return { left: Number(p.left), top: Number(p.top) };
    }
    return null;
  }

  header.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return;
    const target = /** @type {HTMLElement | null} */ (ev.target);
    if (target?.closest('button, a, input, select, textarea, label')) return;
    const rect = panel.getBoundingClientRect();
    const startX = ev.clientX;
    const startY = ev.clientY;
    const originLeft = rect.left;
    const originTop = rect.top;
    header.classList.add('is-dragging');
    rootEl.style.left = `${originLeft}px`;
    rootEl.style.top = `${originTop}px`;
    rootEl.style.right = 'auto';
    try {
      header.setPointerCapture(ev.pointerId);
    } catch {
      /* ignore */
    }

    /** @param {PointerEvent} e */
    const onMove = (e) => {
      userPos = clampPos(
        originLeft + (e.clientX - startX),
        originTop + (e.clientY - startY)
      );
      rootEl.style.left = `${userPos.left}px`;
      rootEl.style.top = `${userPos.top}px`;
    };
    /** @param {PointerEvent} e */
    const onUp = (e) => {
      header.classList.remove('is-dragging');
      try {
        header.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      win.removeEventListener('pointermove', onMove);
      win.removeEventListener('pointerup', onUp);
      win.removeEventListener('pointercancel', onUp);
    };
    win.addEventListener('pointermove', onMove);
    win.addEventListener('pointerup', onUp);
    win.addEventListener('pointercancel', onUp);
    ev.preventDefault();
  });

  /** @param {boolean} next */
  function setMinimized(next) {
    minimized = next;
    panel.classList.toggle('is-minimized', minimized);
    if (minimized) {
      panel.style.height = '';
      panel.style.width = '';
    }
    minimizeBtn.setAttribute('aria-expanded', minimized ? 'false' : 'true');
    minimizeBtn.setAttribute('aria-label', minimized ? 'Restore' : 'Minimize');
    minimizeBtn.title = minimized ? 'Restore' : 'Minimize';
    minimizeBtn.textContent = minimized ? '▢' : '−';
  }

  minimizeBtn.addEventListener('click', () => setMinimized(!minimized));
  closeBtn.addEventListener('click', () => close());
  instanceSelect.addEventListener('change', () => {
    const row = selectedEvidenceCreatorRow(state);
    if (!row) return;
    state = selectEvidenceCreatorInstance(
      state,
      row.server.id,
      instanceSelect.value
    );
    updateRun();
  });

  refreshBtn.addEventListener('click', () => {
    void probeAll();
  });
  impactsegModelSelect.addEventListener('change', () => {
    syncImpactsegEnsembleLock();
  });

  runBtn.addEventListener('click', () => {
    void runSelected();
  });

  // ------------------------------------------------------------------ api --
  /**
   * @param {HTMLElement | { left: number, top: number } | null} [anchor]
   */
  function open(anchor) {
    if (destroyed) return;
    logEl.textContent = '';
    mhub.reset();
    eucaim.reset();
    fennecseg.reset();
    nnunet.reset();
    flexray.choices = [];
    flexray.loaded = false;
    flexray.loading = false;
    setMinimized(false);
    rootEl.hidden = false;
    const preferred = userPos || anchorPos(anchor);
    if (preferred) {
      applyPos(preferred);
    } else {
      // CSS default (top/right) can push the panel off-screen on narrow
      // viewports once width ≈ 100vw — measure and clamp into view.
      void panel.offsetWidth;
      const rect = panel.getBoundingClientRect();
      applyPos({ left: rect.left, top: rect.top });
    }
    const wasOpen = opened;
    opened = true;

    try {
      refreshSession();
      selectPreferredServer();
      renderAll();
    } catch (err) {
      console.error('[evidence-creators] dialog render failed', err);
    }
    if (!wasOpen) {
      try {
        options.onOpen?.();
      } catch (err) {
        console.error('[evidence-creators] onOpen failed', err);
      }
    }
    void probeAll();
  }

  function close() {
    if (!opened) {
      rootEl.hidden = true;
      return;
    }
    opened = false;
    probeToken += 1;
    rootEl.hidden = true;
    try {
      options.onClose?.();
    } catch (err) {
      console.error('[evidence-creators] onClose failed', err);
    }
  }

  /** Re-read session / study context / modality and re-render (no probe). */
  function refresh() {
    if (destroyed || !opened) return;
    refreshSession();
    selectPreferredServer();
    renderAll();
  }

  function destroy() {
    if (destroyed) return;
    close();
    destroyed = true;
    probeToken += 1;
    rootEl.remove();
  }

  return {
    open,
    close,
    appendLog,
    isOpen: () => opened,
    refresh,
    destroy,
    el: rootEl,
  };
}
