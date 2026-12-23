import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@ohif/ui-next';
import {
  HUB_HANDSHOVER_WINDOW_NAME,
  HUB_INFERENCE_SERVERS,
  buildHandsHoverOpenUrl,
  formatProductInstanceLabel,
  inferenceProbeAvailabilityLabel,
  isLocalCapableInferenceServer,
  renderInferenceServerInfoCardHtml,
  type CastProductStatusProbe,
  type HubInferenceServerDef,
  type HubProductInstance,
} from '@slicer-hub/client';
import {
  evidenceCreatorModalityGate,
  findEucaimModelsForAnatomy,
  findFennecsegModelsForAnatomy,
  findMhubModelsForAnatomy,
  findNnunetModelsForAnatomy,
  inferEucaimBodyPartFromText,
  inferFennecsegBodyPartFromText,
  inferMhubBodyPartFromText,
  inferNnunetBodyPartFromText,
  listEucaimBodyPartsForModels,
  listEucaimModelsForBodyPart,
  listEucaimModelsForModality,
  listFennecsegBodyPartsForModels,
  listFennecsegModelsForBodyPart,
  listFennecsegModelsForModality,
  listMhubBodyPartsForModels,
  listMhubModelsForBodyPart,
  listMhubModelsForModality,
  listNnunetBodyPartsForModels,
  listNnunetModelsForBodyPart,
  listNnunetModelsForModality,
  normalizeStudyModality,
  orderEvidenceCreatorProbeRows,
  preferredEvidenceCreatorId,
  rememberProductSubscriber,
  resolveSelectedProductSubscriber,
  taskSupportsFast,
} from '@slicer-hub/websub-worker-clients';
import { useSystem } from '@ohif/core';
import { LOG_PREFIX } from '../hub/constants';
import { openWebxrViewerFromOhif } from '../hub/resolve-webxr-url';
import HubService from '../services/HubService';
import {
  fetchFlexrayManifest,
  formatFlexrayDownloadSize,
  listFlexrayQualityChoices,
  type FlexrayQualityChoice,
} from '@slicer-hub/flexray-web';
import {
  resolveOhifOrtBaseUrl,
  runFlexrayLocalOnActiveViewport,
} from '../hub/run-flexray-local';
import {
  DEFAULT_TOTAL_SEGMENTATOR_OPTIONS,
  normalizeTotalSegmentatorOptions,
  type TotalSegmentatorOptions,
} from '../hub/total-segmentator-options';
import HubModelPickerPanel, {
  type HubModelPickerState,
} from './HubModelPickerPanel';
import HubTotalSegPanel from './HubTotalSegPanel';

type ProbeRow = {
  server: HubInferenceServerDef;
  probe: CastProductStatusProbe | null;
  probing: boolean;
  instances: HubProductInstance[];
  selectedSubscriberName: string | null;
};

type EvidenceCreatorsDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hubService: HubService;
  wsConnected: boolean;
  hasOpenStudy: boolean;
  /** Active display-set DICOM modality (e.g. CR, DX, CT) for product gates. */
  studyModality?: string;
  /** SeriesDescription / BodyPartExamined hint for EUCAIM body-part auto-seed. */
  studyDescription?: string;
};

