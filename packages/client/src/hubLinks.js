import { isRunningInCloud } from './deployment.js';

export function httpUrlFromHubEndpoint(hubEndpoint) {
  const trimmed = String(hubEndpoint ?? '').trim();
  if (!trimmed) {
    return null;
  }
  try {
    const url = new URL(trimmed);
    if (url.protocol === 'ws:') {
      url.protocol = 'http:';
    } else if (url.protocol === 'wss:') {
      url.protocol = 'https:';
    }
    return url;
  } catch {
    return null;
  }
}

export function resolveHubAdminUrl(hubEndpoint) {
  const url = httpUrlFromHubEndpoint(hubEndpoint);
  if (!url) {
    return '';
  }
  const hubBase = url.href.endsWith('/') ? url.href : `${url.href}/`;
  return new URL('admin', hubBase).href;
}

/** Named window reused by worklist, IRA, and OHIF openEHR buttons. */
export const HUB_REPORTING_WINDOW_NAME = 'openehr-reporting';

/** Named window for reporting SPA in CDA mode (`?format=cda`). */
export const HUB_CDA_WINDOW_NAME = 'openehr-cda';

/** Named window for the IHE AIRA SPA (worklist Report Creators button). */
export const HUB_AIRA_WINDOW_NAME = 'hubViewer-aira';

/** Named window for the Classroom SPA (worklist ST-444 button). */
export const HUB_CLASSROOM_WINDOW_NAME = 'hubViewer-classroom';

/** Named window for the Worklist SPA (focus/reclaim from IRA and reporting). */
export const HUB_WORKLIST_WINDOW_NAME = 'hubViewer-worklist';

/** Named window for the HandsHover gesture SPA (IRA / OHIF header). */
export const HUB_HANDSHOVER_WINDOW_NAME = 'hubViewer-handshover';

/** Local dual-server HandsHover SPA. */
export const HANDSHOVER_CLIENT_LOCAL_URL = 'http://localhost:8180/';

/** Hub SPA mount path for HandsHover. */
export const HANDSHOVER_CLIENT_MOUNT_PATH = '/hands-hover-client/';

/**
 * True when HandsHover should open via same-origin hub mount.
 * @param {Location | null | undefined} [location]
 * @returns {boolean}
 */
function shouldUseHandsHoverHubMount(
  location = typeof window !== 'undefined' ? window.location : null
) {
  if (!location) return false;
  if (isRunningInCloud(location)) return true;
  const path = String(location.pathname || '');
  return (
    path.startsWith('/slicerlive') ||
    path.startsWith('/ohif') ||
    path.startsWith('/hands-hover-client') ||
    path.startsWith('/handshover-client') ||
    path.startsWith('/worklist-client') ||
    path.startsWith('/classroom-client') ||
    path.startsWith('/reporting-client') ||
    path.startsWith('/ihe-aira-client')
  );
}

/**
 * Base URL for the HandsHover SPA.
 * @param {Location | null | undefined} [location]
 * @returns {string}
 */
export function resolveHandsHoverClientUrl(
  location = typeof window !== 'undefined' ? window.location : null
) {
  if (location && shouldUseHandsHoverHubMount(location)) {
    return `${location.origin}${HANDSHOVER_CLIENT_MOUNT_PATH}`;
  }
  return HANDSHOVER_CLIENT_LOCAL_URL;
}

/**
 * HandsHover deep-link with optional topic / id-token.
 * @param {{ topic?: string, token?: string, location?: Location | null }} [opts]
 * @returns {string}
 */
export function buildHandsHoverOpenUrl(opts = {}) {
  const location =
    opts.location ??
    (typeof window !== 'undefined' ? window.location : null);
  const url = new URL(resolveHandsHoverClientUrl(location));
  const topic = String(opts.topic || '').trim();
  const token = String(opts.token || '').trim();
  if (topic) url.searchParams.set('topic', topic);
  if (token) url.searchParams.set('id-token', token);
  return url.toString();
}

/**
 * @typedef {{ left?: number, top?: number, width?: number, height?: number }} HubPopupOpenerBounds
 * @typedef {{ width: number, height: number, left: number, top: number }} HubPopupPlacement
 */

/**
 * DICOM SR popup size + position: to the right of the opener with 10% width overlap.
 * Shared by worklist and IRA — change size/placement here only.
 *
 * @param {HubPopupOpenerBounds | null} [openerBounds]
 *   Optional explicit opener bounds. Defaults to the current window's screen position.
 * @returns {HubPopupPlacement}
 */
export function castReportingPopupPlacement(openerBounds = null) {
  const screen =
    typeof globalThis !== 'undefined' ? globalThis.screen : null;
  const win =
    typeof globalThis !== 'undefined' && globalThis.window
      ? globalThis.window
      : null;
  const availLeft = Number(screen?.availLeft) || 0;
  const availTop = Number(screen?.availTop) || 0;
  const availW = screen?.availWidth || screen?.width || 1200;
  const availH = screen?.availHeight || screen?.height || 800;
  const openerLeft =
    openerBounds?.left ?? win?.screenX ?? win?.screenLeft ?? 0;
  const openerTop =
    openerBounds?.top ?? win?.screenY ?? win?.screenTop ?? 0;
  const openerW = Math.max(
    1,
    Number(
      openerBounds?.width ??
        win?.outerWidth ??
        Math.floor(availW * 0.5)
    ) || Math.floor(availW * 0.5)
  );

  const baseWidth = Math.min(756, Math.max(600, Math.floor(availW * 0.444)));
  const width = Math.min(availW, Math.round(baseWidth * 1.2));
  const height = Math.min(784, Math.max(624, Math.floor(availH * 0.688)));
  // Sit to the right of opener; overlap 10% of opener width.
  const overlapX = Math.max(0, Math.floor(openerW * 0.1));
  let left = openerLeft + openerW - overlapX;
  let top = openerTop;
  if (left + width > availLeft + availW) {
    left = Math.max(availLeft, availLeft + availW - width);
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

/**
 * @param {HubPopupPlacement} place
 * @returns {string}
 */
export function hubReportingPopupFeatures(place) {
  return [
    'popup',
    `width=${place.width}`,
    `height=${place.height}`,
    `left=${place.left}`,
    `top=${place.top}`,
  ].join(',');
}

/**
 * Best-effort resize/move after open (browser policy may block).
 * @param {Window | null | undefined} win
 * @param {HubPopupPlacement} place
 */
export function placeHubPopupWindow(win, place) {
  if (!win || !place) return;
  try {
    win.resizeTo(place.width, place.height);
    win.moveTo(place.left, place.top);
    win.focus();
  } catch {
    /* Cross-origin or browser policy may block move/resize. */
  }
}

export function openCastHubPopup(
  url,
  windowName,
  size = { width: 800, height: 600 }
) {
  if (!url || typeof window === 'undefined') {
    return;
  }
  const popupWidth = size.width;
  const popupHeight = size.height;
  const left = Math.max(0, Math.floor((window.screen.width - popupWidth) / 2));
  const top = Math.max(0, Math.floor((window.screen.height - popupHeight) / 2));
  const features = [
    'popup',
    `width=${popupWidth}`,
    `height=${popupHeight}`,
    `left=${left}`,
    `top=${top}`,
    'noopener',
    'noreferrer',
  ].join(',');
  window.open(url, windowName, features);
}
