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
  ToggleGroup,
  ToggleGroupItem,
} from '@ohif/ui-next';
import {
  HUB_INFERENCE_SERVERS,
  inferenceProbeAvailabilityLabel,
  isLocalCapableInferenceServer,
  orderInferenceServerProbeRows,
  renderInferenceServerInfoCardHtml,
  type CastProductStatusProbe,
  type HubInferenceServerDef,
} from '@slicer-hub/client';
import {
  evidenceCreatorModalityGate,
  findEucaimModelsForAnatomy,
  findMhubModelsForAnatomy,
  inferEucaimBodyPartFromText,
  inferMhubBodyPartFromText,
  listEucaimBodyPartsForModels,
  listEucaimModelsForBodyPart,
  listEucaimModelsForModality,
  listMhubBodyPartsForModels,
  listMhubModelsForBodyPart,
  listMhubModelsForModality,
  normalizeStudyModality,
  preferredEvidenceCreatorId,
} from '@slicer-hub/websub-worker-clients';
import { useSystem } from '@ohif/core';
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
import {
  getSupportedQualityModesForTask,
  taskSelectItems,
  type TotalSegmentatorQuality,
} from '../hub/total-segmentator-tasks';
import HubModelPickerPanel, {
  type HubModelPickerState,
} from './HubModelPickerPanel';