/** Scoped styles mirroring shared Evidence Creators layout + size tokens. */
const EC_STYLES = `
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
.hub-ec-toolbar { margin-bottom: 8px; flex-shrink: 0; }
.hub-ec-refresh {
  border: 1px solid hsl(var(--input));
  background: hsl(var(--muted));
  color: hsl(var(--foreground));
  border-radius: 6px;
  padding: 6px 12px;
  font-size: 13px;
  cursor: pointer;
}
.hub-ec-refresh:hover:not(:disabled) { filter: brightness(1.1); }
.hub-ec-refresh:disabled { opacity: 0.5; cursor: not-allowed; }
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
  border: 1px solid hsl(var(--input));
  border-radius: 6px;
  background: hsl(var(--muted) / 0.35);
  color: hsl(var(--foreground));
  padding: 8px 10px;
}
.hub-ec-row:hover { background: hsl(var(--muted) / 0.65); }
.hub-ec-row.is-selected {
  border-color: hsl(var(--primary));
  background: hsl(var(--primary) / 0.14);
}
.hub-ec-row.is-modality-blocked {
  opacity: 0.72;
}
.hub-ec-row-title { font-weight: 700; font-size: 13px; }
.hub-ec-desc {
  margin-top: 2px;
  font-size: 11px;
  color: hsl(var(--muted-foreground));
  line-height: 1.35;
}
.hub-ec-row-meta {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-top: 4px;
  font-size: 11px;
}
.hub-ec-avail { color: hsl(var(--muted-foreground)); }
.hub-ec-avail.is-online { color: #4ade80; }
.hub-ec-avail.is-offline { color: #f87171; }
.hub-ec-avail.is-inapplicable { color: #60a5fa; }
.hub-ec-location { color: hsl(var(--muted-foreground)); }
.hub-ec-instance {
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.hub-ec-instance label {
  font-size: 12px;
  color: hsl(var(--muted-foreground));
}
.hub-ec-detail, .hub-ec-log {
  margin: 0;
  padding: 10px 12px;
  border-radius: 6px;
  border: 1px solid hsl(var(--input));
  background: hsl(var(--muted) / 0.35);
  color: hsl(var(--foreground));
  font: 12px/1.4 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
.hub-ec-detail {
  min-height: 6rem;
  white-space: pre-wrap;
  word-break: break-word;
}
.hub-ec-detail.has-card {
  font: 13px/1.45 -apple-system, system-ui, sans-serif;
  white-space: normal;
}
.hub-ec-log {
  margin-top: 10px;
  max-height: var(--hub-ec-log-max-height, 10rem);
  min-height: 7rem;
  overflow: auto;
  color: hsl(var(--muted-foreground));
  white-space: pre;
  overflow-wrap: normal;
}
.hub-ec-run-row {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-top: 6px;
}
.hub-ec-run-row .hub-ec-quality-label {
  flex: 0 0 auto;
  margin: 0;
  white-space: nowrap;
  font-size: 13px;
  font-weight: 600;
  color: hsl(var(--foreground));
}
.hub-ec-run-row .hub-ec-model-select {
  flex: 1 1 auto;
  min-width: 0;
}
.hub-ec-run-row .hub-ec-model-select [data-slot='select-trigger'],
.hub-ec-run-row button.hub-ec-model-select {
  width: 100%;
  min-height: 36px;
  height: 36px;
  background: hsl(var(--muted));
  color: hsl(var(--foreground));
  border: 1px solid hsl(var(--input));
}
.hub-ec-run-row .hub-ec-model-select span {
  color: hsl(var(--foreground));
  opacity: 1;
}
.hub-ec-run {
  margin-top: 0;
  min-height: 36px;
  padding: 0 18px;
  border-radius: 6px;
  border: 1px solid hsl(var(--primary));
  background: hsl(var(--primary));
  color: hsl(var(--primary-foreground));
  font-weight: 700;
  font-size: 13px;
  cursor: pointer;
  flex: 0 0 auto;
}
.hub-ec-run:hover:not(:disabled) { filter: brightness(1.08); }
.hub-ec-run:disabled { opacity: 0.45; cursor: not-allowed; }
.hub-ec-note {
  margin: 8px 0;
  font-size: 12px;
  color: hsl(var(--muted-foreground));
}
.hub-ec-note:empty { display: none; }
.hub-ec-disclaimer {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 0;
  font-size: 12px;
  font-weight: 400;
  line-height: 1.4;
  color: hsl(var(--muted-foreground));
}
.hub-ec-disclaimer-icon {
  flex-shrink: 0;
  width: 14px;
  height: 14px;
  margin-top: 1px;
}
.hub-ec-error { margin: 6px 0 0; font-size: 12px; color: #f87171; }
.hub-ec-model-picker {
  margin: 8px 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.hub-ec-model-picker-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 16px;
  align-items: center;
  font-size: 12px;
  color: hsl(var(--muted-foreground));
}
.hub-ec-model-picker-filters strong {
  color: hsl(var(--foreground));
  font-weight: 700;
}
.hub-ec-model-picker-filter {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.hub-ec-model-picker-filter label {
  font-size: 12px;
  line-height: 1.3;
  font-weight: 600;
  color: hsl(var(--foreground));
  margin: 0;
}
.hub-ec-model-picker-context-note {
  margin: 0;
  font-size: 11px;
  color: hsl(var(--muted-foreground));
  line-height: 1.4;
}
.hub-ec-model-picker-find-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.hub-ec-model-picker-find-row label {
  font-size: 12px;
  font-weight: 600;
  color: hsl(var(--foreground));
  margin: 0;
}
.hub-ec-model-picker-find-row input {
  width: 100%;
  box-sizing: border-box;
  padding: 6px 8px;
  border-radius: 5px;
  border: 1px solid hsl(var(--input));
  background: hsl(var(--muted));
  color: hsl(var(--foreground));
  font-size: 12px;
}
.hub-ec-model-picker-model-list {
  margin: 0;
  padding: 0;
  list-style: none;
  max-height: 14rem;
  overflow: auto;
  border: 1px solid hsl(var(--input));
  border-radius: 5px;
  background: hsl(var(--muted) / 0.35);
}
.hub-ec-model-picker-model {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  padding: 8px 10px;
  border-bottom: 1px solid hsl(var(--input));
  font: 12px/1.35 -apple-system, system-ui, sans-serif;
  color: hsl(var(--foreground));
  cursor: pointer;
}
.hub-ec-model-picker-model:last-child { border-bottom: 0; }
.hub-ec-model-picker-model input[type='checkbox'] {
  margin-top: 2px;
  flex-shrink: 0;
}
.hub-ec-model-picker-model-body { min-width: 0; flex: 1; }
.hub-ec-model-picker-model-label {
  display: block;
  font-weight: 600;
}
.hub-ec-model-picker-model-mods {
  margin-left: 6px;
  font-weight: 500;
  font-size: 11px;
  color: hsl(var(--muted-foreground));
}
.hub-ec-model-picker-model-desc {
  display: block;
  margin-top: 2px;
  color: hsl(var(--muted-foreground));
  font-size: 11px;
}
.hub-ec-model-picker-model-links {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-top: 6px;
}
.hub-ec-model-picker-model-link,
.hub-ec-model-picker-model-cite {
  font-size: 11px;
  font-weight: 600;
  color: hsl(var(--primary));
  text-decoration: none;
}
.hub-ec-model-picker-model-link:hover { text-decoration: underline; }
.hub-ec-model-picker-model-cite {
  cursor: help;
  border-bottom: 1px dotted hsl(var(--primary) / 0.55);
}
.hub-ec-model-picker-empty {
  margin: 0;
  padding: 10px;
  font-size: 12px;
  color: hsl(var(--muted-foreground));
}
.hub-inference-info-card { display: flex; flex-direction: column; gap: 8px; }
.hub-inference-info-heading { display: flex; align-items: center; gap: 10px; }
.hub-inference-info-icon {
  width: 28px; height: 28px; border-radius: 6px; object-fit: cover; flex-shrink: 0;
}
.hub-inference-info-title { font-weight: 700; font-size: 14px; }
.hub-inference-info-summary { margin: 0; color: hsl(var(--muted-foreground)); }
.hub-inference-info-citation { margin: 0; font-size: 12px; color: hsl(var(--muted-foreground)); }
.hub-inference-info-license { margin: 0; font-size: 12px; color: hsl(var(--muted-foreground)); }
.hub-inference-info-restriction { font-weight: 400; color: hsl(var(--muted-foreground)); }
.hub-inference-info-license-link { color: hsl(var(--primary)); }
.hub-inference-info-links {
  display: flex; flex-wrap: wrap; gap: 8px; align-items: center;
}
.hub-inference-info-link, .hub-inference-info-coffee {
  display: inline-flex; align-items: center; gap: 4px;
  padding: 4px 8px; border-radius: 5px;
  border: 1px solid hsl(var(--input));
  background: hsl(var(--muted));
  color: hsl(var(--primary));
  text-decoration: none; font-size: 12px; font-weight: 600;
}
@media (max-width: 720px) {
  .hub-ec-layout { grid-template-columns: 1fr; }
}
.hub-ec-dialog {
  --hub-ec-width: min(910px, calc(100vw - 24px));
  --hub-ec-max-height: min(72vh, 640px);
  --hub-ec-min-width: 280px;
  --hub-ec-min-height: 200px;
  --hub-ec-log-max-height: 10rem;
  /* Override DialogContent's Tailwind grid so the left list can flex-fill */
  display: flex !important;
  flex-direction: column;
  /* No width !important — browser resize sets inline width/height */
  width: var(--hub-ec-width);
  min-width: var(--hub-ec-min-width);
  min-height: var(--hub-ec-min-height);
  max-width: calc(100vw - 16px) !important;
  max-height: min(var(--hub-ec-max-height), calc(100vh - 16px)) !important;
  overflow: hidden;
  resize: both;
}
.hub-ec-header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  /* Clear DialogContent's absolute close (right-4 top-4) */
  padding-right: 2.75rem;
  box-sizing: border-box;
}
.hub-ec-header-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
}
.hub-ec-header-actions-label {
  flex: 0 0 auto;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.2;
  color: hsl(var(--muted-foreground));
  white-space: nowrap;
}
.hub-ec-header-btn {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  padding: 0;
  border-radius: 8px;
  border: 1px solid hsl(var(--input));
  background: hsl(var(--muted));
  color: hsl(var(--foreground));
  cursor: pointer;
}
.hub-ec-header-btn:hover:not(:disabled) {
  filter: brightness(1.1);
}
.hub-ec-header-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.hub-ec-header-btn svg {
  display: block;
  width: 22px;
  height: 22px;
}
.hub-ec-dialog .drag-handle {
  cursor: grab;
  user-select: none;
}
`;

function stampLogLine(line: string): string {
  const text = String(line || '').replace(/\s+$/, '');
  if (!text) return '';
  if (/^\[[^\]]+\]\s/.test(text)) return text;
  return `[${new Date().toLocaleTimeString()}] ${text}`;
}

