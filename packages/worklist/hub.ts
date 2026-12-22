import HubClient, {
  buildDicomUrlImagingStudyOpenContext,
  buildDicomwebImagingStudyOpenContext,
  buildFilesImagingStudyOpenContext,
  buildLocalDicomImagingStudyOpenContext,
  DICOMSR_UPDATE,
  HUB_OPEN_MODE_DICOM_URL,
  HUB_OPEN_MODE_DICOMWEB,
  HUB_OPEN_MODE_IDC,
  HUB_OPEN_MODE_LOCAL_DICOM,
  HUB_REPORTING_WINDOW_NAME,
  HUB_CDA_WINDOW_NAME,
  HUB_AIRA_WINDOW_NAME,
  HUB_CLASSROOM_WINDOW_NAME,
  hubReportingPopupFeatures,
  castReportingPopupPlacement,
  cloneContextArray,
  extractVolviewSampleId,
  generateSubscriberName,
  getHubEventLower,
  IMAGINGSTUDY_CLOSE,
  IMAGINGSTUDY_OPEN,
  inferenceServerInfoText,
  isRequestEvent,
  isRunningInCloud,
  mapInferenceServersFromStatusResult,
  matchesHubProduct,
  messageActor,
  messageEventContext,
  messageProductName,
  messageSubscriberName,
  parseCollatedRequestResult,
  placeHubPopupWindow,
  requestHubLiveScene,
  requestHubSlicerStudyInfo,
  requestHubSlicerWorklist,
  requestHubStatus,
  requestEventFor,
  resolveHubConferenceView,
  resolveHubAdminUrl,
  selectFirstMatchingHubKey,
  SKIP_STUDY_RELOAD_TOAST,
  sameOpenImagingStudyContext,
  whenDocumentActivated,
  type CastConferenceView,
} from '@slicer-hub/client';
import { showHubInfoToast } from '@slicer-hub/conference-ui';
import {
  clearStoredUserName,
  EMPTY_CAST_CONTEXT,
  fetchHubStartedAt,
  applySpaParam,
  getDefaultViewer,
  getHubDefinitions,
  getStoredUserHubOrigin,
  getStoredUserHubStartedAt,
  getStoredUserName,
  HubKey,
  hubOriginFromEndpoint,
  IMAGE_DISPLAY_ACTOR,
  LOG_PREFIX,
  PATIENT_REFERENCE,
  PRODUCT_NAME,
  resolveSlicerMirrorUrl,
  resolveViewerUrls,
  resolveWebxrUrl,
  setStoredUserName,
  SUBSCRIBE_EVENTS,
  VIEWER_OPEN_TITLE_IRA,
  VIEWER_OPEN_TITLE_DISABLED,
  VIEWER_OPEN_TITLE_REPORTING,
  VIEWER_OPEN_TITLE_CDA,
  VIEWER_OPEN_TITLE_AIRA,
  VIEWER_OPEN_TITLE_OHIF,
  VIEWER_OPEN_TITLE_SCENEVIEWS,
  VIEWER_OPEN_TITLE_SEGROULETTE,
  VIEWER_OPEN_TITLE_SLICER_MIRROR,
  VIEWER_OPEN_TITLE_SLICER_MIRROR_ACTIVE,
  VIEWER_OPEN_TITLE_SLICER,
  VIEWER_OPEN_TITLE_SLICER_INACTIVE,
  VIEWER_OPEN_TITLE_WEBXR,
  ViewerKind,
  WORKLIST_ACTOR,
  WORKLIST_ORG_IDC_SEG,
  WORKLIST_ORG_IDC_WSI,
  WORKLIST_ORG_MINE,
  WORKLIST_ORG_OPENEHR,
  WORKLIST_ORG_SLICER_SCENES,
  WORKLIST_ORG_CBCT_DENTAL,
  WORKLIST_ORG_TXRV,
  WORKLIST_ORG_FLEXRAY,
  WORKLIST_ORG_VOX2SEGLAM,
  WORKLIST_ORG_3D_SLICER,
} from './config';
import { appLocaleToOhifLng, resolveStoredLocale } from '@slicer-hub/i18n';
import { conferenceStrings, t } from './i18n';
import {
  INFERENCE_SERVERS,
} from './inference-servers';
import {
  buildIdcDirectImagingStudyOpenContext,
  attachImagingStudyDescription,
  attachImagingStudyModality,
  attachLiveSceneToContext,
  findWorklistSample,
  isDicomwebWorklistSample,
  isSlicerSceneSample,
  isWorklistSampleActionDisabled,
  addSampleToMyWorklist,
  isSampleInMyWorklist,
  liveSceneDocFromSample,
  loadCbctDentalStudies,
  loadOpenehrStudies,
  loadTxrvStudies,
  loadFlexrayStudies,
  loadVox2SegLamStudies,
  loadIdcSegmentationStudies,
  loadIdcWsiStudies,
  loadSlicerSceneStudies,
  replaceCbctDentalStudies,
  replaceOpenehrStudies,
  replaceTxrvStudies,
  replaceFlexrayStudies,
  replaceVox2SegLamStudies,
  replaceIdcSegmentationStudies,
  replaceIdcWsiStudies,
  replaceSlicerSceneStudies,
  replaceSlicerDicomStudies,
  worklistSamplesFromSlicerWorklistStudies,
  segrouletteSampleId,
  upsertSegrouletteSample,
  worklistSampleFiles,
  worklistSampleFromSegrouletteEntry,
  type WorklistSample,
} from './samples';
import { loadSegrouletteCatalog, type SegrouletteEntry } from './segroulette-catalog';

export type ConnectionUiState =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'error';

export type ConnectedAppInfo = {
  productName: string;
  /** IHE / Hub actor from STATUS (e.g. ID). */
  actor: string;
  /**
   * From Slicer ID STATUS ``shareDicomDb``. True → worklist may enter Slicer DICOM table mode.
   * Undefined/false when Share my DICOMDB is off or peer is not Slicer.
   */
  shareDicomDb?: boolean;
};

/** Selected Slicer study detail from ``slicerstudyinfo-response``. */
export type SlicerStudyInfoState = {
  sampleId: string;
  studyInstanceUID: string;
  loading: boolean;
  error?: string;
  resource?: Record<string, unknown> | null;
};

export type AppState = {
  client: HubClient | null;
  hubKey: HubKey;
  topic: string;
  subscriberName: string;
  userName: string;
  hubStartedAt: string;
  lastAuthCode: string;
  lastImagingStudyOpenContext: unknown[];
  openWorklistSampleId: string | null;
  allStudies: WorklistSample[];
  connection: ConnectionUiState;
  connectionDetail: string;
  /** Active Hub conference roster (LiveScene-aligned places view). */
  conference: CastConferenceView | null;
  /** When true, apply inbound ImagingStudy-open from conference host. */
  conferenceFollowHost: boolean;
  /**
   * Explicit invite decision: null = unset (default follow when roster says following).
   */
  conferenceFollowChoice: boolean | null;
  /** Peers that sent STATUS requests; keyed by subscriber.name. */
  connectedApps: Map<string, ConnectedAppInfo>;
  /** Inference product online state from outbound STATUS probe; keyed by server id. */
  inferenceStatus: Map<string, 'online' | 'offline' | 'unknown'>;
  /**
   * True after a ``slicerworklist-response`` was applied for the current Slicer peer
   * (including an empty studies list). Prevents a duplicate fetch on reconnect noise.
   */
  slicerWorklistFetched: boolean;
  /** Detail panel state for the selected Slicer DICOM study row. */
  slicerStudyInfo: SlicerStudyInfoState | null;
};

export type DomRefs = {
  statusBtn: HTMLButtonElement;
  statusWrap: HTMLElement;
  statusMenu: HTMLElement;
  helpModal: HTMLElement;
  orgSelect: HTMLSelectElement;
  tableBody: HTMLElement;
  emptyRow: HTMLElement;
};

type StatusListener = (state: AppState) => void;
type WorklistListener = (state: AppState) => void;

let onStatusChange: StatusListener | null = null;
let onWorklistChange: WorklistListener | null = null;

/** First-Open glow: on until the user changes worklist or uses Open. */
let openStartHintDismissed = false;

export function dismissOpenStartHint(): void {
  openStartHintDismissed = true;
}

export function shouldShowOpenStartHint(state: AppState): boolean {
  return (
    !openStartHintDismissed && !state.lastImagingStudyOpenContext.length
  );
}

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
  const urlUserName = String(params.get('userName') || '').trim();
  const urlTopic = String(params.get('topic') || '').trim();

  return {
    client: null,
    hubKey: resolvedKey,
    topic: urlTopic,
    subscriberName: generateSubscriberName(PRODUCT_NAME),
    userName: urlUserName || getStoredUserName(),
    hubStartedAt: '',
    lastAuthCode: '',
    lastImagingStudyOpenContext: [],
    openWorklistSampleId: null,
    allStudies: [],
    connection: 'idle',
    connectionDetail: 'Not connected',
    conference: null,
    conferenceFollowHost: false,
    conferenceFollowChoice: null,
    connectedApps: new Map(),
    inferenceStatus: new Map(),
    slicerWorklistFetched: false,
    slicerStudyInfo: null,
  };
}

export function setStatusListener(fn: StatusListener): void {
  onStatusChange = fn;
}

export function setWorklistListener(fn: WorklistListener): void {
  onWorklistChange = fn;
}

function notifyStatus(state: AppState): void {
  onStatusChange?.(state);
}

function notifyWorklist(state: AppState): void {
  onWorklistChange?.(state);
}

function setConnection(
  state: AppState,
  connection: ConnectionUiState,
  detail: string
): void {
  const wasConnected = state.connection === 'connected';
  state.connection = connection;
  state.connectionDetail = detail;
  if (wasConnected && connection !== 'connected') {
    clearConnectedApps(state);
    clearInferenceStatus(state);
    setConferenceView(state, null);
  }
  notifyStatus(state);
  if (connection === 'connected') {
    void syncConferenceView(state);
    void probeTopicStatus(state);
  }
}

export function setConferenceView(
  state: AppState,
  view: CastConferenceView | null
): void {
  state.conference = view;
  if (!view) {
    state.conferenceFollowHost = false;
    state.conferenceFollowChoice = null;
  } else if (view.selfRole === 'leading') {
    // Host leads; do not treat leading session as following.
    state.conferenceFollowHost = false;
    state.conferenceFollowChoice = null;
  } else if (view.selfRole === 'following') {
    // Default follow when listed as attendee unless user opted out / in via invite.
    if (state.conferenceFollowChoice === null) {
      state.conferenceFollowChoice = true;
      state.conferenceFollowHost = true;
    } else {
      state.conferenceFollowHost = state.conferenceFollowChoice;
    }
  }
  notifyStatus(state);
}

export function setConferenceFollowHost(
  state: AppState,
  followHost: boolean
): void {
  state.conferenceFollowChoice = Boolean(followHost);
  if (state.conference?.selfRole === 'leading') {
    state.conferenceFollowHost = false;
    notifyStatus(state);
    return;
  }
  state.conferenceFollowHost = state.conferenceFollowChoice;
  notifyStatus(state);
}

type ConferenceHubHandler = (message: Record<string, unknown>) => boolean;
let conferenceHubHandler: ConferenceHubHandler | null = null;

/** Prefer invite controller for conference-start/end when mounted. */
export function setConferenceHubHandler(
  fn: ConferenceHubHandler | null
): void {
  conferenceHubHandler = fn;
}

export function connectedActorsFromState(state: AppState): string[] {
  const actors: string[] = [];
  const seen = new Set<string>();
  for (const info of state.connectedApps.values()) {
    const actor = String(info.actor || '').trim();
    if (!actor || seen.has(actor)) continue;
    seen.add(actor);
    actors.push(actor);
  }
  return actors;
}

async function syncConferenceView(state: AppState): Promise<void> {
  if (state.connection !== 'connected') {
    setConferenceView(state, null);
    return;
  }
  const token = state.client?.getConnectionState?.()?.token?.trim() || '';
  if (!token) {
    return;
  }
  try {
    const view = await resolveHubConferenceView(
      hubEndpoint(state),
      state.topic,
      state.subscriberName,
      state.userName,
      token
    );
    setConferenceView(state, view);
  } catch {
    /* keep prior view */
  }
}

function handleConferenceHubEvent(
  state: AppState,
  message: Record<string, unknown>
): boolean {
  if (conferenceHubHandler?.(message)) {
    return true;
  }
  const event = message?.event as
    | {
        'hub.event'?: string;
        context?: Record<string, unknown>;
      }
    | undefined;
  const hubEvent = getHubEventLower(event);
  if (hubEvent === 'conference-start') {
    void syncConferenceView(state);
    return true;
  }
  if (hubEvent === 'conference-end') {
    const context =
      event?.context && typeof event.context === 'object' ? event.context : {};
    const leaveTopic = String(context.leaveTopic ?? '').trim();
    if (!leaveTopic || leaveTopic === state.topic) {
      setConferenceView(state, null);
    } else {
      void syncConferenceView(state);
    }
    return true;
  }
  return false;
}

const CONNECTED_PRODUCT_BUTTONS: Array<{
  id: string;
  match: (product: string) => boolean;
}> = [
  {
    id: 'openIraBtn',
    match: (p) => matchesHubProduct(p, 'ira'),
  },
  {
    id: 'openOhifBtn',
    match: (p) => matchesHubProduct(p, 'ohif'),
  },
  {
    id: 'openSlicerBtn',
    match: (p) => matchesHubProduct(p, 'slicer'),
  },
  {
    id: 'openSlicerMirrorBtn',
    match: (p) => matchesHubProduct(p, 'slicerMirror'),
  },
  {
    // UI label is "DICOM SR"
    id: 'openReportingBtn',
    match: (p) => matchesHubProduct(p, 'reporting'),
  },
  {
    // CDA mode reporting SPA (`RPT-CDA`)
    id: 'openCdaBtn',
    match: (p) => matchesHubProduct(p, 'cda'),
  },
  {
    // UI label is "EUCAIM"
    id: 'openAiraBtn',
    match: (p) => matchesHubProduct(p, 'aira'),
  },
  {
    // UI label is "Classroom" (i18n chrome:anatomicalPlanes)
    id: 'openSt444Btn',
    match: (p) => matchesHubProduct(p, 'classroom'),
  },
];

