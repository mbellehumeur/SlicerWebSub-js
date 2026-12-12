/**
 * Parse Image Display STATUS sceneview → HandsHover ViewMode (3D vs stack).
 */

import {
  matchesHubProduct,
  productNameFromStatusResponseItem,
} from '@slicer-hub/client';
import { isViewMode, type ViewMode } from './gestures/gestures.ts';

export type ViewportKind = '2D' | '3D';

export type ActiveViewportInfo = {
  activeViewId: string | null;
  viewportType: string | null;
  viewportName: string;
  viewportKind: ViewportKind;
  layoutName: string | null;
  mode: ViewMode;
  productName: string;
  subscriberName: string;
};

type SceneviewViewport = {
  viewId?: unknown;
  name?: unknown;
  viewportType?: unknown;
};

type SceneviewPayload = {
  display?: {
    activeViewId?: unknown;
    layoutName?: unknown;
  };
  viewports?: SceneviewViewport[];
};

function statusRank(productName: string): number {
  if (matchesHubProduct(productName, 'ohif')) return 0;
  if (matchesHubProduct(productName, 'ira')) return 1;
  return 99;
}

function isVolume3dType(viewportType: string, viewId: string): boolean {
  const t = viewportType.trim().toLowerCase();
  if (t === 'volume3d' || t === 'volume3dnext') return true;
  const id = viewId.trim().toLowerCase();
  return id === 'threed' || id === '3d';
}

export function viewportKindFromActive(
  activeViewId: string | null | undefined,
  viewportType: string | null | undefined
): ViewportKind {
  return isVolume3dType(
    String(viewportType || ''),
    String(activeViewId || '')
  )
    ? '3D'
    : '2D';
}

/** Map IRA cell id / OHIF type → gesture ViewMode. */
export function viewModeFromActiveViewport(
  activeViewId: string | null | undefined,
  viewportType: string | null | undefined
): ViewMode {
  const id = String(activeViewId || '').trim();
  const type = String(viewportType || '').trim();
  if (isVolume3dType(type, id)) return '3D';

  const lower = id.toLowerCase();
  if (lower === 'axial' || lower === 'red') return 'Red';
  if (lower === 'coronal' || lower === 'green') return 'Green';
  if (lower === 'sagittal' || lower === 'yellow') return 'Yellow';
  if (lower === 'oblique') return 'Oblique';

  // OHIF stack / orthographic without IRA layout names.
  if (id || type) return 'Stack';
  return '3D';
}

/** Extract sceneview resource from Hub event context (STATUS or scene-update). */
export function sceneviewFromContext(context: unknown): unknown | null {
  if (!Array.isArray(context)) return null;
  for (const item of context) {
    if (!item || typeof item !== 'object') continue;
    const row = item as { key?: unknown; resource?: unknown };
    if (String(row.key || '').toLowerCase() !== 'sceneview') continue;
    return row.resource ?? null;
  }
  return null;
}

export function activeViewportFromSceneview(
  sceneview: unknown,
  productName = '',
  subscriberName = ''
): ActiveViewportInfo | null {
  if (!sceneview || typeof sceneview !== 'object') return null;
  const sv = sceneview as SceneviewPayload;
  const activeViewIdRaw = sv.display?.activeViewId;
  const activeViewId =
    activeViewIdRaw == null || activeViewIdRaw === ''
      ? null
      : String(activeViewIdRaw).trim() || null;
  const layoutRaw = sv.display?.layoutName;
  const layoutName =
    layoutRaw == null || layoutRaw === ''
      ? null
      : String(layoutRaw).trim() || null;
  const viewports = Array.isArray(sv.viewports) ? sv.viewports : [];
  let viewportType: string | null = null;
  let viewportName = activeViewId || '';
  if (activeViewId) {
    const match = viewports.find(
      (vp) => String(vp?.viewId || '').trim() === activeViewId
    );
    const t = String(match?.viewportType || '').trim();
    viewportType = t || null;
    const n = String(match?.name || '').trim();
    if (n) viewportName = n;
  }
  if (!activeViewId && !viewportType) return null;
  return {
    activeViewId,
    viewportType,
    viewportName: viewportName || activeViewId || '—',
    viewportKind: viewportKindFromActive(activeViewId, viewportType),
    layoutName,
    mode: viewModeFromActiveViewport(activeViewId, viewportType),
    productName: String(productName || '').trim(),
    subscriberName: String(subscriberName || '').trim(),
  };
}

/**
 * Prefer OHIF → IRA among collated STATUS responses that include sceneview.
 */
export function activeViewportFromStatusResponses(
  responses: unknown[]
): ActiveViewportInfo | null {
  const candidates: ActiveViewportInfo[] = [];
  for (const item of responses) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const data = row.data;
    if (!data || typeof data !== 'object') continue;
    const product =
      productNameFromStatusResponseItem(row) ||
      String((data as { product?: unknown }).product || '').trim();
    const subscriber = String(row.subscriber ?? '').trim();
    const sceneview = (data as { sceneview?: unknown }).sceneview;
    const info = activeViewportFromSceneview(sceneview, product, subscriber);
    if (info) candidates.push(info);
  }
  if (!candidates.length) return null;
  candidates.sort(
    (a, b) => statusRank(a.productName) - statusRank(b.productName)
  );
  return candidates[0];
}

export function isOhifProduct(productName: string): boolean {
  return matchesHubProduct(productName, 'ohif');
}

export function coerceViewMode(value: unknown): ViewMode | null {
  return isViewMode(value) ? value : null;
}
