/**
 * Decide whether an inbound Hub scene-update is 3D-relevant for WebXR.
 * Keep LiveSync meshes + cam1; discard stack viewport ops and other non-3D.
 */

import { batchContextFiles, messageEventContext } from '@slicer-hub/client';
import {
  HUB_CAM_NODE_ID,
  opsFromSceneUpdateContext,
  type SceneOp,
} from './apply-scene-camera.ts';
import { wireFromSceneUpdateContext } from './livesync.ts';

function isCam1Op(op: SceneOp): boolean {
  const id = String(op.id || '').trim();
  if (id === HUB_CAM_NODE_ID) return true;
  if (op.node && String(op.node.type || '') === 'camera') return true;
  return false;
}

function contextHasHubBlobPayloads(context: unknown, eventObj: unknown): boolean {
  const fromEvent = batchContextFiles(eventObj as never) as Array<{
    payloadIds?: unknown;
  }>;
  if (
    fromEvent.some(
      (f) => Array.isArray(f.payloadIds) && f.payloadIds.length > 0
    )
  ) {
    return true;
  }
  if (!Array.isArray(context)) return false;
  for (const item of context) {
    if (!item || typeof item !== 'object') continue;
    const row = item as { key?: unknown; resource?: { files?: unknown } };
    if (String(row.key || '').toLowerCase() !== 'livesync') continue;
    const files = row.resource?.files;
    if (!Array.isArray(files)) continue;
    if (
      files.some(
        (f) =>
          f &&
          typeof f === 'object' &&
          Array.isArray((f as { payloadIds?: unknown }).payloadIds) &&
          (f as { payloadIds: unknown[] }).payloadIds.length > 0
      )
    ) {
      return true;
    }
  }
  return false;
}

/**
 * True when WebXR should apply this scene-update (LiveSync meshes or cam1).
 * Stack scroll/zoom/pan/activateViewport and sceneview-only updates return false.
 */
export function isWebxr3dSceneUpdate(
  message: Record<string, unknown>
): boolean {
  const eventObj = (message.event || {}) as Record<string, unknown>;
  const context =
    eventObj.context != null
      ? eventObj.context
      : messageEventContext(message as never);

  if (wireFromSceneUpdateContext(context) != null) return true;
  if (contextHasHubBlobPayloads(context, eventObj)) return true;

  const ops = opsFromSceneUpdateContext(context);
  if (ops.some(isCam1Op)) return true;

  return false;
}
