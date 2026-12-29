import type { CastMessage } from '@slicer-hub/client';

export type { CastMessage };

export const ID_ACTOR_KEYWORD = 'ID';
export const WORKLIST_CLIENT_ACTOR_KEYWORD = 'WORKLIST_CLIENT';
export const DEFAULT_TARGET_ACTOR_KEYWORD = 'EC';

export type HubEvent = NonNullable<CastMessage['event']>;
/** @deprecated Use HubEvent */
export type CastEvent = HubEvent;

export type GetRequestDataType =
  | 'PNGFULLSIZE'
  | 'JPGFULLSIZE'
  | 'PNGTHUMBNAIL'
  | 'JPGTHUMBNAIL';

export const SUPPORTED_GET_REQUEST_TYPES: GetRequestDataType[] = [
  'PNGFULLSIZE',
  'JPGFULLSIZE',
  'PNGTHUMBNAIL',
  'JPGTHUMBNAIL',
];

export type FilePayload =
  | { arrayBuffer: ArrayBuffer; fileName?: string; mimeType?: string }
  | { fileName: string; data: string; mimeType: string };

export type HubClientLike = {
  onMessage: (callback: (message: CastMessage) => void) => void;
  onConnectionStateChange: (
    callback: (state: string, detail?: unknown) => void
  ) => void;
  close: (options?: { hubUnsubscribe?: boolean }) => Promise<void>;
  getHubConfig: () => import('@slicer-hub/client').HubConfig;
  setTopic: (topic: string) => void;
  setToken?: (token: string) => void;
  setSubscriberName: (subscriberName: string) => void;
  setUserName?: (userName: string) => void;
  authenticate: () => Promise<{ user_name: string; code: string; expires_in?: number }>;
  getToken: (code: string) => Promise<boolean>;
  subscribe: () => Promise<number | string>;
  unsubscribe: () => Promise<void>;
  publish: (castMessage: Record<string, unknown>) => Promise<Response | null>;
  fetchPayload?: (message: CastMessage) => Promise<CastMessage>;
  fetchAllPayloads?: (message: CastMessage) => Promise<CastMessage>;
  hasPendingPayload?: (message: CastMessage) => boolean;
  getConnectionState: () => import('@slicer-hub/client').HubRuntimeState;
  getSessionConfig: () => import('@slicer-hub/client').SessionConfig;
  sendHubRequestResponse: (
    id: string,
    dataType: string,
    data: unknown,
    topic?: string
  ) => void;
  request: (args: CastMessage) => Promise<{ ok: boolean; status: number; data: unknown }>;
};

export type CommandsManagerLike = {
  runCommand: (commandName: string, commandOptions?: Record<string, unknown>) => void;
};

