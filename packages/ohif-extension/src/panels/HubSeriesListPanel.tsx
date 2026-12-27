import React, { useEffect, useState } from 'react';
import { useSystem } from '@ohif/core';
import HubService from '../services/HubService';

const DEFAULT_SERIES_LIST =
  '@ohif/extension-default.panelModule.seriesList';
const TRACKED_SERIES_LIST =
  '@ohif/extension-measurement-tracking.panelModule.seriesList';

type StudySessionPayload = {
  studySessionId?: string | null;
  cleared?: boolean;
};

function resolveStockSeriesListId(): string {
  if (typeof window === 'undefined') {
    return DEFAULT_SERIES_LIST;
  }
  const path = window.location.pathname || '';
  if (path.includes('/segmentation')) {
    return DEFAULT_SERIES_LIST;
  }
  return TRACKED_SERIES_LIST;
}

function urlHasStudyInstanceUIDs(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const params = new URLSearchParams(window.location.search);
  return [...params.getAll('StudyInstanceUIDs'), ...params.getAll('studyInstanceUIDs')].some(
    uid => uid.trim().length > 0
  );
}

/**
 * Hub left study browser: empty after imagingstudy-close; otherwise delegates
 * to the stock default/tracked seriesList and remounts on each Hub study session.
 */
export default function HubSeriesListPanel(props: Record<string, unknown>) {
  const { servicesManager, extensionManager } = useSystem();
  const hubService = servicesManager?.services?.hubService as HubService | undefined;

  const [cleared, setCleared] = useState(() =>
    Boolean(hubService?.isViewerStudyCleared?.())
  );
  const [sessionId, setSessionId] = useState<string | null>(() =>
    hubService?.getStudySessionId?.() ?? null
  );

  useEffect(() => {
    if (!hubService?.subscribe) {
      return;
    }
    const { unsubscribe } = hubService.subscribe(
      HubService.EVENTS.STUDY_SESSION_CHANGED,
      (payload?: StudySessionPayload) => {
        setCleared(Boolean(payload?.cleared));
        setSessionId(
          payload?.studySessionId != null
            ? String(payload.studySessionId)
            : null
        );
      }
    );
    return () => {
      unsubscribe?.();
    };
  }, [hubService]);

  if (cleared || !urlHasStudyInstanceUIDs()) {
    return (
      <div
        className="flex h-full items-center justify-center p-4 text-center text-sm text-muted-foreground"
        data-cy="hub-series-list-empty"
      >
        No study open
      </div>
    );
  }

  const preferredId = resolveStockSeriesListId();
  const entry =
    extensionManager?.getModuleEntry?.(preferredId) ||
    extensionManager?.getModuleEntry?.(DEFAULT_SERIES_LIST);
  const StockPanel = entry?.component as
    | React.ComponentType<Record<string, unknown>>
    | undefined;

  if (!StockPanel) {
    return (
      <div
        className="flex h-full items-center justify-center p-4 text-center text-sm text-muted-foreground"
        data-cy="hub-series-list-missing"
      >
        Study browser unavailable
      </div>
    );
  }

  const remountKey = sessionId || 'hub-study-initial';
  return <StockPanel key={remountKey} {...props} />;
}