/** Expand TorchXRayVision / TANGERINE / orchid ``RESULT: {…}`` status lines into readable log rows. */
function expandStatusUpdateLogLines(message: string): string[] {
  // trimEnd only — leading spaces matter for ASCII-art status banners.
  const text = String(message || '').trimEnd();
  if (!text) {
    return [];
  }
  const match = /^RESULT:\s*(\{[\s\S]*\})\s*$/.exec(text);
  if (!match) {
    return [text];
  }
  let payload: unknown;
  try {
    payload = JSON.parse(match[1]);
  } catch {
    return [text];
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return [text];
  }
  const record = payload as {
    preds?: unknown;
    model?: unknown;
    embedding_type?: unknown;
    embeddingType?: unknown;
    dim?: unknown;
    embedding?: unknown;
    norm?: unknown;
    seg?: unknown;
    ensemble?: unknown;
    cache_model?: unknown;
    cacheModel?: unknown;
  };
  const embedding = record.embedding;
  if (Array.isArray(embedding)) {
    const model = String(record.model ?? '').trim() || 'tangerine';
    const embeddingType = String(
      record.embedding_type ?? record.embeddingType ?? ''
    ).trim();
    const dimRaw = Number(record.dim);
    const dim = Number.isFinite(dimRaw) ? dimRaw : embedding.length;
    const normRaw = Number(record.norm);
    const norm = Number.isFinite(normRaw)
      ? ` norm=${normRaw.toFixed(4)}`
      : '';
    const typePart = embeddingType ? ` type=${embeddingType}` : '';
    return [`RESULT: model=${model}${typePart} dim=${dim}${norm}`];
  }
  const seg = String(record.seg ?? '').trim();
  const cacheModel = String(
    record.cache_model ?? record.cacheModel ?? ''
  ).trim();
  if (seg || cacheModel || record.ensemble != null) {
    const model = String(record.model ?? '').trim() || 'impactseg';
    const ensembleRaw = Number(record.ensemble);
    const ensemble = Number.isFinite(ensembleRaw)
      ? ` ensemble=${ensembleRaw}`
      : '';
    const segPart = seg ? ` seg=${seg}` : '';
    const cachePart = cacheModel ? ` cache=${cacheModel}` : '';
    return [`RESULT: model=${model}${ensemble}${segPart}${cachePart}`];
  }
  const preds = record.preds;
  if (!preds || typeof preds !== 'object' || Array.isArray(preds)) {
    return [text];
  }
  const model = String(record.model ?? '').trim();
  const entries = Object.entries(preds as Record<string, unknown>)
    .map(([name, score]) => {
      const n = Number(score);
      if (!Number.isFinite(n)) {
        return null;
      }
      return { name, score: n };
    })
    .filter((row): row is { name: string; score: number } => Boolean(row))
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  if (!entries.length) {
    return [text];
  }
  const lines = [
    text.length > 240 ? `RESULT: ${text.slice(7, 220)}…` : text,
    model ? `Findings (${model}):` : 'Findings:',
    ...entries.map(row => `  ${row.name}: ${row.score.toFixed(3)}`),
  ];
  return lines;
}

const TANGERINE_EMBEDDING_CHOICES = [
  { id: 'pre_logits', label: 'Pre-logits' },
  { id: 'class', label: 'Class' },
  { id: 'pooled', label: 'Pooled' },
  { id: 'concat', label: 'Concat' },
] as const;

const IMPACTSEG_MODEL_CHOICES = [
  { id: 'fine-3d', label: 'Fine 3D' },
  { id: 'fine-2.5d', label: 'Fine 2.5D' },
  { id: 'coarse', label: 'Coarse' },
] as const;

const IMPACTSEG_ENSEMBLE_CHOICES = [
  { id: '1', label: '1 fold' },
  { id: '5', label: '5 folds' },
] as const;

/** Hub FleXray quality values (browser local supports only low/high). */
const FLEXRAY_HUB_QUALITY_CHOICES = [
  { id: 'low', optionLabel: 'Low' },
  { id: 'normal', optionLabel: 'Normal' },
  { id: 'high', optionLabel: 'High' },
  { id: 'xhigh', optionLabel: 'X-High' },
] as const;

function normalizeFlexrayLocalQuality(quality: string): 'low' | 'high' {
  return quality === 'high' ? 'high' : 'low';
}