/** No delay: drop peers as soon as subscription-removed arrives. */
const CONNECTED_APP_REMOVAL_GRACE_MS = 0;
const connectedAppRemovalTimers = new Map<string, number>();

function cancelConnectedAppRemoval(subscriber: string): void {
  const timer = connectedAppRemovalTimers.get(subscriber);
  if (timer !== undefined) {
    globalThis.clearTimeout(timer);
    connectedAppRemovalTimers.delete(subscriber);
  }
}

function clearConnectedAppRemovalTimers(): void {
  for (const timer of connectedAppRemovalTimers.values()) {
    globalThis.clearTimeout(timer);
  }
  connectedAppRemovalTimers.clear();
}

function clearConnectedApps(state: AppState): void {
  clearConnectedAppRemovalTimers();
  const hadSlicer = hasConnectedThreeDSlicer(state);
  state.slicerWorklistFetched = false;
  if (state.connectedApps.size === 0) {
    updateConnectedAppButtons(state);
    if (hadSlicer) onThreeDSlicerDisconnected(state);
    return;
  }
  state.connectedApps.clear();
  updateConnectedAppButtons(state);
  if (hadSlicer) onThreeDSlicerDisconnected(state);
}

function markConnectedApp(
  state: AppState,
  message: Record<string, unknown>
): void {
  const subscriber = messageSubscriberName(message);
  if (!subscriber) return;
  const productName = messageProductName(message);
  // Inbound status-request has no shareDicomDb — preserve any flag from a prior STATUS probe.
  const prior = state.connectedApps.get(subscriber);
  upsertConnectedApp(state, {
    subscriber,
    productName,
    actor: messageActor(message),
    shareDicomDb: prior?.shareDicomDb,
  });
  // Do not enter Slicer DICOM mode here — wait for STATUS probe shareDicomDb.
  syncSlicerWorklistModeFromPresence(state);
}

function upsertConnectedApp(
  state: AppState,
  info: {
    subscriber: string;
    productName: string;
    actor: string;
    shareDicomDb?: boolean;
  }
): void {
  const subscriber = String(info.subscriber || '').trim();
  if (!subscriber) return;
  const productName = String(info.productName || '').trim();
  const productKey = productName.toUpperCase();
  const actor = String(info.actor || '').trim();
  const shareDicomDb =
    info.shareDicomDb === undefined ? undefined : Boolean(info.shareDicomDb);

  // Reload/reconnect uses a new subscriber name — drop prior peers for same product.
  let replacedSlicerPeer = false;
  if (productKey) {
    for (const [name, existing] of state.connectedApps) {
      if (
        name !== subscriber &&
        existing.productName.trim().toUpperCase() === productKey
      ) {
        cancelConnectedAppRemoval(name);
        state.connectedApps.delete(name);
        if (matchesHubProduct(existing.productName, 'slicer')) {
          replacedSlicerPeer = true;
        }
      }
    }
  }

  cancelConnectedAppRemoval(subscriber);
  const isNewSubscriber = !state.connectedApps.has(subscriber);
  const prev = state.connectedApps.get(subscriber);
  state.connectedApps.set(subscriber, {
    productName,
    actor,
    shareDicomDb:
      shareDicomDb === undefined ? prev?.shareDicomDb : shareDicomDb,
  });
  if (
    matchesHubProduct(productName, 'slicer') &&
    (isNewSubscriber || replacedSlicerPeer)
  ) {
    state.slicerWorklistFetched = false;
    state.slicerStudyInfo = null;
  }
  updateConnectedAppButtons(state);
}

function isPresenceStatusResponder(actor: string, productName: string): boolean {
  const actorKey = actor.trim().toUpperCase();
  if (
    actorKey === IMAGE_DISPLAY_ACTOR ||
    actorKey === 'REPORTING_CLIENT'
  ) {
    return true;
  }
  return CONNECTED_PRODUCT_BUTTONS.some((entry) => entry.match(productName));
}

function applyConnectedAppsFromStatusResponses(
  state: AppState,
  responses: Array<Record<string, unknown>>
): void {
  for (const item of responses) {
    const subscriber = String(item.subscriber ?? '').trim();
    const productName = String(item.productName ?? '').trim();
    const actor = String(item.actor ?? '').trim();
    const data = item.data;
    const dataObj =
      data && typeof data === 'object'
        ? (data as { product?: unknown; shareDicomDb?: unknown })
        : null;
    const dataProduct = dataObj
      ? String(dataObj.product ?? '').trim()
      : '';
    const resolvedProduct = productName || dataProduct;
    if (!subscriber) continue;
    if (!isPresenceStatusResponder(actor, resolvedProduct)) continue;
    const shareRaw = dataObj?.shareDicomDb;
    const shareDicomDb =
      typeof shareRaw === 'boolean'
        ? shareRaw
        : shareRaw === 'true' || shareRaw === 1
          ? true
          : shareRaw === 'false' || shareRaw === 0
            ? false
            : undefined;
    upsertConnectedApp(state, {
      subscriber,
      productName: resolvedProduct,
      actor,
      ...(shareDicomDb !== undefined ? { shareDicomDb } : {}),
    });
  }
  syncSlicerWorklistModeFromPresence(state);
}

function selectThreeDSlicerOrg(): void {
  const orgSelect = document.getElementById(
    'worklistOrgSelect'
  ) as HTMLSelectElement | null;
  if (!orgSelect) return;
  const opt = [...orgSelect.options].find(
    (o) => o.value === WORKLIST_ORG_3D_SLICER
  );
  if (opt?.hidden) return;
  orgSelect.value = WORKLIST_ORG_3D_SLICER;
}

function defaultWorklistOrgFilter(): string {
  return 'idc-category:ABDOMEN:CT';
}

export function selectDefaultWorklistOrg(): void {
  const orgSelect = document.getElementById(
    'worklistOrgSelect'
  ) as HTMLSelectElement | null;
  if (!orgSelect) return;
  orgSelect.value = defaultWorklistOrgFilter();
}

/** Show "3D Slicer" org filter only while SlicerDesktop is connected (hidden in slicer mode UI). */
function syncThreeDSlicerOrgOption(state: AppState): void {
  const orgSelect = document.getElementById(
    'worklistOrgSelect'
  ) as HTMLSelectElement | null;
  if (!orgSelect) return;
  const opt = [...orgSelect.options].find(
    (o) => o.value === WORKLIST_ORG_3D_SLICER
  );
  if (!opt) return;
  const show = hasConnectedThreeDSlicer(state);
  opt.hidden = !show;
  if (!show && orgSelect.value === WORKLIST_ORG_3D_SLICER) {
    selectDefaultWorklistOrg();
  }
}

/** True when a connected 3D Slicer ID peer has Share my DICOMDB on. */
function hasSharingThreeDSlicer(state: AppState): boolean {
  return [...state.connectedApps.values()].some(
    (info) =>
      matchesHubProduct(info.productName, 'slicer') && info.shareDicomDb === true
  );
}

export function isSlicerWorklistMode(state: AppState): boolean {
  return hasSharingThreeDSlicer(state);
}

/** Enter or leave Slicer DICOM table mode from presence + shareDicomDb. */
function syncSlicerWorklistModeFromPresence(state: AppState): void {
  if (hasSharingThreeDSlicer(state)) {
    enterSlicerWorklistMode(state);
    return;
  }
  // Slicer present without Share (or gone): leave dedicated table if we were in it.
  if (state.slicerWorklistFetched || state.slicerStudyInfo) {
    onThreeDSlicerDisconnected(state);
    return;
  }
  const orgSelect = document.getElementById(
    'worklistOrgSelect'
  ) as HTMLSelectElement | null;
  if (orgSelect?.value === WORKLIST_ORG_3D_SLICER) {
    onThreeDSlicerDisconnected(state);
  }
}

/** Enter dedicated Slicer table mode and fetch study-level rows once. */
function enterSlicerWorklistMode(state: AppState): void {
  if (!hasSharingThreeDSlicer(state)) return;
  selectThreeDSlicerOrg();
  notifyWorklist(state);
  void fetchSlicerWorklist(state);
}

/** Drop Slicer DICOM rows and restore the default worklist filter. */
function onThreeDSlicerDisconnected(state: AppState): void {
  state.slicerWorklistFetched = false;
  state.slicerStudyInfo = null;
  state.allStudies = replaceSlicerDicomStudies(state.allStudies, []);
  selectDefaultWorklistOrg();
  notifyWorklist(state);
}

function studiesFromSlicerWorklistResult(result: unknown): unknown[] | null {
  const requestResult =
    result && typeof result === 'object'
      ? (result as { ok?: boolean; data?: unknown })
      : {};
  const envelope =
    requestResult.ok !== false
      ? parseCollatedRequestResult(requestResult.data)
      : parseCollatedRequestResult(null);
  for (const item of envelope.responses) {
    const productName = String(item.productName ?? '').trim();
    const data = item.data;
    if (!data || typeof data !== 'object') continue;
    const dataObj = data as {
      source?: unknown;
      product?: unknown;
      studies?: unknown;
    };
    const resolvedProduct =
      productName || String(dataObj.product ?? '').trim();
    if (
      !matchesHubProduct(resolvedProduct, 'slicer') &&
      String(dataObj.source || '').trim().toLowerCase() !== 'slicerworklist'
    ) {
      continue;
    }
    if (!('studies' in dataObj)) continue;
    return Array.isArray(dataObj.studies) ? dataObj.studies : [];
  }
  return null;
}

function imagingStudyResourceFromStudyInfoResult(
  result: unknown
): Record<string, unknown> | null {
  const requestResult =
    result && typeof result === 'object'
      ? (result as { ok?: boolean; data?: unknown })
      : {};
  const envelope =
    requestResult.ok !== false
      ? parseCollatedRequestResult(requestResult.data)
      : parseCollatedRequestResult(null);
  for (const item of envelope.responses) {
    const data = item.data;
    if (!data || typeof data !== 'object') continue;
    const dataObj = data as {
      source?: unknown;
      'context.type'?: unknown;
      context?: unknown;
      ok?: unknown;
    };
    if (dataObj.ok === false) continue;
    const context = dataObj.context;
    if (!Array.isArray(context)) continue;
    for (const entry of context) {
      if (!entry || typeof entry !== 'object') continue;
      const row = entry as { key?: unknown; resource?: unknown };
      if (String(row.key || '') !== 'study') continue;
      if (row.resource && typeof row.resource === 'object') {
        return row.resource as Record<string, unknown>;
      }
    }
  }
  return null;
}

async function fetchSlicerWorklist(state: AppState): Promise<void> {
  if (state.slicerWorklistFetched) return;
  if (state.connection !== 'connected') return;
  if (!hasSharingThreeDSlicer(state)) return;
  if (!state.client) return;
  const subscriber =
    state.subscriberName ||
    state.client.getSessionConfig()?.subscriberName?.trim() ||
    '';
  if (!subscriber) return;

  try {
    const result = await requestHubSlicerWorklist(state.client, {
      subscriberName: subscriber,
      subscriberProductName: PRODUCT_NAME,
      subscriberActor: WORKLIST_ACTOR,
      topic: state.topic || undefined,
      targetActor: IMAGE_DISPLAY_ACTOR,
    });
    if (state.connection !== 'connected' || !hasSharingThreeDSlicer(state)) {
      return;
    }
    const rows = studiesFromSlicerWorklistResult(result);
    if (rows === null) {
      console.warn(`${LOG_PREFIX} slicerworklist: no studies in responses`);
      // Attempt finished — leave empty table, stop the waiting message.
      state.slicerWorklistFetched = true;
      notifyWorklist(state);
      return;
    }
    const samples = worklistSamplesFromSlicerWorklistStudies(rows);
    state.allStudies = replaceSlicerDicomStudies(state.allStudies, samples);
    state.slicerWorklistFetched = true;
    selectThreeDSlicerOrg();
    notifyWorklist(state);
    console.info(
      `${LOG_PREFIX} slicerworklist adopted studies`,
      `count=${samples.length}`
    );
  } catch (err) {
    console.warn(`${LOG_PREFIX} slicerworklist-request failed`, err);
    if (state.connection === 'connected' && hasSharingThreeDSlicer(state)) {
      state.slicerWorklistFetched = true;
      notifyWorklist(state);
    }
  }
}

