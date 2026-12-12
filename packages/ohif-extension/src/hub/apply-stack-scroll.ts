/**
 * Apply HandsHover stack gesture scene-update ops onto the active OHIF viewport.
 * Ops: `{ op: 'scroll' | 'zoom' | 'pan' | 'activateViewport', id?, delta|factor|dx/dy }`.
 *
 * Does not use commandsManager.runCommand('scroll') — OHIF registers nextImage /
 * previousImage but not a `scroll` command name.
 */

import { utilities as csUtils } from '@cornerstonejs/core';
import { opsFromSceneUpdateContext } from './apply-scene-camera';
import type { ServicesManagerLike } from './types';

const LOG = '[@slicer-hub/ohif-extension]';

type StackOp = {
  op?: string;
  id?: string;
  delta?: unknown;
  factor?: unknown;
  dx?: unknown;
  dy?: unknown;
};

type ViewportLike = {
  render?: () => void;
  getZoom?: () => number;
  setZoom?: (zoom: number) => void;
  getPan?: () => [number, number];
  setPan?: (pan: [number, number]) => void;
  getCamera?: () => { parallelScale?: number };
  setCamera?: (patch: Record<string, unknown>) => void;
};

function resolveViewportId(
  servicesManager: ServicesManagerLike,
  ops: StackOp[]
): string | null {
  const { viewportGridService } = servicesManager.services || {};
  const activeId = viewportGridService?.getActiveViewportId?.() ?? null;

  for (const op of ops) {
    const kind = String(op.op || '').toLowerCase();
    if (kind !== 'scroll' && kind !== 'zoom' && kind !== 'pan') continue;
    const id = String(op.id || '').trim();
    if (
      id &&
      id !== 'stack' &&
      activeId &&
      id !== activeId &&
      typeof viewportGridService?.setActiveViewportId === 'function'
    ) {
      try {
        viewportGridService.setActiveViewportId(id);
      } catch {
        /* ignore — still use active */
      }
      return id;
    }
    if (id && id !== 'stack') return id;
  }
  return activeId;
}

function getViewport(
  servicesManager: ServicesManagerLike,
  viewportId: string | null
): ViewportLike | null {
  if (!viewportId) return null;
  const cs = servicesManager.services?.cornerstoneViewportService as
    | { getCornerstoneViewport?: (id: string) => ViewportLike | null }
    | undefined;
  return cs?.getCornerstoneViewport?.(viewportId) ?? null;
}

function applyScroll(viewport: ViewportLike, delta: number): boolean {
  if (!delta) return false;
  try {
    csUtils.scroll(viewport as never, { delta, direction: delta });
    viewport.render?.();
    return true;
  } catch (err) {
    console.warn(`${LOG} scene-update scroll failed`, err);
    return false;
  }
}

function applyZoom(viewport: ViewportLike, factor: number): boolean {
  if (!(factor > 0) || factor === 1) return false;
  try {
    if (typeof viewport.getZoom === 'function' && typeof viewport.setZoom === 'function') {
      const current = Number(viewport.getZoom()) || 1;
      const next = current * factor;
      if (!(next > 0) || !Number.isFinite(next)) return false;
      viewport.setZoom(next);
      viewport.render?.();
      return true;
    }
    const cam = viewport.getCamera?.();
    const scale = Number(cam?.parallelScale);
    if (!(scale > 0) || typeof viewport.setCamera !== 'function') return false;
    // factor > 1 → zoom in → smaller parallelScale (matches 3D dolly semantics)
    viewport.setCamera({ parallelScale: scale / factor });
    viewport.render?.();
    return true;
  } catch (err) {
    console.warn(`${LOG} scene-update zoom failed`, err);
    return false;
  }
}

function applyPan(viewport: ViewportLike, dx: number, dy: number): boolean {
  if (!dx && !dy) return false;
  try {
    if (typeof viewport.getPan === 'function' && typeof viewport.setPan === 'function') {
      const pan = viewport.getPan() || [0, 0];
      // Gesture dx/dy are normalized (~hand travel); scale to canvas pan units.
      const scale = 400;
      viewport.setPan([
        Number(pan[0]) + dx * scale,
        Number(pan[1]) + dy * scale,
      ]);
      viewport.render?.();
      return true;
    }
    return false;
  } catch (err) {
    console.warn(`${LOG} scene-update pan failed`, err);
    return false;
  }
}