type ProbeRow = {
  server: HubInferenceServerDef;
  probe: CastProductStatusProbe | null;
  probing: boolean;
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

/** Scoped styles mirroring IRA Evidence Creators layout. */
const EC_STYLES = `
.hub-ec-layout {
  display: grid;
  grid-template-columns: minmax(10rem, 0.85fr) minmax(14rem, 1.2fr);
  gap: 10px;
  min-height: 20rem;
}
.hub-ec-toolbar { margin-bottom: 8px; }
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
  max-height: min(65vh, 28rem);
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
.hub-ec-location { color: hsl(var(--muted-foreground)); }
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
  max-height: 16rem;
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
.hub-ec-totalseg {
  margin: 8px 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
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
.hub-inference-info-restriction { font-weight: 700; color: hsl(var(--foreground)); }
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
@media (max-width: 640px) {
  .hub-ec-layout { grid-template-columns: 1fr; }
}
.hub-ec-dialog {
  width: min(760px, calc(100vw - 24px)) !important;
  max-width: min(760px, calc(100vw - 24px)) !important;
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

/** Expand TorchXRayVision / orchid ``RESULT: {…}`` status lines into readable log rows. */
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
  const preds = (payload as { preds?: unknown }).preds;
  if (!preds || typeof preds !== 'object' || Array.isArray(preds)) {
    return [text];
  }
  const model = String((payload as { model?: unknown }).model ?? '').trim();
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
  const taskItems = useMemo(() => taskSelectItems(), []);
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
  const [flexrayChoices, setFlexrayChoices] = useState<FlexrayQualityChoice[]>(
    []
  );
  const [flexrayModelId, setFlexrayModelId] = useState('low');
  const [flexrayManifestError, setFlexrayManifestError] = useState('');
  const [eucaimSelectedModels, setEucaimSelectedModels] = useState<string[]>(
    []
  );
  const [mhubSelectedModels, setMhubSelectedModels] = useState<string[]>([]);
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

  const orderedRows = useMemo(
    () => orderInferenceServerProbeRows(rows),
    [rows]
  );
  const selectedRow =
    orderedRows.find(row => row.server.id === selectedId) ?? null;
  const selectedServer = selectedRow?.server ?? null;
  const isTotalSeg = selectedServer?.id === 'totalseg';
  const isEucaim = selectedServer?.id === 'eucaim';
  const isMhub = selectedServer?.id === 'mhub';
  const selectedLocalCapable = isLocalCapableInferenceServer(selectedServer);

  const rowAvailability = (row: ProbeRow) => {
    if (isLocalCapableInferenceServer(row.server)) {
      return { label: 'Available', online: true, offlineKnown: false };
    }
    const label = inferenceProbeAvailabilityLabel(
      row.probe,
      row.probing || probing
    );
    const online = Boolean(row.probe?.online);
    const offlineKnown = Boolean(row.probe) && !row.probing && !probing;
    return { label, online, offlineKnown };
  };

  const supportedQualityModes = useMemo(
    () => getSupportedQualityModesForTask(totalSegForm.task),
    [totalSegForm.task]
  );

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
    if (supportedQualityModes.includes(totalSegForm.quality)) {
      return;
    }
    setTotalSegForm(prev => ({ ...prev, quality: supportedQualityModes[0] }));
  }, [totalSegForm.quality, supportedQualityModes]);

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
          probe: isLocalCapableInferenceServer(server)
            ? { online: true, items: [] }
            : { online: false, items: [], error: 'Not connected' },
          probing: false,
        }))
      );
      appendLog('Not connected — cannot probe remote inference servers.');
      return;
    }
    setProbing(true);
    setRows(prev =>
      prev.map(row =>
        isLocalCapableInferenceServer(row.server)
          ? { ...row, probe: { online: true, items: [] }, probing: false }
          : { ...row, probing: true }
      )
    );
    try {
      const probed = await hubService.probeInferenceServers();
      setRows(
        probed.map(({ server, probe }) => ({
          server,
          probe: isLocalCapableInferenceServer(server)
            ? { online: true, items: probe?.items || [] }
            : probe,
          probing: false,
        }))
      );
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      setRows(
        HUB_INFERENCE_SERVERS.map(server => ({
          server,
          probe: isLocalCapableInferenceServer(server)
            ? { online: true, items: [] }
            : { online: false, items: [], error: detail },
          probing: false,
        }))
      );
      setSendError(detail);
      appendLog(`Probe error: ${detail}`);
    } finally {
      setProbing(false);
    }
  };

  const selectedOnline =
    selectedLocalCapable || Boolean(selectedRow?.probe?.online);
  const isFlexray = selectedServer?.id === 'flexray';
  const modalityNorm = normalizeStudyModality(studyModality);
  const modalityGate = selectedServer
    ? evidenceCreatorModalityGate(selectedServer.id, modalityNorm)
    : { ok: true, reason: '' };
  const selectedFlexrayChoice =
    flexrayChoices.find(c => c.id === flexrayModelId) ??
    flexrayChoices[0] ??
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
      setEucaimSelectedModels([]);
      setMhubSelectedModels([]);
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
        // TXRV: keep dialog open so RESULT scores stay visible.
        if (/\bClassification complete\b/i.test(message)) {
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
        setFlexrayChoices(choices);
        setFlexrayManifestError('');
        setFlexrayModelId(prev =>
          prev === 'high' || prev === 'low' ? prev : 'low'
        );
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

  const activeModelPicker = isEucaim
    ? { brand: 'EUCAIM', state: eucaimPickerState }
    : isMhub
      ? { brand: 'MHub', state: mhubPickerState }
      : null;
  const modelPickerReady =
    !activeModelPicker ||
    (activeModelPicker.state.filteredCount > 0 &&
      activeModelPicker.state.selectedAllowed.length > 0);

  const canRun =
    hasOpenStudy &&
    !sending &&
    Boolean(selectedServer) &&
    modalityGate.ok &&
    modelPickerReady &&
    (isFlexray
      ? true
      : wsConnected && selectedOnline && !probing);

  const noteText = (() => {
    if (!selectedServer) return '';
    if (!hasOpenStudy) return 'Open a study to run inference.';
    if (!modalityGate.ok) return modalityGate.reason;
    if (isFlexray) {
      const size = selectedFlexrayChoice
        ? ` First run downloads ${formatFlexrayDownloadSize(selectedFlexrayChoice.size_bytes || 0)}.`
        : '';
      return `FleXray runs locally in the browser (WebGPU / WASM).${size}`;
    }
    if (!wsConnected) return 'Connect to the Slicer WebSub to run inference.';
    if (probing) return 'Checking server status…';
    if (!selectedOnline) return 'Selected server is offline.';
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
    if (sending) return isFlexray ? 'Running FleXray locally…' : 'Sending study URLs…';
    if (!hasOpenStudy) return 'Open a study first';
    if (!modalityGate.ok) return modalityGate.reason;
    if (isFlexray) return 'Run FleXray locally on the active image';
    if (!wsConnected) return 'Connect to the Slicer WebSub';
    if (probing) return 'Checking server status…';
    if (!selectedServer) return 'Select an Evidence Creator';
    if (!selectedOnline) return 'Selected server is offline';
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
      if (selectedServer.id === 'flexray') {
        appendLog('FleXray local run…');
        let downloadTicks = 0;
        let lastDownloadPct = -1;
        const outcome = await runFlexrayLocalOnActiveViewport(
          servicesManager as never,
          {
            ortWasmPaths: resolveOhifOrtBaseUrl(),
            quality: flexrayModelId === 'high' ? 'high' : 'low',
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

      keepOpenAfterJobRef.current = false;
      appendLog(`Running ${selectedServer.title} (${selectedServer.product})…`);
      const modelIds = activeModelPicker?.state.selectedAllowed ?? [];
      if (activeModelPicker && modelIds.length) {
        appendLog(`${activeModelPicker.brand} models: ${modelIds.join(', ')}`);
      }
      const response = await hubService.publishInferenceServerSend(
        selectedServer,
        isTotalSeg
          ? { totalSegmentator: totalSegForm }
          : isEucaim || isMhub
            ? { models: modelIds }
            : {}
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
      appendLog(`Published → ${selectedServer.product}`);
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

  const updateTotalSeg = <K extends keyof TotalSegmentatorOptions>(
    key: K,
    value: TotalSegmentatorOptions[K]
  ) => {
    setTotalSegForm(prev =>
      normalizeTotalSegmentatorOptions({ ...prev, [key]: value })
    );
  };

  const detailHtml = selectedServer
    ? renderInferenceServerInfoCardHtml(selectedServer)
    : '';

  return (
    <Dialog isDraggable open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="hub-ec-dialog"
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
          <DialogTitle>Evidence Creators</DialogTitle>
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
                  : row.server.id === 'flexray'
                    ? 'Needs CR/DX'
                    : row.server.id === 'dental'
                      ? 'Needs CT/CBCT'
                      : label;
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
                      <span
                        className={`hub-ec-avail${
                          rowModality.ok && online
                            ? ' is-online'
                            : !rowModality.ok || offlineKnown
                              ? ' is-offline'
                              : ''
                        }`}
                      >
                        {availLabel}
                      </span>
                      {row.server.location ? (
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

            {isTotalSeg ? (
              <div className="hub-ec-totalseg">
                <div className="flex flex-col gap-1">
                  <Label htmlFor="ec-ts-task">Segmentation task</Label>
                  <Select
                    value={totalSegForm.task}
                    onValueChange={value => updateTotalSeg('task', value)}
                  >
                    <SelectTrigger id="ec-ts-task">
                      <SelectValue placeholder="Select task" />
                    </SelectTrigger>
                    <SelectContent className="max-h-72">
                      {taskItems.map(item => (
                        <SelectItem key={item.value} value={item.value}>
                          <span>{item.title}</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-1">
                  <Label>Speed</Label>
                  <ToggleGroup
                    type="single"
                    value={totalSegForm.quality}
                    onValueChange={value => {
                      if (value) {
                        updateTotalSeg(
                          'quality',
                          value as TotalSegmentatorQuality
                        );
                      }
                    }}
                    className="justify-start"
                  >
                    <ToggleGroupItem value="normal" aria-label="Normal quality">
                      Normal
                    </ToggleGroupItem>
                    {supportedQualityModes.includes('fast') ? (
                      <ToggleGroupItem value="fast" aria-label="Fast quality">
                        Fast
                      </ToggleGroupItem>
                    ) : null}
                    {supportedQualityModes.includes('faster') ? (
                      <ToggleGroupItem
                        value="faster"
                        aria-label="Faster quality"
                      >
                        Faster
                      </ToggleGroupItem>
                    ) : null}
                  </ToggleGroup>
                </div>
              </div>
            ) : null}

            {isEucaim ? (
              <HubModelPickerPanel
                key={`eucaim-${open ? 'open' : 'closed'}`}
                brandLabel="EUCAIM"
                idPrefix="ec-eucaim"
                modality={modalityNorm}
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
                modality={modalityNorm}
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

            <div className="hub-ec-run-row">
              {isFlexray ? (
                flexrayChoices.length ? (
                  <>
                    <Label
                      htmlFor="ec-flexray-quality"
                      className="hub-ec-quality-label"
                    >
                      Quality
                    </Label>
                    <div className="hub-ec-model-select">
                      <Select
                        value={flexrayModelId === 'high' ? 'high' : 'low'}
                        onValueChange={value => setFlexrayModelId(value)}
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
                          {flexrayChoices.map(choice => (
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
