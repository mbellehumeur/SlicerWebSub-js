import {
  DICOM_SEND,
  IMAGINGSTUDY_CLOSE,
  IMAGINGSTUDY_OPEN,
  SCENE_UPDATE,
  STATUS_UPDATE,
  SUBSCRIPTION_REMOVED,
  isRunningInCloud,
  requestEventFor,
} from '@slicer-hub/client';

export const LOG_PREFIX = '[@slicer-hub/webxr]';

export const PRODUCT_NAME = 'WEBXR';
export const WEBXR_ACTOR = 'WEBXR_CLIENT';
/** Image Display role — receive EC SEG fan-out and STATUS ImagingStudy peers. */
export const IMAGE_DISPLAY_ACTOR = 'ID';

/**
 * Who produces WebXR meshes.
 * - `ohif` (default): OHIF publishes LiveSync scene-update after Surface convert;
 *   this client does not dicom-send to SEGMESH.
 * - `segmesh`: this client dicom-sends SEG → SEGMESH worker (legacy path).
 * Keep in sync with `@slicer-hub/ohif-extension` `MESH_SOURCE`.
 */
export type MeshSource = 'ohif' | 'segmesh';
export const MESH_SOURCE: MeshSource = 'ohif';

export const SUBSCRIBE_EVENTS = [
  requestEventFor('STATUS'),
  SUBSCRIPTION_REMOVED,
  STATUS_UPDATE,
  SCENE_UPDATE,
  IMAGINGSTUDY_OPEN,
  IMAGINGSTUDY_CLOSE,
  DICOM_SEND,
];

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
    path.startsWith('/webxr-client') ||
    path.startsWith('/worklist-client') ||
    path.startsWith('/classroom-client') ||
    path.startsWith('/reporting-client')
  );
}

function sameOriginHubDefinition(origin: string): HubDefinition {
  return {
    label: 'This Slicer hub',
    hubEndpoint: `${origin}/api/hub`,
    authorizeEndpoint: `${origin}/oauth/login`,
    tokenEndpoint: `${origin}/oauth/token`,
    ...HUB_CREDENTIALS,
  };
}

export function getHubDefinitions(
  location: Location = window.location
): Record<HubKey, HubDefinition> {
  if (!isHostedOnHub(location) && !isRunningInCloud(location)) {
    return HUB_DEFINITIONS;
  }
  const hosted = sameOriginHubDefinition(location.origin);
  return {
    local: hosted,
    cloud: hosted,
  };
}

export const THEME_STORAGE_KEY = 'pw46.webxr.theme';
export const THEME_SLICERLIVE = 'slicerlive';
export const THEME_OHIF = 'ohif';
export const WORKLIST_URL_LOCAL = 'http://localhost:8140/';
export const OHIF_URL_LOCAL = 'http://localhost:3000/viewer/';

export function hubOriginFromEndpoint(hubEndpoint: string): string | null {
  const trimmed = String(hubEndpoint || '').trim();
  if (!trimmed) return null;
  try {
    return new URL(trimmed).origin;
  } catch {
    return null;
  }
}

function resolveMountOrigin(
  location: Location,
  hubOrigin?: string | null
): string {
  const fromArg = String(hubOrigin || '')
    .trim()
    .replace(/\/$/, '');
  if (fromArg) return fromArg;
  if (isHostedOnHub(location) || isRunningInCloud(location)) {
    return location.origin;
  }
  try {
    return new URL(HUB_DEFINITIONS.local.hubEndpoint).origin;
  } catch {
    return location.origin;
  }
}

/** Worklist client URL (local server or hub SPA mount). */
export function resolveWorklistUrl(
  location: Location = window.location,
  opts: { hubOrigin?: string | null } = {}
): string {
  if (!isHostedOnHub(location) && !isRunningInCloud(location)) {
    return WORKLIST_URL_LOCAL;
  }
  return `${resolveMountOrigin(location, opts.hubOrigin)}/worklist-client/`;
}

/** OHIF viewer URL (local server or hub SPA mount). */
export function resolveOhifUrl(
  location: Location = window.location,
  opts: { hubOrigin?: string | null } = {}
): string {
  if (!isHostedOnHub(location) && !isRunningInCloud(location)) {
    return OHIF_URL_LOCAL;
  }
  return `${resolveMountOrigin(location, opts.hubOrigin)}/ohif/viewer/`;
}

export function getStoredTheme(): string {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY)?.trim();
    if (value === THEME_OHIF || value === THEME_SLICERLIVE) return value;
  } catch {
    /* ignore */
  }
  return THEME_SLICERLIVE;
}

export function setStoredTheme(theme: string): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    /* ignore */
  }
}

export function applyTheme(theme: string): void {
  const next =
    theme === THEME_OHIF || theme === THEME_SLICERLIVE
      ? theme
      : THEME_SLICERLIVE;
  document.documentElement.setAttribute('data-theme', next);
  setStoredTheme(next);
  document
    .querySelectorAll<HTMLButtonElement>('[data-theme-option]')
    .forEach((btn) => {
      const on = btn.dataset.themeOption === next;
      btn.setAttribute('aria-checked', on ? 'true' : 'false');
    });
}
