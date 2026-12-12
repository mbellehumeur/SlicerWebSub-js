import HubClient, {
  SCENE_UPDATE,
  SUBSCRIPTION_REMOVED,
  generateSubscriberName,
  isRunningInCloud,
  parseCollatedRequestResult,
  requestHubStatus,
  selectFirstMatchingHubKey,
} from '@slicer-hub/client';
import {
  activeViewportFromSceneview,
  activeViewportFromStatusResponses,
  isOhifProduct,
  sceneviewFromContext,
  type ActiveViewportInfo,
} from './active-viewport.ts';
import {
  HANDSHOVER_ACTOR,
  LOG_PREFIX,
  PRODUCT_NAME,
  SUBSCRIBE_EVENTS,
  clearStoredUserName,
  getHubDefinitions,
  getStoredHubBinding,
  getStoredUserName,
  hubOriginFromEndpoint,
  setStoredUserName,
  type HubDefinition,
  type HubKey,
} from './config.ts';
import {
  cameraPoseFromSceneDoc,
  sceneDocFromContext,
  type CameraPose,
  type SceneDoc,
} from './scene-update.ts';

function adoptSceneDoc(
  state: AppState,
  scene: SceneDoc,
  opts: { replace?: boolean; preferStatusCamera?: boolean } = {}
): void {
  if (opts.replace) {
    state.sceneDoc = scene;
  } else {
    state.sceneDoc = {
      ...(state.sceneDoc || {}),
      nodes: { ...(state.sceneDoc?.nodes || {}), ...(scene.nodes || {}) },
    };
  }
  const pose = cameraPoseFromSceneDoc(state.sceneDoc);
  if (pose) {
    state.cameraPose = pose;
  } else if (opts.preferStatusCamera) {
    // STATUS without cam1: drop stale optimistic pose so we do not publish defaults.
    state.cameraPose = null;
  }
}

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
  hubStartedAt: string;
  lastAuthCode: string;
  connection: ConnectionUiState;
  connectionDetail: string;
  sceneDoc: SceneDoc | null;
  /** Optimistic camera pose used between STATUS refreshes. */
  cameraPose: CameraPose | null;
  /** Last STATUS sceneview.activeViewId (OHIF viewport id or IRA cell). */
  activeViewId: string | null;
  /** Last STATUS viewportType for the active view. */
  activeViewportType: string | null;
  /** Display name for the active viewport (sceneview viewport name). */
  activeViewportName: string;
  /** Coarse kind for HUD: 2D stack/MPR vs 3D volume. */
  activeViewportKind: '2D' | '3D' | '';
  /** Hanging protocol / IRA layout from sceneview.display.layoutName. */
  activeLayoutName: string | null;
  /** Product that supplied the last sceneview (OHIF / IRA / …). */
  activeViewportProduct: string;
  /** Image Display subscriber.name from the STATUS response used for sceneview. */
  activeViewportSubscriber: string;
  /**
   * When set, HandsHover is locked to this OHIF subscriber until Hub
   * subscription-removed for that name (ignore IRA / other IDs meanwhile).
   */
  preferredOhifSubscriber: string;
  gestureMode: string;
  gesturePaused: boolean;
  gestureAction: string | null;
  gestureProgress: { key: string | null; fraction: number };
  tracking: boolean;
  trackingDetail: string;
};

type StatusListener = (state: AppState) => void;
type ActiveViewportListener = (
  state: AppState,
  info: ActiveViewportInfo
) => void;

