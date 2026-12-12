import {
  batchContextFiles,
  getHubEventLower,
  messageEventContext,
  resolveHubFileMessage,
} from '@slicer-hub/client';
import { LOG_PREFIX } from './config.ts';

const HUB_BLOBS_EVENT = 'HubBlobs';
const LIVESYNC_CONTEXT_KEY = 'livesync';

type FileEntry = {
  fileName?: string;
  data?: ArrayBuffer | Uint8Array | string;
  payloadIds?: string[];
};

type FilePayloadClient = {
  fetchAllPayloads?: (message: Record<string, unknown>) => Promise<Record<string, unknown>>;
  fetchPayload?: (message: Record<string, unknown>) => Promise<Record<string, unknown>>;
  hasPendingPayload?: (message: Record<string, unknown>) => boolean;
};

export function wireFromSceneUpdateContext(context: unknown): unknown | null {
  if (Array.isArray(context)) {
    for (const item of context) {
      if (!item || typeof item !== 'object') continue;
      const row = item as { key?: unknown; resource?: unknown };
      if (String(row.key || '').toLowerCase() !== LIVESYNC_CONTEXT_KEY) continue;
      if (row.resource != null) return row.resource;
    }
    return null;
  }
  if (context && typeof context === 'object') {
    const obj = context as Record<string, unknown>;
    if (obj[LIVESYNC_CONTEXT_KEY] != null) return obj[LIVESYNC_CONTEXT_KEY];
    if (obj.livesync != null) return obj.livesync;
  }
  return null;
}

function contentHashFromFileName(fileName: string): string {
  let name = String(fileName || '').trim();
  if (name.toLowerCase().endsWith('.bin')) name = name.slice(0, -4);
  return name;
}

export function toHashKey(value: string): string {
  const raw = String(value || '');
  if (raw.startsWith('sha256-')) return raw.replace(/\.bin$/i, '');
  const m = raw.match(/(sha256-[a-fA-F0-9]+)/);
  return m ? m[1] : '';
}

function ingestBlobFiles(hashToBytes: Map<string, Uint8Array>, files: FileEntry[]): number {
  let n = 0;
  for (const entry of files) {
    const hash = contentHashFromFileName(String(entry.fileName || ''));
    if (!hash.startsWith('sha256-')) continue;
    const data = entry.data;
    let bytes: Uint8Array | null = null;
    if (data instanceof ArrayBuffer) bytes = new Uint8Array(data);
    else if (data instanceof Uint8Array) bytes = data;
    if (!bytes || !bytes.byteLength) continue;
    // Own the buffer so MeshScene typed views are stable.
    hashToBytes.set(hash, bytes.slice());
    n++;
  }
  return n;
}

function isHubBlobsWire(wire: unknown): boolean {
  if (!wire || typeof wire !== 'object') return false;
  return String((wire as { event?: unknown }).event || '').trim() === HUB_BLOBS_EVENT;
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => globalThis.setTimeout(resolve, ms));
}

async function fetchHubBlobFilesWithRetry(
  client: FilePayloadClient,
  files: Array<Record<string, unknown>>,
  attempts = 8,
  baseDelayMs = 300
): Promise<FileEntry[]> {
  const pending = files.filter((f) => Array.isArray(f.payloadIds) && f.payloadIds.length > 0 && f.data == null);
  if (!pending.length) return files as FileEntry[];

  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      const synthetic = {
        event: {
          'hub.event': 'ImagingStudy-open',
          context: { files: pending.map((f) => ({ ...f })) },
        },
      };
      const resolved = (await resolveHubFileMessage(
        client as never,
        synthetic as never
      )) as Record<string, unknown>;
      const event = (resolved.event || synthetic.event) as Record<string, unknown>;
      return batchContextFiles(event as never) as FileEntry[];
    } catch (err) {
      lastErr = err;
      const delay = baseDelayMs * Math.pow(2, Math.min(i, 4));
      await sleep(delay);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr || 'payload fetch failed'));
}

export class LiveSyncIngestor {
  private blobsReady = false;
  private ingestInFlight = false;
  private pendingWire: unknown[] = [];
  /** Serialize overlapping HubBlobs batches (multi-SEG). */
  private pendingHubBlobMessages: Record<string, unknown>[] = [];

