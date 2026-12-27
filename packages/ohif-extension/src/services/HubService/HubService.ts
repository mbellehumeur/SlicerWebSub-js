import { PubSubService, Types as OhifTypes } from '@ohif/core';
import HubClient, {
  type CastMessage,
  type HubConfig,
  type HubInferenceServerDef,
  type CastProductStatusProbe,
  type HubProductInstance,
  applyCastPublishEnvelopeFields,
  buildInferenceRunContextExtras,
  cloneContextArray,
  DEFAULT_CAST_PUBLISH_ENVELOPE_FIELDS,
  generateSubscriberName,
  HUB_ENVELOPE_ANY,
  dataTypeFromEventName,
  getHubEventLower,
  isRequestEvent,
  isStatusRequestDataType,
  messageEventContext,
  normalizeConferenceParticipants,
  normalizeImagingStudyContext,
  pickDefaultProductInstance,
  probeCastInferenceServers,
  productInstanceFromStatusResponseItem,
  requestEventFor,
  requestHubDicom,
  requestHubStatus,
  deleteHubConference,
  resolveHubConferenceView,
  resolveHubFileMessage,
  transferHubConferenceLead,
  resolveHubPublishEnvelopeFields,
  resolveTargetActorForWire,
  resolveTargetProductNameForWire,
  sameOpenImagingStudyContext,
  SCENE_UPDATE,
  SKIP_STUDY_RELOAD_TOAST,
  parseStatusUpdateMessage,
  totalSegmentatorAvailableFromStatusResponses,
  messageSubscriberName,
  SUBSCRIPTION_REMOVED,
  type CastConferenceView,
  type CastPublishEnvelopeFields,
} from '@slicer-hub/client';
import { applySceneUpdateCam1 } from '../../hub/apply-scene-camera';
import { applySceneUpdateStackScroll } from '../../hub/apply-stack-scroll';
import { revokeRetainedNiftiBlobUrls } from '../../hub/ingest-hub-nifti';
import {
  wireSceneviewPublish,
  type WireSceneviewPublishHandle,
} from '../../hub/wire-sceneview-publish';

/** Hub wire event when scene leadership transfers. */
const CONFERENCE_LEAD = 'conference-lead';
import {
  buildStatusResponsePayload,
  isLungScreeningProduct,
  isNeuroSegProduct,
  isTotalSegmentatorProduct,
  lungScreeningAvailableFromStatusResponses,
  neuroSegAvailableFromStatusResponses,
} from '../../hub/build-status-response';
import {
  EMPTY_SEG_CATALOG,
  type SegCatalog,
} from '../../hub/build-seg-catalog';
import {
  wireSegCatalog,
  type WireSegCatalogHandle,
} from '../../hub/wire-seg-catalog';
import {
  HUB_OHIF_PRODUCT_NAME,
  HUB_TOPIC_SESSION_KEY,
  LOG_PREFIX,
  LUNG_SCREENING_PRODUCT_NAME,
  MESH_SOURCE,
  NEURO_SEG_PRODUCT_NAME,
  TOTAL_SEGMENTATOR_PRODUCT_NAME,
} from '../../hub/constants';
import {
  hasAnySurfaceData,
  livesyncSnapshotContextItem,
  packSurfacesLivesyncFromService,
  publishPackedSurfacesLivesync,
  publishSegSurfacesLivesync,
} from '../../hub/publish/publish-seg-surfaces-livesync';
import {
  HubExtensionConfig,
  ensureHubSubscribeEvents,
  resolveHubFromConfig,
} from '../../hub/config';
import { setOhifHubRuntime, type OhifHubExtensionManagerLike } from '../../hub/ohif-hub-runtime';
import {
  buildGetRequestImagePayload,
  contentTypeForGetRequest,
  normalizeGetRequestDataType,
} from '../../hub/get-response-image';
import { tryApplyPendingUsAnnotations } from '../../hub/import-us-annotations';
import {
  handleAnnotationEvent,
  ImagingStudyHandler,
} from '../../hub/imaging-study-handler';
import { waitForHubRouter } from '../../hub/hub-navigate';
import {
  unwrapPanelServiceKeepRightPanelClosed,
  wrapPanelServiceKeepRightPanelClosed,
} from '../../hub/keep-right-panel-closed';
import {
  handleDicomSendMessage,
  handleNiftiSendMessage,
} from '../../hub/dicom-send-handler';
import {
  buildHubUrlSendManifestFromActiveSeries,
  type HubUrlSendManifest,
} from '../../hub/publish/build-dicom-send-url-manifest';
import {
  getRememberedProductSubscriber,
  rememberProductSubscriber,
} from '@slicer-hub/websub-worker-clients';

/** Study/series UIDs for worker result-cache keys (event.context). */
function studySeriesContextFields(manifest: HubUrlSendManifest): {
  studyInstanceUID?: string;
  seriesInstanceUID?: string;
} {
  return {
    ...(manifest.studyInstanceUID
      ? { studyInstanceUID: manifest.studyInstanceUID }
      : {}),
    ...(manifest.seriesInstanceUID
      ? { seriesInstanceUID: manifest.seriesInstanceUID }
      : {}),
  };
}
import {
  buildDicomSendFromActiveSeries,
  buildDicomSendFromActiveStudy,
  buildDicomSendFromSlice,
  buildDicomSendFromStudy,
  type DicomSendFileEntry,
} from '../../hub/publish/build-dicom-send-from-display-set';
import {
  normalizeTotalSegmentatorOptions,
  type TotalSegmentatorOptions,
} from '../../hub/total-segmentator-options';
import {
  buildHubHeaderStatus,
  hubHeaderStatusEqual,
  type HubHeaderStatusState,
} from '../../hub/hub-header-status';
import {
  applyReportingFromStatusResponses,
  clearReportingSubscribers,
  markReportingFromMessage,
  removeReportingSubscriber,
  reportingOnlineFromSubscribers,
} from '../../hub/reporting-presence';
import {
  showImagingStudyOpenLoadingNotification,
  shouldShowImagingStudyOpenLoadingNotification,
  type ImagingStudyOpenResult,
} from '../../hub/imaging-study-open-notification';
import { wireSegmentLabelI18n } from '../../hub/segment-label-i18n';
import type {
  HubClientLike,
  CommandsManagerLike,
  ServicesManagerLike,
} from '../../hub/types';
import {
  DEFAULT_TARGET_ACTOR_KEYWORD,
  ID_ACTOR_KEYWORD,
  WORKLIST_CLIENT_ACTOR_KEYWORD,
} from '../../hub/types';
type ExtensionManagerLike = {
  appConfig: {
    hub?: HubExtensionConfig;
    /** @deprecated Prefer appConfig.hub */
    fhircast?: HubExtensionConfig;
  };
  updateDataSourceConfiguration?: (name: string, config: unknown) => void;
  getDataSources?: (name: string) => unknown[] | undefined;
  setActiveDataSource?: (name: string) => void;
};

type HubRequestResponseItem = {
  id: string | null;
  subscriber: string | null;
  actor: string | null;
  productName?: string | null;
  data?: unknown;
};

type HubRequestEnvelope = {
  responses?: HubRequestResponseItem[];
};

function ensureIdActor(actors?: string[]): string[] {
  const list = Array.isArray(actors) ? actors.filter(Boolean) : [];
  return list.includes(ID_ACTOR_KEYWORD) ? list : [...list, ID_ACTOR_KEYWORD];
}

const PNG_FULLSIZE_REQUEST = requestEventFor('PNGFULLSIZE');
const PNG_THUMBNAIL_REQUEST = requestEventFor('PNGTHUMBNAIL');

/** Ensure OHIF receives scene, conference, PNG GET, and presence events when listing explicitly. */
function ensureOhifHubSubscribeExtras(events: string[]): string[] {
  if (!events?.length) {
    return [
      SCENE_UPDATE,
      CONFERENCE_LEAD,
      PNG_FULLSIZE_REQUEST,
      PNG_THUMBNAIL_REQUEST,
      SUBSCRIPTION_REMOVED,
    ];
  }
  if (events.some(entry => String(entry).trim() === '*')) {
    return events;
  }
  const normalized = new Set(
    events.map(entry => String(entry).trim().toLowerCase()).filter(Boolean)
  );
  const extras: string[] = [];
  if (!normalized.has(SCENE_UPDATE)) {
    extras.push(SCENE_UPDATE);
  }
  if (!normalized.has(CONFERENCE_LEAD)) {
    extras.push(CONFERENCE_LEAD);
  }
  if (PNG_FULLSIZE_REQUEST && !normalized.has(PNG_FULLSIZE_REQUEST)) {
    extras.push(PNG_FULLSIZE_REQUEST);
  }
  if (PNG_THUMBNAIL_REQUEST && !normalized.has(PNG_THUMBNAIL_REQUEST)) {
    extras.push(PNG_THUMBNAIL_REQUEST);
  }
  if (!normalized.has(SUBSCRIPTION_REMOVED)) {
    extras.push(SUBSCRIPTION_REMOVED);
  }
  return extras.length ? [...events, ...extras] : [...events];
}

function getInboundTargetActorKeyword(message: {
  'target.actor'?: unknown;
}): string {
  const dotted = message['target.actor'];
  if (dotted === undefined || dotted === null) {
    return '';
  }
  return getActorKeyword(dotted);
}

function getActorKeyword(actor: unknown): string {
  if (typeof actor === 'string') {
    return actor.trim().toUpperCase();
  }
  if (!actor || typeof actor !== 'object') {
    return '';
  }
  const typedActor = actor as { keyword?: unknown; id?: unknown; key?: unknown };
  const value =
    (typeof typedActor.keyword === 'string' && typedActor.keyword) ||
    (typeof typedActor.id === 'string' && typedActor.id) ||
    (typeof typedActor.key === 'string' && typedActor.key) ||
    '';
  return value.trim().toUpperCase();
}