export async function handleSlicerWorklistRowClick(
  state: AppState,
  sampleId: string
): Promise<void> {
  const sample = findWorklistSample(sampleId, state.allStudies);
  const studyInstanceUID = String(sample?.studyInstanceUID || '').trim();
  if (!sample || !studyInstanceUID) return;
  if (!state.client || state.connection !== 'connected') return;
  const subscriber =
    state.subscriberName ||
    state.client.getSessionConfig()?.subscriberName?.trim() ||
    '';
  if (!subscriber) return;

  state.slicerStudyInfo = {
    sampleId,
    studyInstanceUID,
    loading: true,
    error: undefined,
    resource: null,
  };
  notifyWorklist(state);

  try {
    const result = await requestHubSlicerStudyInfo(state.client, {
      subscriberName: subscriber,
      subscriberProductName: PRODUCT_NAME,
      subscriberActor: WORKLIST_ACTOR,
      topic: state.topic || undefined,
      targetActor: IMAGE_DISPLAY_ACTOR,
      studyInstanceUID,
    });
    if (state.slicerStudyInfo?.sampleId !== sampleId) return;
    const resource = imagingStudyResourceFromStudyInfoResult(result);
    if (!resource) {
      state.slicerStudyInfo = {
        sampleId,
        studyInstanceUID,
        loading: false,
        error: 'No study details returned',
        resource: null,
      };
    } else {
      state.slicerStudyInfo = {
        sampleId,
        studyInstanceUID,
        loading: false,
        resource,
      };
    }
    notifyWorklist(state);
  } catch (err) {
    if (state.slicerStudyInfo?.sampleId !== sampleId) return;
    state.slicerStudyInfo = {
      sampleId,
      studyInstanceUID,
      loading: false,
      error: err instanceof Error ? err.message : String(err),
      resource: null,
    };
    notifyWorklist(state);
  }
}

function hasConnectedThreeDSlicer(state: AppState): boolean {
  return [...state.connectedApps.values()].some((info) =>
    matchesHubProduct(info.productName, 'slicer')
  );
}

function hasConnectedIra(state: AppState): boolean {
  return [...state.connectedApps.values()].some((info) =>
    matchesHubProduct(info.productName, 'ira')
  );
}

function hasConnectedSlicerMirror(state: AppState): boolean {
  return [...state.connectedApps.values()].some((info) =>
    matchesHubProduct(info.productName, 'slicerMirror')
  );
}

function hasConnectedReporting(state: AppState): boolean {
  return [...state.connectedApps.values()].some((info) =>
    matchesHubProduct(info.productName, 'reporting')
  );
}

function hasConnectedCda(state: AppState): boolean {
  return [...state.connectedApps.values()].some((info) =>
    matchesHubProduct(info.productName, 'cda')
  );
}

function hasConnectedAira(state: AppState): boolean {
  return [...state.connectedApps.values()].some((info) =>
    matchesHubProduct(info.productName, 'aira')
  );
}

function openSlicerButtonTitle(hubOn: boolean, slicerOn: boolean): string {
  if (!hubOn) return VIEWER_OPEN_TITLE_DISABLED;
  if (!slicerOn) return VIEWER_OPEN_TITLE_SLICER_INACTIVE;
  return VIEWER_OPEN_TITLE_SLICER;
}

function openSlicerMirrorButtonTitle(
  hubOn: boolean,
  slicerOn: boolean,
  slicerMirrorOn: boolean
): string {
  if (!hubOn) return VIEWER_OPEN_TITLE_DISABLED;
  if (!slicerOn) return VIEWER_OPEN_TITLE_SLICER_INACTIVE;
  if (slicerMirrorOn) return VIEWER_OPEN_TITLE_SLICER_MIRROR_ACTIVE;
  return VIEWER_OPEN_TITLE_SLICER_MIRROR;
}

function setSlicerDependentViewerButton(
  id: string,
  canOpen: boolean,
  title: string
): void {
  const btn = document.getElementById(id) as HTMLButtonElement | null;
  if (!btn) return;
  btn.disabled = !canOpen;
  if (canOpen) btn.removeAttribute('disabled');
  else btn.setAttribute('disabled', '');
  btn.title = title;
}

function applyLocalImagingStudyContext(
  state: AppState,
  context: unknown[]
): void {
  state.lastImagingStudyOpenContext = cloneContextArray(context);
  syncOpenSampleId(state);
  notifyWorklist(state);
}

function clearLocalImagingStudyContext(state: AppState): void {
  if (
    !state.lastImagingStudyOpenContext.length &&
    !state.openWorklistSampleId
  ) {
    return;
  }
  state.lastImagingStudyOpenContext = [];
  state.openWorklistSampleId = null;
  notifyWorklist(state);
}

function statusRowProductName(item: Record<string, unknown>): string {
  const productName = String(item.productName ?? '').trim();
  if (productName) return productName;
  const data = item.data;
  if (data && typeof data === 'object') {
    return String((data as { product?: unknown }).product ?? '').trim();
  }
  return '';
}

/** Prefer OHIF → IRA → other ID → reporting when adopting open study from STATUS. */
function statusImagingStudyDonorRank(
  actor: string,
  productName: string
): number {
  const actorKey = actor.trim().toUpperCase();
  if (matchesHubProduct(productName, 'ohif')) return 0;
  if (matchesHubProduct(productName, 'ira')) return 1;
  if (actorKey === IMAGE_DISPLAY_ACTOR) return 2;
  if (actorKey === 'REPORTING_CLIENT') return 3;
  return -1;
}

/**
 * Apply non-empty ImagingStudy from OHIF / IRA / ID / reporting STATUS locally —
 * no ImagingStudy-open publish. Empty ImagingStudy rows are ignored (do not clear).
 */
function adoptImagingStudyFromStatusResponses(
  state: AppState,
  responses: Array<Record<string, unknown>>
): void {
  if (state.lastImagingStudyOpenContext.length) return;

  type Candidate = {
    rank: number;
    actor: string;
    productName: string;
    context: unknown[];
  };
  let best: Candidate | null = null;

  for (const item of responses) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const actor = String(row.actor ?? '').trim();
    const productName = statusRowProductName(row);
    const rank = statusImagingStudyDonorRank(actor, productName);
    if (rank < 0) continue;

    const itemData = row.data as
      | { 'context.type'?: unknown; context?: unknown }
      | undefined;
    if (!itemData || typeof itemData !== 'object') continue;
    if (itemData['context.type'] !== 'ImagingStudy') continue;

    const context = cloneContextArray(itemData.context);
    if (!context.length) continue;

    if (!best || rank < best.rank) {
      best = { rank, actor, productName, context };
    }
  }

  if (!best) return;

  applyLocalImagingStudyContext(state, best.context);
  console.info(
    `${LOG_PREFIX} STATUS adopted ImagingStudy from`,
    best.productName || best.actor || '(peer)',
    `items=${best.context.length}`,
    '(local only, not published)'
  );
}

function removeConnectedApp(
  state: AppState,
  message: Record<string, unknown>
): boolean {
  const subscriber = messageSubscriberName(message);
  if (!subscriber || !state.connectedApps.has(subscriber)) return false;

  cancelConnectedAppRemoval(subscriber);
  const timer = globalThis.setTimeout(() => {
    connectedAppRemovalTimers.delete(subscriber);
    const existing = state.connectedApps.get(subscriber);
    if (!existing) return;
    const removedWasSlicer = matchesHubProduct(
      existing.productName,
      'slicer'
    );
    state.connectedApps.delete(subscriber);
    updateConnectedAppButtons(state);
    // Only leave Slicer worklist mode when a Slicer peer actually left —
    // not when OHIF/IRA/etc. disconnect while Slicer was never connected.
    if (removedWasSlicer && !hasSharingThreeDSlicer(state)) {
      onThreeDSlicerDisconnected(state);
    }
    if (
      state.connectedApps.size === 0 &&
      state.lastImagingStudyOpenContext.length > 0
    ) {
      // No peers left to receive ImagingStudy-close — clear local open state only.
      state.lastImagingStudyOpenContext = [];
      state.openWorklistSampleId = null;
      notifyWorklist(state);
    }
  }, CONNECTED_APP_REMOVAL_GRACE_MS);
  connectedAppRemovalTimers.set(subscriber, timer);
  return true;
}

export function updateConnectedAppButtons(state: AppState): void {
  const products = new Set(
    [...state.connectedApps.values()]
      .map((info) => info.productName.trim().toUpperCase())
      .filter(Boolean)
  );
  for (const { id, match } of CONNECTED_PRODUCT_BUTTONS) {
    const btn = document.getElementById(id);
    if (!btn) continue;
    const connected = [...products].some((p) => match(p));
    btn.classList.toggle('wl-viewer-btn-connected', connected);
  }
  // Enable when Image Display is connected (same gate for web mirror launch).
  const hubOn = state.connection === 'connected';
  const slicerOn = hasConnectedThreeDSlicer(state);
  const slicerMirrorOn = hasConnectedSlicerMirror(state);
  const canOpen = hubOn && slicerOn;
  setSlicerDependentViewerButton(
    'openSlicerBtn',
    canOpen,
    openSlicerButtonTitle(hubOn, slicerOn)
  );
  setSlicerDependentViewerButton(
    'openSlicerMirrorBtn',
    canOpen,
    openSlicerMirrorButtonTitle(hubOn, slicerOn, slicerMirrorOn)
  );
  syncThreeDSlicerOrgOption(state);
  updateInferenceServerButtons(state);
}

function updateInferenceServerButtons(state: AppState): void {
  for (const server of INFERENCE_SERVERS) {
    const btn = document.getElementById(
      server.worklistButtonId
    ) as HTMLButtonElement | null;
    if (!btn) continue;
    const status = state.inferenceStatus.get(server.id) || 'unknown';
    // Local-capable (e.g. FleXray) is always available / enabled chrome.
    const online = server.localCapable === true || status === 'online';
    btn.classList.toggle('wl-viewer-btn-connected', online && !btn.disabled);
    const label =
      server.localCapable === true
        ? 'Available'
        : status === 'online'
          ? 'Online'
          : status === 'offline'
            ? 'Offline'
            : undefined;
    btn.title = inferenceServerInfoText(server, label);
  }
}

function clearInferenceStatus(state: AppState): void {
  state.inferenceStatus.clear();
  updateInferenceServerButtons(state);
}

async function probeTopicStatus(state: AppState): Promise<void> {
  if (!state.client || state.connection !== 'connected') return;
  const subscriber =
    state.subscriberName ||
    state.client.getSessionConfig()?.subscriberName?.trim() ||
    '';
  if (!subscriber) return;
  try {
    const result = await requestHubStatus(state.client, {
      subscriberName: subscriber,
      subscriberProductName: PRODUCT_NAME,
      subscriberActor: WORKLIST_ACTOR,
      topic: state.topic || undefined,
      targetActor: '*',
    });
    if (state.connection !== 'connected') return;

    const mapped = mapInferenceServersFromStatusResult(result);
    for (const { server, probe } of mapped) {
      state.inferenceStatus.set(server.id, probe.online ? 'online' : 'offline');
    }

    const requestResult =
      result && typeof result === 'object'
        ? (result as { ok?: boolean; data?: unknown })
        : {};
    const envelope =
      requestResult.ok !== false
        ? parseCollatedRequestResult(requestResult.data)
        : parseCollatedRequestResult(null);
    applyConnectedAppsFromStatusResponses(state, envelope.responses);
    updateInferenceServerButtons(state);
    adoptImagingStudyFromStatusResponses(state, envelope.responses);

    const online = mapped
      .filter((r) => r.probe.online)
      .map((r) => r.server.title);
    const presence = [...state.connectedApps.values()]
      .map((info) => info.productName || info.actor)
      .filter(Boolean);
    console.info(
      `${LOG_PREFIX} STATUS probe:`,
      online.length ? `AI ${online.join(', ')}` : 'no AI online',
      presence.length ? `peers ${presence.join(', ')}` : 'no peers'
    );
  } catch (err) {
    console.warn(`${LOG_PREFIX} STATUS probe failed`, err);
  }
}

function handleImagingStudyMessage(
  state: AppState,
  message: Record<string, unknown>
): boolean {
  const event = message?.event as { 'hub.event'?: string } | undefined;
  const name = getHubEventLower(event);
  if (name === 'imagingstudy-close') {
    state.lastImagingStudyOpenContext = [];
    state.openWorklistSampleId = null;
    notifyWorklist(state);
    return true;
  }
  if (name !== 'imagingstudy-open') return false;
  // Non-leading attendees who opted out of follow ignore host opens.
  if (
    state.conference &&
    !state.conferenceFollowHost &&
    state.conference.selfRole !== 'leading'
  ) {
    return true;
  }
  const context = cloneContextArray(messageEventContext(message));
  state.lastImagingStudyOpenContext = context;
  syncOpenSampleId(state);
  notifyWorklist(state);
  if (state.conference && state.conferenceFollowHost) {
    console.info(
      `${LOG_PREFIX} conference follow: ImagingStudy-open → ensure IRA (no button)`
    );
    ensureSlicerLiveViewer(state, { reason: 'conference-follow' });
  }
  return true;
}

function extractActorKeywords(actor: unknown): string[] {
  if (actor == null) return [];
  if (typeof actor === 'string') {
    const keyword = actor.trim();
    return keyword ? [keyword] : [];
  }
  if (Array.isArray(actor)) {
    return actor.flatMap((entry) => extractActorKeywords(entry));
  }
  if (typeof actor === 'object') {
    const obj = actor as { id?: unknown; key?: unknown; name?: unknown };
    const candidate = obj.id || obj.key || obj.name;
    if (candidate == null) return [];
    const keyword = String(candidate).trim();
    return keyword ? [keyword] : [];
  }
  const keyword = String(actor).trim();
  return keyword ? [keyword] : [];
}

function syncOpenSampleId(state: AppState): void {
  if (!state.lastImagingStudyOpenContext.length) {
    state.openWorklistSampleId = null;
    return;
  }
  state.openWorklistSampleId =
    extractVolviewSampleId(state.lastImagingStudyOpenContext) || null;
}

function hubDef(state: AppState) {
  return getHubDefinitions()[state.hubKey];
}

export function hubEndpoint(state: AppState): string {
  return hubDef(state).hubEndpoint;
}

function spaResolveOpts(state: AppState): { hubOrigin: string | null } {
  return { hubOrigin: hubOriginFromEndpoint(hubEndpoint(state)) };
}

export function hubAdminUrl(state: AppState): string {
  const endpoint = hubEndpoint(state);
  return resolveHubAdminUrl(endpoint) || endpoint;
}

