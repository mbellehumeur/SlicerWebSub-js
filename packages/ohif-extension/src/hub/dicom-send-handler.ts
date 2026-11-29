import type { CastMessage } from '@slicer-hub/client';
import { LOG_PREFIX } from './constants';
import { addHubDicomToMetadataStore } from './ingest-hub-dicom';
import {
  extractFilePayloadsForEvent,
  filePayloadToArrayBuffer,
  getHubEventLower,
} from '@slicer-hub/client';
import { navigateToStudy } from './imaging-study-handler';
import { ingestNiftiFile } from './ingest-hub-nifti';
import { hangingProtocolIdFromSlicerPublisher } from './slicer-four-up';
import { isAlreadyOnHubStudyViewer, resolveHubModeRoute } from './resolve-hub-mode-route';

type DicomIngestCallbacks = {
  scheduleHubDicomSendLayer: (meta: {
    SeriesInstanceUID?: string;
    SOPInstanceUID?: string;
    Modality?: string;
  }) => void;
  /** Surface ingest failures (toast); optional for imaging-study / study-file callers. */
  notifyIngestFailure?: (detail: string) => void;
};

export async function ingestDicomArrayBuffer(
  arrayBuffer: ArrayBuffer,
  callbacks: DicomIngestCallbacks,
  hangingProtocolId?: string
): Promise<void> {
  try {
    const ingested = addHubDicomToMetadataStore(arrayBuffer);
    if (!ingested) {
      const detail = `Failed to ingest Hub DICOM (${arrayBuffer.byteLength} bytes)`;
      console.error(`${LOG_PREFIX} ${detail}`);
      callbacks.notifyIngestFailure?.(detail);
      return;
    }
    // Late SEG/SR on an already-open study (any hub data source): do not
    // remount Mode / switch hub-dicomweb → dicomlocal — that clears thumbnails
    // and re-applies SeriesInstanceUIDs filter warnings. Attach as a layer only.
    const modeRoute = resolveHubModeRoute([ingested.studyUID]);
    const alreadyOnStudy = isAlreadyOnHubStudyViewer(ingested.studyUID, modeRoute);
    if (!alreadyOnStudy) {
      navigateToStudy(
        ingested.studyUID,
        undefined,
        true,
        undefined,
        hangingProtocolId
      );
    }
    callbacks.scheduleHubDicomSendLayer({
      SeriesInstanceUID: ingested.seriesInstanceUID,
      SOPInstanceUID: ingested.sopInstanceUID,
      Modality: ingested.modality,
    });
  } catch (err) {
    console.error(`${LOG_PREFIX} dicom-send ingest failed`, err);
    callbacks.notifyIngestFailure?.(
      `Failed to ingest Hub DICOM (${err instanceof Error ? err.message : String(err ?? '')})`
    );
  }
}

export async function handleDicomSendMessage(
  message: CastMessage,
  callbacks: DicomIngestCallbacks
): Promise<void> {
  if (getHubEventLower(message.event) !== 'dicom-send') {
    return;
  }
  const hangingProtocolId = hangingProtocolIdFromSlicerPublisher(message);
  const payloads = extractFilePayloadsForEvent(message, 'dicom-send');
  for (const payload of payloads) {
    const arrayBuffer = filePayloadToArrayBuffer(payload);
    if (!arrayBuffer) {
      const fileName =
        payload && typeof payload === 'object' && 'fileName' in payload
          ? String((payload as { fileName?: unknown }).fileName || '')
          : '';
      console.error(`${LOG_PREFIX} dicom-send payload missing arrayBuffer`, {
        fileName: fileName || undefined,
      });
      callbacks.notifyIngestFailure?.(
        'Failed to ingest Hub DICOM (empty payload)'
      );
      continue;
    }
    await ingestDicomArrayBuffer(arrayBuffer, callbacks, hangingProtocolId);
  }
}

export async function handleNiftiSendMessage(message: CastMessage): Promise<void> {
  if (getHubEventLower(message.event) !== 'nifti-send') {
    return;
  }
  const payloads = extractFilePayloadsForEvent(message, 'nifti-send');
  if (!payloads.length) {
    console.info(`${LOG_PREFIX} nifti-send: no file payloads`);
    return;
  }

  for (const [idx, payload] of payloads.entries()) {
    const arrayBuffer = filePayloadToArrayBuffer(payload);
    if (!arrayBuffer) {
      console.error(`${LOG_PREFIX} nifti-send payload missing arrayBuffer`, {
        index: idx,
      });
      continue;
    }
    const fileName =
      'fileName' in payload && payload.fileName
        ? payload.fileName
        : `hub-nifti-send-${idx + 1}.nii.gz`;
    const file = new File([arrayBuffer], fileName, {
      type:
        'mimeType' in payload && payload.mimeType
          ? payload.mimeType
          : 'application/octet-stream',
    });
    const studyUID = await ingestNiftiFile(file, undefined, fileName);
    if (studyUID) {
      navigateToStudy(studyUID, undefined, true);
    }
  }
}
