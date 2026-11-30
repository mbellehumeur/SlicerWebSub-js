import { isEvidenceCreatorImagingModality } from '@slicer-hub/websub-worker-clients';

export type PublishDisplaySet = {
  displaySetInstanceUID?: string;
  StudyInstanceUID?: string;
  SeriesInstanceUID?: string;
  Modality?: string;
};

type ViewportGridLike = {
  getActiveViewportId?: () => string | undefined;
  getState?: () => {
    viewports?: Map<string, { displaySetInstanceUIDs?: string[] }>;
  };
};

type DisplaySetServiceLike = {
  activeDisplaySets?: PublishDisplaySet[];
  getDisplaySetByUID?: (uid: string) => PublishDisplaySet | undefined;
};

/**
 * Pick a volume/image display set for Evidence Creator URL publish.
 * Prefers the active viewport's imaging series; skips SEG/SR/etc. (IRA parity).
 */
export function pickImagingDisplaySetForPublish(servicesManager: {
  services: {
    displaySetService: DisplaySetServiceLike;
    viewportGridService?: ViewportGridLike;
  };
}): PublishDisplaySet {
  const displaySetService = servicesManager.services.displaySetService;
  const activeDisplaySets = displaySetService.activeDisplaySets ?? [];
  const viewportGridService = servicesManager.services.viewportGridService;

  const viewportId = viewportGridService?.getActiveViewportId?.();
  const viewports = viewportGridService?.getState?.()?.viewports;
  const viewportUids =
    (viewportId && viewports?.get?.(viewportId)?.displaySetInstanceUIDs) || [];

  for (const uid of viewportUids) {
    const id = String(uid || '').trim();
    if (!id) continue;
    const fromActive = activeDisplaySets.find(
      ds => String(ds.displaySetInstanceUID || '').trim() === id
    );
    const ds =
      fromActive ||
      (typeof displaySetService.getDisplaySetByUID === 'function'
        ? displaySetService.getDisplaySetByUID(id)
        : undefined);
    if (
      ds?.StudyInstanceUID?.trim() &&
      ds?.SeriesInstanceUID?.trim() &&
      isEvidenceCreatorImagingModality(ds.Modality)
    ) {
      return ds;
    }
  }

  const imaging = activeDisplaySets.find(
    ds =>
      !!ds?.StudyInstanceUID?.trim() &&
      !!ds?.SeriesInstanceUID?.trim() &&
      isEvidenceCreatorImagingModality(ds.Modality)
  );
  if (imaging) {
    return imaging;
  }

  const fallback = activeDisplaySets.find(
    ds => !!ds?.StudyInstanceUID?.trim() && !!ds?.SeriesInstanceUID?.trim()
  );
  if (fallback) {
    const modality = String(fallback.Modality || '').trim().toUpperCase() || 'unknown';
    throw new Error(
      `No imaging series available to send (active series modality: ${modality}). Select a CT/MR/PT/CR/DX/CBCT series.`
    );
  }

  throw new Error('No active display set with study and series UIDs');
}