function decodeTopicFromJwt(token: string): string {
  try {
    const parts = token.split('.');
    if (parts.length < 2) {
      return '';
    }
    const payloadBase64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const paddingLength = (4 - (payloadBase64.length % 4)) % 4;
    const paddedPayload = payloadBase64 + '='.repeat(paddingLength);
    const payloadJson = atob(paddedPayload);
    const payload = JSON.parse(payloadJson) as { topic?: unknown };
    return typeof payload.topic === 'string' ? payload.topic.trim() : '';
  } catch {
    return '';
  }
}

export default class HubService extends PubSubService {
  public static EVENTS = {
    MESSAGE_RECEIVED: 'event::HubService:messageReceived',
    STATUS_CHANGED: 'event::HubService:statusChanged',
    /** Inbound hub ``status-update`` lines for Evidence Creators / job logs. */
    INFERENCE_STATUS_UPDATE: 'event::HubService:inferenceStatusUpdate',
    /** Hub study session open/cleared — drives left seriesList empty/remount. */
    STUDY_SESSION_CHANGED: 'event::HubService:studySessionChanged',
  };

  public static REGISTRATION = {
    name: 'hubService',
    altName: 'HubService',
    create: ({
      extensionManager,
      commandsManager,
      servicesManager,
    }: OhifTypes.Extensions.ExtensionParams) =>
      new HubService(
        extensionManager as ExtensionManagerLike,
        commandsManager as CommandsManagerLike,
        servicesManager as ServicesManagerLike
      ),
  };

  private _client: HubClientLike;
  private _commandsManager: CommandsManagerLike;
  private _servicesManager: ServicesManagerLike;
  private _imagingStudyHandler: ImagingStudyHandler;
  private _publishEnvelopeFields: CastPublishEnvelopeFields =
    DEFAULT_CAST_PUBLISH_ENVELOPE_FIELDS;
  private _subscriberName = '';
  private _productName = HUB_OHIF_PRODUCT_NAME;
  /** Hub access token from worklist deep-link (`id-token` query); skips OAuth when set. */
  private _urlHubAccessToken = '';
  private _wsState = '';
  private _totalSegmentatorAvailable = false;
  private _totalSegmentatorJobStatus = '';
  private _lungScreeningAvailable = false;
  private _lungScreeningJobStatus = '';
  private _neuroSegAvailable = false;
  private _neuroSegJobStatus = '';
  private _conferenceActive = false;
  private _conferenceTitle = '';
  private _conferenceParticipants: string[] = [];
  private _conferenceView: CastConferenceView | null = null;
  private _conferenceFollowHost = false;
  private _conferenceFollowChoice: boolean | null = null;
  /** Reporting peers keyed by subscriber.name (STATUS / inbound status-request). */
  private _reportingSubscribers = new Set<string>();
  private _lastBroadcastHubHeaderStatus: HubHeaderStatusState | null = null;
  private _statusRequestedForSession = false;
  private _unwireSegmentLabelI18n: (() => void) | null = null;
  private _segCatalogWire: WireSegCatalogHandle | null = null;
  private _sceneviewWire: WireSceneviewPublishHandle | null = null;
  /** Cached SegCatalog for STATUS replies (always present, may be empty). */
  private _lastSegCatalog: SegCatalog = EMPTY_SEG_CATALOG;
  /** Last ImagingStudy-open context (for STATUS replies to worklist). */
  private _lastImagingStudyOpenContext: unknown[] = [];
  /**
   * Remount key for Hub seriesList. Null after imagingstudy-close until the
   * next open/load. Refresh with StudyInstanceUIDs still shows the browser
   * until an explicit clear (`_viewerStudyCleared`).
   */
  private _studySessionId: string | null = null;
  /** True after imagingstudy-close until the next study open/load. */
  private _viewerStudyCleared = false;

  constructor(
    extensionManager: ExtensionManagerLike,
    commandsManager: CommandsManagerLike,
    servicesManager: ServicesManagerLike
  ) {
    super(HubService.EVENTS);
    this._commandsManager = commandsManager;
    this._servicesManager = servicesManager;

    const hubExtensionConfig = extensionManager.appConfig.hub || extensionManager.appConfig.fhircast;
    if (!hubExtensionConfig) {
      throw new Error('HubService: missing hub configuration (appConfig.hub)');
    }

    const selectedHub = resolveHubFromConfig(hubExtensionConfig);
    const callbackUrl =
      typeof window !== 'undefined' ? `${window.location.origin}/castCallback` : undefined;

    const { topic: initialTopic, preserveSessionTopicFromToken } =
      this._resolveInitialTopic(hubExtensionConfig.topic);

    const productName = hubExtensionConfig.productName ?? HUB_OHIF_PRODUCT_NAME;
    this._productName = productName;
    const productVersion = hubExtensionConfig.productVersion ?? '1.0';
    const subscriberName =
      hubExtensionConfig.subscriberName?.trim() || generateSubscriberName(productName);
    this._subscriberName = subscriberName;
    this._publishEnvelopeFields = resolveHubPublishEnvelopeFields(
      {},
      { subscriberName }
    );

    this._client = new HubClient(
      selectedHub,
      {
        actors: ensureIdActor(hubExtensionConfig.actors),
        topic: initialTopic,
        events: ensureOhifHubSubscribeExtras(
          ensureHubSubscribeEvents(selectedHub.events ?? ['*'])
        ),
        lease: selectedHub.lease ?? 999,
        productName,
        productVersion,
        subscriberName,
        defaultTargetActor: DEFAULT_TARGET_ACTOR_KEYWORD,
      },
      {
        callbackUrl,
        autoReconnect: hubExtensionConfig.autoReconnect ?? true,
        preserveSessionTopicFromToken,
      }
    ) as HubClientLike;

    setOhifHubRuntime({
      extensionManager: extensionManager as OhifHubExtensionManagerLike,
    });

    wrapPanelServiceKeepRightPanelClosed(this._servicesManager.services.panelService);

    this._imagingStudyHandler = new ImagingStudyHandler(
      {
        scheduleHubDicomSendLayer: meta => this._scheduleHubDicomSendLayer(meta),
      },
      {
        requestLocalDicom: args => this._requestLocalDicomFromImageDisplay(args),
        servicesManager: this._servicesManager,
      }
    );

    this._registerMessageHandlers();

    this._unwireSegmentLabelI18n = wireSegmentLabelI18n({
      getSegmentationService: () =>
        this._servicesManager.services.segmentationService,
      getHubEndpoint: () => this._client.getHubConfig().hub_endpoint ?? '',
      getAccessToken: () =>
        String(this._client.getConnectionState()?.token || '').trim(),
    });

    this._segCatalogWire = wireSegCatalog({
      getServicesManager: () => this._servicesManager,
      canPublish: () => {
        const topic = this._client.getSessionConfig().topic?.trim() ?? '';
        return this._wsState === 'connected' && Boolean(topic);
      },
      getTopic: () => this._client.getSessionConfig().topic?.trim() ?? '',
      publish: message => this.hubPublish(message),
      onCatalogChange: catalog => {
        this._lastSegCatalog = catalog;
      },
    });

    this._sceneviewWire = wireSceneviewPublish({
      getServicesManager: () => this._servicesManager,
      canPublish: () => {
        const topic = this._client.getSessionConfig().topic?.trim() ?? '';
        return this._wsState === 'connected' && Boolean(topic);
      },
      getTopic: () => this._client.getSessionConfig().topic?.trim() ?? '',
      getProductName: () => this._productName || HUB_OHIF_PRODUCT_NAME,
      publish: message => this.hubPublish(message),
    });

    this._client.onConnectionStateChange((wsState: string) => {
      this._broadcastHubStatus(wsState);
      if (wsState === 'connected') {
        // Re-push catalog so reporting/QNC that missed offline updates catch up.
        this._segCatalogWire?.refreshNow();
        this._sceneviewWire?.publishNow();
        if (!this._statusRequestedForSession) {
          this._statusRequestedForSession = true;
          // Wait for React Router so study navigation stays SPA (no WS tear-down).
          void waitForHubRouter().then(() => {
            if (this._wsState !== 'connected') {
              return;
            }
            void this._requestStatus({
              loadWorklistStudy: true,
              clearTotalSegmentatorAvailability: true,
              clearLungScreeningAvailability: true,
              clearNeuroSegAvailability: true,
              targetActor: WORKLIST_CLIENT_ACTOR_KEYWORD,
            });
            void this._requestStatus({
              loadWorklistStudy: false,
              targetActor: HUB_ENVELOPE_ANY,
            });
          });
        }
        void this.syncConferenceView();
      } else if (wsState === 'disconnected' || wsState === 'error') {
        this._statusRequestedForSession = false;
        this._totalSegmentatorAvailable = false;
        this._totalSegmentatorJobStatus = '';
        this._lungScreeningAvailable = false;
        this._lungScreeningJobStatus = '';
        this._neuroSegAvailable = false;
        this._neuroSegJobStatus = '';
        this._clearReportingPresence();
        this._applyConferenceView(null);
      }
    });

    void this._start();
  }

  public destroy(): void {
    unwrapPanelServiceKeepRightPanelClosed();
    revokeRetainedNiftiBlobUrls();
    if (this._unwireSegmentLabelI18n) {
      this._unwireSegmentLabelI18n();
      this._unwireSegmentLabelI18n = null;
    }
    if (this._segCatalogWire) {
      this._segCatalogWire.unsubscribe();
      this._segCatalogWire = null;
    }
    if (this._sceneviewWire) {
      this._sceneviewWire.unsubscribe();
      this._sceneviewWire = null;
    }
    this._lastSegCatalog = EMPTY_SEG_CATALOG;
    void this._client.close();
  }