type PopupPlacement = {
  width: number;
  height: number;
  left: number;
  top: number;
};

/** Place a popup beside the worklist (left, then right, then below — never centered on it). */
function sidePopupPlacement(width: number, height: number): PopupPlacement {
  const gap = 16;
  const availLeft = Number(window.screen.availLeft) || 0;
  const availTop = Number(window.screen.availTop) || 0;
  const availW = window.screen.availWidth || window.screen.width;
  const availH = window.screen.availHeight || window.screen.height;
  const openerLeft = window.screenX ?? window.screenLeft ?? 0;
  const openerTop = window.screenY ?? window.screenTop ?? 0;
  const openerW = window.outerWidth || 800;
  const openerH = window.outerHeight || 600;

  let left = openerLeft - width - gap;
  let top = openerTop;
  if (left < availLeft) {
    left = openerLeft + openerW + gap;
  }
  if (left + width > availLeft + availW) {
    left = Math.min(
      Math.max(availLeft, openerLeft),
      availLeft + availW - width
    );
    top = openerTop + openerH + gap;
  }
  if (top + height > availTop + availH) {
    top = Math.max(availTop, availTop + availH - height);
  }
  left = Math.max(availLeft, Math.min(left, availLeft + availW - width));
  top = Math.max(availTop, Math.min(top, availTop + availH - height));
  return {
    width,
    height,
    left: Math.floor(left),
    top: Math.floor(top),
  };
}

function iraPopupPlacement(): PopupPlacement {
  // SlicerLive (IRA): ~1.6× wider and ~35% taller than the default viewer popup.
  return sidePopupPlacement(1280, 810);
}

function slicerMirrorPopupPlacement(): PopupPlacement {
  // Hub Mirror: 30% smaller than the IRA popup.
  return sidePopupPlacement(Math.round(1280 * 0.7), Math.round(810 * 0.7));
}

/**
 * DICOM SR popup placement — to the right of IRA (10% overlap) when IRA is open,
 * otherwise relative to this worklist window. Shared helper in @slicer-hub/client.
 */
function reportingPopupPlacement(): {
  width: number;
  height: number;
  left: number;
  top: number;
} {
  if (slicerLiveWindow && !slicerLiveWindow.closed) {
    try {
      const w = slicerLiveWindow.outerWidth || 0;
      const h = slicerLiveWindow.outerHeight || 0;
      if (w > 0 && h > 0) {
        return castReportingPopupPlacement({
          left: slicerLiveWindow.screenX ?? slicerLiveWindow.screenLeft ?? 0,
          top: slicerLiveWindow.screenY ?? slicerLiveWindow.screenTop ?? 0,
          width: w,
          height: h,
        });
      }
    } catch {
      /* cross-origin */
    }
  }
  return castReportingPopupPlacement();
}

function placePopupWindow(
  win: Window,
  place: { width: number; height: number; left: number; top: number }
): void {
  placeHubPopupWindow(win, place);
}

function placeSlicerLiveWindow(win: Window): void {
  placePopupWindow(win, iraPopupPlacement());
}

const REPORTING_WINDOW_NAME = HUB_REPORTING_WINDOW_NAME;
const CDA_WINDOW_NAME = HUB_CDA_WINDOW_NAME;
const AIRA_WINDOW_NAME = HUB_AIRA_WINDOW_NAME;
const CLASSROOM_WINDOW_NAME = HUB_CLASSROOM_WINDOW_NAME;

let slicerLiveWindow: Window | null = null;
let slicerMirrorWindow: Window | null = null;
let ohifWindow: Window | null = null;
let reportingWindow: Window | null = null;
let cdaWindow: Window | null = null;
let airaWindow: Window | null = null;
let classroomWindow: Window | null = null;

function iraWindowName(state: AppState): string {
  return `hubViewer-ira-${String(state.topic || 'anon').replace(/[^\w.-]+/g, '_')}`;
}

function ohifWindowName(state: AppState): string {
  return `hubViewer-ohif-${String(state.topic || 'anon').replace(/[^\w.-]+/g, '_')}`;
}

function hasOpenSlicerLive(): boolean {
  return Boolean(slicerLiveWindow && !slicerLiveWindow.closed);
}

/**
 * Focus an already-open IRA tab. Prefer our Window handle; otherwise reclaim by
 * the named hubViewer-ira-* window (no navigation).
 */
function focusExistingSlicerLiveWindow(state: AppState): boolean {
  if (slicerLiveWindow && !slicerLiveWindow.closed) {
    try {
      slicerLiveWindow.focus();
    } catch {
      /* ignore */
    }
    return true;
  }
  slicerLiveWindow = null;
  let existing: Window | null = null;
  try {
    existing = window.open('', iraWindowName(state));
  } catch {
    return false;
  }
  if (!existing || existing.closed) return false;
  try {
    const href = String(existing.location?.href || '');
    if (!href || href === 'about:blank') return false;
  } catch {
    // Cross-origin IRA tab — still focus if we got a handle.
  }
  try {
    existing.focus();
  } catch {
    /* ignore */
  }
  slicerLiveWindow = existing;
  return true;
}

/**
 * Focus an already-open OHIF tab (same named-tab pattern as IRA).
 */
function focusExistingOhifWindow(state: AppState): boolean {
  if (ohifWindow && !ohifWindow.closed) {
    try {
      ohifWindow.focus();
    } catch {
      /* ignore */
    }
    return true;
  }
  ohifWindow = null;
  let existing: Window | null = null;
  try {
    existing = window.open('', ohifWindowName(state));
  } catch {
    return false;
  }
  if (!existing || existing.closed) return false;
  try {
    const href = String(existing.location?.href || '');
    if (!href || href === 'about:blank') return false;
  } catch {
    // Cross-origin OHIF tab — still focus if we got a handle.
  }
  try {
    existing.focus();
  } catch {
    /* ignore */
  }
  ohifWindow = existing;
  return true;
}

function popupFeaturesFromPlacement(place: PopupPlacement): string {
  return [
    'popup',
    `width=${place.width}`,
    `height=${place.height}`,
    `left=${place.left}`,
    `top=${place.top}`,
  ].join(',');
}

function viewerPopupFeatures(kind: ViewerKind): string {
  const place =
    kind === 'reporting' || kind === 'cda' || kind === 'aira'
      ? reportingPopupPlacement()
      : kind === 'ira'
        ? iraPopupPlacement()
        : {
            width: 800,
            height: 600,
            left: Math.max(0, Math.floor((window.screen.width - 800) / 2)),
            top: Math.max(0, Math.floor((window.screen.height - 600) / 2)),
          };
  const parts = [popupFeaturesFromPlacement(place)];
  // Keep a Window handle for reporting / CDA / AIRA / IRA (needed for focus + resize).
  if (
    kind !== 'reporting' &&
    kind !== 'cda' &&
    kind !== 'aira' &&
    kind !== 'ira'
  ) {
    parts.push('noopener', 'noreferrer');
  }
  return parts.join(',');
}

/**
 * Focus DICOM SR only if this page already holds a live Window handle.
 * Used after segment growth (no user gesture for a fresh open).
 */
function focusExistingReportingWindow(): boolean {
  if (!reportingWindow || reportingWindow.closed) {
    reportingWindow = null;
    return false;
  }
  try {
    reportingWindow.focus();
  } catch {
    /* ignore */
  }
  return true;
}

/** Reclaim hubViewer-reporting by name (no navigation / no popup features). */
function reclaimReportingWindowByName(opts?: { focus?: boolean }): boolean {
  let existing: Window | null = null;
  try {
    existing = window.open('', REPORTING_WINDOW_NAME);
  } catch {
    return false;
  }
  if (!existing || existing.closed) return false;
  let blank = false;
  try {
    const href = String(existing.location?.href || '');
    blank = !href || href === 'about:blank';
  } catch {
    // Cross-origin reporting — still use the handle if we got one.
  }
  if (blank) {
    try {
      existing.close();
    } catch {
      /* ignore */
    }
    return false;
  }
  if (opts?.focus !== false) {
    try {
      existing.focus();
    } catch {
      /* ignore */
    }
  }
  reportingWindow = existing;
  return true;
}

function openReportingViewer(state: AppState): void {
  if (focusExistingReportingWindow()) return;

  // Already on this topic (e.g. opened from IRA) — focus if the named tab exists.
  if (hasConnectedReporting(state) && reclaimReportingWindowByName()) {
    return;
  }

  const url = new URL(
    resolveViewerUrls(undefined, spaResolveOpts(state)).reporting
  );
  if (state.topic) {
    url.searchParams.set('topic', state.topic);
  }
  const token = state.client?.getConnectionState?.()?.token?.trim();
  if (token) {
    url.searchParams.set('id-token', token);
  }
  applySpaParam(url);
  const place = reportingPopupPlacement();
  // One open() only — named window reuses an existing hubViewer-reporting if any.
  const win = window.open(
    url.toString(),
    REPORTING_WINDOW_NAME,
    viewerPopupFeatures('reporting')
  );
  if (!win) {
    console.warn(
      `${LOG_PREFIX} openEHR window.open blocked (popup blocker or no user gesture)`
    );
    showHubInfoToast(
      'Browser blocked opening openEHR — click openEHR or allow popups'
    );
    return;
  }
  reportingWindow = win;
  placePopupWindow(win, place);
}

/**
 * Auto-open the openEHR report after ImagingStudy-open when it is not already
 * open. Leaves an existing reporting window unfocused so the viewer can keep
 * the foreground.
 */
function ensureReportingViewer(
  state: AppState,
  opts?: { reason?: string }
): void {
  const reason = opts?.reason || 'open';
  if (!state.client || state.connection !== 'connected') {
    console.info(
      `${LOG_PREFIX} ensure openEHR skip (${reason}): not connected`
    );
    return;
  }
  if (reportingWindow && !reportingWindow.closed) {
    console.info(
      `${LOG_PREFIX} ensure openEHR skip (${reason}): already open`
    );
    return;
  }
  reportingWindow = null;
  if (
    hasConnectedReporting(state) &&
    reclaimReportingWindowByName({ focus: false })
  ) {
    console.info(
      `${LOG_PREFIX} ensure openEHR (${reason}): reclaimed existing tab`
    );
    return;
  }
  console.info(
    `${LOG_PREFIX} ensure openEHR launch (${reason}): opening reporting`
  );
  openReportingViewer(state);
}

function focusExistingCdaWindow(): boolean {
  if (!cdaWindow || cdaWindow.closed) {
    cdaWindow = null;
    return false;
  }
  try {
    cdaWindow.focus();
  } catch {
    /* ignore */
  }
  return true;
}

function reclaimCdaWindowByName(): boolean {
  let existing: Window | null = null;
  try {
    existing = window.open('', CDA_WINDOW_NAME);
  } catch {
    return false;
  }
  if (!existing || existing.closed) return false;
  let blank = false;
  try {
    const href = String(existing.location?.href || '');
    blank = !href || href === 'about:blank';
  } catch {
    // Cross-origin CDA window — still focus if we got a handle.
  }
  if (blank) {
    try {
      existing.close();
    } catch {
      /* ignore */
    }
    return false;
  }
  try {
    existing.focus();
  } catch {
    /* ignore */
  }
  cdaWindow = existing;
  return true;
}

function openCdaViewer(state: AppState): void {
  if (focusExistingCdaWindow()) return;

  // Already on this topic — focus only, never another popup.
  if (hasConnectedCda(state)) {
    reclaimCdaWindowByName();
    return;
  }

  const url = new URL(
    resolveViewerUrls(undefined, spaResolveOpts(state)).cda
  );
  url.searchParams.set('format', 'cda');
  if (state.topic) {
    url.searchParams.set('topic', state.topic);
  }
  const token = state.client?.getConnectionState?.()?.token?.trim();
  if (token) {
    url.searchParams.set('id-token', token);
  }
  applySpaParam(url);
  const place = reportingPopupPlacement();
  const win = window.open(
    url.toString(),
    CDA_WINDOW_NAME,
    viewerPopupFeatures('cda')
  );
  if (!win) return;
  cdaWindow = win;
  placePopupWindow(win, place);
}

function focusExistingAiraWindow(): boolean {
  if (!airaWindow || airaWindow.closed) {
    airaWindow = null;
    return false;
  }
  try {
    airaWindow.focus();
  } catch {
    /* ignore */
  }
  return true;
}

/** Reclaim hubViewer-aira by name (no navigation / no popup features). */
function reclaimAiraWindowByName(): boolean {
  let existing: Window | null = null;
  try {
    existing = window.open('', AIRA_WINDOW_NAME);
  } catch {
    return false;
  }
  if (!existing || existing.closed) return false;
  let blank = false;
  try {
    const href = String(existing.location?.href || '');
    blank = !href || href === 'about:blank';
  } catch {
    // Cross-origin AIRA — still focus if we got a handle.
  }
  if (blank) {
    try {
      existing.close();
    } catch {
      /* ignore */
    }
    return false;
  }
  try {
    existing.focus();
  } catch {
    /* ignore */
  }
  airaWindow = existing;
  return true;
}

function openAiraViewer(state: AppState): void {
  if (focusExistingAiraWindow()) return;

  if (hasConnectedAira(state)) {
    reclaimAiraWindowByName();
    return;
  }

  const url = new URL(resolveViewerUrls(undefined, spaResolveOpts(state)).aira);
  if (state.topic) {
    url.searchParams.set('topic', state.topic);
  }
  const token = state.client?.getConnectionState?.()?.token?.trim();
  if (token) {
    url.searchParams.set('id-token', token);
  }
  applySpaParam(url);
  const place = reportingPopupPlacement();
  const win = window.open(
    url.toString(),
    AIRA_WINDOW_NAME,
    viewerPopupFeatures('aira')
  );
  if (!win) return;
  airaWindow = win;
  placePopupWindow(win, place);
}

