import {
  DICOM_SEND,
  DICOMSR_UPDATE,
  IMAGINGSTUDY_CLOSE,
  IMAGINGSTUDY_OPEN,
  PNG_SEND,
  SCENE_UPDATE,
  STATUS_UPDATE,
  SUBSCRIPTION_REMOVED,
  isRunningInCloud,
  requestEventFor,
} from '@slicer-hub/client';

export const LOG_PREFIX = '[@slicer-hub/reporting]';

export const PRODUCT_NAME = 'RPT';
/** CDA mode (`?format=cda`) Hub product — distinct from openEHR `RPT`. */
export const PRODUCT_NAME_CDA = 'RPT-CDA';
export const REPORTING_ACTOR = 'REPORTING_CLIENT';

export type ReportFormat = 'openehr' | 'cda';

export function productNameForFormat(format: ReportFormat): string {
  return format === 'cda' ? PRODUCT_NAME_CDA : PRODUCT_NAME;
}

/** Demo EHRbase base URL (override with ?ehrbaseUrl=). */
export const EHRBASE_URL_DEFAULT = 'https://imaging-openehr.fly.dev/ehrbase';

/** Subscribe to study open/close so the report panel can show study info. */
export const SUBSCRIBE_EVENTS = [
  IMAGINGSTUDY_OPEN,
  IMAGINGSTUDY_CLOSE,
  requestEventFor('STATUS'),
  SUBSCRIPTION_REMOVED,
  STATUS_UPDATE,
  DICOM_SEND,
  PNG_SEND,
  DICOMSR_UPDATE,
  SCENE_UPDATE,
];

export const THEME_STORAGE_KEY = 'pw46.reporting.theme';
export const THEME_SLICERLIVE = 'slicerlive';
export const THEME_OHIF = 'ohif';

/** Left panel share of the reporting split, in percent. */
export const SPLIT_LEFT_STORAGE_KEY = 'pw46.reporting.splitLeftPct';

/** Segmentations table column order preference. */
export const COLUMN_ORDER_STORAGE_KEY = 'pw46.reporting.tableColumnOrder';
export type TableColumnOrder = 'controls-first' | 'identity-first';
export const TABLE_COLUMN_ORDER_DEFAULT: TableColumnOrder = 'controls-first';

export const USER_NAME_KEY = 'pw46.reporting.userName';
export const USER_HUB_STARTED_AT_KEY = 'pw46.reporting.userName.hubStartedAt';
export const USER_HUB_ORIGIN_KEY = 'pw46.reporting.userName.hubOrigin';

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

/** Standalone presets (local / mock cloud apex / OIDC cloud). */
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
    hubEndpoint:
      'https://bellehumeur-engineering.com/api/hub',
    authorizeEndpoint:
      'https://bellehumeur-engineering.com/oauth/login',
    tokenEndpoint:
      'https://bellehumeur-engineering.com/oauth/token',
    ...HUB_CREDENTIALS,
  },
  cloudOidc: {
    label: '3D Slicer cloud (OIDC)',
    hubEndpoint:
      'https://oidc.bellehumeur-engineering.com/api/hub',
    authorizeEndpoint:
      'https://oidc.bellehumeur-engineering.com/oauth/login',
    tokenEndpoint:
      'https://oidc.bellehumeur-engineering.com/oauth/token',
    ...HUB_CREDENTIALS,
  },
};

/** True when this page is served from the Slicer hub SPA mounts. */
export function isHostedOnCastHub(
  location: Location = window.location
): boolean {
  const path = String(location.pathname || '');
  return (
    path.startsWith('/worklist-client') || path.startsWith('/reporting-client')
  );
}

export function shouldUseSameOriginHub(
  location: Location = window.location
): boolean {
  return isHostedOnCastHub(location) || isRunningInCloud(location);
}

/** Global SPA URL mode (shared across worklist / classroom / reporting). */
export const SPA_SOURCE_KEY = 'pw46.hub.spaSource';
export type SpaSource = 'auto' | 'dev' | 'hub';
export const SPA_SOURCES: readonly SpaSource[] = ['auto', 'dev', 'hub'];

