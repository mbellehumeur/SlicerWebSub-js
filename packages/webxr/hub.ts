import HubClient, {
  DICOM_SEND,
  IMAGINGSTUDY_CLOSE,
  IMAGINGSTUDY_OPEN,
  SCENE_UPDATE,
  SUBSCRIPTION_REMOVED,
  cloneContextArray,
  generateSubscriberName,
  getHubEventLower,
  isRunningInCloud,
  isStatusPayloadOnline,
  matchesHubProduct,
  messageEventContext,
  messageProductName,
  messageSubscriberName,
  parseCollatedRequestResult,
  productNameFromStatusResponseItem,
  requestEventFor,
  requestHubStatus,
  resolveHubFileMessage,
  sameOpenImagingStudyContext,
  selectFirstMatchingHubKey,
} from '@slicer-hub/client';
import {
  IMAGE_DISPLAY_ACTOR,
  LOG_PREFIX,
  MESH_SOURCE,
  PRODUCT_NAME,
  SUBSCRIBE_EVENTS,
  WEBXR_ACTOR,
  getHubDefinitions,
  type HubDefinition,
  type HubKey,
} from './config.ts';
import {
  cameraPoseFromSceneUpdateContext,
  type CameraPose,
} from './apply-scene-camera.ts';
import { LiveSyncIngestor } from './livesync.ts';
import { isWebxr3dSceneUpdate } from './scene-update-filter.ts';
import {
  SEGMESH_PRODUCT_NAME,
  type SegFileEntry,
  publishSegToSegmesh,
  segFilesFromContext,
  segFilesFromImagingStudyOpenMessage,
} from './seg-send.ts';
import {
  appendSegmeshProgress,
  closeSegmeshProgressDialog,
  openSegmeshProgressDialog,
  renderWebxrContext,
  setSegmeshProgressDismissEnabled,
} from './webxr-ui.ts';

export type ConnectionUiState =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'error';

export type AppState = {
  client: HubClient | null;
  hubKey: HubKey;
  topic: string;
  subscriberName: string;
  userName: string;
  lastAuthCode: string;
  connection: ConnectionUiState;
  connectionDetail: string;
  /** True after SEG dicom-send until LiveSync applies ≥1 mesh. */
  pendingSegmeshWait: boolean;
  lastImagingStudyOpenContext: unknown[];
  /** False after imagingstudy-close until next open/STATUS; gates LiveSync apply. */
  studyOpen: boolean;
  /**
   * True after inbound scene-update / LiveSync progress until ≥1 mesh is shown.
   * Drives the empty-canvas loading hint.
   */
  sceneLoading: boolean;
  /** Peer presence from STATUS probe / subscription-removed. */
  ohifOnline: boolean;
  worklistOnline: boolean;
  ohifSubscriber: string;
  worklistSubscriber: string;
};

type StatusListener = (state: AppState) => void;

const WORKLIST_ACTOR = 'WORKLIST_CLIENT';

function isWorklistPeer(productName: string, actor: string): boolean {
  const actorKey = String(actor || '')
    .trim()
    .toUpperCase();
  if (actorKey === WORKLIST_ACTOR) return true;
  const product = String(productName || '')
    .trim()
    .toUpperCase();
  return (
    product === 'WKLST' ||
    product.startsWith('WKLST-') ||
    product === 'CAST-WKLST' ||
    product.startsWith('CAST-WKLST')
  );
}

function clearPresence(state: AppState): void {
  state.ohifOnline = false;
  state.worklistOnline = false;
  state.ohifSubscriber = '';
  state.worklistSubscriber = '';
}

/** Prefer OHIF (surfaces / LiveSync) → worklist → other ImagingStudy peers. */
function statusImagingStudyDonorRank(
  actor: string,
  productName: string
): number {
  if (matchesHubProduct(productName, 'ohif')) return 0;
  const actorKey = actor.trim().toUpperCase();
  if (actorKey === WORKLIST_ACTOR) return 1;
  if (actorKey === IMAGE_DISPLAY_ACTOR) return 2;
  return 3;
}

function statusResponseHasLivesync(data: unknown): boolean {
  if (!data || typeof data !== 'object') return false;
  const context = (data as { context?: unknown }).context;
  if (!Array.isArray(context)) return false;
  return context.some(item => {
    if (!item || typeof item !== 'object') return false;
    return (item as { key?: string }).key === 'livesync';
  });
}