  public getHub(): HubConfig {
    return this._client.getHubConfig();
  }

  public setTopic(topic: string): void {
    this._client.setTopic(topic);
    this._writeStoredTopic(topic);
    this._broadcastHubStatus();
  }

  /** Remount key for Hub seriesList; null when cleared. */
  public getStudySessionId(): string | null {
    return this._studySessionId;
  }

  /** True after imagingstudy-close until the next open/load. */
  public isViewerStudyCleared(): boolean {
    return this._viewerStudyCleared;
  }

  /** Mark a new Hub study session (open/load) so the left panel remounts. */
  public beginStudySession(): void {
    this._viewerStudyCleared = false;
    this._studySessionId = `hub-study-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    this._broadcastStudySessionChanged();
  }

  /** Clear Hub study session after imagingstudy-close (hide left study list). */
  public clearStudySession(): void {
    this._viewerStudyCleared = true;
    this._studySessionId = null;
    this._broadcastStudySessionChanged();
  }

  private _broadcastStudySessionChanged(): void {
    this._broadcastEvent(HubService.EVENTS.STUDY_SESSION_CHANGED, {
      studySessionId: this._studySessionId,
      cleared: this._viewerStudyCleared,
    });
  }

  public getHubHeaderStatus() {
    const topic = this._client.getSessionConfig().topic?.trim() ?? '';
    const hub = this._client.getHubConfig();
    const hubLabel = hub.friendlyName?.trim() || hub.name?.trim() || 'Hub';
    const subscriberName =
      this._subscriberName.trim() ||
      this._client.getSessionConfig().subscriberName?.trim() ||
      '';
    return buildHubHeaderStatus(
      topic,
      hubLabel,
      subscriberName,
      this._wsState,
      this._totalSegmentatorAvailable,
      this._totalSegmentatorJobStatus,
      this._lungScreeningAvailable,
      this._lungScreeningJobStatus,
      this._neuroSegAvailable,
      this._neuroSegJobStatus,
      this._conferenceActive,
      this._conferenceTitle,
      this._conferenceParticipants,
      this._conferenceFollowHost,
      this._conferenceView?.selfRole ?? '',
      Boolean(this._conferenceView?.isConferenceOwner),
      reportingOnlineFromSubscribers(this._reportingSubscribers)
    );
  }

  public setTotalSegmentatorAvailable(available: boolean): void {
    this._totalSegmentatorAvailable = available;
  }

  public clearTotalSegmentatorJobStatus(): void {
    this._totalSegmentatorJobStatus = '';
    this._broadcastHubStatus();
  }

  public appendTotalSegmentatorJobStatusLine(line: string): void {
    const text = String(line ?? '').trimEnd();
    if (!text) {
      return;
    }
    const current = this._totalSegmentatorJobStatus;
    this._totalSegmentatorJobStatus = current ? `${current}\n${text}` : text;
  }

  public setLungScreeningAvailable(available: boolean): void {
    this._lungScreeningAvailable = available;
  }

  public clearLungScreeningJobStatus(): void {
    this._lungScreeningJobStatus = '';
    this._broadcastHubStatus();
  }

  public appendLungScreeningJobStatusLine(line: string): void {
    const text = String(line ?? '').trimEnd();
    if (!text) {
      return;
    }
    const current = this._lungScreeningJobStatus;
    this._lungScreeningJobStatus = current ? `${current}\n${text}` : text;
  }

  public setNeuroSegAvailable(available: boolean): void {
    this._neuroSegAvailable = available;
  }

  public clearNeuroSegJobStatus(): void {
    this._neuroSegJobStatus = '';
    this._broadcastHubStatus();
  }

  public appendNeuroSegJobStatusLine(line: string): void {
    const text = String(line ?? '').trimEnd();
    if (!text) {
      return;
    }
    const current = this._neuroSegJobStatus;
    this._neuroSegJobStatus = current ? `${current}\n${text}` : text;
  }

  public setConferenceActive(
    active: boolean,
    title = '',
    participants?: string[]
  ): void {
    this._setConferenceActive(active, title, participants);
    if (active) {
      void this.syncConferenceView();
    } else {
      this._applyConferenceView(null);
    }
  }

  public getConferenceView(): CastConferenceView | null {
    return this._conferenceView;
  }

  public getConferenceFollowHost(): boolean {
    return this._conferenceFollowHost;
  }

  public setConferenceFollowHost(followHost: boolean): void {
    this._conferenceFollowChoice = Boolean(followHost);
    if (this._conferenceView?.selfRole === 'leading') {
      this._conferenceFollowHost = false;
      this._broadcastHubStatus();
      return;
    }
    this._conferenceFollowHost = this._conferenceFollowChoice;
    this._broadcastHubStatus();
  }

  public async syncConferenceView(): Promise<CastConferenceView | null> {
    const hubEndpoint = this._client.getHubConfig().hub_endpoint ?? '';
    const session = this._client.getSessionConfig();
    if (!hubEndpoint || this._wsState !== 'connected') {
      this._applyConferenceView(null);
      return null;
    }
    try {
      const accessToken = String(
        this._client.getConnectionState()?.token || ''
      ).trim();
      const view = await resolveHubConferenceView(
        hubEndpoint,
        session.topic?.trim() ?? '',
        this._subscriberName.trim() || session.subscriberName?.trim() || '',
        String(session.userName || '').trim(),
        accessToken
      );
      this._applyConferenceView(view);
      return view;
    } catch (error) {
      console.warn(`${LOG_PREFIX} syncConferenceView failed`, error);
      return this._conferenceView;
    }
  }

  public async endOrLeaveConference(): Promise<'ended' | 'left'> {
    const view = this._conferenceView;
    if (!view?.hostTopic) {
      throw new Error('No active conference');
    }
    const hubEndpoint = this._client.getHubConfig().hub_endpoint ?? '';
    const accessToken = String(
      this._client.getConnectionState()?.token || ''
    ).trim();
    const sessionTopic = this._client.getSessionConfig().topic?.trim() ?? '';
    if (view.isConferenceOwner) {
      await deleteHubConference(
        hubEndpoint,
        view.hostTopic,
        undefined,
        accessToken
      );
      await this.syncConferenceView();
      return 'ended';
    }
    await deleteHubConference(
      hubEndpoint,
      view.hostTopic,
      sessionTopic,
      accessToken
    );
    await this.syncConferenceView();
    return 'left';
  }

  public async takeOverConferenceLead(): Promise<void> {
    const view = this._conferenceView;
    if (!view?.hostTopic) {
      throw new Error('No active conference');
    }
    const hubEndpoint = this._client.getHubConfig().hub_endpoint ?? '';
    const session = this._client.getSessionConfig();
    const sessionTopic = session.topic?.trim() ?? '';
    const accessToken = String(
      this._client.getConnectionState()?.token || ''
    ).trim();
    await transferHubConferenceLead(
      hubEndpoint,
      view.hostTopic,
      sessionTopic,
      String(session.userName || '').trim(),
      accessToken
    );
    await this.syncConferenceView();
  }

  public setSubscriberName(subscriberName: string): void {
    this._subscriberName = subscriberName;
    this._client.setSubscriberName(subscriberName);
    this._publishEnvelopeFields = resolveHubPublishEnvelopeFields(
      { subscriberName },
      { subscriberName }
    );
  }

  public setPublishEnvelopeFields(fields: Partial<CastPublishEnvelopeFields>): void {
    this._publishEnvelopeFields = resolveHubPublishEnvelopeFields(
      { ...this._publishEnvelopeFields, ...fields },
      { subscriberName: this._subscriberName }
    );
  }

  public async authenticate() {
    return this._client.authenticate();
  }

  public async getToken(): Promise<boolean> {
    const result = await this.authenticate();
    if (result?.redirecting) {
      console.info(`${LOG_PREFIX} hub auth: oidc redirect to IdP`);
      return false;
    }
    if (result?.tokensReady) {
      console.info(`${LOG_PREFIX} hub auth: oidc (tokens from redirect)`);
      return this._client.getToken('');
    }
    const code = result?.code || '';
    if (!code) {
      console.info(`${LOG_PREFIX} hub auth: failed (no code / not oidc session)`);
      return false;
    }
    console.info(`${LOG_PREFIX} hub auth: mock authorize/token`);
    return this._client.getToken(code);
  }

  public async hubSubscribe(): Promise<number | string> {
    const subscribeResult = await this._client.subscribe();
    console.info(`${LOG_PREFIX} hubSubscribe result`, subscribeResult);
    return subscribeResult;
  }

  public async hubUnsubscribe(): Promise<void> {
    return this._client.unsubscribe();
  }

  public async hubPublish(
    hubMessage: Record<string, unknown>,
    envelopeOverride?: Partial<CastPublishEnvelopeFields>
  ): Promise<Response | null> {
    const message = { ...hubMessage } as CastMessage;
    const sessionSubscriber =
      this._client.getSessionConfig().subscriberName?.trim() || '';
    const resolvedSubscriber =
      this._subscriberName.trim() || sessionSubscriber;
    const fields = resolveHubPublishEnvelopeFields(
      { ...this._publishEnvelopeFields, ...envelopeOverride },
      { subscriberName: resolvedSubscriber }
    );
    // Workers reply via target.subscriber.name; never publish requester as "*".
    let subscriberName = fields.subscriberName.trim();
    if (!subscriberName || subscriberName === HUB_ENVELOPE_ANY) {
      subscriberName = resolvedSubscriber;
    }
    if (!subscriberName || subscriberName === HUB_ENVELOPE_ANY) {
      throw new Error(
        'HubService.hubPublish: subscriber.name is required (refused "*")'
      );
    }
    applyCastPublishEnvelopeFields(message, {
      ...fields,
      subscriberName,
    });
    return this._client.publish(message);
  }

  public getConnectionState() {
    return this._client.getConnectionState();
  }

  public getSessionConfig() {
    return this._client.getSessionConfig();
  }

  public async publishDicomSendSeries(): Promise<Response | null> {
    const files = await buildDicomSendFromActiveSeries(this._servicesManager);
    return this._publishBinaryBatchFiles('dicom-send', files);
  }

  public async publishDicomSendStudy(): Promise<Response | null> {
    const files = await buildDicomSendFromActiveStudy(this._servicesManager);
    return this._publishBinaryBatchFiles('dicom-send', files);
  }

  public async publishDicomSendSlice(
    studyInstanceUID: string,
    seriesInstanceUID: string,
    sopInstanceUID: string
  ): Promise<Response | null> {
    const files = await buildDicomSendFromSlice(
      studyInstanceUID,
      seriesInstanceUID,
      sopInstanceUID
    );
    return this._publishBinaryBatchFiles('dicom-send', files);
  }

  public async publishDicomSendFromStudyUid(
    studyInstanceUID: string,
    scope: 'study' | 'series' = 'series',
    seriesInstanceUID?: string
  ): Promise<Response | null> {
    const files = await buildDicomSendFromStudy(
      studyInstanceUID,
      scope,
      seriesInstanceUID
    );
    return this._publishBinaryBatchFiles('dicom-send', files);
  }

  /**
   * Probe all enabled catalog Evidence Creators with one collated STATUS request.
   */
  public async probeInferenceServers(): Promise<
    Array<{
      server: HubInferenceServerDef;
      probe: CastProductStatusProbe;
      instances: HubProductInstance[];
    }>
  > {
    const session = this._client.getSessionConfig();
    const subscriberName =
      this._subscriberName.trim() || session.subscriberName?.trim() || '';
    return probeCastInferenceServers(this._client, {
      subscriberName,
      subscriberProductName: session.productName,
      subscriberActor: this._publishEnvelopeFields.subscriberActor,
      topic: session.topic,
    });
  }

  /**
   * Ask Slicer Image Display to publish local-dicom study bytes via dicom-send.
   */
  private async _requestLocalDicomFromImageDisplay(args: {
    studyInstanceUID: string;
    seriesInstanceUID?: string;
  }): Promise<unknown> {
    const session = this._client.getSessionConfig();
    const subscriberName =
      this._subscriberName.trim() || session.subscriberName?.trim() || '';
    return requestHubDicom(this._client, {
      subscriberName,
      subscriberProductName: session.productName,
      subscriberActor: this._publishEnvelopeFields.subscriberActor,
      topic: session.topic,
      studyInstanceUID: args.studyInstanceUID,
      seriesInstanceUID: args.seriesInstanceUID,
      targetActor: 'ID',
    });
  }

  /**
   * Send the active series to a catalog Evidence Creator via URL-only publish.
   */
  public async publishInferenceServerSend(
    server: HubInferenceServerDef,
    options: {
      totalSegmentator?: Partial<TotalSegmentatorOptions>;
      models?: string[];
      embeddingType?: string;
      quality?: string;
      model?: string;
      ensemble?: number | string;
      /** Required pin — refuse product-only fan-out. */
      targetSubscriberName?: string;
    } = {}
  ): Promise<Response | null> {
    const topic = this._client.getSessionConfig().topic?.trim() ?? '';
    if (!topic) {
      throw new Error('Hub topic is not configured');
    }
    const product = String(server?.product || '').trim();
    if (!product) {
      throw new Error('Inference server has no product name');
    }
    const targetSubscriberName = String(
      options.targetSubscriberName || ''
    ).trim();
    if (!targetSubscriberName) {
      throw new Error(
        'target.subscriber.name is required (refuse product-only fan-out)'
      );
    }

    const manifest = buildHubUrlSendManifestFromActiveSeries(this._servicesManager);
    const runOptions =
      server.id === 'totalseg'
        ? {
            totalSegmentator: normalizeTotalSegmentatorOptions(
              options.totalSegmentator
            ),
          }
        : server.id === 'eucaim' ||
            server.id === 'mhub' ||
            server.id === 'fennecseg' ||
            server.id === 'nnunet'
          ? {
              models: Array.isArray(options.models)
                ? options.models
                    .map(m => String(m || '').trim())
                    .filter(Boolean)
                : [],
            }
          : options;
    const contextExtras = buildInferenceRunContextExtras(server, runOptions);

    return this.hubPublish(
      {
        event: {
          'hub.topic': topic,
          'hub.event': manifest.hubEvent,
          context: {
            files: manifest.files,
            ...studySeriesContextFields(manifest),
            ...contextExtras,
          },
        },
      },
      {
        targetActor: DEFAULT_TARGET_ACTOR_KEYWORD,
        targetProductName: product,
        targetSubscriberName,
      }
    );
  }

  /**
   * Discover online instances for a product and return a pin
   * (``target.subscriber.name``). Remembers the choice per product.
   */
  public async resolveProductInstancePin(
    productName: string
  ): Promise<string> {
    const product = String(productName || '').trim();
    if (!product) {
      throw new Error('No target product for instance pin');
    }
    const session = this._client.getSessionConfig();
    const subscriberName =
      this._subscriberName.trim() || session.subscriberName?.trim() || '';
    if (!subscriberName) {
      throw new Error('No subscriber name for instance pin');
    }
    const result = await requestHubStatus(this._client, {
      subscriberName,
      subscriberProductName: session.productName,
      subscriberActor: this._publishEnvelopeFields.subscriberActor,
      topic: session.topic,
      targetProductName: product,
      timeoutSeconds: 2,
    });
    const envelope =
      result &&
      typeof result === 'object' &&
      (result as { data?: unknown }).data &&
      typeof (result as { data?: unknown }).data === 'object'
        ? ((result as { data: Record<string, unknown> }).data as {
            responses?: unknown[];
          })
        : {};
    const responses = Array.isArray(envelope.responses)
      ? envelope.responses
      : [];
    const instances: HubProductInstance[] = [];
    for (const item of responses) {
      if (!item || typeof item !== 'object') continue;
      const inst = productInstanceFromStatusResponseItem(
        item as Record<string, unknown>
      );
      if (inst) instances.push(inst);
    }
    const remembered = getRememberedProductSubscriber(product);
    const picked = pickDefaultProductInstance(instances, remembered);
    if (!picked?.subscriberName) {
      throw new Error(
        `No online ${product} instance to pin — refresh status or start a worker`
      );
    }
    rememberProductSubscriber(product, picked.subscriberName);
    return picked.subscriberName;
  }

  /**
   * Send the active series to TotalSegmentator via URL-only publish (no binary batch).
   */
  public async publishTotalSegmentatorSend(
    options: Partial<TotalSegmentatorOptions> = {}
  ): Promise<Response | null> {
    const topic = this._client.getSessionConfig().topic?.trim() ?? '';
    if (!topic) {
      throw new Error('Hub topic is not configured');
    }

    const manifest = buildHubUrlSendManifestFromActiveSeries(this._servicesManager);
    const totalSegmentator = normalizeTotalSegmentatorOptions(options);
    const targetSubscriberName = await this.resolveProductInstancePin(
      TOTAL_SEGMENTATOR_PRODUCT_NAME
    );

    return this.hubPublish(
      {
        event: {
          'hub.topic': topic,
          'hub.event': manifest.hubEvent,
          context: {
            files: manifest.files,
            ...studySeriesContextFields(manifest),
            totalSegmentator,
          },
        },
      },
      {
        targetActor: DEFAULT_TARGET_ACTOR_KEYWORD,
        targetProductName: TOTAL_SEGMENTATOR_PRODUCT_NAME,
        targetSubscriberName,
      }
    );
  }

  /**
   * Probe TotalSegmentator availability via STATUS request to ``TOTALSEG``.
   */
  public async requestTotalSegmentatorStatus(): Promise<boolean> {
    const responses = await this._requestStatus({
      targetProductName: TOTAL_SEGMENTATOR_PRODUCT_NAME,
      loadWorklistStudy: false,
      clearTotalSegmentatorAvailability: true,
    });
    return totalSegmentatorAvailableFromStatusResponses(responses);
  }

  /**
   * Send the active series to lung screening via URL-only publish (DICOM or NIfTI).
   */
  public async publishLungScreeningSend(): Promise<Response | null> {
    const topic = this._client.getSessionConfig().topic?.trim() ?? '';
    if (!topic) {
      throw new Error('Hub topic is not configured');
    }

    const manifest = buildHubUrlSendManifestFromActiveSeries(this._servicesManager);
    const targetSubscriberName = await this.resolveProductInstancePin(
      LUNG_SCREENING_PRODUCT_NAME
    );

    return this.hubPublish(
      {
        event: {
          'hub.topic': topic,
          'hub.event': manifest.hubEvent,
          context: {
            files: manifest.files,
            ...studySeriesContextFields(manifest),
          },
        },
      },
      {
        targetActor: DEFAULT_TARGET_ACTOR_KEYWORD,
        targetProductName: LUNG_SCREENING_PRODUCT_NAME,
        targetSubscriberName,
      }
    );
  }

  /**
   * Probe lung screening availability via STATUS request to ``LUNGSCREENING``.
   */
  public async requestLungScreeningStatus(): Promise<boolean> {
    const responses = await this._requestStatus({
      targetProductName: LUNG_SCREENING_PRODUCT_NAME,
      loadWorklistStudy: false,
      clearLungScreeningAvailability: true,
    });
    return lungScreeningAvailableFromStatusResponses(responses);
  }

  /**
   * Send the active volume to neurosegmentation via URL-only publish (NIfTI when available).
   */
  public async publishNeuroSegSend(): Promise<Response | null> {
    const topic = this._client.getSessionConfig().topic?.trim() ?? '';
    if (!topic) {
      throw new Error('Hub topic is not configured');
    }

    const manifest = buildHubUrlSendManifestFromActiveSeries(this._servicesManager);
    const targetSubscriberName = await this.resolveProductInstancePin(
      NEURO_SEG_PRODUCT_NAME
    );

    return this.hubPublish(
      {
        event: {
          'hub.topic': topic,
          'hub.event': manifest.hubEvent,
          context: {
            files: manifest.files,
            ...studySeriesContextFields(manifest),
          },
        },
      },
      {
        targetActor: DEFAULT_TARGET_ACTOR_KEYWORD,
        targetProductName: NEURO_SEG_PRODUCT_NAME,
        targetSubscriberName,
      }
    );
  }

  /**
   * Probe neurosegmentation availability via STATUS request to ``NEURO_SEG``.
   */
  public async requestNeuroSegStatus(): Promise<boolean> {
    const responses = await this._requestStatus({
      targetProductName: NEURO_SEG_PRODUCT_NAME,
      loadWorklistStudy: false,
      clearNeuroSegAvailability: true,
    });
    return neuroSegAvailableFromStatusResponses(responses);
  }

  private async _publishBinaryBatchFiles(
    hubEvent: 'dicom-send' | 'nifti-send',
    files: DicomSendFileEntry[]
  ): Promise<Response | null> {
    const topic = this._client.getSessionConfig().topic?.trim() ?? '';
    if (!topic) {
      throw new Error('Hub topic is not configured');
    }
    return this.hubPublish({
      event: {
        'hub.topic': topic,
        'hub.event': hubEvent,
        context: { files },
      },
    });
  }

  private _registerMessageHandlers(): void {
    this._client.onMessage((message: CastMessage) => {
      const event = message?.event;
      if (!event) {
        return;
      }
      const hubEvent = getHubEventLower(event);

      if (isRequestEvent(hubEvent)) {
        Promise.resolve(this._handleGetRequest(message, event)).catch(error => {
          console.error(`${LOG_PREFIX} request handler failed for "${hubEvent}"`, error);
        });
        return;
      }

      if (hubEvent === 'imagingstudy-open') {
        void this._handleImagingStudyOpen(message);
        return;
      }
      if (hubEvent === 'imagingstudy-close') {
        this._lastImagingStudyOpenContext = [];
        this._segCatalogWire?.clearCatalog();
        this._lastSegCatalog = EMPTY_SEG_CATALOG;
        this.clearStudySession();
        this._imagingStudyHandler.handleClose();
        return;
      }
      if (hubEvent === 'dicom-send') {
        void this._handleBinaryEvent(message, 'dicom-send');
        return;
      }
      if (hubEvent === 'nifti-send') {
        void this._handleBinaryEvent(message, 'nifti-send');
        return;
      }
      if (hubEvent === SUBSCRIPTION_REMOVED) {
        this._handleReportingSubscriptionRemoved(message);
        return;
      }
      if (hubEvent === 'status-update') {
        const parsed = parseStatusUpdateMessage(message);
        const raw = parsed?.message?.trimEnd() || '';
        if (raw) {
          const level = String(parsed?.level || 'info').trim() || 'info';
          const sourceProduct = String(
            message['subscriber.product.name'] ?? ''
          ).trim();
          console.debug(
            `${LOG_PREFIX} status-update`,
            sourceProduct || '(unknown product)',
            raw.length > 160 ? `${raw.slice(0, 160)}…` : raw
          );
          if (isLungScreeningProduct(sourceProduct)) {
            this.appendLungScreeningJobStatusLine(raw);
          } else if (isNeuroSegProduct(sourceProduct)) {
            this.appendNeuroSegJobStatusLine(raw);
          } else if (isTotalSegmentatorProduct(sourceProduct)) {
            this.appendTotalSegmentatorJobStatusLine(raw);
          } else {
            this.appendTotalSegmentatorJobStatusLine(raw);
          }
          this._broadcastEvent(HubService.EVENTS.INFERENCE_STATUS_UPDATE, {
            message: raw,
            level,
            product: sourceProduct,
          });
          this._broadcastHubStatus();
        }
        return;
      }
      if (hubEvent === SCENE_UPDATE) {
        // Non-leading attendees who opted out of follow ignore host camera sync.
        if (
          this._conferenceView &&
          !this._conferenceFollowHost &&
          this._conferenceView.selfRole !== 'leading'
        ) {
          console.info(
            `${LOG_PREFIX} conference skip: ignoring ${SCENE_UPDATE} while not following`
          );
          return;
        }
        const context = messageEventContext(message);
        const appliedCam = applySceneUpdateCam1(this._servicesManager, context);
        const appliedScroll = applySceneUpdateStackScroll(
          this._servicesManager,
          this._commandsManager,
          context
        );
        if (!appliedCam && !appliedScroll) {
          console.debug(
            `${LOG_PREFIX} ${SCENE_UPDATE}: no cam1/stack ops applied`,
            message
          );
        }
        return;
      }
      if (hubEvent === 'conference-start') {
        void this.syncConferenceView();
        return;
      }
      if (hubEvent === 'conference-end') {
        const context = event.context;
        const leaveTopic =
          context && typeof context === 'object' && !Array.isArray(context)
            ? String((context as { leaveTopic?: unknown }).leaveTopic ?? '').trim()
            : '';
        const sessionTopic =
          this._client.getSessionConfig().topic?.trim() ?? '';
        if (!leaveTopic || !sessionTopic || leaveTopic === sessionTopic) {
          void this.syncConferenceView();
        }
        return;
      }
      if (hubEvent === CONFERENCE_LEAD) {
        void this.syncConferenceView();
        return;
      }
      if (hubEvent === 'annotation-update' || hubEvent === 'annotation-delete') {
        handleAnnotationEvent(message, this._servicesManager);
      }
    });
  }

  private _showImagingStudyOpenNotification(
    loadPromise: Promise<ImagingStudyOpenResult | null>,
    logLabel = 'imagingstudy-open'
  ): void {
    showImagingStudyOpenLoadingNotification(this._servicesManager, loadPromise);
    loadPromise.catch(err => {
      console.error(`${LOG_PREFIX} ${logLabel} failed`, err);
    });
  }

  private async _handleImagingStudyOpen(message: CastMessage): Promise<void> {
    if (typeof window === 'undefined') {
      return;
    }

    // Non-leading attendees who opted out of follow ignore host opens.
    if (
      this._conferenceView &&
      !this._conferenceFollowHost &&
      this._conferenceView.selfRole !== 'leading'
    ) {
      console.info(
        `${LOG_PREFIX} conference skip: ignoring imagingstudy-open while not following`
      );
      return;
    }

    const loadPromise = this._loadImagingStudyOpen(message);
    if (shouldShowImagingStudyOpenLoadingNotification(message.event)) {
      this._showImagingStudyOpenNotification(loadPromise);
      return;
    }
    loadPromise.catch(err => {
      console.error(`${LOG_PREFIX} imagingstudy-open failed`, err);
    });
  }

  private async _loadImagingStudyOpen(
    message: CastMessage
  ): Promise<ImagingStudyOpenResult | null> {
    const resolved = await resolveHubFileMessage(this._client, message);
    const event = resolved?.event;
    if (!event) {
      return null;
    }
    const incoming = normalizeImagingStudyContext(event.context);
    if (
      sameOpenImagingStudyContext(incoming, this._lastImagingStudyOpenContext)
    ) {
      console.info(
        `${LOG_PREFIX} imagingstudy-open skipped: same study already open`
      );
      this._rememberImagingStudyOpenContext(incoming);
      // Re-open after an in-place clear still needs a visible study browser.
      if (this._viewerStudyCleared) {
        this.beginStudySession();
      }
      const uiNotificationService =
        this._servicesManager?.services?.uiNotificationService;
      uiNotificationService?.show?.({
        title: 'Imaging study',
        message: SKIP_STUDY_RELOAD_TOAST,
        type: 'info',
        id: 'hub-imagingstudy-open-skip',
        allowDuplicates: false,
        duration: 2500,
      });
      return { event, message: resolved };
    }
    await this._imagingStudyHandler.handleOpen(event, resolved);
    this._rememberImagingStudyOpenContext(event.context);
    this.beginStudySession();
    tryApplyPendingUsAnnotations(this._servicesManager);
    return { event, message: resolved };
  }

  private _rememberImagingStudyOpenContext(context: unknown): void {
    const normalized = normalizeImagingStudyContext(context);
    this._lastImagingStudyOpenContext = cloneContextArray(normalized);
  }

  private async _handleBinaryEvent(
    message: CastMessage,
    kind: 'dicom-send' | 'nifti-send'
  ): Promise<void> {
    if (typeof window === 'undefined') {
      return;
    }
    try {
      const resolved = await resolveHubFileMessage(this._client, message);
      if (kind === 'dicom-send') {
        await handleDicomSendMessage(resolved, {
          scheduleHubDicomSendLayer: meta => this._scheduleHubDicomSendLayer(meta),
          notifyIngestFailure: detail => this._notifyHubDicomIngestFailure(detail),
        });
      } else {
        await handleNiftiSendMessage(resolved);
      }
      this.beginStudySession();
    } catch (err) {
      console.error(`${LOG_PREFIX} ${kind} payload fetch failed`, err);
    }
  }

  private async _handleGetRequest(
    message: CastMessage,
    event: CastMessage['event']
  ): Promise<void> {
    if (!this._client.sendHubRequestResponse || !event) {
      return;
    }

    const context =
      event.context && typeof event.context === 'object'
        ? (event.context as Record<string, unknown>)
        : {};
    const correlationId = context.id;
    if (typeof correlationId !== 'string' || !correlationId) {
      return;
    }

    const hubEventName = getHubEventLower(event);
    const requestedDataType =
      (typeof context.dataType === 'string' && context.dataType.trim()) ||
      dataTypeFromEventName(hubEventName);

    if (
      isStatusRequestDataType(context.dataType) ||
      isStatusRequestDataType(requestedDataType)
    ) {
      await this._handleStatusRequest(correlationId, event, message);
      return;
    }

    const targetKeyword = getInboundTargetActorKeyword(message);
    if (
      targetKeyword &&
      targetKeyword !== '*' &&
      targetKeyword !== ID_ACTOR_KEYWORD
    ) {
      return;
    }

    const dataType = normalizeGetRequestDataType(requestedDataType);
    if (!dataType) {
      return;
    }

    const topic =
      typeof event['hub.topic'] === 'string' ? event['hub.topic'] : undefined;
    const viewportId = this._resolveHubLayerViewportId();
    let image: Awaited<ReturnType<typeof buildGetRequestImagePayload>> = null;
    try {
      image = await buildGetRequestImagePayload(dataType, {
        viewportId,
        renderViewport: id => {
          this._servicesManager.services.cornerstoneViewportService
            ?.getCornerstoneViewport?.(id)
            ?.render?.();
        },
      });
    } catch (error) {
      console.error(`${LOG_PREFIX} ${dataType} capture failed`, error);
    }

    if (!image?.data) {
      console.warn(`${LOG_PREFIX} ${dataType}: no capture available`);
      this._client.sendHubRequestResponse(
        correlationId,
        dataType,
        {
          contentType: contentTypeForGetRequest(dataType),
          data: '',
          width: 0,
          height: 0,
          error: 'no capture',
        },
        topic
      );
      return;
    }

    this._client.sendHubRequestResponse(
      correlationId,
      dataType,
      {
        contentType: image.contentType,
        data: image.data,
        width: image.width,
        height: image.height,
      },
      topic
    );
  }

  /**
   * Answer STATUS. When Surfaces are loaded (MESH_SOURCE=ohif), attach Snapshot
   * meta and republish HubBlobs→Snapshot so late WebXR can download LiveScene.
   */
  private _reportingOnline(): boolean {
    return reportingOnlineFromSubscribers(this._reportingSubscribers);
  }

  private _clearReportingPresence(): void {
    clearReportingSubscribers(this._reportingSubscribers);
  }

  private _noteReportingPresenceChanged(changed: boolean): void {
    if (changed) {
      this._broadcastHubStatus();
    }
  }

  private _handleReportingSubscriptionRemoved(message: CastMessage): void {
    const subscriber = messageSubscriberName(message);
    if (!subscriber) {
      return;
    }
    this._noteReportingPresenceChanged(
      removeReportingSubscriber(this._reportingSubscribers, subscriber)
    );
  }

  /**
   * Answer STATUS. When Surfaces are loaded (MESH_SOURCE=ohif), attach Snapshot
   * meta and republish HubBlobs→Snapshot so late WebXR can download LiveScene.
   */
  private async _handleStatusRequest(
    correlationId: string,
    event: NonNullable<CastMessage['event']>,
    message: CastMessage
  ): Promise<void> {
    this._noteReportingPresenceChanged(
      markReportingFromMessage(this._reportingSubscribers, message)
    );
    const topic =
      (typeof event['hub.topic'] === 'string' ? event['hub.topic'] : '') ||
      this._client.getSessionConfig().topic?.trim() ||
      '';
    const { segmentationService } = this._servicesManager.services || {};

    let livesyncItem: { key: string; resource: unknown } | null = null;
    let packedForRepublish: Awaited<
      ReturnType<typeof packSurfacesLivesyncFromService>
    > | null = null;

    if (
      MESH_SOURCE === 'ohif' &&
      segmentationService &&
      hasAnySurfaceData(segmentationService)
    ) {
      try {
        const packed = await packSurfacesLivesyncFromService(
          segmentationService
        );
        if (packed.meshCount > 0) {
          livesyncItem = livesyncSnapshotContextItem(packed.nodes);
          packedForRepublish = packed;
        }
      } catch (err) {
        console.warn(
          `${LOG_PREFIX} STATUS LiveSync pack failed`,
          err instanceof Error ? err.message : err
        );
      }
    }

    const statusPayload = buildStatusResponsePayload(
      this._productName,
      this._servicesManager,
      this._lastImagingStudyOpenContext,
      this._lastSegCatalog,
      livesyncItem
    );
    this._client.sendHubRequestResponse(
      correlationId,
      'STATUS',
      statusPayload,
      typeof event['hub.topic'] === 'string' ? event['hub.topic'] : undefined
    );
    console.info(`${LOG_PREFIX} status-response`, {
      id: correlationId,
      viewportCount: statusPayload.sceneview.viewports.length,
      imagingStudy: statusPayload['context.type'] === 'ImagingStudy',
      contextItems: statusPayload.context.length,
      livesyncMeshes: packedForRepublish?.meshCount ?? 0,
    });

    if (packedForRepublish && topic) {
      void publishPackedSurfacesLivesync({
        client: this._client,
        topic,
        packed: packedForRepublish,
        logLabel: 'LiveSync STATUS republish',
      }).catch(err => {
        console.warn(
          `${LOG_PREFIX} LiveSync STATUS republish failed`,
          err instanceof Error ? err.message : err
        );
      });
    }
  }

  private _applyStatusAvailabilityFromResponses(
    responses: HubRequestResponseItem[],
    targetProductName?: string
  ): void {
    const target = String(targetProductName ?? '').trim();
    if (!target) {
      this.setTotalSegmentatorAvailable(
        totalSegmentatorAvailableFromStatusResponses(responses)
      );
      this.setLungScreeningAvailable(
        lungScreeningAvailableFromStatusResponses(responses)
      );
      this.setNeuroSegAvailable(neuroSegAvailableFromStatusResponses(responses));
      return;
    }
    if (isLungScreeningProduct(target)) {
      this.setLungScreeningAvailable(
        lungScreeningAvailableFromStatusResponses(responses)
      );
      return;
    }
    if (isNeuroSegProduct(target)) {
      this.setNeuroSegAvailable(neuroSegAvailableFromStatusResponses(responses));
      return;
    }
    if (isTotalSegmentatorProduct(target)) {
      this.setTotalSegmentatorAvailable(
        totalSegmentatorAvailableFromStatusResponses(responses)
      );
    }
  }

  private async _requestStatus(options?: {
    targetActor?: string;
    targetProductName?: string;
    loadWorklistStudy?: boolean;
    clearTotalSegmentatorAvailability?: boolean;
    clearLungScreeningAvailability?: boolean;
    clearNeuroSegAvailability?: boolean;
  }): Promise<HubRequestResponseItem[]> {
    const subscriber = this._client.getSessionConfig().subscriberName?.trim() ?? '';
    if (!subscriber) {
      return [];
    }

    const loadWorklistStudy = options?.loadWorklistStudy ?? true;
    if (options?.clearTotalSegmentatorAvailability) {
      this.setTotalSegmentatorAvailable(false);
      this.clearTotalSegmentatorJobStatus();
    }
    if (options?.clearLungScreeningAvailability) {
      this.setLungScreeningAvailable(false);
      this.clearLungScreeningJobStatus();
    }
    if (options?.clearNeuroSegAvailability) {
      this.setNeuroSegAvailable(false);
      this.clearNeuroSegJobStatus();
    }

    try {
      const topic = this._client.getSessionConfig().topic?.trim() ?? '';
      const statusDataType = 'STATUS';
      const message: CastMessage = {
        'subscriber.name': subscriber,
        'subscriber.product.name': this._productName,
        event: {
          'hub.event': requestEventFor(statusDataType),
          ...(topic ? { 'hub.topic': topic } : {}),
          context: { dataType: statusDataType },
        },
        'subscriber.actor': ID_ACTOR_KEYWORD,
      };
      const wireTargetActor = resolveTargetActorForWire(
        options?.targetActor ??
          (loadWorklistStudy ? WORKLIST_CLIENT_ACTOR_KEYWORD : undefined)
      );
      if (wireTargetActor !== undefined) {
        message['target.actor'] = wireTargetActor;
      }
      const wireTargetProduct = resolveTargetProductNameForWire(
        options?.targetProductName
      );
      if (wireTargetProduct !== undefined) {
        message['target.product.name'] = wireTargetProduct;
      }

      const result = await this._client.request(message);

      if (!result.ok) {
        console.warn(`${LOG_PREFIX} STATUS request failed`, result.status);
        return [];
      }

      const envelope =
        (result.data && typeof result.data === 'object'
          ? (result.data as HubRequestEnvelope)
          : undefined) ?? {};
      const responses = Array.isArray(envelope.responses)
        ? (envelope.responses as HubRequestResponseItem[])
        : [];
      this._applyStatusAvailabilityFromResponses(
        responses,
        options?.targetProductName
      );
      applyReportingFromStatusResponses(this._reportingSubscribers, responses);
      this._broadcastHubStatus();

      if (!loadWorklistStudy) {
        return responses;
      }

      let chosenData: unknown;
      for (const item of responses) {
        const actor = String(item?.actor ?? '').trim().toUpperCase();
        const itemData = item?.data;
        if (
          itemData &&
          typeof itemData === 'object' &&
          (itemData as { 'context.type'?: unknown })['context.type'] ===
            'ImagingStudy' &&
          (actor === 'WORKLIST_CLIENT' || chosenData === undefined)
        ) {
          chosenData = itemData;
          if (actor === 'WORKLIST_CLIENT') {
            break;
          }
        }
      }
      if (chosenData !== undefined) {
        const loadPromise = this._openStudyFromContextData(chosenData);
        this._showImagingStudyOpenNotification(
          loadPromise,
          'imagingstudy-open from STATUS'
        );
        await loadPromise;
      }
      return responses;
    } catch (err) {
      console.error(`${LOG_PREFIX} failed to request STATUS`, err);
      return [];
    }
  }

  private async _openStudyFromContextData(
    data: unknown
  ): Promise<ImagingStudyOpenResult | null> {
    if (!data || typeof data !== 'object') {
      return null;
    }
    const typedData = data as {
      'context.type'?: unknown;
      context?: Array<{ key?: string; resource?: unknown }> | unknown;
    };
    if (typedData['context.type'] !== 'ImagingStudy') {
      return null;
    }
    const incoming = normalizeImagingStudyContext(typedData.context);
    if (
      sameOpenImagingStudyContext(incoming, this._lastImagingStudyOpenContext)
    ) {
      console.info(
        `${LOG_PREFIX} imagingstudy-open from STATUS skipped: same study already open`
      );
      this._rememberImagingStudyOpenContext(incoming);
      if (this._viewerStudyCleared) {
        this.beginStudySession();
      }
      const uiNotificationService =
        this._servicesManager?.services?.uiNotificationService;
      uiNotificationService?.show?.({
        title: 'Imaging study',
        message: SKIP_STUDY_RELOAD_TOAST,
        type: 'info',
        id: 'hub-imagingstudy-status-skip',
        allowDuplicates: false,
        duration: 2500,
      });
      const event: NonNullable<CastMessage['event']> = {
        context: typedData.context,
      };
      const message: CastMessage = {
        'subscriber.product.name': WORKLIST_CLIENT_ACTOR_KEYWORD,
      };
      return { event, message };
    }
    const event: NonNullable<CastMessage['event']> = {
      context: typedData.context,
    };
    const message: CastMessage = {
      'subscriber.product.name': WORKLIST_CLIENT_ACTOR_KEYWORD,
    };
    await this._imagingStudyHandler.handleOpen(event, message);
    this._rememberImagingStudyOpenContext(event.context);
    this.beginStudySession();
    tryApplyPendingUsAnnotations(this._servicesManager);
    return { event, message };
  }

  private _readStoredTopic(): string {
    if (typeof window === 'undefined') {
      return '';
    }
    try {
      return window.sessionStorage.getItem(HUB_TOPIC_SESSION_KEY)?.trim() ?? '';
    } catch {
      return '';
    }
  }

  private _writeStoredTopic(topic: string): void {
    if (typeof window === 'undefined') {
      return;
    }
    try {
      const trimmed = topic.trim();
      if (trimmed) {
        window.sessionStorage.setItem(HUB_TOPIC_SESSION_KEY, trimmed);
      } else {
        window.sessionStorage.removeItem(HUB_TOPIC_SESSION_KEY);
      }
    } catch {
      // ignore
    }
  }

  private _resolveInitialTopic(configTopic?: string): {
    topic: string;
    preserveSessionTopicFromToken: boolean;
  } {
    const stripHubParamsFromUrl = () => {
      if (typeof window === 'undefined' || !window.history?.replaceState) {
        return;
      }
      const url = new URL(window.location.href);
      if (!url.searchParams.has('topic') && !url.searchParams.has('id-token')) {
        return;
      }
      url.searchParams.delete('topic');
      url.searchParams.delete('id-token');
      window.history.replaceState(null, '', url.toString());
    };

    const searchParams =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const fromUrl = searchParams?.get('topic')?.trim() ?? '';
    const idTokenParam = searchParams?.get('id-token')?.trim() ?? '';
    if (idTokenParam && idTokenParam.split('.').length >= 3) {
      this._urlHubAccessToken = idTokenParam;
    }
    if (fromUrl) {
      stripHubParamsFromUrl();
      return { topic: fromUrl, preserveSessionTopicFromToken: true };
    }

    const fromIdToken = idTokenParam ? decodeTopicFromJwt(idTokenParam) : '';
    if (fromIdToken || this._urlHubAccessToken) {
      stripHubParamsFromUrl();
      return {
        topic: fromIdToken || this._readStoredTopic() || configTopic?.trim() || '',
        preserveSessionTopicFromToken: true,
      };
    }

    const fromStorage = this._readStoredTopic();
    if (fromStorage) {
      return { topic: fromStorage, preserveSessionTopicFromToken: true };
    }
    return {
      topic: configTopic?.trim() ?? '',
      preserveSessionTopicFromToken: false,
    };
  }

  private async _start(): Promise<void> {
    const urlToken = this._urlHubAccessToken.trim();
    if (urlToken && typeof this._client.setToken === 'function') {
      console.info(
        `${LOG_PREFIX} hub auth: deep-link id-token (skip OIDC login)`
      );
      this._client.setToken(urlToken);
    } else {
      const tokenOk = await this.getToken();
      if (!tokenOk) {
        return;
      }
    }
    await this.hubSubscribe();
    const topicAfterStart = this._client.getSessionConfig().topic?.trim() ?? '';
    if (topicAfterStart) {
      this._writeStoredTopic(topicAfterStart);
    }
  }

  private _broadcastHubStatus(wsState?: string): void {
    if (wsState !== undefined) {
      this._wsState = wsState;
    }
    const next = this.getHubHeaderStatus();
    if (
      this._lastBroadcastHubHeaderStatus &&
      hubHeaderStatusEqual(this._lastBroadcastHubHeaderStatus, next)
    ) {
      return;
    }
    this._lastBroadcastHubHeaderStatus = next;
    this._broadcastEvent(HubService.EVENTS.STATUS_CHANGED, next);
  }

  private _setConferenceActive(
    active: boolean,
    title = '',
    participants?: string[]
  ): void {
    this._conferenceActive = active;
    if (!active) {
      this._conferenceTitle = '';
      this._conferenceParticipants = [];
      this._broadcastHubStatus();
      return;
    }
    this._conferenceTitle = title.trim();
    if (participants !== undefined) {
      this._conferenceParticipants = participants;
    }
    this._broadcastHubStatus();
  }

  private _applyConferenceView(view: CastConferenceView | null): void {
    this._conferenceView = view;
    if (!view) {
      this._conferenceFollowHost = false;
      this._conferenceFollowChoice = null;
      this._setConferenceActive(false);
      return;
    }
    if (view.selfRole === 'leading') {
      this._conferenceFollowHost = false;
      this._conferenceFollowChoice = null;
    } else if (view.selfRole === 'following') {
      if (this._conferenceFollowChoice === null) {
        this._conferenceFollowChoice = true;
        this._conferenceFollowHost = true;
      } else {
        this._conferenceFollowHost = this._conferenceFollowChoice;
      }
    }
    this._setConferenceActive(
      true,
      view.title,
      normalizeConferenceParticipants(view.participants)
    );
  }

  private _notifyHubDicomIngestFailure(detail: string): void {
    console.error(`${LOG_PREFIX} ${detail}`);
    this._servicesManager.services.uiNotificationService?.show?.({
      title: 'Hub DICOM',
      message: detail,
      type: 'error',
    });
  }

  /**
   * After dicom-send ingest: auto-hydrate SEG onto a viewport showing the
   * referenced series. SR / other modalities are not scheduled (browse-only).
   */
  private _scheduleHubDicomSendLayer(meta: {
    SeriesInstanceUID?: string;
    SOPInstanceUID?: string;
    Modality?: string;
  }): void {
    if (typeof window === 'undefined') {
      return;
    }

    const ingestModality = String(meta.Modality || '').toUpperCase();
    // Skip non-SEG at schedule time (Vox2SegLAM also sends landmarks SR).
    if (ingestModality && ingestModality !== 'SEG') {
      console.info(
        `${LOG_PREFIX} skip auto-hydrate for modality=${ingestModality || '(empty)'}`,
        meta.SeriesInstanceUID || '',
        meta.SOPInstanceUID || ''
      );
      return;
    }

    console.info(
      `${LOG_PREFIX} schedule SEG auto-hydrate`,
      `modality=${ingestModality || '(unknown)'}`,
      meta.SeriesInstanceUID || '',
      meta.SOPInstanceUID || ''
    );

    const { displaySetService, uiNotificationService } =
      this._servicesManager.services;
    const timeoutMs = 15000;
    const pollMs = 300;
    let settled = false;
    let unsubscribe: (() => void) | undefined;
    let timeoutId: ReturnType<typeof window.setTimeout> | undefined;
    let pollId: ReturnType<typeof window.setTimeout> | undefined;
    let inFlight = false;
    let lastPendingReason = 'waiting';

    const cleanup = () => {
      settled = true;
      unsubscribe?.();
      unsubscribe = undefined;
      if (timeoutId != null) {
        window.clearTimeout(timeoutId);
        timeoutId = undefined;
      }
      if (pollId != null) {
        window.clearTimeout(pollId);
        pollId = undefined;
      }
    };

    const notifySegFailure = (detail: string) => {
      console.warn(`${LOG_PREFIX} ${detail}`);
      uiNotificationService?.show?.({
        title: 'Segmentation',
        message: detail,
        type: 'warning',
      });
    };

    const schedulePoll = () => {
      if (settled || pollId != null) {
        return;
      }
      pollId = window.setTimeout(() => {
        pollId = undefined;
        void tick();
      }, pollMs);
    };

    const tick = async () => {
      if (settled || inFlight) {
        return;
      }
      inFlight = true;
      try {
        const result = await this._tryHubDicomSendAttach(meta);
        if (settled) {
          return;
        }
        if (result.status === 'done') {
          cleanup();
          return;
        }
        if (result.reason) {
          lastPendingReason = result.reason;
        }
        schedulePoll();
      } finally {
        inFlight = false;
      }
    };

    if (displaySetService?.subscribe && displaySetService.EVENTS?.DISPLAY_SETS_ADDED) {
      const sub = displaySetService.subscribe(
        displaySetService.EVENTS.DISPLAY_SETS_ADDED,
        () => {
          void tick();
        }
      );
      unsubscribe = () => sub.unsubscribe?.();
    }

    timeoutId = window.setTimeout(() => {
      if (settled) {
        return;
      }
      void (async () => {
        const result = await this._tryHubDicomSendAttach(meta);
        if (settled) {
          return;
        }
        if (result.status === 'done') {
          cleanup();
          return;
        }
        cleanup();
        const reason = result.reason || lastPendingReason;
        // Ingest said SEG (or modality unknown): always surface failure.
        if (!ingestModality || ingestModality === 'SEG') {
          notifySegFailure(
            `Could not auto-load the segmentation onto the viewport (${reason})`
          );
        }
      })();
    }, timeoutMs);

    queueMicrotask(() => {
      void tick();
    });
  }

  private _resolveHubLayerViewportId(): string | undefined {
    const { viewportGridService } = this._servicesManager.services;
    const active = viewportGridService.getActiveViewportId();
    if (active) {
      return active;
    }
    const viewports = viewportGridService.getState()?.viewports;
    if (!viewports?.size) {
      return undefined;
    }
    for (const [mapKey, vp] of viewports) {
      if (vp?.displaySetInstanceUIDs?.length) {
        return vp.viewportId ?? mapKey;
      }
    }
    const firstKey = viewports.keys().next();
    return firstKey.done ? undefined : firstKey.value;
  }

  /** Prefer a viewport that already shows the SEG's referenced series. */
  private _resolveHubSegViewportId(
    referencedDisplaySetUID?: string
  ): string | undefined {
    const { viewportGridService, displaySetService, cornerstoneViewportService } =
      this._servicesManager.services;
    const viewports = viewportGridService.getState()?.viewports;
    const usable = (viewportId: string | undefined) =>
      Boolean(viewportId && cornerstoneViewportService?.getViewportInfo(viewportId));

    if (referencedDisplaySetUID && viewports?.size) {
      for (const [mapKey, vp] of viewports) {
        const uids = vp?.displaySetInstanceUIDs ?? [];
        if (!uids.includes(referencedDisplaySetUID)) {
          continue;
        }
        const id = String(vp?.viewportId ?? mapKey);
        if (usable(id)) {
          return id;
        }
      }

      const refDs = displaySetService.getDisplaySetByUID(referencedDisplaySetUID);
      const refSeries = String(refDs?.SeriesInstanceUID || '').trim();
      if (refSeries) {
        for (const [mapKey, vp] of viewports) {
          const uids = vp?.displaySetInstanceUIDs ?? [];
          for (const uid of uids) {
            const ds = displaySetService.getDisplaySetByUID(uid);
            if (
              ds &&
              !ds.isOverlayDisplaySet &&
              String(ds.SeriesInstanceUID || '') === refSeries
            ) {
              const id = String(vp?.viewportId ?? mapKey);
              if (usable(id)) {
                return id;
              }
            }
          }
        }
      }
    }

    const fallback = this._resolveHubLayerViewportId();
    return usable(fallback) ? fallback : undefined;
  }

  /**
   * When MESH_SOURCE=ohif, wait for Labelmap→Surface then publish LiveSync to WEBXR.
   * Failures are logged only — hydrate success must not depend on publish.
   */
  private _maybePublishSegSurfacesToWebxr(segmentationId: string): void {
    if (MESH_SOURCE !== 'ohif') {
      return;
    }
    const topic = this._client.getSessionConfig().topic?.trim() ?? '';
    const { segmentationService } = this._servicesManager.services;
    if (!topic || !segmentationService || !segmentationId) {
      return;
    }
    void publishSegSurfacesLivesync({
      client: { publish: message => this.hubPublish(message) },
      topic,
      segmentationId,
      segmentationService,
    }).catch(err => {
      console.warn(`${LOG_PREFIX} LiveSync mesh publish failed`, err);
    });
  }

  /**
   * Resolve the ingested SEG display set and hydrate onto the referenced series viewport.
   */
  private async _tryHubDicomSendAttach(meta: {
    SeriesInstanceUID?: string;
    SOPInstanceUID?: string;
    Modality?: string;
  }): Promise<{ status: 'pending' | 'done'; modality?: string; reason?: string }> {
    const { SeriesInstanceUID, SOPInstanceUID } = meta;
    const ingestModality = String(meta.Modality || '').toUpperCase();
    if (!SeriesInstanceUID) {
      return { status: 'pending', reason: 'no SeriesInstanceUID', modality: ingestModality };
    }

    const { displaySetService, viewportGridService } =
      this._servicesManager.services;

    const candidates = displaySetService.getDisplaySetsForSeries(SeriesInstanceUID);
    if (!candidates?.length) {
      return {
        status: 'pending',
        modality: ingestModality || undefined,
        reason: 'SEG display set not created yet',
      };
    }

    const displaySet =
      (SOPInstanceUID &&
        candidates.find(ds => ds.SOPInstanceUID === SOPInstanceUID)) ??
      candidates.find(ds => String(ds.Modality || '').toUpperCase() === 'SEG') ??
      candidates[candidates.length - 1];

    if (!displaySet?.displaySetInstanceUID) {
      return {
        status: 'pending',
        modality: ingestModality || undefined,
        reason: 'SEG display set missing UID',
      };
    }

    const modality = String(displaySet.Modality || ingestModality || '').toUpperCase();

    // Policy: auto-hydrate SEG only.
    if (modality !== 'SEG') {
      return { status: 'done', modality };
    }

    let refUid = String(displaySet.referencedDisplaySetInstanceUID || '').trim();
    if (!refUid || !displaySetService.getDisplaySetByUID(refUid)) {
      const refSeries = String(displaySet.referencedSeriesInstanceUID || '').trim();
      if (refSeries) {
        const refCandidates =
          displaySetService.getDisplaySetsForSeries(refSeries) || [];
        const refDs =
          refCandidates.find(ds => !ds.isOverlayDisplaySet) || refCandidates[0];
        if (refDs?.displaySetInstanceUID) {
          refUid = refDs.displaySetInstanceUID;
          displaySet.referencedDisplaySetInstanceUID = refUid;
          // Mirror SOP handler: FoR / reconstructable drive overlay eligibility.
          if (refDs.FrameOfReferenceUID) {
            displaySet.FrameOfReferenceUID = refDs.FrameOfReferenceUID;
          }
          if (typeof refDs.isReconstructable === 'boolean') {
            displaySet.isReconstructable = refDs.isReconstructable;
          }
        }
      }
    }
    if (!refUid || !displaySetService.getDisplaySetByUID(refUid)) {
      return {
        status: 'pending',
        modality,
        reason: 'referenced series not ready',
      };
    }

    const viewportId = this._resolveHubSegViewportId(refUid);
    if (!viewportId) {
      return { status: 'pending', modality, reason: 'no ready viewport' };
    }

    const uid = displaySet.displaySetInstanceUID;
    const { segmentationService } = this._servicesManager.services;
    const hasSegRepOnViewport = () => {
      const reps =
        segmentationService?.getSegmentationRepresentations?.(viewportId) ?? [];
      return Array.isArray(reps)
        ? reps.some(
            (rep: { segmentationId?: string }) =>
              String(rep?.segmentationId || '') === uid
          )
        : false;
    };
    const hasSegmentationState = () =>
      Boolean(segmentationService?.getSegmentation?.(uid));

    const currentUids =
      viewportGridService.getDisplaySetsUIDsForViewport(viewportId) ?? [];
    // Already attached: prefer representation / segmentation state over UIDs
    // (SEG is often not listed in displaySetInstanceUIDs after in-place Surface).
    if (hasSegRepOnViewport() || (hasSegmentationState() && currentUids.includes(uid))) {
      this._maybePublishSegSurfacesToWebxr(uid);
      return { status: 'done', modality };
    }

    // Wait until the viewport has a base image/volume before attaching SEG.
    if (!currentUids.length) {
      return { status: 'pending', modality, reason: 'viewport has no base display set' };
    }

    try {
      const result = this._commandsManager.runCommand('hydrateSecondaryDisplaySet', {
        displaySet,
        viewportId,
      });
      if (result && typeof (result as Promise<unknown>).then === 'function') {
        await result;
      }

      // SEG parse never completed — do not spam addSegmentationRepresentation.
      if (!hasSegmentationState()) {
        return {
          status: 'pending',
          modality,
          reason: 'SEG parse failed / not in state',
        };
      }

      // Remounting an already-hung stack/volume pane is often a React memo no-op,
      // so presentations never apply. FleXray-style: add the representation directly.
      if (!hasSegRepOnViewport()) {
        const vpType = String(
          viewportGridService.getState()?.viewports?.get(viewportId)
            ?.viewportOptions?.viewportType || ''
        ).toLowerCase();
        const type =
          vpType === 'volume3d' || vpType === 'volume3dnext'
            ? 'Surface'
            : 'Labelmap';
        try {
          const addResult = segmentationService?.addSegmentationRepresentation?.(
            viewportId,
            { segmentationId: uid, type }
          );
          if (addResult && typeof (addResult as Promise<unknown>).then === 'function') {
            await addResult;
          }
        } catch (addErr) {
          console.warn(
            `${LOG_PREFIX} addSegmentationRepresentation fallback failed`,
            addErr
          );
        }
      }

      if (!hasSegRepOnViewport()) {
        return {
          status: 'pending',
          modality,
          reason: 'hydrate did not attach',
        };
      }

      console.info(
        `${LOG_PREFIX} hydrated SEG onto viewport ${viewportId}`,
        displaySet.SeriesInstanceUID || SeriesInstanceUID
      );
      this._maybePublishSegSurfacesToWebxr(uid);
      return { status: 'done', modality };
    } catch (err) {
      console.warn(`${LOG_PREFIX} hydrateSecondaryDisplaySet failed`, err);
      return {
        status: 'pending',
        modality,
        reason: 'hydrateSecondaryDisplaySet threw',
      };
    }
  }
}