export type ServicesManagerLike = {
  services: {
    displaySetService: {
      getDisplaySetsForSeries: (seriesInstanceUID: string) => Array<{
        displaySetInstanceUID: string;
        SOPInstanceUID?: string;
        SeriesInstanceUID?: string;
        StudyInstanceUID?: string;
      }>;
      getDisplaySetByUID?: (uid: string) => {
        displaySetInstanceUID?: string;
        SOPInstanceUID?: string;
        SopInstanceUID?: string;
        SeriesInstanceUID?: string;
        StudyInstanceUID?: string;
        referencedSeriesInstanceUID?: string;
        SeriesDescription?: string;
        Modality?: string;
        label?: string;
        SOPClassHandlerId?: string;
      };
      activeDisplaySets?: Array<{
        displaySetInstanceUID: string;
        SeriesInstanceUID?: string;
        StudyInstanceUID?: string;
        SOPInstanceUID?: string;
        referencedSeriesInstanceUID?: string;
        SeriesDescription?: string;
        Modality?: string;
        label?: string;
        SOPClassHandlerId?: string;
      }>;
      getActiveDisplaySets?: () => Array<{
        displaySetInstanceUID: string;
        SeriesInstanceUID?: string;
        StudyInstanceUID?: string;
        SOPInstanceUID?: string;
        referencedSeriesInstanceUID?: string;
        SeriesDescription?: string;
        Modality?: string;
        label?: string;
        SOPClassHandlerId?: string;
      }>;
      deleteDisplaySet?: (displaySetInstanceUID: string) => void;
    };
    viewportGridService: {
      getActiveViewportId: () => string | undefined;
      setActiveViewportId?: (viewportId: string) => void;
      getState: () => {
        activeViewportId?: string;
        viewports?: Map<
          string,
          {
            viewportId?: string;
            displaySetInstanceUIDs?: string[];
            viewportOptions?: { viewportType?: string };
          }
        >;
      };
      getDisplaySetsUIDsForViewport: (viewportId: string) => string[];
      setDisplaySetsForViewports?: (
        viewportsToUpdate: Array<{
          viewportId: string;
          displaySetInstanceUIDs: string[];
        }>
      ) => void | Promise<void>;
      EVENTS?: {
        ACTIVE_VIEWPORT_ID_CHANGED?: string;
        LAYOUT_CHANGED?: string;
      };
      subscribe?: (
        eventName: string,
        callback: (evt?: unknown) => void
      ) => { unsubscribe: () => void };
    };
    hangingProtocolService?: {
      getActiveProtocol?: () => {
        protocol?: { id?: string };
      };
      getState?: () => { protocolId?: string } | undefined;
      EVENTS?: {
        PROTOCOL_CHANGED?: string;
        NEW_LAYOUT?: string;
      };
      subscribe?: (
        eventName: string,
        callback: (evt?: unknown) => void
      ) => { unsubscribe: () => void };
    };
    cornerstoneViewportService?: {
      getViewportInfo: (viewportId: string) => unknown;
      getCornerstoneViewport?: (viewportId: string) => {
        render?: () => void;
        getZoom?: () => number;
        setZoom?: (zoom: number) => void;
        getPan?: () => [number, number];
        setPan?: (pan: [number, number]) => void;
        getCamera?: () => { parallelScale?: number };
        setCamera?: (patch: Record<string, unknown>) => void;
      } | null;
    };
    uiNotificationService?: {
      show: (options: {
        title: string;
        message: string | ((data?: unknown) => string);
        type?: 'success' | 'error' | 'info' | 'warning' | 'loading';
        duration?: number;
        autoClose?: boolean;
        promise?: Promise<unknown>;
        promiseMessages?: {
          loading?: string;
          success?: string | ((data: unknown) => string);
          error?: string | ((error: unknown) => string);
        };
        id?: string;
        allowDuplicates?: boolean;
      }) => string;
      hide?: (id: string) => void;
    };
    segmentationService?: {
      EVENTS?: {
        SEGMENTATION_ADDED?: string;
        SEGMENTATION_MODIFIED?: string;
        SEGMENTATION_DATA_MODIFIED?: string;
        SEGMENTATION_REMOVED?: string;
        SEGMENTATION_LOADING_COMPLETE?: string;
      };
      subscribe?: (
        eventName: string,
        callback: (evt?: unknown) => void
      ) => { unsubscribe: () => void };
      getSegmentations?: () => Array<{
        segmentationId?: string;
        id?: string;
        label?: string;
        segments?:
          | Record<
              string,
              {
                segmentIndex?: number;
                label?: string;
                cachedStats?: {
                  category?: string;
                  type?: string;
                  namedStats?: {
                    volume?: { value?: number; unit?: string };
                  };
                };
              }
            >
          | Array<{
              segmentIndex?: number;
              label?: string;
              cachedStats?: {
                category?: string;
                type?: string;
                namedStats?: {
                  volume?: { value?: number; unit?: string };
                };
              };
            }>;
      }>;
      getSegmentation?: (segmentationId: string) => unknown;
      getSegmentColor?: (
        viewportId: string,
        segmentationId: string,
        segmentIndex: number
      ) => number[] | undefined | null;
      getLabelmapVolume?: (segmentationId: string) => {
        spacing?: ArrayLike<number>;
        imageData?: { getSpacing?: () => ArrayLike<number> };
        scalarData?: ArrayLike<number>;
        getScalarData?: () => ArrayLike<number>;
        voxelManager?: { getScalarData?: () => ArrayLike<number> };
      } | null;
      getSegmentationRepresentations?: (
        viewportId: string
      ) => Array<{ segmentationId?: string }> | undefined;
      addSegmentationRepresentation?: (
        viewportId: string,
        opts: { segmentationId: string; type?: string }
      ) => Promise<unknown> | unknown;
      setSegmentLabel?: (
        segmentationId: string,
        segmentIndex: number,
        label: string
      ) => void;
      removeAllSegmentations?: () => void;
    };
    measurementService?: {
      clearMeasurements?: () => void;
    };
    panelService?: {
      activatePanel: (panelId: string, forceActive?: boolean) => void;
    };
  };
};