function focusExistingClassroomWindow(): boolean {
  if (!classroomWindow || classroomWindow.closed) {
    classroomWindow = null;
    return false;
  }
  try {
    classroomWindow.focus();
  } catch {
    /* ignore */
  }
  return true;
}

/** Tablets / touch UIs: same-tab navigation avoids blocked window.open / popups. */
function classroomOpenTarget(): '_blank' | '_self' {
  try {
    if (window.matchMedia('(pointer: coarse)').matches) return '_self';
  } catch {
    /* ignore */
  }
  return '_blank';
}

function classroomViewerUrl(state: AppState): URL {
  const url = new URL(
    resolveViewerUrls(undefined, spaResolveOpts(state)).classroom
  );
  if (state.topic) {
    url.searchParams.set('topic', state.topic);
  }
  const token = state.client?.getConnectionState?.()?.token?.trim();
  if (token) {
    url.searchParams.set('id-token', token);
  }
  applySpaParam(url);
  return url;
}

/**
 * Keep the Anatomical Planes control as a real &lt;a href&gt; so browsers
 * (especially iPad Safari) treat open as a user link navigation, not a popup.
 * Desktop uses the shared Classroom window name so the browser reuses one tab
 * without probing via window.open('', name) (which triggers popup blockers).
 */
export function syncClassroomOpenLink(
  state: AppState | undefined,
  enabled: boolean
): void {
  const link = document.getElementById(
    'openSt444Btn'
  ) as HTMLAnchorElement | null;
  if (!link || link.tagName !== 'A') return;

  const title = t('chrome:anatomicalPlanes');
  link.title = enabled ? title : VIEWER_OPEN_TITLE_DISABLED;
  link.setAttribute('aria-disabled', enabled ? 'false' : 'true');

  if (!enabled) {
    link.href = '#';
    link.removeAttribute('target');
    link.removeAttribute('rel');
    link.tabIndex = -1;
    return;
  }

  link.removeAttribute('tabindex');
  const url = state
    ? classroomViewerUrl(state)
    : applySpaParam(new URL(resolveViewerUrls().classroom));
  link.href = url.toString();
  const target = classroomOpenTarget();
  if (target === '_self') {
    link.target = '_self';
    link.removeAttribute('rel');
  } else {
    link.target = CLASSROOM_WINDOW_NAME;
    link.rel = 'noreferrer';
  }
}

/**
 * Desktop: focus Classroom only when this page already holds a live Window
 * handle. Never probe with window.open('', name) — that steals the gesture
 * and trips popup blockers when Classroom is hub-connected but the tab is gone.
 */
function tryFocusClassroomWindow(_state: AppState): boolean {
  if (classroomOpenTarget() === '_self') return false;
  return focusExistingClassroomWindow();
}