let onStatusChange: StatusListener | null = null;
let onActiveViewportChange: ActiveViewportListener | null = null;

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
  const hubOverride = params.get('hub');
  let resolvedKey = hubKey;
  if (
    hubOverride === 'local' ||
    hubOverride === 'cloud' ||
    hubOverride === 'cloudOidc'
  ) {
    resolvedKey = hubOverride;
  }

  return {
    client: null,
    hubKey: resolvedKey,
    topic: String(params.get('topic') || '').trim(),
    subscriberName: generateSubscriberName(PRODUCT_NAME),
    userName: String(params.get('userName') || '').trim() || getStoredUserName(),
    hubStartedAt: '',
    lastAuthCode: '',
    connection: 'idle',
    connectionDetail: 'Not connected',
    sceneDoc: null,
    cameraPose: null,
    activeViewId: null,
    activeViewportType: null,
    activeViewportName: '',
    activeViewportKind: '',
    activeLayoutName: null,
    activeViewportProduct: '',
    activeViewportSubscriber: '',
    preferredOhifSubscriber: '',
    gestureMode: '3D',
    gesturePaused: false,
    gestureAction: null,
    gestureProgress: { key: null, fraction: 0 },
    tracking: false,
    trackingDetail: 'Camera idle',
  };
}

function adoptActiveViewport(
  state: AppState,
  info: ActiveViewportInfo | null
): boolean {
  if (!info) return false;
  const changed =
    state.activeViewId !== info.activeViewId ||
    state.activeViewportType !== info.viewportType ||
    state.activeViewportName !== info.viewportName ||
    state.activeViewportKind !== info.viewportKind ||
    state.activeLayoutName !== info.layoutName ||
    state.gestureMode !== info.mode ||
    state.activeViewportProduct !== info.productName ||
    state.activeViewportSubscriber !== info.subscriberName;
  state.activeViewId = info.activeViewId;
  state.activeViewportType = info.viewportType;
  state.activeViewportName = info.viewportName;
  state.activeViewportKind = info.viewportKind;
  state.activeLayoutName = info.layoutName;
  state.activeViewportProduct = info.productName;
  state.activeViewportSubscriber = info.subscriberName;
  state.gestureMode = info.mode;
  if (isOhifProduct(info.productName) && info.subscriberName) {
    state.preferredOhifSubscriber = info.subscriberName;
  }
  if (changed) onActiveViewportChange?.(state, info);
  return changed;
}

export function setStatusListener(fn: StatusListener): void {
  onStatusChange = fn;
}

/** Fired when STATUS or inbound sceneview changes active viewport / mode. */
export function setActiveViewportListener(fn: ActiveViewportListener): void {
  onActiveViewportChange = fn;
}

function notify(state: AppState): void {
  onStatusChange?.(state);
}