export function normalizeSpaSource(
  value: string | null | undefined
): SpaSource {
  return SPA_SOURCES.includes(value as SpaSource)
    ? (value as SpaSource)
    : 'auto';
}

/** Read order: ?spa= → localStorage → auto. */
export function getSpaSource(
  location: Location = window.location
): SpaSource {
  try {
    const fromQuery = new URL(location.href).searchParams.get('spa');
    if (fromQuery) return normalizeSpaSource(fromQuery);
  } catch {
    /* ignore */
  }
  try {
    return normalizeSpaSource(localStorage.getItem(SPA_SOURCE_KEY));
  } catch {
    return 'auto';
  }
}

/** Persist preference and keep ?spa= on the current page. */
export function setSpaSource(
  next: SpaSource,
  location: Location = window.location
): SpaSource {
  const value = normalizeSpaSource(next);
  try {
    localStorage.setItem(SPA_SOURCE_KEY, value);
  } catch {
    /* ignore */
  }
  try {
    const url = new URL(location.href);
    if (value === 'auto') url.searchParams.delete('spa');
    else url.searchParams.set('spa', value);
    window.history.replaceState(null, '', url.toString());
  } catch {
    /* ignore */
  }
  return value;
}

/** Propagate spa preference onto sibling open URLs (cross-port). */
export function applySpaParam(url: URL): URL {
  const spa = getSpaSource();
  if (spa === 'auto') url.searchParams.delete('spa');
  else url.searchParams.set('spa', spa);
  return url;
}

/** True when viewer URLs should use hub SPA mounts. */
export function shouldUseHubMountUrls(
  location: Location = window.location
): boolean {
  const spa = getSpaSource(location);
  if (spa === 'dev') return false;
  if (spa === 'hub') return true;
  return shouldUseSameOriginHub(location);
}

export type ResolveUrlOpts = {
  hubOrigin?: string | null;
};

