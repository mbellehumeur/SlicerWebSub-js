import { LOG_PREFIX } from './constants';
import type { ServicesManagerLike } from './types';

type ClearServices = {
  viewportGridService?: {
    getState?: () => {
      viewports?: Map<string, unknown> | Record<string, unknown>;
    };
    setDisplaySetsForViewports?: (
      viewportsToUpdate: Array<{
        viewportId: string;
        displaySetInstanceUIDs: string[];
      }>
    ) => void | Promise<void>;
  };
  displaySetService?: {
    activeDisplaySets?: Array<{ displaySetInstanceUID?: string }>;
    getActiveDisplaySets?: () => Array<{ displaySetInstanceUID?: string }>;
    deleteDisplaySet?: (displaySetInstanceUID: string) => void;
  };
  segmentationService?: {
    removeAllSegmentations?: () => void;
  };
  measurementService?: {
    clearMeasurements?: () => void;
  };
};

function viewportIdsFromGrid(
  viewports: Map<string, unknown> | Record<string, unknown> | undefined
): string[] {
  if (!viewports) return [];
  if (viewports instanceof Map) return [...viewports.keys()];
  return Object.keys(viewports);
}

/**
 * Clear the open study in place so OHIF Mode stays mounted (header / empty
 * viewports). Does not navigate or strip StudyInstanceUIDs — Mode chrome and
 * Hub seriesList session handle the left panel.
 *
 * Order matters when a SEG is hydrated: remove segmentations first so emptying
 * viewports / deleting display sets does not leave stale UIDs for the layout
 * selector toolbar.
 */
export async function clearHubViewerStudy(
  servicesManager: ServicesManagerLike | null | undefined
): Promise<void> {
  const services = (servicesManager?.services || {}) as ClearServices;
  const {
    viewportGridService,
    displaySetService,
    segmentationService,
    measurementService,
  } = services;

  if (typeof segmentationService?.removeAllSegmentations === 'function') {
    try {
      segmentationService.removeAllSegmentations();
    } catch (err) {
      console.warn(
        `${LOG_PREFIX} clearHubViewerStudy: removeAllSegmentations failed`,
        err
      );
    }
  }

  const viewports = viewportGridService?.getState?.()?.viewports;
  const ids = viewportIdsFromGrid(viewports);
  if (ids.length && typeof viewportGridService?.setDisplaySetsForViewports === 'function') {
    try {
      await viewportGridService.setDisplaySetsForViewports(
        ids.map(viewportId => ({
          viewportId,
          displaySetInstanceUIDs: [],
        }))
      );
    } catch (err) {
      console.warn(
        `${LOG_PREFIX} clearHubViewerStudy: setDisplaySetsForViewports failed`,
        err
      );
    }
  }

  const active =
    (typeof displaySetService?.getActiveDisplaySets === 'function'
      ? displaySetService.getActiveDisplaySets()
      : displaySetService?.activeDisplaySets) || [];
  if (typeof displaySetService?.deleteDisplaySet === 'function') {
    for (const ds of [...active]) {
      const uid = String(ds?.displaySetInstanceUID || '').trim();
      if (!uid) continue;
      try {
        displaySetService.deleteDisplaySet(uid);
      } catch (err) {
        console.warn(
          `${LOG_PREFIX} clearHubViewerStudy: deleteDisplaySet failed`,
          uid,
          err
        );
      }
    }
  }

  if (typeof measurementService?.clearMeasurements === 'function') {
    try {
      measurementService.clearMeasurements();
    } catch (err) {
      console.warn(
        `${LOG_PREFIX} clearHubViewerStudy: clearMeasurements failed`,
        err
      );
    }
  }

  console.info(
    `${LOG_PREFIX} clearHubViewerStudy: cleared ${ids.length} viewport(s), ${active.length} display set(s)`
  );
}