export function setConnection(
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

function hubEndpoint(state: AppState): string {
  return hubDef(state).hubEndpoint;
}

export function setHubKey(state: AppState, key: HubKey): void {
  state.hubKey = key;
  notify(state);
}

export function setTopic(state: AppState, topic: string): void {
  state.topic = String(topic || '').trim();
  state.client?.setTopic(state.topic);
  notify(state);
}

export function setUserName(state: AppState, userName: string): void {
  state.userName = String(userName || '').trim();
  state.client?.setUserName(state.userName);
  notify(state);
}

async function fetchHubStartedAt(endpoint: string): Promise<string> {
  try {
    const origin = hubOriginFromEndpoint(endpoint);
    if (!origin) return '';
    const res = await fetch(`${origin}/api/hub/started-at`, {
      credentials: 'omit',
    });
    if (!res.ok) return '';
    const data = (await res.json()) as { startedAt?: string };
    return String(data.startedAt || '');
  } catch {
    return '';
  }
}

async function syncStoredUserNameWithHub(state: AppState): Promise<void> {
  const startedAt =
    state.hubStartedAt || (await fetchHubStartedAt(hubEndpoint(state)));
  if (startedAt) state.hubStartedAt = startedAt;
  const stored = getStoredHubBinding();
  const currentOrigin = hubOriginFromEndpoint(hubEndpoint(state)) || '';
  const hubRestarted =
    Boolean(startedAt && stored.startedAt) && stored.startedAt !== startedAt;
  const hubChanged =
    Boolean(stored.hubOrigin && currentOrigin) &&
    stored.hubOrigin !== currentOrigin;
  if (hubRestarted || hubChanged) {
    clearStoredUserName();
    state.userName = '';
    state.client?.setUserName('');
  }
}

function ensureClient(state: AppState, recreate = false): HubClient {
  if (!state.client || recreate) {
    state.client?.close();
    const hub = hubDef(state);
    state.client = new HubClient(
      {
        name: 'demo',
        version: '1.0',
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
        actors: [HANDSHOVER_ACTOR],
        topic: state.topic,
        events: SUBSCRIBE_EVENTS,
        lease: 7200,
        defaultTargetActor: '*',
        userName: getStoredUserName() || undefined,
      },
      {
        callbackUrl: `${window.location.origin}/castCallback`,
        autoReconnect: true,
      }
    );

    state.client.onMessage((message: Record<string, unknown>) => {
      void handleInboundMessage(state, message);
    });

    state.client.onConnectionStateChange((wsState: string) => {
      if (wsState === 'connecting') {
        setConnection(state, 'connecting', 'Websocket connecting');
      } else if (wsState === 'connected') {
        setConnection(state, 'connected', 'Websocket connected');
      } else if (wsState === 'error') {
        setConnection(state, 'error', 'Websocket error');
      } else {
        setConnection(state, 'disconnected', 'Websocket disconnected');
      }
    });
  }
  state.client.setTopic(state.topic);
  return state.client;
}

function productAndSubscriberFromMessage(message: Record<string, unknown>): {
  productName: string;
  subscriberName: string;
} {
  const subscriberName = String(
    message['subscriber.name'] ?? message.subscriber ?? ''
  ).trim();
  const productName = String(
    message['subscriber.product.name'] ??
      message.productName ??
      message.product ??
      ''
  ).trim();
  return { productName, subscriberName };
}

function messageSubscriberName(message: Record<string, unknown>): string {
  return String(
    message['subscriber.name'] ?? message.subscriber ?? ''
  ).trim();
}

async function handleInboundMessage(
  state: AppState,
  message: Record<string, unknown>
): Promise<void> {
  const event = message.event as { 'hub.event'?: string; context?: unknown } | undefined;
  const hubEvent = String(event?.['hub.event'] || '').trim().toLowerCase();

  if (hubEvent === SUBSCRIPTION_REMOVED.toLowerCase()) {
    const removed = messageSubscriberName(message);
    if (removed && removed === state.preferredOhifSubscriber) {
      state.preferredOhifSubscriber = '';
      await refreshSceneFromStatus(state);
    }
    return;
  }

  if (hubEvent === 'status' || hubEvent === SCENE_UPDATE.toLowerCase()) {
    const { productName, subscriberName } =
      productAndSubscriberFromMessage(message);
    // Locked to OHIF: ignore other Image Displays until subscription-removed.
    if (
      state.preferredOhifSubscriber &&
      subscriberName &&
      subscriberName !== state.preferredOhifSubscriber
    ) {
      return;
    }
    let dirty = false;
    const scene = sceneDocFromContext(event?.context);
    if (scene?.nodes) {
      adoptSceneDoc(state, scene, {
        preferStatusCamera: hubEvent === 'status',
      });
      dirty = true;
    }
    const sceneview = sceneviewFromContext(event?.context);
    if (sceneview) {
      const fromSv = (sceneview as { product?: unknown }).product;
      const product =
        productName ||
        String(fromSv || '').trim() ||
        state.activeViewportProduct;
      const info = activeViewportFromSceneview(
        sceneview,
        product,
        subscriberName || state.activeViewportSubscriber
      );
      if (adoptActiveViewport(state, info)) dirty = true;
    }
    if (dirty) notify(state);
  }
}

export async function publishSceneOps(
  state: AppState,
  ops: Array<Record<string, unknown>>
): Promise<boolean> {
  if (!state.client || state.connection !== 'connected') {
    console.warn(`${LOG_PREFIX} scene ops: not connected`);
    return false;
  }
  if (!ops.length) return false;
  try {
    const res = await state.client.publish({
      event: {
        'hub.topic': state.topic,
        'hub.event': 'scene-update',
        context: [{ key: 'scene', resource: { ops } }],
      },
      actor: HANDSHOVER_ACTOR,
      // Fan out to every Image Display (OHIF, WebXR, IRA, …). preferredOhifSubscriber
      // only gates inbound scene-update / STATUS from a single ID, not outbound product.
      'target.actor': 'ID',
      'target.product.name': '*',
    });
    return Boolean(res && res.ok);
  } catch (err) {
    console.error(`${LOG_PREFIX} scene ops exception`, err);
    return false;
  }
}

export type StatusRefreshResult = {
  /** True when cam1 (or any scene) was adopted from STATUS. */
  sceneOk: boolean;
  /** Active viewport from OHIF/IRA sceneview, if present. */
  activeViewport: ActiveViewportInfo | null;
  /** True when gestureMode / activeView* changed from sceneview. */
  activeViewportChanged: boolean;
};

export async function refreshSceneFromStatus(
  state: AppState
): Promise<StatusRefreshResult> {
  const empty: StatusRefreshResult = {
    sceneOk: false,
    activeViewport: null,
    activeViewportChanged: false,
  };
  if (!state.client) return empty;
  try {
    const result = await requestHubStatus(state.client, {
      subscriberName: state.subscriberName,
      subscriberProductName: PRODUCT_NAME,
      subscriberActor: HANDSHOVER_ACTOR,
      topic: state.topic || undefined,
      targetActor: '*',
    });
    const { responses } = parseCollatedRequestResult(
      (result as { data?: unknown })?.data ?? result
    );
    const activeViewport = activeViewportFromStatusResponses(responses);
    const activeViewportChanged = adoptActiveViewport(state, activeViewport);

    let fallback: SceneDoc | null = null;
    let sceneOk = false;
    const preferSub = activeViewport?.subscriberName || '';
    // Prefer scene/cam1 from the chosen Image Display (OHIF when both answered).
    const ordered = preferSub
      ? [
          ...responses.filter(
            (item) =>
              item &&
              typeof item === 'object' &&
              String((item as { subscriber?: unknown }).subscriber ?? '').trim() ===
                preferSub
          ),
          ...responses.filter(
            (item) =>
              !(
                item &&
                typeof item === 'object' &&
                String((item as { subscriber?: unknown }).subscriber ?? '').trim() ===
                  preferSub
              )
          ),
        ]
      : responses;
    for (const item of ordered) {
      if (!item || typeof item !== 'object') continue;
      const row = item as Record<string, unknown>;
      const data = row.data;
      if (!data || typeof data !== 'object') continue;
      const ctx = (data as { context?: unknown }).context;
      const scene = sceneDocFromContext(ctx);
      if (!scene?.nodes) continue;
      if (cameraPoseFromSceneDoc(scene)) {
        adoptSceneDoc(state, scene, { replace: true, preferStatusCamera: true });
        sceneOk = true;
        break;
      }
      if (!fallback) fallback = scene;
    }
    if (!sceneOk && fallback) {
      adoptSceneDoc(state, fallback, { replace: true, preferStatusCamera: true });
      sceneOk = Boolean(cameraPoseFromSceneDoc(state.sceneDoc));
    }
    notify(state);
    return { sceneOk, activeViewport, activeViewportChanged };
  } catch (err) {
    console.warn(`${LOG_PREFIX} STATUS failed`, err);
  }
  return empty;
}

/** True when Image Display has given us a real cam1 to compose against. */
export function hasSeededCamera(state: AppState): boolean {
  return Boolean(
    state.cameraPose || cameraPoseFromSceneDoc(state.sceneDoc)
  );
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
    /* ignore */
  }
}