/** Cycle OHIF grid active viewport by delta (same as changeActiveViewport). */
function applyActivateViewport(
  servicesManager: ServicesManagerLike,
  delta: number
): boolean {
  if (!delta) return false;
  const { viewportGridService } = servicesManager.services || {};
  if (
    !viewportGridService?.getState ||
    typeof viewportGridService.setActiveViewportId !== 'function'
  ) {
    return false;
  }
  try {
    const { activeViewportId, viewports } = viewportGridService.getState() as {
      activeViewportId?: string;
      viewports?: Map<string, unknown>;
    };
    if (!viewports?.size) return false;
    const viewportIds = Array.from(viewports.keys());
    const currentIndex = viewportIds.indexOf(String(activeViewportId || ''));
    const nextIndex =
      (currentIndex + delta + viewportIds.length * 100) % viewportIds.length;
    const nextId = viewportIds[nextIndex];
    if (!nextId || nextId === activeViewportId) return false;
    viewportGridService.setActiveViewportId(nextId);
    console.debug(`${LOG} scene-update activateViewport applied`, {
      delta,
      from: activeViewportId,
      to: nextId,
    });
    return true;
  } catch (err) {
    console.warn(`${LOG} scene-update activateViewport failed`, err);
    return false;
  }
}

/**
 * Apply stack scroll / zoom / pan / activateViewport ops from scene-update context.
 */
export function applySceneUpdateStackScroll(
  servicesManager: ServicesManagerLike,
  _commandsManager: unknown,
  context: unknown
): boolean {
  const ops = opsFromSceneUpdateContext(context) as StackOp[];
  if (!ops.length) return false;

  let applied = false;
  let activateDelta: number | null = null;
  let scrollDelta = 0;
  let zoomFactor = 1;
  let panDx = 0;
  let panDy = 0;

  for (const op of ops) {
    const kind = String(op.op || '').toLowerCase();
    if (kind === 'activateviewport') {
      const d = Number(op.delta);
      if (Number.isFinite(d) && d !== 0) activateDelta = Math.trunc(d);
    } else if (kind === 'scroll') {
      const d = Number(op.delta);
      if (Number.isFinite(d) && d !== 0) scrollDelta += Math.trunc(d);
    } else if (kind === 'zoom') {
      const f = Number(op.factor);
      if (Number.isFinite(f) && f > 0) zoomFactor *= f;
    } else if (kind === 'pan') {
      const x = Number(op.dx);
      const y = Number(op.dy);
      if (Number.isFinite(x)) panDx += x;
      if (Number.isFinite(y)) panDy += y;
    }
  }

  if (activateDelta != null && applyActivateViewport(servicesManager, activateDelta)) {
    applied = true;
  }

  const needsViewport = Boolean(scrollDelta) || zoomFactor !== 1 || panDx || panDy;
  if (!needsViewport) return applied;

  const viewportId = resolveViewportId(servicesManager, ops);
  const viewport = getViewport(servicesManager, viewportId);
  if (!viewport) {
    console.debug(`${LOG} scene-update stack: no viewport`, { viewportId });
    return applied;
  }

  if (scrollDelta && applyScroll(viewport, scrollDelta)) {
    applied = true;
    console.debug(`${LOG} scene-update scroll applied`, {
      delta: scrollDelta,
      viewportId,
    });
  }
  if (zoomFactor !== 1 && applyZoom(viewport, zoomFactor)) {
    applied = true;
    console.debug(`${LOG} scene-update zoom applied`, {
      factor: zoomFactor,
      viewportId,
    });
  }
  if ((panDx || panDy) && applyPan(viewport, panDx, panDy)) {
    applied = true;
    console.debug(`${LOG} scene-update pan applied`, {
      dx: panDx,
      dy: panDy,
      viewportId,
    });
  }

  return applied;
}
