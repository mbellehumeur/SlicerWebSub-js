/**
 * Subscribe to OHIF SegmentationService events, cache a Hub SegCatalog, and
 * publish dicomsr-update (metadata only) for reporting / QNC clients.
 */

import { DICOMSR_UPDATE } from '@slicer-hub/client';
import {
  buildSegCatalogFromOhif,
  EMPTY_SEG_CATALOG,
  type SegCatalog,
} from './build-seg-catalog';
import { LOG_PREFIX } from './constants';
import type { ServicesManagerLike } from './types';

const DEBOUNCE_MS = 100;

export type WireSegCatalogOpts = {
  getServicesManager: () => ServicesManagerLike | null | undefined;
  /** True when Hub WS is connected and a topic is set. */
  canPublish: () => boolean;
  getTopic: () => string;
  publish: (message: Record<string, unknown>) => Promise<Response | null>;
  /** Called whenever the cached catalog changes (including empty). */
  onCatalogChange?: (catalog: SegCatalog) => void;
};

export type WireSegCatalogHandle = {
  getCatalog: () => SegCatalog;
  /** Force empty catalog (STATUS still serves empty; no dicomsr-update). */
  clearCatalog: () => void;
  /** Rebuild now (bypasses debounce). */
  refreshNow: () => void;
  unsubscribe: () => void;
};

function cloneCatalog(catalog: SegCatalog): SegCatalog {
  return {
    segmentations: Array.isArray(catalog.segmentations)
      ? catalog.segmentations.map(inst => ({
          ...inst,
          segments: (inst.segments || []).map(s => ({
            ...s,
            color: [...s.color] as [number, number, number],
            terminology: s.terminology
              ? {
                  category: s.terminology.category
                    ? { ...s.terminology.category }
                    : null,
                  type: s.terminology.type ? { ...s.terminology.type } : null,
                  typeModifier: s.terminology.typeModifier
                    ? { ...s.terminology.typeModifier }
                    : null,
                  region: s.terminology.region
                    ? { ...s.terminology.region }
                    : null,
                }
              : undefined,
          })),
        }))
      : [],
  };
}

function segmentCount(catalog: SegCatalog): number {
  return catalog.segmentations.reduce(
    (acc, s) => acc + (s.segments?.length || 0),
    0
  );
}

/**
 * Wire SegmentationService → Hub SegCatalog STATUS cache + dicomsr-update push.
 * Empty catalogs update the cache but do not publish (IRA behaviour).
 */
export function wireSegCatalog(opts: WireSegCatalogOpts): WireSegCatalogHandle {
  let lastCatalog: SegCatalog = EMPTY_SEG_CATALOG;
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  const unsubscribers: Array<() => void> = [];
  let publishing = false;

  const setCatalog = (catalog: SegCatalog, publish: boolean): void => {
    lastCatalog =
      catalog && Array.isArray(catalog.segmentations)
        ? cloneCatalog(catalog)
        : EMPTY_SEG_CATALOG;
    opts.onCatalogChange?.(lastCatalog);
    if (publish) {
      void publishStructureReportUpdate();
    }
  };

  const publishStructureReportUpdate = async (): Promise<boolean> => {
    if (!opts.canPublish()) return false;
    if (!lastCatalog.segmentations.length) return false;
    const topic = String(opts.getTopic() || '').trim();
    if (!topic) return false;
    if (publishing) return false;
    publishing = true;
    try {
      const res = await opts.publish({
        event: {
          'hub.topic': topic,
          'hub.event': DICOMSR_UPDATE,
          context: [{ key: 'segmentation', resource: lastCatalog }],
        },
      });
      const ok = Boolean(res?.ok);
      if (!ok) {
        console.warn(
          `${LOG_PREFIX} ${DICOMSR_UPDATE} failed`,
          res ? `HTTP ${res.status}` : 'No response'
        );
      } else {
        console.info(
          `${LOG_PREFIX} published ${DICOMSR_UPDATE} segments=`,
          segmentCount(lastCatalog)
        );
      }
      return ok;
    } catch (err) {
      console.error(`${LOG_PREFIX} ${DICOMSR_UPDATE} exception`, err);
      return false;
    } finally {
      publishing = false;
    }
  };

  const refresh = (): void => {
    try {
      const sm = opts.getServicesManager();
      const catalog = buildSegCatalogFromOhif({
        segmentationService: sm?.services?.segmentationService,
        displaySetService: sm?.services?.displaySetService,
        viewportGridService: sm?.services?.viewportGridService,
      });
      setCatalog(catalog, true);
    } catch (err) {
      console.error(`${LOG_PREFIX} seg catalog refresh failed`, err);
    }
  };

  const scheduleRefresh = (): void => {
    if (debounceTimer != null) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      refresh();
    }, DEBOUNCE_MS);
  };

  const trySubscribe = (): boolean => {
    const sm = opts.getServicesManager();
    const segmentationService = sm?.services?.segmentationService;
    if (!segmentationService?.subscribe || !segmentationService.EVENTS) {
      return false;
    }
    const events = [
      segmentationService.EVENTS.SEGMENTATION_ADDED,
      segmentationService.EVENTS.SEGMENTATION_MODIFIED,
      segmentationService.EVENTS.SEGMENTATION_DATA_MODIFIED,
      segmentationService.EVENTS.SEGMENTATION_REMOVED,
      segmentationService.EVENTS.SEGMENTATION_LOADING_COMPLETE,
    ].filter((e): e is string => Boolean(e));

    if (!events.length) return false;

    for (const eventName of events) {
      const { unsubscribe } = segmentationService.subscribe(
        eventName,
        scheduleRefresh
      );
      unsubscribers.push(unsubscribe);
    }
    scheduleRefresh();
    return true;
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
    getCatalog: () => cloneCatalog(lastCatalog),
    clearCatalog: () => {
      if (debounceTimer != null) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      setCatalog(EMPTY_SEG_CATALOG, false);
    },
    refreshNow: () => {
      if (debounceTimer != null) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      refresh();
    },
    unsubscribe: () => {
      if (debounceTimer != null) clearTimeout(debounceTimer);
      for (const u of unsubscribers) {
        try {
          u();
        } catch {
          /* ignore */
        }
      }
      unsubscribers.length = 0;
    },
  };
}