function EvidenceCreatorsDialog({
  open,
  onOpenChange,
  hubService,
  wsConnected,
  hasOpenStudy,
  studyModality = '',
  studyDescription = '',
}: EvidenceCreatorsDialogProps) {
  const { servicesManager } = useSystem();
  const logRef = useRef<HTMLPreElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Keep dialog open after success terminals when the run errored / empty SEG. */
  const keepOpenAfterJobRef = useRef(false);
  /** Tracks prior ``open`` so we clear the log only on closed → open. */
  const wasOpenRef = useRef(false);
  const appendLogRef = useRef<(line: string) => void>(() => {});
  const scheduleCloseRef = useRef<() => void>(() => {});
  const [rows, setRows] = useState<ProbeRow[]>(() =>
    HUB_INFERENCE_SERVERS.map(server => ({
      server,
      probe: null,
      probing: false,
      instances: [],
      selectedSubscriberName: null,
    }))
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [probing, setProbing] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [log, setLog] = useState('');
  const [totalSegForm, setTotalSegForm] = useState<TotalSegmentatorOptions>({
    ...DEFAULT_TOTAL_SEGMENTATOR_OPTIONS,
  });
  const [flexrayQuality, setFlexrayQuality] = useState('low');
  const [flexrayManifestError, setFlexrayManifestError] = useState('');
  const [flexrayLocalChoices, setFlexrayLocalChoices] = useState<
    FlexrayQualityChoice[]
  >([]);
  const [tangerineEmbeddingType, setTangerineEmbeddingType] =
    useState('pre_logits');
  const [impactsegModel, setImpactsegModel] = useState('fine-3d');
  const [impactsegEnsemble, setImpactsegEnsemble] = useState('5');
  const [eucaimSelectedModels, setEucaimSelectedModels] = useState<string[]>(
    []
  );
  const [mhubSelectedModels, setMhubSelectedModels] = useState<string[]>([]);
  const [fennecsegSelectedModels, setFennecsegSelectedModels] = useState<
    string[]
  >([]);
  const [nnunetSelectedModels, setNnunetSelectedModels] = useState<string[]>(
    []
  );
  const [eucaimPickerState, setEucaimPickerState] =
    useState<HubModelPickerState>({
      modalityModelsCount: 0,
      filteredCount: 0,
      selectedAllowed: [],
    });
  const [mhubPickerState, setMhubPickerState] = useState<HubModelPickerState>({
    modalityModelsCount: 0,
    filteredCount: 0,
    selectedAllowed: [],
  });
  const [fennecsegPickerState, setFennecsegPickerState] =
    useState<HubModelPickerState>({
      modalityModelsCount: 0,
      filteredCount: 0,
      selectedAllowed: [],
    });
  const [nnunetPickerState, setNnunetPickerState] =
    useState<HubModelPickerState>({
      modalityModelsCount: 0,
      filteredCount: 0,
      selectedAllowed: [],
    });

  const modalityNorm = normalizeStudyModality(studyModality);
  const orderedRows = useMemo(
    () => orderEvidenceCreatorProbeRows(rows, modalityNorm),
    [rows, modalityNorm]
  );
  const selectedRow =
    orderedRows.find(row => row.server.id === selectedId) ?? null;
  const selectedServer = selectedRow?.server ?? null;
  const isTotalSeg = selectedServer?.id === 'totalseg';
  const isEucaim = selectedServer?.id === 'eucaim';
  const isMhub = selectedServer?.id === 'mhub';
  const isFennecseg = selectedServer?.id === 'fennecseg';
  const isNnunet = selectedServer?.id === 'nnunet';
  const selectedLocalCapable = isLocalCapableInferenceServer(selectedServer);
  const selectedInstances = selectedRow?.instances ?? [];
  const selectedSubscriberName = selectedRow?.selectedSubscriberName ?? null;
  const rowAvailability = (row: ProbeRow) => {
    const probingRow = row.probing || probing;
    const probeOnline = Boolean(row.probe?.online);
    if (probeOnline) {
      const label = inferenceProbeAvailabilityLabel(row.probe, probingRow);
      return { label, online: true, offlineKnown: false, hubOnline: true };
    }
    if (isLocalCapableInferenceServer(row.server)) {
      return {
        label: 'Available (local)',
        online: true,
        offlineKnown: false,
        hubOnline: false,
      };
    }
    const label = inferenceProbeAvailabilityLabel(row.probe, probingRow);
    const offlineKnown = Boolean(row.probe) && !probingRow;
    return { label, online: false, offlineKnown, hubOnline: false };
  };

  const appendLog = (line: string) => {
    const stamped = stampLogLine(line);
    if (!stamped) return;
    setLog(prev => (prev ? `${prev}\n${stamped}` : stamped));
  };

  const scheduleCloseAfterSegmentation = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      onOpenChange(false);
    }, 700);
  };

  useEffect(() => {
    appendLogRef.current = appendLog;
    scheduleCloseRef.current = scheduleCloseAfterSegmentation;
  });

  useEffect(() => {
    const el = logRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [log]);

  const refreshStatus = async () => {
    if (!wsConnected) {
      setRows(
        HUB_INFERENCE_SERVERS.map(server => ({
          server,
          // Do not fake probe.online for localCapable — badge uses Available (local).
          probe: {
            online: false,
            items: [],
            error: 'Not connected',
            instances: [],
          },
          probing: false,
          instances: [],
          selectedSubscriberName: null,
        }))
      );
      appendLog('Not connected — cannot probe remote inference servers.');
      return;
    }
    setProbing(true);
    setRows(prev => prev.map(row => ({ ...row, probing: true })));
    try {
      const probed = await hubService.probeInferenceServers();
      setRows(prev =>
        probed.map(({ server, probe, instances: probedInstances }) => {
          const prevRow = prev.find(r => r.server.id === server.id);
          const instances =
            (probedInstances?.length
              ? probedInstances
              : probe?.instances) || [];
          return {
            server,
            probe: probe
              ? { ...probe, instances }
              : { online: false, items: [], instances },
            probing: false,
            instances,
            selectedSubscriberName: resolveSelectedProductSubscriber(
              instances,
              server.product,
              prevRow?.selectedSubscriberName ?? null
            ),
          };
        })
      );
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      setRows(
        HUB_INFERENCE_SERVERS.map(server => ({
          server,
          probe: { online: false, items: [], error: detail, instances: [] },
          probing: false,
          instances: [],
          selectedSubscriberName: null,
        }))
      );
      setSendError(detail);
      appendLog(`Probe error: ${detail}`);
    } finally {
      setProbing(false);
    }
  };

  const isFlexray = selectedServer?.id === 'flexray';
  const isTangerine = selectedServer?.id === 'tangerine';
  const isImpactseg = selectedServer?.id === 'impactseg';
  const impactsegEnsembleLocked = impactsegModel === 'coarse';
  const flexrayHubOnline =
    isFlexray && wsConnected && Boolean(selectedRow?.probe?.online);
  const selectedHubOnline = Boolean(selectedRow?.probe?.online);
  const needsInstancePin =
    Boolean(selectedServer) &&
    (flexrayHubOnline ||
      (!selectedLocalCapable || selectedInstances.length > 0));
  const modalityGate = selectedServer
    ? evidenceCreatorModalityGate(selectedServer.id, modalityNorm)
    : { ok: true, reason: '' };
  // Inapplicable selection browses like no study context; Run stays gated.
  const browseModality = modalityGate.ok ? modalityNorm : '';
  const flexrayQualityChoices = flexrayHubOnline
    ? FLEXRAY_HUB_QUALITY_CHOICES.map(c => ({
        id: c.id,
        optionLabel: c.optionLabel,
        size_bytes: 0,
        isDefault: c.id === 'low',
      }))
    : flexrayLocalChoices;
  const selectedFlexrayChoice =
    flexrayQualityChoices.find(c => c.id === flexrayQuality) ??
    flexrayQualityChoices[0] ??
    null;

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    const justOpened = !wasOpenRef.current;
    wasOpenRef.current = true;
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    // Clear log / reset form only on closed → open (not on wsConnected churn).
    if (justOpened) {
      keepOpenAfterJobRef.current = false;
      setSending(false);
      setSendError('');
      setLog('');
      setTotalSegForm({ ...DEFAULT_TOTAL_SEGMENTATOR_OPTIONS });
      setFlexrayQuality('low');
      setTangerineEmbeddingType('pre_logits');
      setEucaimSelectedModels([]);
      setMhubSelectedModels([]);
      setFennecsegSelectedModels([]);
      setNnunetSelectedModels([]);
      setEucaimPickerState({
        modalityModelsCount: 0,
        filteredCount: 0,
        selectedAllowed: [],
      });
      setMhubPickerState({
        modalityModelsCount: 0,
        filteredCount: 0,
        selectedAllowed: [],
      });
      setFennecsegPickerState({
        modalityModelsCount: 0,
        filteredCount: 0,
        selectedAllowed: [],
      });
      setNnunetPickerState({
        modalityModelsCount: 0,
        filteredCount: 0,
        selectedAllowed: [],
      });
    }
    void refreshStatus();
    // Refresh when the dialog opens or connection changes; log clear is gated above.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional open/ws gate
  }, [open, wsConnected, hubService]);

  // Mirror IRA: feed inbound hub status-update lines into the dialog log.
  useEffect(() => {
    if (!open || !hubService) {
      return;
    }
    const { unsubscribe } = hubService.subscribe(
      HubService.EVENTS.INFERENCE_STATUS_UPDATE,
      (payload?: { message?: string; level?: string }) => {
        const message = String(payload?.message || '').trimEnd();
        if (!message) {
          return;
        }
        const level = String(payload?.level || 'info').trim().toLowerCase();
        for (const line of expandStatusUpdateLogLines(message)) {
          appendLogRef.current(line);
        }
        if (
          level === 'error' ||
          /No segmentation to save/i.test(message) ||
          /Segmentation failed/i.test(message) ||
          /no output produced/i.test(message) ||
          /Failed to publish/i.test(message)
        ) {
          keepOpenAfterJobRef.current = true;
        }
        // TXRV / TANGERINE: keep dialog open so RESULT stays visible.
        if (
          /\bClassification complete\b/i.test(message) ||
          /\bEmbeddings complete\b/i.test(message)
        ) {
          setSending(false);
          return;
        }
        // Success terminals: TotalSeg / Vox2SegLAM+Dental / orchid+EUCAIM+MHUB.
        if (
          /\bJob finished\b/i.test(message) ||
          /\bSegmentation complete\b/i.test(message) ||
          /\bJob complete\b/i.test(message)
        ) {
          setSending(false);
          if (!keepOpenAfterJobRef.current) {
            scheduleCloseRef.current();
          }
          keepOpenAfterJobRef.current = false;
        }
      }
    );
    return unsubscribe;
  }, [open, hubService]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const available = orderedRows.filter(
      row =>
        isLocalCapableInferenceServer(row.server) || Boolean(row.probe?.online)
    );
    if (!available.length) {
      return;
    }
    const nextId = preferredEvidenceCreatorId(
      available.map(row => row.server.id),
      modalityNorm,
      selectedId
    );
    if (nextId !== selectedId) {
      setSelectedId(nextId);
    }
  }, [open, orderedRows, selectedId, modalityNorm]);

  useEffect(() => {
    if (!open || !isFlexray) {
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const loaded = await fetchFlexrayManifest();
        if (cancelled) return;
        const choices = listFlexrayQualityChoices(loaded);
        setFlexrayLocalChoices(choices);
        setFlexrayManifestError('');
      } catch (err) {
        if (cancelled) return;
        setFlexrayManifestError(
          err instanceof Error ? err.message : String(err)
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, isFlexray]);

  // Coerce Hub-only qualities when falling back to browser local.
  useEffect(() => {
    if (!isFlexray || flexrayHubOnline) {
      return;
    }
    if (flexrayQuality !== 'low' && flexrayQuality !== 'high') {
      setFlexrayQuality('low');
    }
  }, [isFlexray, flexrayHubOnline, flexrayQuality]);

  const activeModelPicker = isEucaim
    ? { brand: 'EUCAIM', state: eucaimPickerState }
    : isMhub
      ? { brand: 'MHub', state: mhubPickerState }
      : isFennecseg
        ? { brand: 'FennecSeg', state: fennecsegPickerState }
        : isNnunet
          ? { brand: 'nnU-Net', state: nnunetPickerState }
          : null;
  const modelPickerReady =
    !activeModelPicker ||
    (activeModelPicker.state.filteredCount > 0 &&
      activeModelPicker.state.selectedAllowed.length > 0);

  const instancePinOk =
    !needsInstancePin ||
    (Boolean(selectedSubscriberName) &&
      selectedInstances.some(
        inst =>
          inst.subscriberName === selectedSubscriberName && inst.online
      ));

  const canRun =
    hasOpenStudy &&
    !sending &&
    Boolean(selectedServer) &&
    modalityGate.ok &&
    modelPickerReady &&
    !probing &&
    (isFlexray
      ? flexrayHubOnline
        ? wsConnected && instancePinOk
        : selectedLocalCapable
      : wsConnected && selectedHubOnline && instancePinOk);

  const noteText = (() => {
    if (!selectedServer) return '';
    if (!hasOpenStudy) return 'Open a study to run inference.';
    if (!modalityGate.ok) return modalityGate.reason;
    if (isFlexray) {
      if (flexrayHubOnline) {
        return 'Hub worker online — will run remotely.';
      }
      const size =
        selectedFlexrayChoice && selectedFlexrayChoice.size_bytes
          ? ` First run downloads ${formatFlexrayDownloadSize(selectedFlexrayChoice.size_bytes)}.`
          : '';
      return `No Hub worker — run in browser (WebGPU/WASM).${size}`;
    }
    if (!wsConnected) return 'Connect to the Slicer WebSub to run inference.';
    if (probing) return 'Checking server status…';
    if (!selectedHubOnline) return 'Selected server is offline.';
    if (needsInstancePin && !instancePinOk) {
      return 'Select a worker instance (or refresh status).';
    }
    if (activeModelPicker) {
      const { brand, state } = activeModelPicker;
      if (!state.modalityModelsCount) {
        return modalityNorm
          ? `No applicable ${brand} models for this study (${modalityNorm}).`
          : `No applicable ${brand} models for this study.`;
      }
      if (!state.filteredCount) {
        return `No applicable ${brand} models for this study.`;
      }
      if (!state.selectedAllowed.length) {
        return `Select at least one ${brand} model.`;
      }
      const n = state.selectedAllowed.length;
      return `Ready to run ${n} model${n === 1 ? '' : 's'} on the open study.`;
    }
    if (selectedLocalCapable) {
      return 'Local-capable Evidence Creator — Available (local or remote).';
    }
    return 'Ready to run on the open study.';
  })();

  const runTooltip = (() => {
    if (sending) {
      return flexrayHubOnline
        ? 'Sending study to FleXray Hub worker…'
        : isFlexray
          ? 'Running FleXray locally…'
          : 'Sending study URLs…';
    }
    if (!hasOpenStudy) return 'Open a study first';
    if (!modalityGate.ok) return modalityGate.reason;
    if (isFlexray && flexrayHubOnline) {
      return 'Run FleXray on the Hub worker';
    }
    if (isFlexray) return 'Run FleXray locally on the active image';
    if (!wsConnected) return 'Connect to the Slicer WebSub';
    if (probing) return 'Checking server status…';
    if (!selectedServer) return 'Select an Evidence Creator';
    if (!selectedHubOnline) return 'Selected server is offline';
    if (needsInstancePin && !instancePinOk) {
      return 'Select a worker instance';
    }
    if (activeModelPicker) {
      const { brand, state } = activeModelPicker;
      if (!state.filteredCount) {
        return `No applicable ${brand} models for this study`;
      }
      if (!state.selectedAllowed.length) {
        return `Select at least one ${brand} model`;
      }
    }
    return `Run ${selectedServer.title}`;
  })();

  async function onRun() {
    if (!canRun || !selectedServer || !modalityGate.ok) {
      return;
    }
    setSending(true);
    setSendError('');
    try {
      if (selectedServer.id === 'flexray' && !flexrayHubOnline) {
        appendLog('FleXray: no Hub worker online — running in browser');
        let downloadTicks = 0;
        let lastDownloadPct = -1;
        const localQuality = normalizeFlexrayLocalQuality(flexrayQuality);
        const outcome = await runFlexrayLocalOnActiveViewport(
          servicesManager as never,
          {
            ortWasmPaths: resolveOhifOrtBaseUrl(),
            quality: localQuality,
            onProgress: p => {
              if (p.phase === 'download' && p.total) {
                downloadTicks += 1;
                const loaded = p.loaded || 0;
                const pct = Math.min(100, Math.round((loaded / p.total) * 100));
                const done = pct >= 100 || loaded >= p.total;
                if (!done && downloadTicks % 300 !== 1) {
                  return;
                }
                if (pct === lastDownloadPct) {
                  return;
                }
                lastDownloadPct = pct;
                appendLog(`Downloading model… ${pct}%`);
                return;
              }
              if (p.detail) {
                appendLog(p.detail);
              } else if (p.phase !== 'download') {
                appendLog(p.phase);
              }
            },
          }
        );
        appendLog(
          `Done via ${outcome.executionProvider}: ${outcome.usedLabels.length} structure(s) → segmentation ${outcome.segmentationId.slice(0, 8)}…`
        );
        for (const u of outcome.usedLabels.slice(0, 12)) {
          appendLog(`  ${u.name}: ${u.voxelCount} px`);
        }
        if (outcome.usedLabels.length > 12) {
          appendLog(`  …and ${outcome.usedLabels.length - 12} more`);
        }
        scheduleCloseAfterSegmentation();
        return;
      }

      keepOpenAfterJobRef.current = isImpactseg || isFennecseg || isNnunet;
      const pin = String(selectedSubscriberName || '').trim();
      if (!pin) {
        throw new Error('No worker instance selected — refresh status.');
      }
      appendLog(`Running ${selectedServer.title} (${selectedServer.product})…`);
      const modelIds = activeModelPicker?.state.selectedAllowed ?? [];
      if (activeModelPicker && modelIds.length) {
        appendLog(`${activeModelPicker.brand} models: ${modelIds.join(', ')}`);
      }
      const embeddingType = isTangerine
        ? tangerineEmbeddingType || 'pre_logits'
        : '';
      if (embeddingType) {
        appendLog(`TANGERINE embedding type: ${embeddingType}`);
      }
      const impactsegModelForHub = isImpactseg
        ? String(impactsegModel || 'fine-3d').trim() || 'fine-3d'
        : '';
      const impactsegEnsembleForHub = isImpactseg
        ? impactsegModelForHub === 'coarse'
          ? 1
          : Number(impactsegEnsemble) === 5
            ? 5
            : 1
        : undefined;
      if (impactsegModelForHub) {
        appendLog(
          `IMPACT-Seg model: ${impactsegModelForHub}, ensemble: ${impactsegEnsembleForHub}`
        );
      }
      const flexrayQualityForHub =
        selectedServer.id === 'flexray'
          ? String(flexrayQuality || 'low').trim() || 'low'
          : '';
      if (flexrayQualityForHub) {
        appendLog(`FleXray quality: ${flexrayQualityForHub}`);
      }
      const response = await hubService.publishInferenceServerSend(
        selectedServer,
        {
          ...(isTotalSeg
            ? { totalSegmentator: totalSegForm }
            : isEucaim || isMhub || isFennecseg || isNnunet
              ? { models: modelIds }
              : embeddingType
                ? { embeddingType }
                : impactsegModelForHub
                  ? {
                      model: impactsegModelForHub,
                      ensemble: impactsegEnsembleForHub,
                    }
                  : flexrayQualityForHub
                    ? { quality: flexrayQualityForHub }
                    : {}),
          targetSubscriberName: pin,
        }
      );
      if (!response) {
        setSendError('Failed to publish job');
        appendLog('Publish failed: no response');
        return;
      }
      if (!response.ok) {
        const detail = `Publish failed (HTTP ${response.status})`;
        setSendError(detail);
        appendLog(detail);
        return;
      }
      rememberProductSubscriber(selectedServer.product, pin);
      appendLog(`Published → ${selectedServer.product} (${pin})`);
      appendLog('Watch this log for status-update lines from the server.');
    } catch (err) {
      const detail =
        err instanceof Error
          ? err.message
          : err != null
            ? String(err)
            : selectedServer.id === 'flexray'
              ? 'FleXray local run failed'
              : 'Failed to publish job';
      setSendError(detail);
      appendLog(`Run error: ${detail}`);
    } finally {
      setSending(false);
    }
  }

  const onTotalSegTaskChange = (taskId: string) => {
    setTotalSegForm(prev =>
      normalizeTotalSegmentatorOptions({
        ...prev,
        task: taskId,
        quality: taskSupportsFast(taskId) ? 'fast' : 'normal',
      })
    );
  };

  const detailHtml = selectedServer
    ? renderInferenceServerInfoCardHtml(selectedServer)
    : '';

  return (
    <Dialog isDraggable open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="hub-ec-dialog w-auto max-w-none"
        onPointerDownOutside={event => {
          if (sending) {
            event.preventDefault();
          }
        }}
        onEscapeKeyDown={event => {
          if (sending) {
            event.preventDefault();
          }
        }}
      >
        <style>{EC_STYLES}</style>
        <DialogHeader>
          <div className="hub-ec-header-row">
            <DialogTitle>Evidence Creators</DialogTitle>
            <div className="hub-ec-header-actions">
              <span className="hub-ec-header-actions-label">
                Research displays and controllers
              </span>
              <button
                type="button"
                className="hub-ec-header-btn"
                title={
                  wsConnected
                    ? 'HandsHover — gesture camera control'
                    : 'HandsHover (connect to Hub first)'
                }
                aria-label="HandsHover"
                disabled={!wsConnected}
                onClick={() => {
                  const topic =
                    hubService.getSessionConfig?.()?.topic?.trim() || '';
                  const token = String(
                    hubService.getConnectionState?.()?.token || ''
                  ).trim();
                  if (!topic && !token) {
                    const { uiNotificationService } =
                      servicesManager.services || {};
                    uiNotificationService?.show?.({
                      title: 'HandsHover',
                      message: 'Connect to the Slicer WebSub first',
                      type: 'warning',
                      duration: 4000,
                    });
                    return;
                  }
                  const href = buildHandsHoverOpenUrl({ topic, token });
                  const win = window.open(
                    href,
                    HUB_HANDSHOVER_WINDOW_NAME
                  );
                  if (!win) {
                    console.warn(
                      `${LOG_PREFIX} HandsHover window.open blocked`
                    );
                    const { uiNotificationService } =
                      servicesManager.services || {};
                    uiNotificationService?.show?.({
                      title: 'HandsHover',
                      message:
                        'Browser blocked opening HandsHover — allow popups and try again',
                      type: 'warning',
                      duration: 4000,
                    });
                    return;
                  }
                  try {
                    win.focus();
                  } catch {
                    /* ignore */
                  }
                }}
              >
                <svg
                  viewBox="0 0 24 24"
                  width="22"
                  height="22"
                  aria-hidden="true"
                  focusable="false"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  {/* Lucide-style Hand — same as HubHeaderStatus */}
                  <path d="M18 11V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2" />
                  <path d="M14 10V4a2 2 0 0 0-2-2 2 2 0 0 0-2 2v2" />
                  <path d="M10 10.5V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2v8" />
                  <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
                </svg>
              </button>
              <button
                type="button"
                className="hub-ec-header-btn"
                title={
                  wsConnected
                    ? 'Open WebXR mesh viewer'
                    : 'Connect to the Slicer WebSub first'
                }
                aria-label="Open WebXR mesh viewer"
                disabled={!wsConnected}
                onClick={() => {
                  const topic =
                    hubService.getSessionConfig?.()?.topic?.trim() || '';
                  const token = String(
                    hubService.getConnectionState?.()?.token || ''
                  ).trim();
                  const hubEndpoint =
                    hubService.getHub?.()?.hub_endpoint ?? '';
                  const result = openWebxrViewerFromOhif({
                    topic,
                    token,
                    hubEndpoint,
                  });
                  if (!result.ok) {
                    console.warn(`${LOG_PREFIX} ${result.reason}`);
                    const { uiNotificationService } =
                      servicesManager.services || {};
                    uiNotificationService?.show?.({
                      title: 'WebXR',
                      message:
                        result.reason ||
                        'Could not open WebXR',
                      type: 'warning',
                      duration: 4000,
                    });
                  }
                }}
              >
                <svg
                  viewBox="0 0 24 24"
                  width="22"
                  height="22"
                  aria-hidden="true"
                  focusable="false"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  {/* VR headset */}
                  <path d="M3 10.5c0-1.5 1.2-2.5 2.7-2.5h12.6c1.5 0 2.7 1 2.7 2.5v4.2c0 1.7-1.3 3.1-3 3.1h-2.2c-.8 0-1.5-.4-1.9-1.1l-.6-1.1c-.3-.5-.9-.8-1.5-.8h-.6c-.6 0-1.2.3-1.5.8l-.6 1.1c-.4.7-1.1 1.1-1.9 1.1H6c-1.7 0-3-1.4-3-3.1v-4.2z" />
                  <path d="M7.2 12.2h3.2M13.6 12.2h3.2" />
                </svg>
              </button>
            </div>
          </div>
          <DialogDescription className="hub-ec-disclaimer">
            <svg
              className="hub-ec-disclaimer-icon"
              viewBox="0 0 16 16"
              width="14"
              height="14"
              aria-hidden="true"
              focusable="false"
            >
              <path
                fill="#EAB308"
                d="M8.87 1.5a1 1 0 0 0-1.74 0L.68 13.02A1 1 0 0 0 1.55 14.5h12.9a1 1 0 0 0 .87-1.48L8.87 1.5z"
              />
              <path
                fill="#1c1917"
                d="M7.25 5.75h1.5v4h-1.5v-4zm0 5h1.5v1.5h-1.5V10.75z"
              />
            </svg>
            <span>
              Please follow the licensing rules of each organization.
              All research models are for investigational use only.
            </span>
          </DialogDescription>
        </DialogHeader>

        <div className="hub-ec-layout">
          <div className="hub-ec-left">
            <div className="hub-ec-toolbar">
              <button
                type="button"
                className="hub-ec-refresh"
                disabled={!wsConnected || probing}
                onClick={() => void refreshStatus()}
              >
                {probing ? 'Checking…' : 'Refresh status'}
              </button>
            </div>
            <div
              className="hub-ec-list"
              role="listbox"
              aria-label="Inference servers"
            >
              {orderedRows.map(row => {
                const selected = row.server.id === selectedId;
                const { label, online, offlineKnown } = rowAvailability(row);
                const rowModality = evidenceCreatorModalityGate(
                  row.server.id,
                  modalityNorm
                );
                const availLabel = rowModality.ok
                  ? label
                  : row.server.id === 'flexray' || row.server.id === 'txrv'
                    ? 'Needs CR/DX'
                    : row.server.id === 'tangerine'
                      ? 'Needs CT'
                      : row.server.id === 'dental'
                        ? 'Needs CT/CBCT'
                        : row.server.id === 'vox2seglam'
                          ? 'Needs MR'
                          : row.server.id === 'totalseg'
                            ? 'Needs CT/MR'
                            : row.server.id === 'impactseg'
                              ? 'Needs CT / CBCT / MR'
                              : row.server.id === 'eucaim'
                                ? 'Needs CT/MR/PT'
                                : row.server.id === 'mhub'
                                  ? 'Needs CT/MR/PT/CR/SM'
                                  : row.server.id === 'fennecseg'
                                    ? 'Needs CT'
                                    : row.server.id === 'nnunet'
                                      ? 'Needs CT/MR'
                                      : label;
                const availClass = !rowModality.ok
                  ? online
                    ? ' is-inapplicable'
                    : offlineKnown
                      ? ' is-offline'
                      : ''
                  : online
                    ? ' is-online'
                    : offlineKnown
                      ? ' is-offline'
                      : '';
                return (
                  <button
                    key={row.server.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className={`hub-ec-row${selected ? ' is-selected' : ''}${
                      rowModality.ok ? '' : ' is-modality-blocked'
                    }`}
                    title={rowModality.ok ? undefined : rowModality.reason}
                    onClick={() => setSelectedId(row.server.id)}
                  >
                    <div className="hub-ec-row-title">{row.server.title}</div>
                    {row.server.summary || row.server.capabilities ? (
                      <div className="hub-ec-desc">
                        {row.server.summary || row.server.capabilities}
                      </div>
                    ) : null}
                    <div className="hub-ec-row-meta">
                      <span className={`hub-ec-avail${availClass}`}>
                        {availLabel}
                      </span>
                      {(row.instances || []).filter(inst => inst.online)
                        .length > 1 ? (
                        <span className="hub-ec-location">
                          {
                            (row.instances || []).filter(inst => inst.online)
                              .length
                          }{' '}
                          instances
                        </span>
                      ) : row.server.location ? (
                        <span className="hub-ec-location">
                          {row.server.location}
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
              {!orderedRows.length ? (
                <p className="hub-ec-note">No Evidence Creators enabled.</p>
              ) : null}
            </div>
          </div>

          <div className="hub-ec-right">
            {selectedServer ? (
              <div
                className="hub-ec-detail has-card"
                dangerouslySetInnerHTML={{ __html: detailHtml }}
              />
            ) : (
              <pre className="hub-ec-detail">Select an inference server.</pre>
            )}

            <p className="hub-ec-note">{noteText}</p>

            {(!isFlexray || flexrayHubOnline) && selectedInstances.length ? (
              <div className="hub-ec-instance">
                <Label htmlFor="ec-instance">Instance</Label>
                <Select
                  value={selectedSubscriberName || undefined}
                  onValueChange={value => {
                    if (!selectedServer) return;
                    setRows(prev =>
                      prev.map(row =>
                        row.server.id === selectedServer.id
                          ? { ...row, selectedSubscriberName: value }
                          : row
                      )
                    );
                  }}
                  disabled={sending}
                >
                  <SelectTrigger id="ec-instance">
                    <SelectValue placeholder="Select instance" />
                  </SelectTrigger>
                  <SelectContent>
                    {selectedInstances.map(inst => (
                      <SelectItem
                        key={inst.subscriberName}
                        value={inst.subscriberName}
                        disabled={!inst.online}
                      >
                        {formatProductInstanceLabel(inst)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            {isTotalSeg ? (
              <HubTotalSegPanel
                modality={browseModality}
                task={totalSegForm.task}
                onTaskChange={onTotalSegTaskChange}
                disabled={sending}
              />
            ) : null}

            {isEucaim ? (
              <HubModelPickerPanel
                key={`eucaim-${open ? 'open' : 'closed'}`}
                brandLabel="EUCAIM"
                idPrefix="ec-eucaim"
                modality={browseModality}
                modalitySummary="CT/MR/PT"
                studyDescription={studyDescription}
                listForModality={listEucaimModelsForModality}
                listBodyParts={listEucaimBodyPartsForModels}
                listForBodyPart={listEucaimModelsForBodyPart}
                findByAnatomy={findEucaimModelsForAnatomy}
                inferBodyPart={inferEucaimBodyPartFromText}
                selected={eucaimSelectedModels}
                onSelectedChange={setEucaimSelectedModels}
                onStateChange={setEucaimPickerState}
              />
            ) : null}

            {isMhub ? (
              <HubModelPickerPanel
                key={`mhub-${open ? 'open' : 'closed'}`}
                brandLabel="MHub"
                idPrefix="ec-mhub"
                modality={browseModality}
                modalitySummary="CT/MR/PT/CR/SM"
                studyDescription={studyDescription}
                listForModality={listMhubModelsForModality}
                listBodyParts={listMhubBodyPartsForModels}
                listForBodyPart={listMhubModelsForBodyPart}
                findByAnatomy={findMhubModelsForAnatomy}
                inferBodyPart={inferMhubBodyPartFromText}
                selected={mhubSelectedModels}
                onSelectedChange={setMhubSelectedModels}
                onStateChange={setMhubPickerState}
              />
            ) : null}

            {isFennecseg ? (
              <HubModelPickerPanel
                key={`fennecseg-${open ? 'open' : 'closed'}`}
                brandLabel="FennecSeg"
                idPrefix="ec-fennecseg"
                modality={browseModality}
                modalitySummary="CT"
                studyDescription={studyDescription}
                listForModality={listFennecsegModelsForModality}
                listBodyParts={listFennecsegBodyPartsForModels}
                listForBodyPart={listFennecsegModelsForBodyPart}
                findByAnatomy={findFennecsegModelsForAnatomy}
                inferBodyPart={inferFennecsegBodyPartFromText}
                selected={fennecsegSelectedModels}
                onSelectedChange={setFennecsegSelectedModels}
                onStateChange={setFennecsegPickerState}
              />
            ) : null}

            {isNnunet ? (
              <HubModelPickerPanel
                key={`nnunet-${open ? 'open' : 'closed'}`}
                brandLabel="nnU-Net"
                idPrefix="ec-nnunet"
                modality={browseModality}
                modalitySummary="CT/MR"
                studyDescription={studyDescription}
                listForModality={listNnunetModelsForModality}
                listBodyParts={listNnunetBodyPartsForModels}
                listForBodyPart={listNnunetModelsForBodyPart}
                findByAnatomy={findNnunetModelsForAnatomy}
                inferBodyPart={inferNnunetBodyPartFromText}
                selected={nnunetSelectedModels}
                onSelectedChange={setNnunetSelectedModels}
                onStateChange={setNnunetPickerState}
              />
            ) : null}

            <div className="hub-ec-run-row">
              {isFlexray ? (
                flexrayHubOnline || flexrayQualityChoices.length ? (
                  <>
                    <Label
                      htmlFor="ec-flexray-quality"
                      className="hub-ec-quality-label"
                    >
                      Quality
                    </Label>
                    <div className="hub-ec-model-select">
                      <Select
                        value={
                          flexrayQualityChoices.some(c => c.id === flexrayQuality)
                            ? flexrayQuality
                            : flexrayQualityChoices[0]?.id || 'low'
                        }
                        onValueChange={value => setFlexrayQuality(value)}
                      >
                        <SelectTrigger
                          id="ec-flexray-quality"
                          aria-label="FleXray quality"
                        >
                          <SelectValue
                            placeholder={
                              selectedFlexrayChoice?.optionLabel || 'Low'
                            }
                          />
                        </SelectTrigger>
                        <SelectContent className="max-h-72">
                          {flexrayQualityChoices.map(choice => (
                            <SelectItem key={choice.id} value={choice.id}>
                              {choice.optionLabel}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </>
                ) : (
                  <div className="hub-ec-model-select hub-ec-note">
                    {flexrayManifestError || 'Loading models…'}
                  </div>
                )
              ) : null}
              {isTangerine ? (
                <>
                  <Label
                    htmlFor="ec-tangerine-embedding"
                    className="hub-ec-quality-label"
                  >
                    Embedding type
                  </Label>
                  <div className="hub-ec-model-select">
                    <Select
                      value={tangerineEmbeddingType || 'pre_logits'}
                      onValueChange={value => setTangerineEmbeddingType(value)}
                    >
                      <SelectTrigger
                        id="ec-tangerine-embedding"
                        aria-label="TANGERINE embedding type"
                      >
                        <SelectValue placeholder="Pre-logits" />
                      </SelectTrigger>
                      <SelectContent className="max-h-72">
                        {TANGERINE_EMBEDDING_CHOICES.map(choice => (
                          <SelectItem key={choice.id} value={choice.id}>
                            {choice.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </>
              ) : null}
              {isImpactseg ? (
                <>
                  <Label
                    htmlFor="ec-impactseg-model"
                    className="hub-ec-quality-label"
                  >
                    Model
                  </Label>
                  <div className="hub-ec-model-select">
                    <Select
                      value={impactsegModel || 'fine-3d'}
                      onValueChange={value => {
                        setImpactsegModel(value);
                        if (value === 'coarse') {
                          setImpactsegEnsemble('1');
                        }
                      }}
                    >
                      <SelectTrigger
                        id="ec-impactseg-model"
                        aria-label="IMPACT-Seg model"
                      >
                        <SelectValue placeholder="Fine 3D" />
                      </SelectTrigger>
                      <SelectContent className="max-h-72">
                        {IMPACTSEG_MODEL_CHOICES.map(choice => (
                          <SelectItem key={choice.id} value={choice.id}>
                            {choice.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Label
                    htmlFor="ec-impactseg-ensemble"
                    className="hub-ec-quality-label"
                  >
                    Ensemble
                  </Label>
                  <div className="hub-ec-model-select">
                    <Select
                      value={
                        impactsegEnsembleLocked
                          ? '1'
                          : impactsegEnsemble || '5'
                      }
                      onValueChange={value => setImpactsegEnsemble(value)}
                      disabled={impactsegEnsembleLocked}
                    >
                      <SelectTrigger
                        id="ec-impactseg-ensemble"
                        aria-label="IMPACT-Seg ensemble"
                      >
                        <SelectValue placeholder="1 fold" />
                      </SelectTrigger>
                      <SelectContent className="max-h-72">
                        {IMPACTSEG_ENSEMBLE_CHOICES.map(choice => (
                          <SelectItem key={choice.id} value={choice.id}>
                            {choice.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </>
              ) : null}
              <button
                type="button"
                className="hub-ec-run"
                disabled={!canRun}
                onClick={() => void onRun()}
                title={runTooltip}
              >
                {sending ? 'Running…' : 'Run'}
              </button>
            </div>
            {flexrayManifestError && isFlexray ? (
              <p className="hub-ec-error" role="alert">
                {flexrayManifestError}
              </p>
            ) : null}
            {sendError ? (
              <p className="hub-ec-error" role="alert">
                {sendError}
              </p>
            ) : null}
            <pre
              ref={logRef}
              className="hub-ec-log"
              aria-live="polite"
            >
              {log}
            </pre>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default EvidenceCreatorsDialog;