  constructor(
    private readonly client: FilePayloadClient,
    private readonly hashToBytes: Map<string, Uint8Array>,
    private readonly onWire: (wire: unknown) => void,
    private readonly onStatus?: (text: string) => void
  ) {
    globalThis.setTimeout(() => {
      if (!this.blobsReady && !this.ingestInFlight) this.flushPending();
    }, 45000);
  }

  private flushPending(): void {
    this.blobsReady = true;
    const queued = this.pendingWire.splice(0);
    if (queued.length) {
      console.info(
        `${LOG_PREFIX} LiveSync flushing ${queued.length} deferred wire(s) after HubBlobs`
      );
    }
    for (const wire of queued) this.onWire(wire);
  }

  private async ingestOneHubBlobsBatch(
    contextFiles: Array<Record<string, unknown>>,
    wire: unknown
  ): Promise<void> {
    this.blobsReady = false;
    this.ingestInFlight = true;
    try {
      const filesMeta =
        contextFiles.length > 0
          ? contextFiles
          : Array.isArray((wire as { files?: unknown })?.files)
            ? ((wire as { files: Array<Record<string, unknown>> }).files)
            : [];
      if (!filesMeta.length) {
        this.flushPending();
        return;
      }
      const files = await fetchHubBlobFilesWithRetry(this.client, filesMeta);
      const n = ingestBlobFiles(this.hashToBytes, files);
      const msg = `HubBlobs cached ${n}/${files.length}`;
      console.info(`${LOG_PREFIX} ${msg}`);
      this.onStatus?.(msg);
      this.flushPending();
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      console.warn(`${LOG_PREFIX} HubBlobs failed:`, detail);
      this.onStatus?.(`HubBlobs failed: ${detail}`);
      this.flushPending();
    } finally {
      this.ingestInFlight = false;
    }
  }

  async handleMessage(message: Record<string, unknown>): Promise<void> {
    const eventName = getHubEventLower((message as { event?: unknown }).event as never);
    if (eventName !== 'scene-update') return;

    const eventObj = (message.event || {}) as Record<string, unknown>;
    const rawContext = eventObj.context;
    const contextFiles = batchContextFiles(eventObj as never) as Array<Record<string, unknown>>;
    const wire = wireFromSceneUpdateContext(
      rawContext != null ? rawContext : messageEventContext(message as never)
    );
    const hubBlobs =
      isHubBlobsWire(wire) ||
      contextFiles.some((f) => Array.isArray(f.payloadIds) && f.payloadIds.length > 0);

    if (hubBlobs) {
      if (this.ingestInFlight) {
        console.info(
          `${LOG_PREFIX} LiveSync queueing HubBlobs (${contextFiles.length} files) until current ingest finishes`
        );
        this.pendingHubBlobMessages.push(message);
        return;
      }

      await this.ingestOneHubBlobsBatch(contextFiles, wire);

      while (this.pendingHubBlobMessages.length) {
        const next = this.pendingHubBlobMessages.shift()!;
        const nextEvent = (next.event || {}) as Record<string, unknown>;
        const nextFiles = batchContextFiles(nextEvent as never) as Array<
          Record<string, unknown>
        >;
        const nextWire = wireFromSceneUpdateContext(
          nextEvent.context != null
            ? nextEvent.context
            : messageEventContext(next as never)
        );
        await this.ingestOneHubBlobsBatch(nextFiles, nextWire);
      }
      return;
    }

    if (wire == null) return;

    // Defer Snapshot / Node* until HubBlobs for this batch are cached.
    if (!this.blobsReady || this.ingestInFlight) {
      const kind = String((wire as { event?: unknown }).event || 'wire');
      console.info(
        `${LOG_PREFIX} LiveSync deferred ${kind} until HubBlobs ready (pending=${this.pendingWire.length + 1})`
      );
      this.onStatus?.(`Deferred ${kind} until HubBlobs ready`);
      this.pendingWire.push(wire);
      return;
    }
    this.onWire(wire);
  }
}
