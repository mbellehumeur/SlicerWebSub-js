/**
 * Publish STATUS-shaped sceneview on Hub scene-update when OHIF active
 * viewport or hanging protocol changes (HandsHover mode / HUD).
 */

import { SCENE_UPDATE } from '@slicer-hub/client';
import { buildSceneviewResponsePayload } from './build-sceneview-response';
import { HUB_OHIF_PRODUCT_NAME } from './constants';
import type { ServicesManagerLike } from './types';

const LOG = '[@slicer-hub/ohif-extension]';
const DEBOUNCE_MS = 80;

type SubscribeHandle = { unsubscribe?: () => void };

export type WireSceneviewPublishOpts = {
  getServicesManager: () => ServicesManagerLike;
  canPublish: () => boolean;
  getTopic: () => string;
  getProductName: () => string;
  publish: (message: Record<string, unknown>) => Promise<Response | null>;
};

export type WireSceneviewPublishHandle = {
  unsubscribe: () => void;
  /** Publish current sceneview immediately (e.g. after connect). */
  publishNow: () => void;
};

function sceneviewFromServices(
  servicesManager: ServicesManagerLike,
  productName: string
) {
  try {
    return buildSceneviewResponsePayload(
      productName || HUB_OHIF_PRODUCT_NAME,
      servicesManager
    );
  } catch (err) {
    console.warn(`${LOG} sceneview build failed`, err);
    return null;
  }
}

export function wireSceneviewPublish(
  opts: WireSceneviewPublishOpts
): WireSceneviewPublishHandle {
  const unsubscribers: Array<() => void> = [];
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let destroyed = false;

  const publishNow = () => {
    if (destroyed || !opts.canPublish()) return;
    const sm = opts.getServicesManager();
    if (!sm?.services?.viewportGridService) return;
    const sceneview = sceneviewFromServices(sm, opts.getProductName());
    if (!sceneview?.display?.activeViewId && !sceneview?.viewports?.length) {
      return;
    }
    const topic = opts.getTopic();
    if (!topic) return;
    void opts
      .publish({
        event: {
          'hub.topic': topic,
          'hub.event': SCENE_UPDATE,
          context: [{ key: 'sceneview', resource: sceneview }],
        },
        'target.actor': '*',
      })
      .then(res => {
        if (res && !res.ok) {
          console.warn(
            `${LOG} sceneview scene-update failed`,
            `HTTP ${res.status}`
          );
        }
      })
      .catch(err => {
        console.warn(`${LOG} sceneview scene-update exception`, err);
      });
  };

  const schedulePublish = () => {
    if (destroyed) return;
    if (debounceTimer != null) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      publishNow();
    }, DEBOUNCE_MS);
  };

  const trySubscribe = (): boolean => {
    const sm = opts.getServicesManager();
    const viewportGridService = sm?.services?.viewportGridService as
      | {
          EVENTS?: { ACTIVE_VIEWPORT_ID_CHANGED?: string };
          subscribe?: (
            eventName: string,
            cb: (evt?: unknown) => void
          ) => SubscribeHandle;
        }
      | undefined;
    const hangingProtocolService = sm?.services?.hangingProtocolService as
      | {
          EVENTS?: {
            PROTOCOL_CHANGED?: string;
            NEW_LAYOUT?: string;
          };
          subscribe?: (
            eventName: string,
            cb: (evt?: unknown) => void
          ) => SubscribeHandle;
        }
      | undefined;

    if (!viewportGridService?.subscribe || !viewportGridService.EVENTS) {
      return false;
    }

    const eventNames: string[] = [];
    const activeChanged = viewportGridService.EVENTS.ACTIVE_VIEWPORT_ID_CHANGED;
    if (activeChanged) eventNames.push(activeChanged);

    if (hangingProtocolService?.subscribe && hangingProtocolService.EVENTS) {
      const protocolChanged = hangingProtocolService.EVENTS.PROTOCOL_CHANGED;
      const newLayout = hangingProtocolService.EVENTS.NEW_LAYOUT;
      if (protocolChanged) eventNames.push(protocolChanged);
      if (newLayout) eventNames.push(newLayout);
    }

    if (!eventNames.length) return false;

    for (const eventName of eventNames) {
      const svc =
        eventName === activeChanged
          ? viewportGridService
          : hangingProtocolService;
      if (!svc?.subscribe) continue;
      const { unsubscribe } = svc.subscribe(eventName, schedulePublish);
      if (unsubscribe) unsubscribers.push(unsubscribe);
    }
    return unsubscribers.length > 0;
  };

  if (!trySubscribe()) {
    let attempts = 0;
    const timer = setInterval(() => {
      attempts += 1;
      if (trySubscribe() || attempts >= 40) {
        clearInterval(timer);
      }
    }, 250);
    unsubscribers.push(() => clearInterval(timer));
  }

  return {
    publishNow,
    unsubscribe: () => {
      destroyed = true;
      if (debounceTimer != null) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      for (const u of unsubscribers.splice(0)) {
        try {
          u();
        } catch {
          /* ignore */
        }
      }
    },
  };
}
