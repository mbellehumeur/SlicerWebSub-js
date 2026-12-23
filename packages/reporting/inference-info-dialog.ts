/**
 * Reporting Evidence Creators — mounts the shared dialog from
 * `@slicer-hub/websub-worker-clients`.
 */
import {
  extractImagingStudyFiles,
  publishCastUrlSend,
} from '@slicer-hub/client';
import {
  createEvidenceCreatorsDialog,
  modalityFromImagingStudyContext,
  type EvidenceCreatorsDialog,
} from '@slicer-hub/websub-worker-clients';
import type { AppState } from './hub';
import { REPORTING_ACTOR } from './config';

let dialog: EvidenceCreatorsDialog | null = null;

function ensureDialog(state: AppState): EvidenceCreatorsDialog | null {
  if (dialog) return dialog;
  const root = document.getElementById('evidenceCreatorsDialogRoot');
  if (!root) {
    console.error(
      '[@slicer-hub/reporting] Evidence Creators root missing (#evidenceCreatorsDialogRoot)'
    );
    return null;
  }
  dialog = createEvidenceCreatorsDialog({
    root,
    getSession: () => {
      const client = state.client;
      const connected = state.connection === 'connected' && Boolean(client);
      const subscriberName =
        state.subscriberName ||
        client?.getSessionConfig?.()?.subscriberName?.trim() ||
        '';
      return {
        connected,
        client: client || null,
        subscriberName,
        subscriberProductName: state.productName,
        subscriberActor: REPORTING_ACTOR,
        topic: state.topic || undefined,
      };
    },
    getImagingStudyContext: () =>
      state.lastImagingStudyOpenContext?.length
        ? state.lastImagingStudyOpenContext
        : null,
    getStudyModality: () =>
      modalityFromImagingStudyContext(state.lastImagingStudyOpenContext) || '',
    resolveVolumeFiles: (context) => {
      const files = extractImagingStudyFiles(context || []) as Array<
        Record<string, unknown>
      >;
      const out: Array<{ url: string; fileName: string }> = [];
      for (const f of files) {
        const role = String(f.role || '').toLowerCase();
        if (role === 'seg') continue;
        const url = String(f.url || '').trim();
        if (!url) continue;
        const fileName =
          String(f.fileName || f.name || 'volume').trim() || 'volume';
        out.push({ url, fileName });
      }
      return out;
    },
    publishJob: async ({
      product,
      hubEvent,
      files,
      contextExtras,
      targetSubscriberName,
    }) => {
      const client = state.client;
      if (!client) return { ok: false, detail: 'No Hub client' };
      const subscriberName =
        state.subscriberName ||
        client.getSessionConfig?.()?.subscriberName?.trim() ||
        '';
      return publishCastUrlSend(client, {
        targetProductName: product,
        targetSubscriberName,
        hubEvent,
        files,
        subscriberName,
        subscriberProductName: state.productName,
        subscriberActor: REPORTING_ACTOR,
        topic: state.topic || '',
        contextExtras,
      });
    },
  });
  return dialog;
}

export function closeInferenceInfoDialog(): void {
  dialog?.close();
}

/** Wire Evidence Creators launchers to the shared dialog. */
export function wireInferenceInfoButtons(state: AppState): void {
  const open = (ev: Event) => {
    const d = ensureDialog(state);
    if (!d) return;
    const anchor =
      ev.currentTarget instanceof HTMLElement ? ev.currentTarget : null;
    d.open(anchor);
  };
  document
    .getElementById('openEvidenceCreatorsIconBtn')
    ?.addEventListener('click', open);
}