function resolveMountOrigin(
  location: Location,
  hubOrigin?: string | null
): string {
  const fromArg = String(hubOrigin || '').trim().replace(/\/$/, '');
  if (fromArg) return fromArg;
  if (shouldUseSameOriginHub(location)) return location.origin;
  try {
    return new URL(HUB_DEFINITIONS.local.hubEndpoint).origin;
  } catch {
    return location.origin;
  }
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

/** Hub presets for this page (same-origin when hosted on hub / in cloud). */
export function getHubDefinitions(
  location: Location = window.location
): Record<HubKey, HubDefinition> {
  if (!shouldUseSameOriginHub(location)) {
    return HUB_DEFINITIONS;
  }
  const origin = location.origin;
  const hosted = sameOriginHubDefinition(origin, 'This instance');
  return {
    local: { ...hosted, label: 'This instance' },
    cloud: { ...hosted, label: 'This instance' },
  };
}

export type ViewerKind = 'ira' | 'ohif' | 'slim';

const VIEWER_URLS_LOCAL: Record<ViewerKind, string> = {
  ira: 'http://localhost:8130/ira/ira.html',
  ohif: 'http://localhost:3000/viewer/',
  slim: 'http://localhost:3001/',
};

export const SLICER_MIRROR_URL_LOCAL =
  'http://localhost:8130/slicer-mirror/slicer-mirror.html';

export const WORKLIST_URL_LOCAL = 'http://localhost:8140/';

/** Viewer popup URLs (dev ports vs hub mounts; see getSpaSource). */
export function resolveViewerUrls(
  location: Location = window.location,
  opts: ResolveUrlOpts = {}
): Record<ViewerKind, string> {
  if (!shouldUseHubMountUrls(location)) {
    return { ...VIEWER_URLS_LOCAL };
  }
  const origin = resolveMountOrigin(location, opts.hubOrigin);
  return {
    ira: `${origin}/slicerlive/`,
    ohif: `${origin}/ohif/viewer/`,
    slim: `${origin}/slim/`,
  };
}

/** Worklist client URL (local server or hub SPA mount). */
export function resolveWorklistUrl(
  location: Location = window.location,
  opts: ResolveUrlOpts = {}
): string {
  if (!shouldUseHubMountUrls(location)) {
    return WORKLIST_URL_LOCAL;
  }
  return `${resolveMountOrigin(location, opts.hubOrigin)}/worklist-client/`;
}

/** slicer-mirror LiveScene stream client URL. */
export function resolveSlicerMirrorUrl(
  location: Location = window.location,
  opts: ResolveUrlOpts = {}
): string {
  if (!shouldUseHubMountUrls(location)) {
    return SLICER_MIRROR_URL_LOCAL;
  }
  return `${resolveMountOrigin(location, opts.hubOrigin)}/slicer-mirror/`;
}

export function hubOriginFromEndpoint(hubEndpoint: string): string | null {
  const trimmed = String(hubEndpoint || '').trim();
  if (!trimmed) return null;
  try {
    return new URL(trimmed).origin;
  } catch {
    return null;
  }
}

export function resolveHubMetricsUrl(hubEndpoint: string): string | null {
  const trimmed = String(hubEndpoint || '').trim();
  if (!trimmed) return null;
  try {
    const base = trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
    return new URL('admin/metrics', base).href;
  } catch {
    return null;
  }
}

export function getStoredUserName(): string {
  try {
    return localStorage.getItem(USER_NAME_KEY)?.trim() || '';
  } catch {
    return '';
  }
}

export function getStoredUserHubStartedAt(): string {
  try {
    return localStorage.getItem(USER_HUB_STARTED_AT_KEY)?.trim() || '';
  } catch {
    return '';
  }
}

export function getStoredUserHubOrigin(): string {
  try {
    return localStorage.getItem(USER_HUB_ORIGIN_KEY)?.trim() || '';
  } catch {
    return '';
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

export function setStoredUserName(
  userName: string,
  hubStartedAt?: string | null,
  hubOrigin?: string | null
): void {
  const trimmed = String(userName || '').trim();
  try {
    if (!trimmed) {
      clearStoredUserName();
      return;
    }
    localStorage.setItem(USER_NAME_KEY, trimmed);
    if (hubStartedAt) {
      localStorage.setItem(USER_HUB_STARTED_AT_KEY, hubStartedAt);
    }
    if (hubOrigin) {
      localStorage.setItem(USER_HUB_ORIGIN_KEY, hubOrigin);
    }
  } catch {
    /* ignore */
  }
}

export async function fetchHubStartedAt(
  hubEndpoint: string
): Promise<string | null> {
  const metricsUrl = resolveHubMetricsUrl(hubEndpoint);
  if (!metricsUrl) return null;
  try {
    const response = await fetch(metricsUrl, { method: 'GET' });
    if (!response.ok) return null;
    const data = await response.json();
    const started = data?.started_at;
    return typeof started === 'string' && started.trim()
      ? started.trim()
      : null;
  } catch {
    return null;
  }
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

export function getStoredTableColumnOrder(): TableColumnOrder {
  try {
    const value = localStorage.getItem(COLUMN_ORDER_STORAGE_KEY)?.trim();
    if (value === 'controls-first' || value === 'identity-first') return value;
  } catch {
    /* ignore */
  }
  return TABLE_COLUMN_ORDER_DEFAULT;
}

export function setStoredTableColumnOrder(order: TableColumnOrder): void {
  try {
    localStorage.setItem(COLUMN_ORDER_STORAGE_KEY, order);
  } catch {
    /* ignore */
  }
}

export function getStoredSplitLeftPct(): number | null {
  try {
    const raw = localStorage.getItem(SPLIT_LEFT_STORAGE_KEY)?.trim();
    if (!raw) return null;
    const value = Number(raw);
    if (Number.isFinite(value) && value > 0 && value < 100) return value;
  } catch {
    /* ignore */
  }
  return null;
}

export function setStoredSplitLeftPct(pct: number): void {
  try {
    localStorage.setItem(SPLIT_LEFT_STORAGE_KEY, String(pct));
  } catch {
    /* ignore */
  }
}