let onStatusChange: StatusListener | null = null;

export function createInitialState(): AppState {
  const hubs = getHubDefinitions();
  const pageInCloud = isRunningInCloud();
  const hubKey =
    (selectFirstMatchingHubKey(
      hubs,
      ['local', 'cloud', 'cloudOidc'],
      pageInCloud
    ) as HubKey) || (pageInCloud ? 'cloud' : 'local');

  const params = new URLSearchParams(window.location.search);
  return {
    client: null,
    hubKey,
    topic: String(params.get('topic') || '').trim(),
    subscriberName: generateSubscriberName(PRODUCT_NAME),
    userName: String(params.get('userName') || '').trim(),
    lastAuthCode: '',
    connection: 'idle',
    connectionDetail: 'Not connected',
    pendingSegmeshWait: false,
    lastImagingStudyOpenContext: [],
    studyOpen: false,
    sceneLoading: false,
    ohifOnline: false,
    worklistOnline: false,
    ohifSubscriber: '',
    worklistSubscriber: '',
  };
}

export function setStatusListener(fn: StatusListener): void {
  onStatusChange = fn;
}

function notify(state: AppState): void {
  onStatusChange?.(state);
}

function setConnection(
  state: AppState,
  connection: ConnectionUiState,
  detail: string
): void {
  state.connection = connection;
  state.connectionDetail = detail;
  notify(state);
}

function hubDef(state: AppState): HubDefinition {
  const hubs = getHubDefinitions();
  return hubs[state.hubKey] || hubs.local;
}

function stripAuthParamsFromUrl(): void {
  try {
    const url = new URL(window.location.href);
    let dirty = false;
    for (const key of ['id-token', 'code', 'state']) {
      if (url.searchParams.has(key)) {
        url.searchParams.delete(key);
        dirty = true;
      }
    }
    if (dirty) window.history.replaceState(null, '', url.toString());
  } catch {
    // ignore
  }
}

function markSceneLoading(state: AppState): void {
  if (state.sceneLoading) return;
  state.sceneLoading = true;
  notify(state);
}

function onLiveSyncStatus(state: AppState, detail: string): void {
  markSceneLoading(state);
  if (state.pendingSegmeshWait) {
    appendSegmeshProgress(detail);
  }
}

