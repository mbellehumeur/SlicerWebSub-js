import dcmjs from 'dcmjs';
import { DicomMetadataStore } from '@ohif/core';
import dicomImageLoader from '@cornerstonejs/dicom-image-loader';
import { LOG_PREFIX } from './constants';
import { ensureSegPlaneOrientation } from './ensure-seg-plane-orientation';

function hubDicomFileName(
  sopInstanceUID: string | undefined,
  fileName: string | undefined,
  index: number
): string {
  const sop = sopInstanceUID?.trim();
  if (sop) {
    return `${sop}.dcm`;
  }
  if (fileName?.trim()) {
    return fileName.trim();
  }
  return `hub-${index + 1}.dcm`;
}

/**
 * Ingest one DICOM instance for local/IDC viewing. Uses wadouri fileManager IDs
 * so Cornerstone can load images (raw blob: URLs are not supported).
 */
export type HubDicomIngestResult = {
  studyUID: string;
  seriesInstanceUID?: string;
  sopInstanceUID?: string;
  /** DICOM Modality (e.g. SEG, SR, CT) from the ingested instance. */
  modality?: string;
};

export function addHubDicomToMetadataStore(
  arrayBuffer: ArrayBuffer,
  options?: { fileName?: string; index?: number; sourceUrl?: string }
): HubDicomIngestResult | null {
  const byteLength = arrayBuffer?.byteLength ?? 0;
  try {
    const dicomData = dcmjs.data.DicomMessage.readFile(arrayBuffer);
    const dicomJSONDataset = dicomData.dict;
    const naturalizedDataset =
      dicomJSONDataset.SeriesInstanceUID === undefined
        ? dcmjs.data.DicomMetaDictionary.naturalizeDataset(dicomJSONDataset)
        : dicomJSONDataset;
    const studyUID = naturalizedDataset.StudyInstanceUID;
    if (!studyUID) {
      console.error(
        `${LOG_PREFIX} hub DICOM ingest skipped: missing StudyInstanceUID`,
        { byteLength, fileName: options?.fileName }
      );
      return null;
    }

    const name = hubDicomFileName(
      naturalizedDataset.SOPInstanceUID as string | undefined,
      options?.fileName,
      options?.index ?? 0
    );
    const file = new File([arrayBuffer], name, { type: 'application/dicom' });
    const imageId = dicomImageLoader.wadouri.fileManager.add(file);

    // Keep a single buffer reference — slice(0) doubles memory and can OOM large SEGs.
    naturalizedDataset._hubDicomArrayBuffer = arrayBuffer;
    naturalizedDataset.url = imageId;
    const sourceUrl = options?.sourceUrl?.trim();
    if (sourceUrl && (sourceUrl.startsWith('http://') || sourceUrl.startsWith('https://'))) {
      naturalizedDataset._hubSourceUrl = sourceUrl;
    }
    // CR/DX FleXray SEGs often omit PlaneOrientationSequence; inject before load.
    ensureSegPlaneOrientation(naturalizedDataset as Record<string, unknown>, {
      getStudy: studyUID => DicomMetadataStore.getStudy(studyUID),
    });
    DicomMetadataStore.addInstances([naturalizedDataset], true);
    const modalityRaw = naturalizedDataset.Modality;
    const modality = Array.isArray(modalityRaw)
      ? String(modalityRaw[0] || '').trim()
      : String(modalityRaw || '').trim();
    return {
      studyUID,
      seriesInstanceUID: naturalizedDataset.SeriesInstanceUID as string | undefined,
      sopInstanceUID: naturalizedDataset.SOPInstanceUID as string | undefined,
      modality: modality || undefined,
    };
  } catch (err) {
    console.error(`${LOG_PREFIX} hub DICOM ingest failed`, {
      byteLength,
      fileName: options?.fileName,
      error: err instanceof Error ? err.message : String(err ?? ''),
      err,
    });
    return null;
  }
}
