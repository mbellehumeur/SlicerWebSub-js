/**
 * Extract SEG file entries from ImagingStudy-open context and publish
 * dicom-send targeted at the SEGMESH evidence creator.
 *
 * IDC / Worklist opens use CRDC series-prefix URLs; those are expanded to
 * per-object .dcm URLs (ListObjectsV2) before publish.
 */

import { DICOM_SEND, messageEventContext } from '@slicer-hub/client';
import { LOG_PREFIX } from './config.ts';

export const SEGMESH_PRODUCT_NAME = 'SEGMESH';
export const SEGMESH_ACTOR = 'EC';

/** Segmentation Storage (default; worker also accepts Fractional …66.7). */
export const SEG_SOP_CLASS_UID = '1.2.840.10008.5.1.4.1.1.66.4';

const SEG_SOP_CLASS_UIDS = new Set([
  SEG_SOP_CLASS_UID,
  '1.2.840.10008.5.1.4.1.1.66.7',
]);

export type SegFileEntry = {
  url?: string;
  fileName?: string;
  mimeType?: string;
  role?: string;
  label?: string;
  modality?: string;
  sopClassUID?: string;
  [key: string]: unknown;
};

function basename(path: string): string {
  const normalized = path.replace(/\\/g, '/');
  const parts = normalized.split('/');
  return parts[parts.length - 1] || path;
}

function isSegFile(entry: SegFileEntry): boolean {
  const role = String(entry.role || '')
    .trim()
    .toLowerCase();
  if (role === 'seg' || role === 'segmentation') return true;
  const label = String(entry.label || '')
    .trim()
    .toUpperCase();
  if (label === 'SEG') return true;
  const modality = String(entry.modality || '')
    .trim()
    .toUpperCase();
  if (modality === 'SEG') return true;
  const name = String(entry.fileName || '')
    .trim()
    .toLowerCase();
  if (name.includes('.seg.dcm') || name.endsWith('.seg')) return true;
  const sop = String(entry.sopClassUID || entry.SOPClassUID || '').trim();
  if (SEG_SOP_CLASS_UIDS.has(sop)) return true;
  return false;
}

function collectFilesFromContext(context: unknown): SegFileEntry[] {
  const out: SegFileEntry[] = [];
  const items = Array.isArray(context)
    ? context
    : context != null
      ? [context]
      : [];

  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const row = item as { key?: unknown; resource?: unknown; files?: unknown };

    // ImagingStudy-open: { key: 'files', resource: { files: [...] } }
    if (String(row.key || '').toLowerCase() === 'files') {
      const resource = row.resource;
      if (resource && typeof resource === 'object') {
        const files = (resource as { files?: unknown }).files;
        if (Array.isArray(files)) {
          for (const f of files) {
            if (f && typeof f === 'object') out.push(f as SegFileEntry);
          }
        }
      }
    }

    // Dict context: { files: [...] }
    if (Array.isArray(row.files)) {
      for (const f of row.files) {
        if (f && typeof f === 'object') out.push(f as SegFileEntry);
      }
    }

    // Nested resource.files without key
    const resource = row.resource;
    if (resource && typeof resource === 'object' && !Array.isArray(resource)) {
      const files = (resource as { files?: unknown }).files;
      if (Array.isArray(files)) {
        for (const f of files) {
          if (f && typeof f === 'object') out.push(f as SegFileEntry);
        }
      }
    }
  }

  return out;
}

/** SEG file entries from an ImagingStudy context array / dict. */
export function segFilesFromContext(context: unknown): SegFileEntry[] {
  return collectFilesFromContext(context).filter(isSegFile);
}

/** SEG file entries from an ImagingStudy-open hub message. */
export function segFilesFromImagingStudyOpenMessage(
  message: Record<string, unknown>
): SegFileEntry[] {
  const context = messageEventContext(message as never);
  return segFilesFromContext(context);
}

export { isSegFile };

function tagSegInstance(entry: SegFileEntry): SegFileEntry {
  return {
    ...entry,
    mimeType: String(entry.mimeType || '').trim() || 'application/dicom',
    role: 'seg',
    label: String(entry.label || '').trim() || 'SEG',
    modality: 'SEG',
    sopClassUID:
      String(entry.sopClassUID || entry.SOPClassUID || '').trim() ||
      SEG_SOP_CLASS_UID,
  };
}

/** Parse https://{bucket}.s3[.region].amazonaws.com/{crdc-prefix}/ as an IDC series prefix. */
export function parseIdcS3PrefixUrl(
  url: string,
  fileName?: string
): { bucket: string; prefix: string; origin: string } | null {
  try {
    const u = new URL(url);
    const hostMatch = u.hostname.match(
      /^([^.]+)\.s3(?:[.-][a-z0-9-]+)?\.amazonaws\.com$/i
    );
    if (!hostMatch) {
      return null;
    }
    const bucket = hostMatch[1];
    let prefix = decodeURIComponent(u.pathname.replace(/^\/+/, '')).replace(
      /\/+$/,
      ''
    );
    if (!prefix) {
      return null;
    }
    const leaf = basename(prefix);
    const fileNameLooksPrefix = String(fileName || '').endsWith('/');
    const pathLooksPrefix =
      u.pathname.endsWith('/') || (!leaf.includes('.') && prefix.length > 0);
    if (!fileNameLooksPrefix && !pathLooksPrefix) {
      return null;
    }
    return { bucket, prefix, origin: u.origin };
  } catch {
    return null;
  }
}

