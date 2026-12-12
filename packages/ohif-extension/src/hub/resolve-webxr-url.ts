/**
 * Resolve Hub WebXR client URL for OHIF (worklist parity; no worklist import).
 */

import { isRunningInCloud } from '@slicer-hub/client';

export const WEBXR_URL_LOCAL = 'http://localhost:8190/';

export function hubOriginFromEndpoint(hubEndpoint: string): string | null {
  const trimmed = String(hubEndpoint || '').trim();
  if (!trimmed) return null;
  try {
    return new URL(trimmed).origin.replace(/\/$/, '');
  } catch {
    return null;
  }
}

function isLocalDevOrigin(origin: string): boolean {
  try {
    const host = new URL(origin).hostname;
    return /^(localhost|127\.0\.0\.1)$/i.test(host);
  } catch {
    return false;
  }
}

/**
 * Local OHIF + local hub → localhost:8190.
 * Cloud / hub-mounted OHIF (or non-local hub endpoint) → `{origin}/webxr-client/`.
 */
export function resolveWebxrUrl(opts: {
  location?: Location;
  hubEndpoint?: string | null;
} = {}): string {
  const location = opts.location ?? window.location;
  const hubOrigin = hubOriginFromEndpoint(opts.hubEndpoint || '');
  if (hubOrigin && !isLocalDevOrigin(hubOrigin)) {
    return `${hubOrigin}/webxr-client/`;
  }
  if (
    isRunningInCloud(location) ||
    /^\/ohif(\/|$)/i.test(location.pathname) ||
    location.pathname.startsWith('/webxr-client')
  ) {
    return `${location.origin.replace(/\/$/, '')}/webxr-client/`;
  }
  return WEBXR_URL_LOCAL;
}

export function openWebxrViewerFromOhif(opts: {
  topic: string;
  token?: string;
  hubEndpoint?: string | null;
}): { ok: boolean; reason?: string } {
  const topic = String(opts.topic || '').trim();
  const url = new URL(
    resolveWebxrUrl({ hubEndpoint: opts.hubEndpoint })
  );
  if (topic) {
    url.searchParams.set('topic', topic);
  }
  const token = String(opts.token || '').trim();
  if (token) {
    url.searchParams.set('id-token', token);
  }
  const name = topic ? `hubViewer-webxr-${topic}` : 'hubViewer-webxr';
  const win = window.open(url.toString(), name);
  if (!win) {
    return {
      ok: false,
      reason: 'Browser blocked opening WebXR — allow popups and try again',
    };
  }
  try {
    win.focus();
  } catch {
    /* ignore */
  }
  return { ok: true };
}