/** Navigate to Classroom using the same URL/target as the worklist &lt;a&gt;. */
function navigateClassroomUrl(url: URL): void {
  const target = classroomOpenTarget();
  if (target === '_self') {
    window.location.assign(url.toString());
    return;
  }
  const a = document.createElement('a');
  a.href = url.toString();
  a.target = CLASSROOM_WINDOW_NAME;
  a.rel = 'noreferrer';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function openClassroomViewer(state: AppState): void {
  syncClassroomOpenLink(state, true);
  if (tryFocusClassroomWindow(state)) return;

  const url = classroomViewerUrl(state);
  // User-gesture path: open/reuse the named Classroom tab (real URL, not '').
  if (classroomOpenTarget() === '_blank') {
    const win = window.open(url.toString(), CLASSROOM_WINDOW_NAME);
    if (win) {
      classroomWindow = win;
      try {
        win.focus();
      } catch {
        /* ignore */
      }
      return;
    }
  }
  navigateClassroomUrl(url);
}

/**
 * Click handler for the Classroom &lt;a&gt;: focus a live handle when we have one;
 * otherwise open/reuse the named Classroom window under this user gesture.
 */
export function handleClassroomOpenClick(
  state: AppState,
  ev: Event
): void {
  const link = ev.currentTarget as HTMLAnchorElement | null;
  if (!link || link.tagName !== 'A') return;
  if (link.getAttribute('aria-disabled') === 'true') {
    ev.preventDefault();
    return;
  }
  syncClassroomOpenLink(state, true);
  if (tryFocusClassroomWindow(state)) {
    ev.preventDefault();
    return;
  }
  if (classroomOpenTarget() === '_blank') {
    ev.preventDefault();
    const url = classroomViewerUrl(state);
    const win = window.open(url.toString(), CLASSROOM_WINDOW_NAME);
    if (win) {
      classroomWindow = win;
      try {
        win.focus();
      } catch {
        /* ignore */
      }
      return;
    }
    navigateClassroomUrl(url);
    return;
  }
  // Coarse pointers: default &lt;a target=_self&gt; navigation.
}

export function openHubViewer(state: AppState, kind: ViewerKind): boolean {
  if (kind === 'reporting') {
    openReportingViewer(state);
    return true;
  }
  if (kind === 'cda') {
    openCdaViewer(state);
    return true;
  }
  if (kind === 'aira') {
    openAiraViewer(state);
    return true;
  }
  if (kind === 'classroom') {
    openClassroomViewer(state);
    return true;
  }
  const url = new URL(resolveViewerUrls(undefined, spaResolveOpts(state))[kind]);
  if (state.topic) {
    url.searchParams.set('topic', state.topic);
  }
  const token = state.client?.getConnectionState?.()?.token?.trim();
  if (token) {
    url.searchParams.set('id-token', token);
  }
  applySpaParam(url);
  if (kind === 'ira' && state.conference) {
    if (state.conferenceFollowChoice === false) {
      url.searchParams.set('followHost', '0');
    } else if (state.conferenceFollowHost) {
      url.searchParams.set('followHost', '1');
    }
  }
  // IRA / OHIF: normal browser tab (no popup features). Named per Hub topic so
  // two worklist users in the same browser each keep their own viewer tab.
  if (kind === 'ira') {
    if (focusExistingSlicerLiveWindow(state)) return true;
    const iraName = iraWindowName(state);
    const win = window.open(url.toString(), iraName);
    if (win) {
      slicerLiveWindow = win;
      try {
        win.focus();
      } catch {
        /* ignore */
      }
      return true;
    }
    console.warn(
      `${LOG_PREFIX} IRA window.open blocked (popup blocker or no user gesture)`
    );
    showHubInfoToast(
      'Browser blocked opening SlicerLive — click SlicerLive or allow popups'
    );
    return false;
  }
  if (kind === 'ohif') {
    url.searchParams.set('lng', appLocaleToOhifLng(resolveStoredLocale()));
    if (focusExistingOhifWindow(state)) return true;
    const win = window.open(url.toString(), ohifWindowName(state));
    if (win) {
      ohifWindow = win;
      try {
        win.focus();
      } catch {
        /* ignore */
      }
      return true;
    }
    console.warn(
      `${LOG_PREFIX} OHIF window.open blocked (popup blocker or no user gesture)`
    );
    showHubInfoToast(
      'Browser blocked opening OHIF — click OHIF or allow popups'
    );
    return false;
  }
  window.open(
    url.toString(),
    `hubViewer-${kind}`,
    viewerPopupFeatures(kind)
  );
  return true;
}

/**
 * Open slicer-mirror LiveScene stream when 3D Slicer Image Display is connected.
 * LiveSync rides Hub scene-update; bulk via hub ImagingStudy-open payloads.
 */
export function openSlicerMirrorViewer(state: AppState): void {
  if (state.connection !== 'connected' || !state.client) {
    console.warn(`${LOG_PREFIX} slicer-mirror skipped: not connected`);
    return;
  }
  if (!hasConnectedThreeDSlicer(state)) {
    console.warn(`${LOG_PREFIX} slicer-mirror skipped: 3D Slicer not connected`);
    return;
  }
  const url = new URL(resolveSlicerMirrorUrl(undefined, spaResolveOpts(state)));
  if (state.topic) {
    url.searchParams.set('topic', state.topic);
  }
  const token = state.client.getConnectionState?.()?.token?.trim();
  if (token) {
    url.searchParams.set('id-token', token);
  }
  applySpaParam(url);
  const place = slicerMirrorPopupPlacement();
  const win = window.open(
    url.toString(),
    'hubViewer-slicer-mirror',
    popupFeaturesFromPlacement(place)
  );
  if (win) {
    slicerMirrorWindow = win;
    placePopupWindow(win, place);
  }
}

function contextHasSegRole(context: unknown[]): boolean {
  for (const item of context) {
    if (!item || typeof item !== 'object') continue;
    const row = item as { key?: unknown; resource?: unknown };
    if (String(row.key || '').toLowerCase() !== 'files') continue;
    const resource = row.resource;
    if (!resource || typeof resource !== 'object') continue;
    const files = (resource as { files?: unknown }).files;
    if (!Array.isArray(files)) continue;
    for (const file of files) {
      if (!file || typeof file !== 'object') continue;
      const role = String((file as { role?: unknown }).role || '')
        .trim()
        .toLowerCase();
      const label = String((file as { label?: unknown }).label || '')
        .trim()
        .toUpperCase();
      const name = String((file as { fileName?: unknown }).fileName || '')
        .trim()
        .toLowerCase();
      if (role === 'seg' || label === 'SEG' || name.includes('.seg.dcm')) {
        return true;
      }
    }
  }
  return false;
}

function webxrWindowName(state: AppState): string {
  const topic = String(state.topic || '')
    .trim()
    .replace(/[^\w.-]+/g, '_');
  return topic ? `hubViewer-webxr-${topic}` : 'hubViewer-webxr';
}

/**
 * Open Hub WebXR mesh client with topic/token. If a study with SEG is already
 * open, re-publish imagingstudy-open so a late WebXR tab receives it.
 */
export function openWebxrViewer(state: AppState): void {
  if (state.connection !== 'connected' || !state.client) {
    console.warn(`${LOG_PREFIX} WebXR skipped: not connected`);
    return;
  }
  const url = new URL(resolveWebxrUrl(undefined, spaResolveOpts(state)));
  if (state.topic) {
    url.searchParams.set('topic', state.topic);
  }
  const token = state.client.getConnectionState?.()?.token?.trim();
  if (token) {
    url.searchParams.set('id-token', token);
  }
  applySpaParam(url);
  const win = window.open(url.toString(), webxrWindowName(state));
  if (win) {
    try {
      win.focus();
    } catch {
      /* ignore */
    }
  } else {
    console.warn(
      `${LOG_PREFIX} WebXR window.open blocked (popup blocker or no user gesture)`
    );
    showHubInfoToast(
      'Browser blocked opening WebXR — click WebXR or allow popups'
    );
  }

  const context = state.lastImagingStudyOpenContext;
  if (context.length && contextHasSegRole(context)) {
    void publishImagingStudyOpen(state, cloneContextArray(context)).then(
      (ok) => {
        if (!ok) {
          console.warn(
            `${LOG_PREFIX} WebXR late-join imagingstudy-open republish failed`
          );
        }
      }
    );
  }
}

/**
 * Auto-open IRA (Viewers → SlicerLive) after ImagingStudy-open when no image
 * display is already active. Skips when desktop 3D Slicer ID is connected.
 * If IRA is already connected or its tab is open, focus that tab.
 * @returns true if IRA is already available or a tab was opened/focused
 */
export function ensureSlicerLiveViewer(
  state: AppState,
  opts?: { reason?: string }
): boolean {
  const reason = opts?.reason || 'open';
  if (!state.client) {
    console.info(`${LOG_PREFIX} ensure IRA skip (${reason}): not connected`);
    return false;
  }
  if (hasConnectedThreeDSlicer(state)) {
    console.info(
      `${LOG_PREFIX} ensure IRA skip (${reason}): 3D Slicer ID connected`
    );
    return true;
  }
  if (hasConnectedIra(state) || hasOpenSlicerLive()) {
    if (focusExistingSlicerLiveWindow(state)) {
      console.info(
        `${LOG_PREFIX} ensure IRA (${reason}): focus existing SlicerLive tab`
      );
      return true;
    }
    // Presence says IRA is on-topic but we have no Window handle — open/focus by name.
    console.info(
      `${LOG_PREFIX} ensure IRA (${reason}): reclaim/open SlicerLive tab`
    );
    return openHubViewer(state, 'ira');
  }
  console.info(
    `${LOG_PREFIX} ensure IRA launch (${reason}): opening SlicerLive tab`
  );
  return openHubViewer(state, 'ira');
}

/** CT / MR / PT follow the default-viewer preference; all other modalities use OHIF. */
function isVolumeModality(modality: unknown): boolean {
  const tokens = Array.isArray(modality) ? modality : [modality];
  return tokens.some((t) => {
    let m = String(t || '')
      .trim()
      .toUpperCase();
    if (m === 'MRI') m = 'MR';
    if (m === 'PET') m = 'PT';
    return m === 'CT' || m === 'MR' || m === 'PT';
  });
}

type ViewerSampleHint = {
  modalities?: string[];
  segroulette?: { m?: string };
  organization?: string;
  scene?: unknown;
  format?: string;
};

function sampleModalities(sample: ViewerSampleHint): unknown {
  if (Array.isArray(sample.modalities) && sample.modalities.length) {
    return sample.modalities;
  }
  return sample.segroulette?.m;
}

function sampleIsSlicerScene(sample: ViewerSampleHint): boolean {
  if (isSlicerSceneSample(sample as WorklistSample)) return true;
  if (liveSceneDocFromSample(sample as WorklistSample)) return true;
  const format = String(sample.format || '')
    .trim()
    .toLowerCase();
  return format === 'livescene' || format === 'live scene';
}

function sampleIsNifti(sample: ViewerSampleHint): boolean {
  const format = String(sample.format || '')
    .trim()
    .toLowerCase();
  return format === 'nifti' || format.startsWith('nifti');
}

/**
 * Auto-open after ImagingStudy-open:
 * Slicer scenes / NIfTI → SlicerLive; CT/MR/PT → defaultViewer preference; else → OHIF.
 */
function ensureViewerAfterOpen(
  state: AppState,
  sampleOrModality: ViewerSampleHint | string | null | undefined,
  opts?: { reason?: string }
): boolean {
  const reason = opts?.reason || 'open';
  if (sampleOrModality && typeof sampleOrModality === 'object') {
    if (sampleIsSlicerScene(sampleOrModality)) {
      console.info(
        `${LOG_PREFIX} ensure SlicerLive (${reason}): Slicer scene → IRA only`
      );
      return ensureSlicerLiveViewer(state, opts);
    }
    if (sampleIsNifti(sampleOrModality)) {
      console.info(
        `${LOG_PREFIX} ensure SlicerLive (${reason}): NIfTI → SlicerLive`
      );
      return ensureSlicerLiveViewer(state, opts);
    }
    if (isVolumeModality(sampleModalities(sampleOrModality))) {
      return openDefaultVolumeViewer(state, reason, opts);
    }
    console.info(
      `${LOG_PREFIX} ensure OHIF (${reason}): non-volume modality → OHIF`
    );
    return openHubViewer(state, 'ohif');
  }
  if (isVolumeModality(sampleOrModality)) {
    return openDefaultVolumeViewer(state, reason, opts);
  }
  console.info(
    `${LOG_PREFIX} ensure OHIF (${reason}): non-volume modality → OHIF`
  );
  return openHubViewer(state, 'ohif');
}

function openDefaultVolumeViewer(
  state: AppState,
  reason: string,
  opts?: { reason?: string }
): boolean {
  const preferred = getDefaultViewer();
  if (preferred === 'slicerlive') {
    console.info(
      `${LOG_PREFIX} ensure SlicerLive (${reason}): CT/MR/PT + defaultViewer=slicerlive`
    );
    return ensureSlicerLiveViewer(state, opts);
  }
  if (preferred === 'slim') {
    console.info(
      `${LOG_PREFIX} ensure Slim (${reason}): CT/MR/PT + defaultViewer=slim`
    );
    return openHubViewer(state, 'slim');
  }
  console.info(
    `${LOG_PREFIX} ensure OHIF (${reason}): CT/MR/PT + defaultViewer=ohif`
  );
  return openHubViewer(state, 'ohif');
}

export function setViewerButtonsEnabled(
  enabled: boolean,
  state?: AppState
): void {
  const infoServers = INFERENCE_SERVERS;
  const inferenceTitles = new Map(
    infoServers.map((server) => [
      server.worklistButtonId,
      inferenceServerInfoText(server),
    ])
  );
  const inferenceButtonIds = new Set(
    infoServers.map((server) => server.worklistButtonId)
  );
  const buttons: Array<{ id: string; title: string }> = [
    { id: 'openReportingBtn', title: VIEWER_OPEN_TITLE_REPORTING },
    { id: 'openCdaBtn', title: VIEWER_OPEN_TITLE_CDA },
    { id: 'openAiraBtn', title: VIEWER_OPEN_TITLE_AIRA },
    { id: 'openSt444Btn', title: t('chrome:anatomicalPlanes') },
    { id: 'openSlicerBtn', title: VIEWER_OPEN_TITLE_SLICER },
    { id: 'openSlicerMirrorBtn', title: VIEWER_OPEN_TITLE_SLICER_MIRROR },
    { id: 'openWebxrBtn', title: VIEWER_OPEN_TITLE_WEBXR },
    { id: 'openIraBtn', title: VIEWER_OPEN_TITLE_IRA },
    { id: 'openOhifBtn', title: VIEWER_OPEN_TITLE_OHIF },
    { id: 'openSlimBtn', title: 'Slim' },
    { id: 'openSceneviewsBtn', title: VIEWER_OPEN_TITLE_SCENEVIEWS },
    ...infoServers.map((server) => ({
      id: server.worklistButtonId,
      title: inferenceTitles.get(server.worklistButtonId) || server.title,
    })),
    { id: 'openSegrouletteBtn', title: VIEWER_OPEN_TITLE_SEGROULETTE },
    { id: 'endConferenceBtn', title: conferenceStrings().endConference },
    { id: 'startConferenceBtn', title: conferenceStrings().conferencing },
    {
      id: 'openEvidenceCreatorsIconBtn',
      title: 'Evidence Creators',
    },
  ];
  const unavailable: Array<{ id: string; title: string }> = [
    { id: 'openFhirDrBtn', title: 'Not available yet' },
    { id: 'openHl7OruBtn', title: 'Not available yet' },
    { id: 'openOsirixBtn', title: 'OsiriX' },
  ];
  for (const { id, title } of unavailable) {
    const btn = document.getElementById(id) as HTMLButtonElement | null;
    if (!btn) continue;
    btn.disabled = true;
    btn.setAttribute('disabled', '');
    btn.title = title;
  }
  const slicerOn = Boolean(state && hasConnectedThreeDSlicer(state));
  const slicerMirrorOn = Boolean(state && hasConnectedSlicerMirror(state));
  const slicerCanOpen = enabled && slicerOn;
  for (const { id, title } of buttons) {
    if (id === 'openSt444Btn') {
      syncClassroomOpenLink(state, enabled);
      continue;
    }
    const btn = document.getElementById(id) as HTMLButtonElement | null;
    if (!btn) continue;
    if (
      id === 'openEvidenceCreatorsIconBtn' ||
      inferenceButtonIds.has(id)
    ) {
      // Info dialog only — always clickable (status lives in tooltip / modal chrome).
      btn.disabled = false;
      btn.removeAttribute('disabled');
      btn.title = title;
      continue;
    }
    if (id === 'openOhifBtn') {
      btn.classList.remove('wl-viewer-btn-inert');
    }
    if (id === 'openSlicerBtn') {
      setSlicerDependentViewerButton(
        id,
        slicerCanOpen,
        openSlicerButtonTitle(enabled, slicerOn)
      );
      continue;
    }
    if (id === 'openSlicerMirrorBtn') {
      setSlicerDependentViewerButton(
        id,
        slicerCanOpen,
        openSlicerMirrorButtonTitle(enabled, slicerOn, slicerMirrorOn)
      );
      continue;
    }
    if (id === 'endConferenceBtn' || id === 'startConferenceBtn') {
      // Visibility follows conference state; only toggle enabled here.
      btn.disabled = !enabled || btn.hidden;
      if (enabled && !btn.hidden) {
        btn.removeAttribute('disabled');
        btn.title = title;
      }
      continue;
    }
    btn.disabled = !enabled;
    if (enabled) {
      btn.removeAttribute('disabled');
    }
    btn.title = enabled ? title : VIEWER_OPEN_TITLE_DISABLED;
  }
  if (state) updateConnectedAppButtons(state);
}

async function syncStoredUserNameWithHub(state: AppState): Promise<void> {
  const endpoint = hubEndpoint(state);
  const currentOrigin = hubOriginFromEndpoint(endpoint) || '';
  const currentStartedAt = await fetchHubStartedAt(endpoint);
  if (currentStartedAt) state.hubStartedAt = currentStartedAt;

  const storedUser = getStoredUserName();
  if (!storedUser) return;

  const storedStartedAt = getStoredUserHubStartedAt();
  const storedOrigin = getStoredUserHubOrigin();
  const hubRestarted =
    Boolean(currentStartedAt && storedStartedAt) &&
    storedStartedAt !== currentStartedAt;
  const hubChanged =
    Boolean(storedOrigin && currentOrigin) && storedOrigin !== currentOrigin;
  const missingHubBinding =
    Boolean(currentStartedAt) && (!storedStartedAt || !storedOrigin);

  if (hubRestarted || hubChanged || missingHubBinding) {
    console.info(
      `${LOG_PREFIX} discarding stored user name (hub restarted or changed)`
    );
    clearStoredUserName();
    state.userName = '';
    state.client?.setUserName('');
  }
}

function buildWorklistStatusResponseData(
  state: AppState
): Record<string, unknown> {
  const clientWindow = {
    left: Math.floor(window.screenX ?? window.screenLeft ?? 0),
    top: Math.floor(window.screenY ?? window.screenTop ?? 0),
    width: Math.floor(window.outerWidth || 800),
    height: Math.floor(window.outerHeight || 600),
  };
  if (state.lastImagingStudyOpenContext.length) {
    return {
      'context.type': 'ImagingStudy',
      context: cloneContextArray(state.lastImagingStudyOpenContext),
      clientWindow,
    };
  }
  return {
    ...EMPTY_CAST_CONTEXT,
    clientWindow,
  };
}

function handleIncomingStatusRequest(
  state: AppState,
  message: Record<string, unknown>
): boolean {
  const event = message?.event as
    | { 'hub.event'?: string; context?: Record<string, unknown>; 'hub.topic'?: string }
    | undefined;
  if (!event || !isRequestEvent(getHubEventLower(event))) return false;

  const context =
    event.context && typeof event.context === 'object' ? event.context : {};
  const correlationId = context.id;
  if (typeof correlationId !== 'string' || !correlationId) return false;

  const requestedTargets = extractActorKeywords(message['target.actor']);
  if (
    requestedTargets.length > 0 &&
    !requestedTargets.includes('*') &&
    !requestedTargets.includes(WORKLIST_ACTOR)
  ) {
    return false;
  }

  if (String(context.dataType || '').toUpperCase() !== 'STATUS') return false;

  markConnectedApp(state, message);

  state.client?.sendHubRequestResponse(
    correlationId,
    'STATUS',
    buildWorklistStatusResponseData(state),
    event['hub.topic']
  );
  return true;
}

function handleSubscriptionRemoved(
  state: AppState,
  message: Record<string, unknown>
): boolean {
  const event = message?.event as { 'hub.event'?: string } | undefined;
  if (!event || getHubEventLower(event) !== 'subscription-removed') {
    return false;
  }
  return removeConnectedApp(state, message);
}

/** Focus DICOM SR when Image Display publishes more segments (opener can focus popup). */
function handleStructureReportUpdate(
  _state: AppState,
  message: Record<string, unknown>
): boolean {
  const event = message?.event as { 'hub.event'?: string } | undefined;
  if (getHubEventLower(event) !== DICOMSR_UPDATE) return false;
  focusExistingReportingWindow();
  return true;
}

function ensureClient(state: AppState, recreate = false) {
  if (!state.client || recreate) {
    state.client?.close();
    if (recreate) clearConnectedApps(state);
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
        productVersion: '1.0',
        actors: [WORKLIST_ACTOR],
        topic: state.topic,
        events: SUBSCRIBE_EVENTS,
        lease: 7200,
        defaultTargetActor: '*',
        userName:
          String(state.userName || '').trim() ||
          getStoredUserName() ||
          undefined,
      },
      {
        callbackUrl: `${window.location.origin}/castCallback`,
        autoReconnect: true,
      }
    );

    state.client.onMessage((message: Record<string, unknown>) => {
      if (handleSubscriptionRemoved(state, message)) return;
      if (handleStructureReportUpdate(state, message)) return;
      if (handleConferenceHubEvent(state, message)) return;
      if (handleImagingStudyMessage(state, message)) return;
      handleIncomingStatusRequest(state, message);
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
  const bootUserName =
    String(state.userName || '').trim() || getStoredUserName();
  state.client.setUserName(bootUserName || '');
  return state.client;
}

let idcSegLoadPromise: Promise<void> | null = null;
let idcSegCatalogLoaded = false;

/** Load SegRoulette catalog into the worklist once (org: IDC segmentations). */
export async function ensureIdcSegmentationsLoaded(
  state: AppState,
  onStatus?: (msg: string) => void
): Promise<void> {
  if (idcSegCatalogLoaded) return;
  if (idcSegLoadPromise) return idcSegLoadPromise;
  idcSegLoadPromise = (async () => {
    onStatus?.('Loading IDC segmentations…');
    try {
      const samples = await loadIdcSegmentationStudies();
      state.allStudies = replaceIdcSegmentationStudies(state.allStudies, samples);
      idcSegCatalogLoaded = true;
      notifyWorklist(state);
      onStatus?.(
        `IDC segmentations · ${samples.length.toLocaleString()} studies`
      );
      console.info(
        `${LOG_PREFIX} loaded IDC segmentations`,
        samples.length,
        WORKLIST_ORG_IDC_SEG
      );
    } catch (err) {
      idcSegLoadPromise = null;
      onStatus?.(
        err instanceof Error
          ? err.message
          : 'Failed to load IDC segmentations'
      );
      throw err;
    }
  })();
  return idcSegLoadPromise;
}

let idcWsiLoadPromise: Promise<void> | null = null;
let idcWsiLoaded = false;

/** Load builtin IDC whole-slide imaging studies once (org: idc-wsi). */
export async function ensureIdcWsiLoaded(
  state: AppState,
  onStatus?: (msg: string) => void
): Promise<void> {
  if (idcWsiLoaded) return;
  if (idcWsiLoadPromise) return idcWsiLoadPromise;
  idcWsiLoadPromise = (async () => {
    onStatus?.('Loading IDC Whole Slide Imaging…');
    try {
      const samples = await loadIdcWsiStudies();
      state.allStudies = replaceIdcWsiStudies(state.allStudies, samples);
      idcWsiLoaded = true;
      notifyWorklist(state);
      onStatus?.(
        `IDC Whole Slide Imaging · ${samples.length.toLocaleString()} studies`
      );
      console.info(
        `${LOG_PREFIX} loaded IDC WSI`,
        samples.length,
        WORKLIST_ORG_IDC_WSI
      );
    } catch (err) {
      idcWsiLoadPromise = null;
      onStatus?.(
        err instanceof Error
          ? err.message
          : 'Failed to load IDC Whole Slide Imaging'
      );
      throw err;
    }
  })();
  return idcWsiLoadPromise;
}

let slicerScenesLoadPromise: Promise<void> | null = null;
let slicerScenesLoaded = false;

/** Load builtin SlicerLive scene studies once (org: slicer-scenes). */
export async function ensureSlicerScenesLoaded(
  state: AppState,
  onStatus?: (msg: string) => void
): Promise<void> {
  if (slicerScenesLoaded) return;
  if (slicerScenesLoadPromise) return slicerScenesLoadPromise;
  slicerScenesLoadPromise = (async () => {
    onStatus?.('Loading Slicer scenes…');
    try {
      const samples = await loadSlicerSceneStudies();
      state.allStudies = replaceSlicerSceneStudies(state.allStudies, samples);
      slicerScenesLoaded = true;
      notifyWorklist(state);
      onStatus?.(
        `Slicer scenes · ${samples.length.toLocaleString()} studies`
      );
      console.info(
        `${LOG_PREFIX} loaded Slicer scenes`,
        samples.length,
        WORKLIST_ORG_SLICER_SCENES
      );
    } catch (err) {
      slicerScenesLoadPromise = null;
      onStatus?.(
        err instanceof Error ? err.message : 'Failed to load Slicer scenes'
      );
      throw err;
    }
  })();
  return slicerScenesLoadPromise;
}

let cbctDentalLoadPromise: Promise<void> | null = null;
let cbctDentalLoaded = false;

/** Load builtin CBCT Dental studies once (org: cbct-dental). */
export async function ensureCbctDentalLoaded(
  state: AppState,
  onStatus?: (msg: string) => void
): Promise<void> {
  if (cbctDentalLoaded) return;
  if (cbctDentalLoadPromise) return cbctDentalLoadPromise;
  cbctDentalLoadPromise = (async () => {
    onStatus?.('Loading CBCT Dental…');
    try {
      const samples = await loadCbctDentalStudies();
      state.allStudies = replaceCbctDentalStudies(state.allStudies, samples);
      cbctDentalLoaded = true;
      notifyWorklist(state);
      onStatus?.(
        `CBCT Dental · ${samples.length.toLocaleString()} studies`
      );
      console.info(
        `${LOG_PREFIX} loaded CBCT Dental`,
        samples.length,
        WORKLIST_ORG_CBCT_DENTAL
      );
    } catch (err) {
      cbctDentalLoadPromise = null;
      onStatus?.(
        err instanceof Error ? err.message : 'Failed to load CBCT Dental'
      );
      throw err;
    }
  })();
  return cbctDentalLoadPromise;
}

let openehrLoadPromise: Promise<void> | null = null;
let openehrLoaded = false;

/** Load builtin openEHR demo studies once (org: openehr). */
export async function ensureOpenehrLoaded(
  state: AppState,
  onStatus?: (msg: string) => void
): Promise<void> {
  if (openehrLoaded) return;
  if (openehrLoadPromise) return openehrLoadPromise;
  openehrLoadPromise = (async () => {
    onStatus?.('Loading openEHR…');
    try {
      const samples = await loadOpenehrStudies();
      state.allStudies = replaceOpenehrStudies(state.allStudies, samples);
      openehrLoaded = true;
      notifyWorklist(state);
      onStatus?.(
        `openEHR · ${samples.length.toLocaleString()} studies`
      );
      console.info(
        `${LOG_PREFIX} loaded openEHR`,
        samples.length,
        WORKLIST_ORG_OPENEHR
      );
    } catch (err) {
      openehrLoadPromise = null;
      onStatus?.(
        err instanceof Error ? err.message : 'Failed to load openEHR'
      );
      throw err;
    }
  })();
  return openehrLoadPromise;
}

let txrvLoadPromise: Promise<void> | null = null;
let txrvLoaded = false;

/** Load builtin TorchXRayVision CXR studies once (org: torchxrayvision). */
export async function ensureTxrvLoaded(
  state: AppState,
  onStatus?: (msg: string) => void
): Promise<void> {
  if (txrvLoaded) return;
  if (txrvLoadPromise) return txrvLoadPromise;
  txrvLoadPromise = (async () => {
    onStatus?.('Loading TorchXRayVision…');
    try {
      const samples = await loadTxrvStudies();
      state.allStudies = replaceTxrvStudies(state.allStudies, samples);
      txrvLoaded = true;
      notifyWorklist(state);
      onStatus?.(
        `TorchXRayVision · ${samples.length.toLocaleString()} studies`
      );
      console.info(
        `${LOG_PREFIX} loaded TorchXRayVision`,
        samples.length,
        WORKLIST_ORG_TXRV
      );
    } catch (err) {
      txrvLoadPromise = null;
      onStatus?.(
        err instanceof Error
          ? err.message
          : 'Failed to load TorchXRayVision'
      );
      throw err;
    }
  })();
  return txrvLoadPromise;
}

let flexrayLoadPromise: Promise<void> | null = null;
let flexrayLoaded = false;

/** Load builtin FleXray CR/DX studies once (org: flexray). */
export async function ensureFlexrayLoaded(
  state: AppState,
  onStatus?: (msg: string) => void
): Promise<void> {
  if (flexrayLoaded) return;
  if (flexrayLoadPromise) return flexrayLoadPromise;
  flexrayLoadPromise = (async () => {
    onStatus?.('Loading FleXray…');
    try {
      const samples = await loadFlexrayStudies();
      state.allStudies = replaceFlexrayStudies(state.allStudies, samples);
      flexrayLoaded = true;
      notifyWorklist(state);
      onStatus?.(
        `FleXray · ${samples.length.toLocaleString()} studies`
      );
      console.info(
        `${LOG_PREFIX} loaded FleXray`,
        samples.length,
        WORKLIST_ORG_FLEXRAY
      );
    } catch (err) {
      flexrayLoadPromise = null;
      onStatus?.(
        err instanceof Error ? err.message : 'Failed to load FleXray'
      );
      throw err;
    }
  })();
  return flexrayLoadPromise;
}

let vox2SegLamLoadPromise: Promise<void> | null = null;
let vox2SegLamLoaded = false;

/** Load builtin Vox2SegLAM T1 MRI studies once (org: vox2seglam). */
export async function ensureVox2SegLamLoaded(
  state: AppState,
  onStatus?: (msg: string) => void
): Promise<void> {
  if (vox2SegLamLoaded) return;
  if (vox2SegLamLoadPromise) return vox2SegLamLoadPromise;
  vox2SegLamLoadPromise = (async () => {
    onStatus?.('Loading Vox2SegLAM…');
    try {
      const samples = await loadVox2SegLamStudies();
      state.allStudies = replaceVox2SegLamStudies(state.allStudies, samples);
      vox2SegLamLoaded = true;
      notifyWorklist(state);
      onStatus?.(
        `Vox2SegLAM · ${samples.length.toLocaleString()} studies`
      );
      console.info(
        `${LOG_PREFIX} loaded Vox2SegLAM`,
        samples.length,
        WORKLIST_ORG_VOX2SEGLAM
      );
    } catch (err) {
      vox2SegLamLoadPromise = null;
      onStatus?.(
        err instanceof Error ? err.message : 'Failed to load Vox2SegLAM'
      );
      throw err;
    }
  })();
  return vox2SegLamLoadPromise;
}

function buildPublishPayload(
  state: AppState,
  hubEvent: string,
  context: unknown[]
) {
  return {
    event: {
      'hub.topic': state.topic,
      'hub.event': hubEvent,
      context,
    },
    actor: WORKLIST_ACTOR,
    // Fan out to all topic subscribers (Image Displays and Reporting client).
    'target.actor': '*',
    'target.product.name': '*',
  };
}

async function publishImagingStudyOpen(
  state: AppState,
  context: unknown[]
): Promise<boolean> {
  if (!state.client) {
    console.warn(`${LOG_PREFIX} open study: subscribe first`);
    return false;
  }
  const payload = buildPublishPayload(state, IMAGINGSTUDY_OPEN, context);
  try {
    const res = await state.client.publish(payload);
    if (res && res.ok) {
      state.lastImagingStudyOpenContext = cloneContextArray(context);
      syncOpenSampleId(state);
      notifyWorklist(state);
      return true;
    }
    console.warn(
      `${LOG_PREFIX} open study failed`,
      res ? `HTTP ${res.status}` : 'No response'
    );
    return false;
  } catch (err) {
    console.error(`${LOG_PREFIX} open study exception`, err);
    return false;
  }
}

type HostStatusResponseItem = {
  actor?: unknown;
  data?: {
    'context.type'?: unknown;
    context?: unknown;
  };
};

/**
 * After Join and follow: ask anyone on hostTopic for open ImagingStudy
 * and adopt it as the local open context (republish ImagingStudy-open on our topic).
 * Prefers a worklist ImagingStudy when several peers respond.
 */
export async function requestStatusFromHostWorklist(
  state: AppState,
  hostTopic: string
): Promise<void> {
  const topic = String(hostTopic || '').trim();
  if (!topic) {
    console.warn(`${LOG_PREFIX} host STATUS skip: no host topic`);
    return;
  }
  if (!state.client || state.connection !== 'connected') {
    console.warn(`${LOG_PREFIX} host STATUS skip: not connected`);
    return;
  }
  const subscriber =
    state.subscriberName ||
    state.client.getSessionConfig()?.subscriberName?.trim() ||
    '';
  if (!subscriber) {
    console.warn(`${LOG_PREFIX} host STATUS skip: no subscriber name`);
    return;
  }

  try {
    console.info(`${LOG_PREFIX} STATUS request → * topic=`, topic);
    const result = await state.client.request({
      'subscriber.name': subscriber,
      'subscriber.product.name': PRODUCT_NAME,
      'subscriber.actor': WORKLIST_ACTOR,
      'target.actor': '*',
      event: {
        'hub.event': requestEventFor('STATUS'),
        'hub.topic': topic,
        context: { dataType: 'STATUS' },
      },
    });
    if (!result.ok) {
      console.warn(
        `${LOG_PREFIX} host STATUS failed`,
        `HTTP ${result.status ?? '?'}`
      );
      return;
    }
    const envelope =
      result.data && typeof result.data === 'object'
        ? (result.data as { responses?: HostStatusResponseItem[] })
        : {};
    const responses = Array.isArray(envelope.responses) ? envelope.responses : [];
    let chosen: HostStatusResponseItem['data'] | undefined;
    for (const item of responses) {
      const itemData = item?.data;
      if (
        !itemData ||
        typeof itemData !== 'object' ||
        itemData['context.type'] !== 'ImagingStudy'
      ) {
        continue;
      }
      const actor = String(item?.actor ?? '')
        .trim()
        .toUpperCase();
      // Prefer worklist when present; otherwise first ImagingStudy (classroom/reporting/…).
      if (actor === WORKLIST_ACTOR || chosen === undefined) {
        chosen = itemData;
        if (actor === WORKLIST_ACTOR) break;
      }
    }
    if (!chosen) {
      console.info(
        `${LOG_PREFIX} host STATUS: no ImagingStudy in ${responses.length} response(s)`
      );
      return;
    }
    const context = cloneContextArray(chosen.context);
    if (!context.length) {
      console.info(`${LOG_PREFIX} host STATUS: ImagingStudy context empty`);
      return;
    }
    if (
      sameOpenImagingStudyContext(context, state.lastImagingStudyOpenContext) ||
      (state.openWorklistSampleId &&
        extractVolviewSampleId(context) === state.openWorklistSampleId)
    ) {
      console.info(
        `${LOG_PREFIX} host STATUS: same study already open — skip republish`
      );
      ensureSlicerLiveViewer(state, { reason: 'reopen-focus' });
      showHubInfoToast(SKIP_STUDY_RELOAD_TOAST);
      return;
    }
    const ok = await publishImagingStudyOpen(state, context);
    console.info(
      `${LOG_PREFIX} host STATUS applied ImagingStudy items=`,
      context.length,
      ok ? 'published' : 'publish failed'
    );
  } catch (err) {
    console.error(`${LOG_PREFIX} host STATUS exception`, err);
  }
}

async function publishImagingStudyClose(state: AppState): Promise<boolean> {
  if (!state.client) {
    console.warn(`${LOG_PREFIX} close study: subscribe first`);
    return false;
  }
  if (!state.lastImagingStudyOpenContext.length) {
    console.warn(`${LOG_PREFIX} close study: no open context`);
    return false;
  }
  const context = cloneContextArray(state.lastImagingStudyOpenContext);
  const payload = buildPublishPayload(state, IMAGINGSTUDY_CLOSE, context);
  try {
    const res = await state.client.publish(payload);
    if (res && res.ok) {
      state.lastImagingStudyOpenContext = [];
      state.openWorklistSampleId = null;
      // Keep catalog-backed IDC rows in place; close only clears open state.
      notifyWorklist(state);
      return true;
    }
    console.warn(
      `${LOG_PREFIX} close study failed`,
      res ? `HTTP ${res.status}` : 'No response'
    );
    return false;
  } catch (err) {
    console.error(`${LOG_PREFIX} close study exception`, err);
    return false;
  }
}

async function requestLiveSceneFromSlicer(state: AppState): Promise<void> {
  if (!state.client || state.connection !== 'connected') {
    console.warn(`${LOG_PREFIX} LiveScene request skipped: not connected`);
    return;
  }
  ensureReportingViewer(state, { reason: 'live-scene' });
  const subscriber =
    state.subscriberName ||
    state.client.getSessionConfig()?.subscriberName?.trim() ||
    '';
  if (!subscriber) {
    console.warn(`${LOG_PREFIX} LiveScene request skipped: no subscriber`);
    return;
  }
  try {
    console.info(`${LOG_PREFIX} requesting LiveScene publish from 3D Slicer…`);
    const result = await requestHubLiveScene(state.client, {
      subscriberName: subscriber,
      subscriberProductName: PRODUCT_NAME,
      subscriberActor: WORKLIST_ACTOR,
      topic: state.topic || undefined,
      targetActor: IMAGE_DISPLAY_ACTOR,
    });
    const requestResult =
      result && typeof result === 'object'
        ? (result as { ok?: boolean; data?: unknown })
        : {};
    const envelope =
      requestResult.ok !== false
        ? parseCollatedRequestResult(requestResult.data)
        : parseCollatedRequestResult(null);
    const first = envelope.responses[0]?.data as
      | { ok?: boolean; error?: string }
      | undefined;
    if (first && first.ok === false) {
      console.warn(`${LOG_PREFIX} LiveScene request failed`, first.error);
      return;
    }
    console.info(`${LOG_PREFIX} LiveScene request acknowledged`, first || envelope);
    ensureSlicerLiveViewer(state);
  } catch (err) {
    console.warn(`${LOG_PREFIX} LiveScene request error`, err);
  }
}

export async function handleWorklistSampleOpen(
  state: AppState,
  sampleId: string
): Promise<void> {
  dismissOpenStartHint();
  ensureReportingViewer(state, { reason: 'open' });
  if (
    state.lastImagingStudyOpenContext.length &&
    state.openWorklistSampleId === sampleId
  ) {
    // Same study already open — still switch to the viewer tab.
    const openSample = findWorklistSample(sampleId, state.allStudies);
    ensureViewerAfterOpen(state, openSample, { reason: 'reopen-focus' });
    return;
  }
  if (state.lastImagingStudyOpenContext.length) {
    const closed = await publishImagingStudyClose(state);
    if (!closed) return;
  }
  const sample = findWorklistSample(sampleId, state.allStudies);
  if (!sample) {
    console.warn(`${LOG_PREFIX} unknown sample`, sampleId);
    return;
  }
  if (isWorklistSampleActionDisabled(sample)) return;

  const openMode = String(sample.openMode || '').trim();
  if (openMode === 'live-scene' || sample.id === 'slicer-live-scene') {
    await requestLiveSceneFromSlicer(state);
    return;
  }

  const files = worklistSampleFiles(sample);
  let context: unknown[];
  if (openMode === HUB_OPEN_MODE_LOCAL_DICOM) {
    context = buildLocalDicomImagingStudyOpenContext({
      id: sample.id,
      studyInstanceUID: sample.studyInstanceUID || '',
      seriesInstanceUID: sample.seriesInstanceUID,
      patientReference: PATIENT_REFERENCE,
    });
  } else if (
    openMode === HUB_OPEN_MODE_DICOMWEB ||
    isDicomwebWorklistSample(sample)
  ) {
    context = buildDicomwebImagingStudyOpenContext({
      id: sample.id,
      studyInstanceUID: sample.studyInstanceUID,
      seriesInstanceUID: sample.seriesInstanceUID,
      dicomwebRoot: sample.dicomwebRoot,
      patientReference: PATIENT_REFERENCE,
      files: sample.files,
    });
  } else if (
    openMode === HUB_OPEN_MODE_IDC ||
    Boolean(String(sample.ctCrdc || '').trim())
  ) {
    // Prefer CRDC/IDC for IRA (rejects per-.dcm dicom-url contexts).
    context = buildIdcDirectImagingStudyOpenContext(
      {
        // c is CRDC storage prefix; DICOM SeriesInstanceUID goes in u when known.
        c: sample.ctCrdc || '',
        u: sample.seriesInstanceUID,
        s: sample.segCrdc,
        m: String(sample.modalities?.[0] || 'CT'),
        col: sample.organization,
        cb: sample.bucket,
        sb: sample.segBucket,
        st: sample.studyInstanceUID,
        sd: sample.description,
      },
      sample.id
    );
  } else if (openMode === HUB_OPEN_MODE_DICOM_URL) {
    context = buildDicomUrlImagingStudyOpenContext({
      id: sample.id,
      files,
      patientReference: PATIENT_REFERENCE,
    });
  } else {
    context = buildFilesImagingStudyOpenContext({
      id: sample.id,
      files,
      patientReference: PATIENT_REFERENCE,
    });
  }
  context = attachImagingStudyDescription(
    context,
    sample.name || sample.description
  );
  context = attachImagingStudyModality(
    context,
    sample.modalities?.[0] || sample.segroulette?.m
  );
  const liveScene = liveSceneDocFromSample(sample);
  if (liveScene) {
    context = attachLiveSceneToContext(context, liveScene);
  }

  // Store + publish before opening viewer so STATUS / ImagingStudy-open are ready.
  state.lastImagingStudyOpenContext = cloneContextArray(context);
  syncOpenSampleId(state);
  notifyWorklist(state);
  await publishImagingStudyOpen(state, context);
  ensureViewerAfterOpen(state, sample);
}

export async function handleWorklistClose(state: AppState): Promise<void> {
  await publishImagingStudyClose(state);
}

/** Publish SegRoulette case as ImagingStudy-open (does not add a worklist row). */
export async function publishSegrouletteOpen(
  state: AppState,
  entry: SegrouletteEntry
): Promise<void> {
  dismissOpenStartHint();
  ensureReportingViewer(state, { reason: 'segroulette-open' });
  const sampleId = segrouletteSampleId(entry);
  if (
    state.lastImagingStudyOpenContext.length &&
    state.openWorklistSampleId === sampleId
  ) {
    return;
  }
  if (state.lastImagingStudyOpenContext.length) {
    const closed = await publishImagingStudyClose(state);
    if (!closed) return;
  }

  const context = buildIdcDirectImagingStudyOpenContext(entry, sampleId);
  const onList = findWorklistSample(sampleId, state.allStudies);
  const displayName = String(
    onList?.name ||
      worklistSampleFromSegrouletteEntry(entry).name ||
      entry.sd ||
      ''
  ).trim();
  const labeled = attachImagingStudyDescription(context, displayName);
  // Store + publish before opening viewer so STATUS / ImagingStudy-open are ready.
  state.lastImagingStudyOpenContext = cloneContextArray(labeled);
  state.openWorklistSampleId = onList ? sampleId : null;
  notifyWorklist(state);
  const ok = await publishImagingStudyOpen(state, labeled);
  ensureViewerAfterOpen(state, entry.m);
  if (ok) {
    console.info(
      `${LOG_PREFIX} SegRoulette ImagingStudy-open`,
      sampleId,
      entry.col,
      entry.c
    );
  }
}

/** Publish one IDC series (CRDC prefix) as ImagingStudy-open without adding a row. */
export async function publishIdcRestSeriesOpen(
  state: AppState,
  opts: {
    crdcSeriesUuid: string;
    studyInstanceUID?: string;
    seriesDescription?: string;
    modality?: string;
    collectionId?: string;
    bucket?: string;
  }
): Promise<void> {
  dismissOpenStartHint();
  ensureReportingViewer(state, { reason: 'idc-open' });
  const crdc = String(opts.crdcSeriesUuid || '').trim();
  if (!crdc) {
    throw new Error('Missing CRDC series UUID for IDC open');
  }
  const sampleId = `idc-rest-${crdc}`;
  if (
    state.lastImagingStudyOpenContext.length &&
    state.openWorklistSampleId === sampleId
  ) {
    return;
  }
  if (state.lastImagingStudyOpenContext.length) {
    const closed = await publishImagingStudyClose(state);
    if (!closed) return;
  }
  const entry: SegrouletteEntry = {
    c: crdc,
    m: String(opts.modality || 'CT').toUpperCase(),
    col: String(opts.collectionId || 'idc'),
    cb: String(opts.bucket || 'idc-open-data').trim() || 'idc-open-data',
    st: String(opts.studyInstanceUID || '').trim() || undefined,
    sd: String(opts.seriesDescription || '').trim() || undefined,
  };
  const context = buildIdcDirectImagingStudyOpenContext(entry, sampleId);
  const onList = findWorklistSample(sampleId, state.allStudies);
  const displayName = String(
    onList?.name || opts.seriesDescription || entry.sd || ''
  ).trim();
  const labeled = attachImagingStudyDescription(context, displayName);
  state.lastImagingStudyOpenContext = cloneContextArray(labeled);
  state.openWorklistSampleId = onList ? sampleId : null;
  notifyWorklist(state);
  const ok = await publishImagingStudyOpen(state, labeled);
  ensureViewerAfterOpen(state, entry.m);
  if (ok) {
    console.info(`${LOG_PREFIX} IDC REST ImagingStudy-open`, sampleId, crdc);
  }
}

/** Add the spun case to the worklist table without publishing ImagingStudy-open. */
export async function addSegrouletteToWorklist(
  state: AppState,
  entry: SegrouletteEntry
): Promise<void> {
  // SegRoulette dialog only passes the chosen entry; we compute its body-region
  // from the catalog so the category filters can show the row immediately.
  const catalog = await loadSegrouletteCatalog();
  let region = '';
  for (const [reg, byCol] of catalog.byRegion) {
    if (byCol.has(entry.col) && byCol.get(entry.col)?.some((e) => e.c === entry.c)) {
      region = reg;
      break;
    }
  }

  const sample = worklistSampleFromSegrouletteEntry(
    entry,
    region,
    WORKLIST_ORG_MINE
  );
  state.allStudies = upsertSegrouletteSample(state.allStudies, sample);
  notifyWorklist(state);
  console.info(`${LOG_PREFIX} SegRoulette added to worklist`, sample.id);
}

/** Copy a catalog (or other org) row into My Worklist and switch the org filter. */
export function addWorklistSampleToMine(
  state: AppState,
  sampleId: string
): void {
  const sample = findWorklistSample(sampleId, state.allStudies);
  if (!sample) return;
  if (isSampleInMyWorklist(state.allStudies, sample)) return;
  state.allStudies = addSampleToMyWorklist(state.allStudies, sample);
  const orgSelect = document.getElementById(
    'worklistOrgSelect'
  ) as HTMLSelectElement | null;
  if (orgSelect) {
    orgSelect.value = WORKLIST_ORG_MINE;
    dismissOpenStartHint();
  }
  notifyWorklist(state);
  console.info(`${LOG_PREFIX} added to My Worklist`, sample.id);
}

export function handleWorklistRowAction(
  state: AppState,
  sampleId: string,
  action: string
): void {
  if (action === 'close') {
    handleWorklistClose(state).catch((err) => {
      console.error(`${LOG_PREFIX} close study failed`, err);
    });
    return;
  }
  if (action === 'add-to-mine') {
    addWorklistSampleToMine(state, sampleId);
    return;
  }
  handleWorklistSampleOpen(state, sampleId).catch((err) => {
    console.error(`${LOG_PREFIX} open study failed`, err);
  });
}

/**
 * Change hub user name: unsubscribe old topic, auth/subscribe as the new name.
 */
export async function rebindSessionUserName(
  state: AppState,
  userName: string
): Promise<void> {
  const next = String(userName || '').trim();
  if (!next) throw new Error('User name is required');
  const client = state.client;
  if (!client) {
    state.userName = next;
    setStoredUserName(next);
    notifyStatus(state);
    return;
  }
  setConnection(state, 'connecting', 'Switching user');
  try {
    const result = await client.rebindUserName(next);
    const session = client.getSessionConfig();
    state.userName = String(result.user_name || next).trim() || next;
    state.topic = String(result.topic || session.topic || next).trim() || next;
    if (session.subscriberName) state.subscriberName = session.subscriberName;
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

export async function autoConnect(state: AppState): Promise<void> {
  await whenDocumentActivated();

  await syncStoredUserNameWithHub(state);
  setConnection(state, 'connecting', 'Authenticating');

  try {
    const client = ensureClient(state, true);
    const preferredName =
      String(state.userName || '').trim() || getStoredUserName();
    if (preferredName) client.setUserName(preferredName);
    else client.setUserName('');
    if (state.topic) client.setTopic(state.topic);

    console.info(`${LOG_PREFIX} auto-connect: authenticate`);
    const result = await client.authenticate();
    const userName = result?.user_name || preferredName || '';
    const code = result?.code || '';
    const tokensReady = Boolean(result?.tokensReady);
    const redirecting = Boolean(result?.redirecting);
    if (redirecting) {
      // OIDC full-page redirect to IdP; page will reload after callback.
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

    console.info(`${LOG_PREFIX} auto-connect: authorize`);
    setConnection(state, 'connecting', 'Getting token');
    const authCode = state.lastAuthCode;
    state.lastAuthCode = '';
    const ok = await client.getToken(authCode || '');
    if (!ok) {
      setConnection(state, 'disconnected', 'Token failed');
      return;
    }

    const session = client.getSessionConfig();
    if (session.subscriberName) state.subscriberName = session.subscriberName;
    if (session.topic) state.topic = session.topic;
    if (session.userName && !String(state.userName || '').trim()) {
      state.userName = String(session.userName).trim();
    }
    notifyStatus(state);

    console.info(`${LOG_PREFIX} auto-connect: subscribe`);
    const status = await client.subscribe();
    if (status === 202) {
      setConnection(state, 'connected', 'Websocket connected');
      // Conference + inference probes are kicked off inside setConnection.
      console.info(`${LOG_PREFIX} auto-connect done`);
    } else {
      setConnection(
        state,
        'disconnected',
        `Subscribe failed (${String(status)})`
      );
    }
  } catch (err) {
    console.error(`${LOG_PREFIX} auto-connect failed`, err);
    setConnection(
      state,
      'error',
      err instanceof Error ? err.message : String(err)
    );
  }
}