function whenDocumentActivated(): Promise<void> {
  if (document.visibilityState === 'visible') return Promise.resolve();
  return new Promise((resolve) => {
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        document.removeEventListener('visibilitychange', onVis);
        resolve();
      }
    };
    document.addEventListener('visibilitychange', onVis);
  });
}

export async function connectHub(state: AppState): Promise<void> {
  await whenDocumentActivated();

  const params = new URLSearchParams(window.location.search);
  const urlToken = params.get('id-token')?.trim() || '';
  if (params.get('topic')?.trim()) {
    state.topic = params.get('topic')!.trim();
  }
  if (params.get('userName')?.trim()) {
    state.userName = params.get('userName')!.trim();
  }

  await syncStoredUserNameWithHub(state);
  setConnection(state, 'connecting', 'Authenticating');

  try {
    const client = ensureClient(state, true);
    const preferredName =
      String(state.userName || '').trim() || getStoredUserName();
    if (urlToken && state.topic) client.setUserName(state.topic);
    else if (preferredName) client.setUserName(preferredName);
    else client.setUserName('');
    if (state.topic && !urlToken) client.setTopic(state.topic);

    if (urlToken) {
      client.setToken(urlToken);
      stripAuthParamsFromUrl();
    } else {
      const result = await client.authenticate();
      const userName = result?.user_name || preferredName || '';
      const code = result?.code || '';
      const tokensReady = Boolean(result?.tokensReady);
      const redirecting = Boolean(result?.redirecting);
      if (redirecting) {
        setConnection(state, 'connecting', 'Redirecting to login');
        return;
      }
      if (userName) {
        const startedAt =
          state.hubStartedAt || (await fetchHubStartedAt(hubEndpoint(state)));
        if (startedAt) state.hubStartedAt = startedAt;
        setStoredUserName(
          userName,
          startedAt,
          hubOriginFromEndpoint(hubEndpoint(state))
        );
        state.userName = userName;
      }
      state.lastAuthCode = code;
      if (!tokensReady && !code) {
        setConnection(state, 'disconnected', 'Authenticate failed');
        return;
      }
      setConnection(state, 'connecting', 'Getting token');
      const authCode = state.lastAuthCode;
      state.lastAuthCode = '';
      const ok = await client.getToken(authCode || '');
      if (!ok) {
        setConnection(state, 'disconnected', 'Token failed');
        return;
      }
    }

    if (state.topic) client.setTopic(state.topic);
    setConnection(state, 'connecting', 'Subscribing');
    const result = await client.subscribe();
    const startedAt =
      state.hubStartedAt || (await fetchHubStartedAt(hubEndpoint(state)));
    if (startedAt) state.hubStartedAt = startedAt;
    setStoredUserName(
      state.userName,
      startedAt,
      hubOriginFromEndpoint(hubEndpoint(state))
    );
    if (result.status === 202) {
      setConnection(state, 'connected', 'Websocket connected');
      await refreshSceneFromStatus(state);
    } else {
      setConnection(
        state,
        'disconnected',
        `Subscribe failed (${String(result.status)})`
      );
    }
  } catch (err) {
    setConnection(
      state,
      'error',
      err instanceof Error ? err.message : String(err)
    );
    throw err;
  }
}

export function disconnectHub(state: AppState): void {
  state.client?.close();
  state.client = null;
  setConnection(state, 'disconnected', 'Disconnected');
}

/** Reporting/classroom-style boot: connect on load (deep-link topic / id-token). */
export async function autoConnect(state: AppState): Promise<void> {
  await connectHub(state);
}

export function listHubOptions(): Array<{ key: HubKey; label: string }> {
  const hubs = getHubDefinitions();
  return (Object.keys(hubs) as HubKey[]).map((key) => ({
    key,
    label: hubs[key].label,
  }));
}