function extractActorKeywords(actor: unknown): string[] {
  if (actor == null) return [];
  if (typeof actor === 'string') {
    return actor
      .split(/[,\s]+/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
  }
  if (Array.isArray(actor)) {
    return actor.flatMap((entry) => extractActorKeywords(entry));
  }
  return [];
}

async function sendSegFilesToSegmesh(
  state: AppState,
  client: HubClient,
  segFiles: SegFileEntry[],
  sourceLabel: string
): Promise<void> {
  if (MESH_SOURCE !== 'segmesh') {
    console.debug(
      `${LOG_PREFIX} ${sourceLabel}: skip SEGMESH (MESH_SOURCE=${MESH_SOURCE})`
    );
    return;
  }
  if (!segFiles.length) {
    console.info(`${LOG_PREFIX} ${sourceLabel}: no SEG for SEGMESH`);
    return;
  }

  openSegmeshProgressDialog();
  appendSegmeshProgress(
    `Resolving SEG instance URLs (${segFiles.length} source entr${
      segFiles.length === 1 ? 'y' : 'ies'
    } via ${sourceLabel})…`
  );
  const n = await publishSegToSegmesh(client, state.topic, segFiles);
  if (n > 0) {
    state.pendingSegmeshWait = true;
    appendSegmeshProgress(
      `Sent ${n} SEG instance(s) to ${SEGMESH_PRODUCT_NAME}; waiting for meshes`
    );
  } else {
    state.pendingSegmeshWait = false;
    appendSegmeshProgress(
      `SEG send to ${SEGMESH_PRODUCT_NAME} failed (no instance URLs or publish error)`
    );
    setSegmeshProgressDismissEnabled(true);
  }
}

function applyPresenceFromStatusResponses(
  state: AppState,
  responses: unknown[]
): void {
  let ohifOnline = false;
  let worklistOnline = false;
  let ohifSubscriber = '';
  let worklistSubscriber = '';

  for (const item of responses) {
    if (!item || typeof item !== 'object') continue;
    const row = item as {
      subscriber?: unknown;
      actor?: unknown;
      productName?: unknown;
      data?: unknown;
    };
    const subscriber = String(row.subscriber ?? '').trim();
    const actor = String(row.actor ?? '').trim();
    const productName =
      productNameFromStatusResponseItem(row) ||
      String(row.productName ?? '').trim();

    if (
      !ohifOnline &&
      matchesHubProduct(productName, 'ohif') &&
      isStatusPayloadOnline(row.data)
    ) {
      ohifOnline = true;
      ohifSubscriber = subscriber;
    }
    if (!worklistOnline && isWorklistPeer(productName, actor)) {
      worklistOnline = true;
      worklistSubscriber = subscriber;
    }
  }

  state.ohifOnline = ohifOnline;
  state.worklistOnline = worklistOnline;
  state.ohifSubscriber = ohifSubscriber;
  state.worklistSubscriber = worklistSubscriber;
  console.info(
    `${LOG_PREFIX} presence OHIF=${ohifOnline ? ohifSubscriber || 'yes' : 'no'} worklist=${
      worklistOnline ? worklistSubscriber || 'yes' : 'no'
    }`
  );
  notify(state);
}

function handleSubscriptionRemoved(
  state: AppState,
  message: Record<string, unknown>
): boolean {
  const event = message?.event as { 'hub.event'?: string } | undefined;
  if (!event || getHubEventLower(event) !== SUBSCRIPTION_REMOVED) {
    return false;
  }
  const subscriber = String(messageSubscriberName(message) || '').trim();
  const productName = messageProductName(message);
  let dirty = false;

  const isOhif =
    (subscriber && subscriber === state.ohifSubscriber) ||
    matchesHubProduct(productName, 'ohif');
  if (isOhif && (state.ohifOnline || state.ohifSubscriber)) {
    state.ohifOnline = false;
    state.ohifSubscriber = '';
    dirty = true;
  }

  const actor = String(message['subscriber.actor'] ?? '').trim();
  const isWorklist =
    (subscriber && subscriber === state.worklistSubscriber) ||
    isWorklistPeer(productName, actor);
  if (isWorklist && (state.worklistOnline || state.worklistSubscriber)) {
    state.worklistOnline = false;
    state.worklistSubscriber = '';
    dirty = true;
  }

  if (dirty) {
    console.info(
      `${LOG_PREFIX} subscription-removed peer`,
      subscriber || productName || '?'
    );
    notify(state);
  }
  return dirty;
}

function ensureClient(state: AppState, recreate = false): HubClient {
  if (!state.client || recreate) {
    state.client?.close();
    clearPresence(state);
    const hub = hubDef(state);
    state.client = new HubClient(
      {
        name: 'webxr',
        version: '0.1',
        hub_endpoint: hub.hubEndpoint,
        authorization_endpoint: hub.authorizeEndpoint,
        token_endpoint: hub.tokenEndpoint,
        client_id: hub.client_id,
        client_secret: hub.client_secret,
      },
      {
        subscriberName: state.subscriberName,
        productName: PRODUCT_NAME,
        productVersion: '0.1',
        actors: [IMAGE_DISPLAY_ACTOR, WEBXR_ACTOR],
        topic: state.topic,
        events: SUBSCRIBE_EVENTS,
        lease: 7200,
        defaultTargetActor: 'ID',
        userName: state.userName || undefined,
      },
      {
        callbackUrl: `${window.location.origin}/castCallback`,
        autoReconnect: true,
      }
    );

    state.client.onConnectionStateChange((wsState: string) => {
      if (wsState === 'connecting') {
        setConnection(state, 'connecting', 'WebSocket connecting');
      } else if (wsState === 'connected') {
        setConnection(state, 'connected', 'WebSocket connected');
      } else if (wsState === 'error') {
        clearPresence(state);
        setConnection(state, 'error', 'WebSocket error');
      } else {
        clearPresence(state);
        setConnection(state, 'disconnected', 'WebSocket disconnected');
      }
    });
  }
  state.client.setTopic(state.topic);
  return state.client;
}

async function handleImagingStudyOpen(
  state: AppState,
  client: HubClient,
  message: Record<string, unknown>
): Promise<void> {
  const context = cloneContextArray(messageEventContext(message as never));
  state.lastImagingStudyOpenContext = context;
  state.studyOpen = true;
  renderWebxrContext(state);
  await sendSegFilesToSegmesh(
    state,
    client,
    segFilesFromImagingStudyOpenMessage(message),
    'imagingstudy-open'
  );
}

function handleStatusRequest(
  state: AppState,
  message: Record<string, unknown>
): boolean {
  const event = (message.event || {}) as {
    'hub.event'?: unknown;
    'hub.topic'?: unknown;
    context?: { id?: unknown; dataType?: unknown };
  };
  const hubEvent = String(event['hub.event'] || '').trim().toLowerCase();
  if (hubEvent !== requestEventFor('STATUS').toLowerCase()) {
    return false;
  }
  const context = event.context || {};
  const correlationId = context.id;
  if (typeof correlationId !== 'string' || !correlationId) return false;

  const requestedTargets = extractActorKeywords(message['target.actor']);
  if (
    requestedTargets.length > 0 &&
    !requestedTargets.includes('*') &&
    !requestedTargets.includes(WEBXR_ACTOR) &&
    !requestedTargets.includes(IMAGE_DISPLAY_ACTOR)
  ) {
    return false;
  }

  if (String(context.dataType || '').toUpperCase() !== 'STATUS') return false;

  const responseData = state.lastImagingStudyOpenContext.length
    ? {
        'context.type': 'ImagingStudy',
        context: cloneContextArray(state.lastImagingStudyOpenContext),
      }
    : {
        source: 'status',
        product: PRODUCT_NAME,
        items: [{ key: 'availability', value: 'online' }],
      };

  state.client?.sendHubRequestResponse(
    correlationId,
    'STATUS',
    responseData,
    event['hub.topic']
  );
  return true;
}

/**
 * After subscribe: ask peers for open ImagingStudy (prefer worklist).
 * If context has SEG and we are not already waiting, kick SEGMESH.
 */
async function refreshContextFromStatus(
  state: AppState,
  client: HubClient
): Promise<void> {
  const subscriber =
    state.subscriberName ||
    client.getSessionConfig?.()?.subscriberName?.trim() ||
    '';
  if (!subscriber || !state.topic) {
    console.warn(`${LOG_PREFIX} STATUS skip: no subscriber/topic`);
    return;
  }

  try {
    console.info(`${LOG_PREFIX} STATUS request → * topic=`, state.topic);
    const result = await requestHubStatus(client, {
      subscriberName: subscriber,
      subscriberProductName: PRODUCT_NAME,
      subscriberActor: IMAGE_DISPLAY_ACTOR,
      topic: state.topic,
      targetActor: '*',
    });
    const envelope =
      result && typeof result === 'object' && 'data' in (result as object)
        ? (result as { data?: unknown; ok?: boolean; status?: number })
        : { data: result };
    if (
      result &&
      typeof result === 'object' &&
      'ok' in (result as object) &&
      (result as { ok?: boolean }).ok === false
    ) {
      console.warn(
        `${LOG_PREFIX} STATUS failed`,
        `HTTP ${(result as { status?: number }).status ?? '?'}`
      );
      clearPresence(state);
      notify(state);
      return;
    }

    const { responses } = parseCollatedRequestResult(
      envelope.data ?? result
    );
    applyPresenceFromStatusResponses(state, responses);

    type Chosen = {
      context?: unknown;
      actor: string;
      productName: string;
      rank: number;
      hasLivesync: boolean;
    };
    let chosen: Chosen | undefined;
    for (const item of responses as Array<{
      actor?: unknown;
      productName?: unknown;
      data?: { 'context.type'?: unknown; context?: unknown };
    }>) {
      const itemData = item?.data;
      if (
        !itemData ||
        typeof itemData !== 'object' ||
        itemData['context.type'] !== 'ImagingStudy'
      ) {
        continue;
      }
      const actor = String(item?.actor ?? '').trim();
      const productName =
        productNameFromStatusResponseItem(item) ||
        String(item?.productName ?? '').trim();
      const rank = statusImagingStudyDonorRank(actor, productName);
      const hasLivesync = statusResponseHasLivesync(itemData);
      if (!chosen || rank < chosen.rank) {
        chosen = {
          context: itemData.context,
          actor,
          productName,
          rank,
          hasLivesync,
        };
        if (rank === 0) break;
      }
    }
    if (!chosen) {
      console.info(
        `${LOG_PREFIX} STATUS: no ImagingStudy in ${responses.length} response(s)`
      );
      return;
    }
    if (chosen.hasLivesync) {
      console.info(
        `${LOG_PREFIX} STATUS: livesync Snapshot meta from`,
        chosen.productName || chosen.actor || '?'
      );
    }
    const context = cloneContextArray(chosen.context);
    if (!context.length) {
      console.info(`${LOG_PREFIX} STATUS: ImagingStudy context empty`);
      return;
    }
    if (sameOpenImagingStudyContext(context, state.lastImagingStudyOpenContext)) {
      console.info(`${LOG_PREFIX} STATUS: same study already open — skip`);
      state.studyOpen = true;
      renderWebxrContext(state);
      return;
    }
    state.lastImagingStudyOpenContext = context;
    state.studyOpen = true;
    renderWebxrContext(state);
    console.info(
      `${LOG_PREFIX} STATUS applied ImagingStudy items=`,
      context.length,
      'from',
      chosen.productName || chosen.actor || '?'
    );

    if (!state.pendingSegmeshWait) {
      const segFiles = segFilesFromContext(context);
      await sendSegFilesToSegmesh(state, client, segFiles, 'STATUS');
    }
  } catch (err) {
    console.error(`${LOG_PREFIX} STATUS exception`, err);
  }
}

function sourceProductName(message: Record<string, unknown>): string {
  return String(message['subscriber.product.name'] ?? '')
    .trim()
    .toUpperCase();
}

async function handleInboundDicomSend(
  state: AppState,
  client: HubClient,
  message: Record<string, unknown>
): Promise<void> {
  if (MESH_SOURCE !== 'segmesh') {
    return;
  }
  const product = sourceProductName(message);
  if (product === PRODUCT_NAME || product === SEGMESH_PRODUCT_NAME) {
    console.debug(`${LOG_PREFIX} dicom-send ignored (source ${product || 'self'})`);
    return;
  }
  const targetProduct = String(message['target.product.name'] ?? '')
    .trim()
    .toUpperCase();
  if (targetProduct === SEGMESH_PRODUCT_NAME) {
    console.debug(`${LOG_PREFIX} dicom-send ignored (already for SEGMESH)`);
    return;
  }

  let resolved: Record<string, unknown> = message;
  try {
    resolved = (await resolveHubFileMessage(
      client as never,
      message as never
    )) as Record<string, unknown>;
  } catch (err) {
    console.warn(`${LOG_PREFIX} dicom-send resolve failed`, err);
  }

  const segFiles = segFilesFromImagingStudyOpenMessage(resolved);
  // Also collect top-level context.files when message is a plain dicom-send batch
  // (not wrapped as ImagingStudy-open files key).
  const fromContext = segFiles.length
    ? segFiles
    : segFilesFromContext(
        (resolved.event as { context?: unknown } | undefined)?.context ??
          messageEventContext(resolved as never)
      );

  await sendSegFilesToSegmesh(
    state,
    client,
    fromContext.length ? fromContext : segFiles,
    `dicom-send:${product || 'unknown'}`
  );
}

/** Call after LiveSync applies meshes — closes SEGMESH dialog when wait completes. */
export function noteMeshesApplied(state: AppState, meshCount: number): void {
  if (meshCount > 0 && state.sceneLoading) {
    state.sceneLoading = false;
    notify(state);
  }
  if (!state.pendingSegmeshWait || meshCount <= 0) return;
  state.pendingSegmeshWait = false;
  appendSegmeshProgress(`Mesh received (${meshCount})`);
  closeSegmeshProgressDialog();
}

type DiscardOpts = {
  /** When true, publish imagingstudy-close to peers (local Close button only). */
  publish: boolean;
};

/**
 * Drop Current context + meshes. Inbound close uses publish:false to avoid echo.
 */
export function discardOpenStudy(
  state: AppState,
  clearMeshes: () => void,
  opts: DiscardOpts
): void {
  const hadContext = state.lastImagingStudyOpenContext.length > 0;
  const context = hadContext
    ? cloneContextArray(state.lastImagingStudyOpenContext)
    : [];

  state.lastImagingStudyOpenContext = [];
  state.pendingSegmeshWait = false;
  state.studyOpen = false;
  state.sceneLoading = false;
  closeSegmeshProgressDialog();
  clearMeshes();
  renderWebxrContext(state);
  notify(state);

  if (opts.publish && hadContext && state.client && state.topic) {
    void state.client
      .publish({
        event: {
          'hub.topic': state.topic,
          'hub.event': IMAGINGSTUDY_CLOSE,
          context,
        },
        actor: WEBXR_ACTOR,
        'target.actor': '*',
        'target.product.name': '*',
      })
      .catch((err) => {
        console.warn(`${LOG_PREFIX} imagingstudy-close publish failed`, err);
      });
  } else if (!opts.publish) {
    console.info(`${LOG_PREFIX} discarded study / meshes (inbound close)`);
  }
}

export async function closeImagingStudyContext(
  state: AppState,
  clearMeshes: () => void
): Promise<void> {
  if (!state.lastImagingStudyOpenContext.length && !state.studyOpen) return;
  discardOpenStudy(state, clearMeshes, { publish: true });
}

export async function connectHub(
  state: AppState,
  hashToBytes: Map<string, Uint8Array>,
  onWire: (wire: unknown) => void,
  clearMeshes: () => void,
  onCam1?: (pose: CameraPose) => void
): Promise<void> {
  const params = new URLSearchParams(window.location.search);
  const urlToken = params.get('id-token')?.trim() || '';
  if (params.get('topic')?.trim()) state.topic = params.get('topic')!.trim();
  if (params.get('userName')?.trim()) state.userName = params.get('userName')!.trim();

  setConnection(state, 'connecting', 'Authenticating');
  try {
    const client = ensureClient(state, true);
    const gatedOnWire = (wire: unknown) => {
      if (!state.studyOpen) {
        console.debug(`${LOG_PREFIX} LiveSync ignored (study closed)`);
        return;
      }
      onWire(wire);
    };
    const ingest = new LiveSyncIngestor(
      client as never,
      hashToBytes,
      gatedOnWire,
      (detail) => onLiveSyncStatus(state, detail)
    );

    client.onMessage((message: Record<string, unknown>) => {
      if (handleStatusRequest(state, message)) {
        return;
      }
      if (handleSubscriptionRemoved(state, message)) {
        return;
      }
      const hubEvent = getHubEventLower(message?.event as never);
      if (hubEvent === SCENE_UPDATE) {
        if (!state.studyOpen) {
          console.debug(`${LOG_PREFIX} scene-update ignored (study closed)`);
          return;
        }
        if (!isWebxr3dSceneUpdate(message)) {
          console.debug(
            `${LOG_PREFIX} scene-update discarded (non-3D / stack)`
          );
          return;
        }
        markSceneLoading(state);
        if (onCam1) {
          const pose = cameraPoseFromSceneUpdateContext(
            messageEventContext(message as never)
          );
          if (pose) onCam1(pose);
        }
        void ingest.handleMessage(message);
        return;
      }
      if (hubEvent === IMAGINGSTUDY_OPEN) {
        void handleImagingStudyOpen(state, client, message);
        return;
      }
      if (hubEvent === IMAGINGSTUDY_CLOSE) {
        discardOpenStudy(state, clearMeshes, { publish: false });
        return;
      }
      if (hubEvent === DICOM_SEND) {
        void handleInboundDicomSend(state, client, message);
      }
    });

    if (urlToken) {
      client.setToken(urlToken);
      stripAuthParamsFromUrl();
    } else {
      const result = await client.authenticate();
      if (result?.redirecting) {
        setConnection(state, 'connecting', 'Redirecting to login');
        return;
      }
      state.lastAuthCode = result?.code || '';
      if (!result?.tokensReady && !state.lastAuthCode) {
        setConnection(state, 'disconnected', 'Authenticate failed');
        return;
      }
      if (!result?.tokensReady) {
        setConnection(state, 'connecting', 'Getting token');
        const ok = await client.getToken(state.lastAuthCode || '');
        state.lastAuthCode = '';
        if (!ok) {
          setConnection(state, 'disconnected', 'Token failed');
          return;
        }
      }
    }

    if (state.topic) client.setTopic(state.topic);
    setConnection(state, 'connecting', 'Subscribing');
    const result = await client.subscribe();
    if (result === 202 || Number(result) === 202) {
      setConnection(state, 'connected', 'Connected');
      void refreshContextFromStatus(state, client);
    } else {
      setConnection(state, 'disconnected', `Subscribe failed (${String(result)})`);
    }
  } catch (err) {
    console.error(`${LOG_PREFIX} connect failed`, err);
    setConnection(state, 'error', err instanceof Error ? err.message : String(err));
  }
}

export function disconnectHub(state: AppState): void {
  state.client?.close();
  state.client = null;
  clearPresence(state);
  setConnection(state, 'disconnected', 'Disconnected');
}
