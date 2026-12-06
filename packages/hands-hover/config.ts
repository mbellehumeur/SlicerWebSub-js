import {
  SCENE_UPDATE,
  STATUS_UPDATE,
  SUBSCRIPTION_REMOVED,
  isRunningInCloud,
  requestEventFor,
} from '@slicer-hub/client';

export const LOG_PREFIX = '[@slicer-hub/hands-hover]';

export const PRODUCT_NAME = 'HANDSHOVER';
export const HANDSHOVER_ACTOR = 'HANDSHOVER_CLIENT';

/** Minimal Hub subscription for scene sync + STATUS. */
export const SUBSCRIBE_EVENTS = [
  requestEventFor('STATUS'),
  SUBSCRIPTION_REMOVED,
  STATUS_UPDATE,
  SCENE_UPDATE,
];

export const USER_NAME_KEY = 'pw46.handshover.userName';
export const USER_HUB_STARTED_AT_KEY = 'pw46.handshover.userName.hubStartedAt';
export const USER_HUB_ORIGIN_KEY = 'pw46.handshover.userName.hubOrigin';

export type HubKey = 'local' | 'cloud' | 'cloudOidc';

export type HubDefinition = {
  label: string;
  hubEndpoint: string;
  authorizeEndpoint: string;
  tokenEndpoint: string;
  client_id: string;
  client_secret: string;
};

const HUB_CREDENTIALS = {
  client_id: 'client_id_3d_Slicer',
  client_secret: 'client_secret_3d_Slicer',
} as const;

export const HUB_DEFINITIONS: Record<HubKey, HubDefinition> = {
  local: {
    label: '3D Slicer local',
    hubEndpoint: 'http://127.0.0.1:2018/api/hub',
    authorizeEndpoint: 'http://127.0.0.1:2018/oauth/login',
    tokenEndpoint: 'http://127.0.0.1:2018/oauth/token',
    ...HUB_CREDENTIALS,
  },
  cloud: {
    label: '3D Slicer cloud (mock)',
    hubEndpoint: 'https://bellehumeur-engineering.com/api/hub',
    authorizeEndpoint: 'https://bellehumeur-engineering.com/oauth/login',
    tokenEndpoint: 'https://bellehumeur-engineering.com/oauth/token',
    ...HUB_CREDENTIALS,
  },
  cloudOidc: {
    label: '3D Slicer cloud (OIDC)',
    hubEndpoint: 'https://oidc.bellehumeur-engineering.com/api/hub',
    authorizeEndpoint: 'https://oidc.bellehumeur-engineering.com/oauth/login',
    tokenEndpoint: 'https://oidc.bellehumeur-engineering.com/oauth/token',
    ...HUB_CREDENTIALS,
  },
};

export function isHostedOnHub(location: Location = window.location): boolean {
  const path = String(location.pathname || '');
  return (
    path.startsWith('/hands-hover-client') ||
    path.startsWith('/handshover-client') ||
    path.startsWith('/worklist-client') ||
    path.startsWith('/classroom-client') ||
    path.startsWith('/reporting-client')
  );
}

export function shouldUseSameOriginHub(
  location: Location = window.location
): boolean {
  return isHostedOnHub(location) || isRunningInCloud(location);
}

function sameOriginHubDefinition(
  origin: string,
  label: string
): HubDefinition {
  return {
    label,
    hubEndpoint: `${origin}/api/hub`,
    authorizeEndpoint: `${origin}/oauth/login`,
    tokenEndpoint: `${origin}/oauth/token`,
    ...HUB_CREDENTIALS,
  };
}

export function getHubDefinitions(
  location: Location = window.location
): Record<HubKey, HubDefinition> {
  if (!shouldUseSameOriginHub(location)) {
    return HUB_DEFINITIONS;
  }
  const hosted = sameOriginHubDefinition(location.origin, 'This Slicer hub');
  return {
    local: { ...hosted, label: 'This Slicer hub' },
    cloud: { ...hosted, label: 'This Slicer hub' },
  };
}

export function hubOriginFromEndpoint(hubEndpoint: string): string | null {
  try {
    return new URL(hubEndpoint).origin;
  } catch {
    return null;
  }
}

export function getStoredUserName(): string {
  try {
    return String(localStorage.getItem(USER_NAME_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function setStoredUserName(
  userName: string,
  startedAt: string,
  hubOrigin: string | null
): void {
  try {
    localStorage.setItem(USER_NAME_KEY, String(userName || '').trim());
    if (startedAt) localStorage.setItem(USER_HUB_STARTED_AT_KEY, startedAt);
    if (hubOrigin) localStorage.setItem(USER_HUB_ORIGIN_KEY, hubOrigin);
  } catch {
    /* ignore */
  }
}

export function clearStoredUserName(): void {
  try {
    localStorage.removeItem(USER_NAME_KEY);
    localStorage.removeItem(USER_HUB_STARTED_AT_KEY);
    localStorage.removeItem(USER_HUB_ORIGIN_KEY);
  } catch {
    /* ignore */
  }
}

export function getStoredHubBinding(): {
  startedAt: string;
  hubOrigin: string;
} {
  try {
    return {
      startedAt: String(localStorage.getItem(USER_HUB_STARTED_AT_KEY) || ''),
      hubOrigin: String(localStorage.getItem(USER_HUB_ORIGIN_KEY) || ''),
    };
  } catch {
    return { startedAt: '', hubOrigin: '' };
  }
}

/** MediaPipe Tasks Vision CDN (Hand Landmarker). */
export const MEDIAPIPE_VISION_VERSION = '0.10.18';
export const MEDIAPIPE_VISION_CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VISION_VERSION}`;
export const MEDIAPIPE_WASM_URL = `${MEDIAPIPE_VISION_CDN}/wasm`;
export const MEDIAPIPE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