/** List DICOM object keys under a public IDC S3 series prefix (ListObjectsV2). */
export async function listIdcS3PrefixObjects(
  bucket: string,
  prefix: string,
  origin: string
): Promise<Array<{ url: string; fileName: string }>> {
  const normalizedPrefix = prefix.endsWith('/') ? prefix : `${prefix}/`;
  const out: Array<{ url: string; fileName: string }> = [];
  let token: string | null = null;
  let more = true;

  while (more) {
    const listUrl = new URL(`${origin.replace(/\/+$/, '')}/`);
    listUrl.searchParams.set('list-type', '2');
    listUrl.searchParams.set('prefix', normalizedPrefix);
    if (token) {
      listUrl.searchParams.set('continuation-token', token);
    }
    const response = await fetch(listUrl.toString());
    if (!response.ok) {
      console.error(
        `${LOG_PREFIX} S3 list failed ${response.status}`,
        listUrl.toString()
      );
      break;
    }
    const xml = new DOMParser().parseFromString(
      await response.text(),
      'application/xml'
    );
    for (const el of Array.from(xml.getElementsByTagName('Key'))) {
      const key = el.textContent || '';
      if (!key || key.endsWith('/')) {
        continue;
      }
      const name = basename(key);
      // Prefer .dcm; skip non-DICOM extensions (keep extensionless keys).
      if (name.includes('.') && !/\.dcm$/i.test(name)) {
        continue;
      }
      const encodedKey = key
        .split('/')
        .map((part) => encodeURIComponent(part))
        .join('/');
      out.push({
        url: `${origin.replace(/\/+$/, '')}/${encodedKey}`,
        fileName: name,
      });
    }
    more =
      (xml.getElementsByTagName('IsTruncated')[0]?.textContent || '').trim() ===
      'true';
    token = more
      ? xml.getElementsByTagName('NextContinuationToken')[0]?.textContent ||
        null
      : null;
  }

  console.info(`${LOG_PREFIX} listed IDC S3 prefix`, {
    bucket,
    prefix: normalizedPrefix,
    objectCount: out.length,
  });
  return out;
}

/**
 * Expand IDC CRDC series-prefix SEG entries to per-object .dcm URLs.
 * Non-prefix URLs are tagged and passed through. Empty prefix listings are skipped.
 */
export async function expandSegFilesForDicomsend(
  files: SegFileEntry[]
): Promise<SegFileEntry[]> {
  const expanded: SegFileEntry[] = [];
  for (const entry of files) {
    const url = String(entry.url || '').trim();
    if (!url) {
      // EC result dicom-send carries inlined bytes (after resolveHubFileMessage).
      const hasInline =
        entry.data != null ||
        (Array.isArray(entry.payloadIds) && entry.payloadIds.length > 0);
      if (hasInline) {
        expanded.push(tagSegInstance({ ...entry }));
        continue;
      }
      console.warn(`${LOG_PREFIX} SEG entry missing url; skipped`);
      continue;
    }
    const parsed = parseIdcS3PrefixUrl(url, entry.fileName);
    if (!parsed) {
      expanded.push(tagSegInstance({ ...entry, url }));
      continue;
    }
    const objects = await listIdcS3PrefixObjects(
      parsed.bucket,
      parsed.prefix,
      parsed.origin
    );
    if (!objects.length) {
      console.warn(
        `${LOG_PREFIX} IDC SEG prefix listed 0 objects; skipped`,
        url
      );
      continue;
    }
    for (const obj of objects) {
      expanded.push(
        tagSegInstance({
          ...entry,
          url: obj.url,
          fileName: obj.fileName,
        })
      );
    }
  }
  return expanded;
}

export type PublishSegToSegmeshClient = {
  publish: (
    message: Record<string, unknown>
  ) => Promise<{ ok?: boolean; status?: number } | null>;
};

/**
 * Expand IDC prefixes if needed, then publish dicom-send of SEG instances to SEGMESH.
 * @returns number of SEG instance files sent, or 0 if none / publish failed
 */
export async function publishSegToSegmesh(
  client: PublishSegToSegmeshClient,
  topic: string,
  segFiles: SegFileEntry[]
): Promise<number> {
  const topicTrim = String(topic || '').trim();
  if (!topicTrim) {
    console.warn(`${LOG_PREFIX} dicom-send SEG skipped: empty topic`);
    return 0;
  }
  if (!segFiles.length) {
    console.info(`${LOG_PREFIX} imagingstudy-open has no SEG files`);
    return 0;
  }

  const files = await expandSegFilesForDicomsend(segFiles);
  if (!files.length) {
    console.warn(
      `${LOG_PREFIX} dicom-send SEG skipped: no instance URLs after IDC expand`
    );
    return 0;
  }

  const payload = {
    event: {
      'hub.topic': topicTrim,
      'hub.event': DICOM_SEND,
      context: { files },
    },
    'target.actor': SEGMESH_ACTOR,
    'target.product.name': SEGMESH_PRODUCT_NAME,
  };

  try {
    const res = await client.publish(payload);
    if (res && res.ok) {
      console.info(
        `${LOG_PREFIX} dicom-send ${files.length} SEG instance(s) → ${SEGMESH_PRODUCT_NAME}`
      );
      return files.length;
    }
    console.warn(
      `${LOG_PREFIX} dicom-send SEG failed`,
      res ? `HTTP ${res.status}` : 'No response'
    );
    return 0;
  } catch (err) {
    console.error(`${LOG_PREFIX} dicom-send SEG exception`, err);
    return 0;
  }
}
