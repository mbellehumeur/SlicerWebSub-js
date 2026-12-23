import {
  deleteHubConference,
} from '@slicer-hub/client';
import {
  createHubConferenceDialog,
  createHubConferenceInviteController,
  HUB_CONFERENCE_ICON_SVG,
  shouldShowConferenceInvite,
  showHubInfoToast,
} from '@slicer-hub/conference-ui';
import {
  applyHeaderChrome,
  applyReportingChrome,
  conferenceStringsFor,
  persistLocale,
  applyDocumentLocale,
  resolveStoredLocale,
  wireLanguagePicker,
  type AppLocale,
} from '@slicer-hub/i18n';
import {
  addMeasurementForSegment,
  addMeasurementForSelectedOrFirst,
  addSnapshotAndRequestPng,
  autoConnect,
  createInitialState,
  downloadSnapshotLocally,
  handleReportingClose,
  hubEndpoint,
  openSnapshotFullView,
  refreshReportContextFromStatus,
  hydrateAnomaliesFromReport,
  hydrateMeasurementsFromReport,
  removeAnomaly,
  removeMeasurement,
  removeSnapshot,
  rebindSessionUserName,
  requestStatusFromHostWorklist,
  selectMeasurement,
  selectSegment,
  setConferenceFollowHost,
  setConferenceHubHandler,
  setConferenceView,
  setSegOpacity,
  setSegmentOpacity,
  setStatusListener,
  setStudyListener,
  toggleAllSegmentVisibility,
  toggleLabelsVisibility,
  toggleSegmentVisibility,
  type AppState,
} from './hub';
import {
  getSpaSource,
  getStoredTableColumnOrder,
  getStoredTheme,
  normalizeSpaSource,
  REPORTING_ACTOR,
  setSpaSource,
  setStoredTableColumnOrder,
  setStoredTheme,
  THEME_OHIF,
  THEME_SLICERLIVE,
} from './config';
import {
  closeMenus,
  mountSegOpacityChip,
  mountSegmentOpacityChips,
  renderReportContext,
  renderReportDisplay,
  renderOpenehrComposition,
  renderOpenehrTitleActions,
  renderCdaDocument,
  renderConferenceRoster,
  setSessionStatusControl,
  updateConnectionStatusUi,
} from './reporting-ui';
import { loadDemoCdaReport, syncAppStateToCda } from './cda';
import {
  createDraftOpenehrReport,
  downloadFhirDocumentBundle,
  loadDemoOpenehrReport,
  refreshDraftFromOpenStudy,
  resolveCompositionTarget,
  syncAppStateToOpenehr,
} from './openehr';
import {
  setViewerButtonsEnabled,
  updateViewerPresenceButtons,
  wireViewerButtons,
} from './viewers';
import { wireInferenceInfoButtons } from './inference-info-dialog';

function applyTheme(theme: string): void {
  const next = theme === THEME_OHIF ? THEME_OHIF : THEME_SLICERLIVE;
  document.documentElement.dataset.theme = next;
  setStoredTheme(next);
  document
    .querySelectorAll<HTMLButtonElement>('[data-theme-option]')
    .forEach((btn) => {
      const active = btn.dataset.themeOption === next;
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });
}

function applyReportFormatChrome(state: AppState): void {
  const isCda = state.reportFormat === 'cda';
  document.title = isCda ? 'CDA — Report' : 'EU Imaging Report';
  const brand = document.querySelector('.rp-brand');
  if (brand) brand.textContent = isCda ? 'CDA' : 'EU Imaging Report';
  const panel = document.querySelector('.rp-split-right');
  if (panel) {
    panel.setAttribute('aria-label', 'Imaging Report');
  }
  const title = document.getElementById('imagingReportTitle');
  if (title) title.textContent = 'Imaging Report';
}

function remountRightPanel(state: AppState): void {
  const el = document.getElementById('openehrComposition');
  const actions = document.getElementById('imagingReportActions');
  if (!el) return;
  if (state.reportFormat === 'cda') {
    if (actions) actions.innerHTML = '';
    renderCdaDocument(el, state);
  } else {
    if (actions) renderOpenehrTitleActions(actions, state);
    renderOpenehrComposition(el, state);
  }
}

const OPENEHR_EDIT_FIELDS = new Set([
  'bodyWeightKg',
  'heightCm',
  'pregnancyAssertion',
  'relevantCondition',
  'gender',
  'studyName',
  'modality',
  'targetBodySite',
  'studyDate',
  'clinicalIndication',
  'findings',
  'comparisonFindings',
  'impression',
  'imagingDiagnosis',
  'examRecommendation',
  'clinicalSummary',
  'accession',
  'contrastNote',
  'studyDescription',
  'impressionDiagnosis',
  'recommendationText',
  'followUpRequest',
]);

function applyOpenehrFieldEdit(
  state: AppState,
  key: string,
  value: string
): void {
  if (!state.openehrReport || !OPENEHR_EDIT_FIELDS.has(key)) return;
  Object.assign(state.openehrReport, { [key]: value });
}

function wireOpenehrPanel(state: AppState): void {
  const panel = document.querySelector('.rp-split-right') as HTMLElement | null;
  const el = document.getElementById('openehrComposition');
  if (!panel || !el || panel.dataset.openehrWired === '1') return;
  panel.dataset.openehrWired = '1';
  el.addEventListener('input', (ev) => {
    const t = ev.target as HTMLElement | null;
    const fieldEl = t?.closest('[data-openehr-field]') as
      | HTMLInputElement
      | HTMLTextAreaElement
      | null;
    if (!fieldEl?.dataset.openehrField) return;
    if (state.reportFormat !== 'openehr') return;
    applyOpenehrFieldEdit(state, fieldEl.dataset.openehrField, fieldEl.value);
  });
  const closeDownloadMenu = () => {
    const menu = panel.querySelector(
      '[data-openehr-download-menu]'
    ) as HTMLElement | null;
    const toggle = panel.querySelector(
      '[data-openehr-download-toggle]'
    ) as HTMLButtonElement | null;
    if (menu) menu.hidden = true;
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
  };
  const closeViewMenu = () => {
    const menu = panel.querySelector(
      '[data-openehr-view-menu]'
    ) as HTMLElement | null;
    const toggle = panel.querySelector(
      '[data-openehr-view-toggle]'
    ) as HTMLButtonElement | null;
    if (menu) menu.hidden = true;
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
  };
  const startEehrxDownload = () => {
    const uid = String(state.openehrReport?.compositionUid || '').trim();
    if (!uid) {
      state.openehrSyncDetail = 'Sync to openEHR first';
      remountRightPanel(state);
      return;
    }
    if (state.openehrFhirDownloading) return;
    state.openehrFhirDownloading = true;
    state.openehrSyncDetail = '';
    remountRightPanel(state);
    void downloadFhirDocumentBundle(uid)
      .then((objectUid) => {
        state.openehrFhirDownloading = false;
        state.openehrSyncDetail = `Downloaded EEHRxF document Bundle ${objectUid}`;
        remountRightPanel(state);
      })
      .catch((err) => {
        state.openehrFhirDownloading = false;
        state.openehrSyncDetail =
          err instanceof Error ? err.message : String(err);
        remountRightPanel(state);
        console.error('[@slicer-hub/reporting] FHIR download failed', err);
      });
  };
  document.addEventListener('click', (ev) => {
    const t = ev.target as HTMLElement | null;
    if (!t?.closest('.rp-openehr-download')) closeDownloadMenu();
    if (!t?.closest('.rp-openehr-view')) closeViewMenu();
  });
  panel.addEventListener('click', (ev) => {
    const t = ev.target as HTMLElement | null;
    const removeAnomalyBtn = t?.closest(
      '[data-remove-anomaly]'
    ) as HTMLElement | null;
    if (removeAnomalyBtn?.dataset.removeAnomaly) {
      ev.stopPropagation();
      removeAnomaly(state, removeAnomalyBtn.dataset.removeAnomaly);
      remountRightPanel(state);
      return;
    }
    if (state.reportFormat !== 'openehr') return;
    const downloadToggle = t?.closest(
      '[data-openehr-download-toggle]'
    ) as HTMLButtonElement | null;
    if (downloadToggle) {
      const menu = panel.querySelector(
        '[data-openehr-download-menu]'
      ) as HTMLElement | null;
      if (!menu || downloadToggle.disabled) return;
      closeViewMenu();
      const open = menu.hidden;
      menu.hidden = !open;
      downloadToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      return;
    }
    const downloadChoice = t?.closest(
      '[data-openehr-download-format]'
    ) as HTMLElement | null;
    if (downloadChoice?.dataset.openehrDownloadFormat) {
      closeDownloadMenu();
      if (downloadChoice.dataset.openehrDownloadFormat === 'eehrx') {
        startEehrxDownload();
      }
      return;
    }
    const viewToggle = t?.closest(
      '[data-openehr-view-toggle]'
    ) as HTMLButtonElement | null;
    if (viewToggle) {
      const menu = panel.querySelector(
        '[data-openehr-view-menu]'
      ) as HTMLElement | null;
      if (!menu || viewToggle.disabled) return;
      closeDownloadMenu();
      const open = menu.hidden;
      menu.hidden = !open;
      viewToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      return;
    }
    const viewChoice = t?.closest('[data-openehr-view]') as HTMLElement | null;
    if (viewChoice?.dataset.openehrView === 'ihe-imr' || viewChoice?.dataset.openehrView === 'ihe-idr') {
      state.openehrView = viewChoice.dataset.openehrView;
      remountRightPanel(state);
      return;
    }
    if (!t?.closest('[data-openehr-sync]')) return;
    if (state.reportFormat !== 'openehr') return;
    if (state.openehrSyncing) return;
    state.openehrSyncing = true;
    state.openehrSyncDetail = '';
    remountRightPanel(state);
    void syncAppStateToOpenehr(state)
      .then((report) => {
        const keptAnomalies = (state.anomalies || []).map((a) => ({ ...a }));
        state.openehrReport = report;
        // Prefer composition anomalies when the EU FLAT round-trip returned them.
        state.anomalies =
          (report.anomalies || []).length > 0
            ? (report.anomalies || []).map((a) => ({ ...a }))
            : keptAnomalies;
        if (state.openehrReport && !(state.openehrReport.anomalies || []).length) {
          state.openehrReport.anomalies = keptAnomalies.map((a) => ({ ...a }));
        }
        state.openehrLoadError = '';
        state.openehrSyncing = false;
        state.openehrSyncDetail = `Synced ${new Date().toLocaleTimeString()}`;
        remountRightPanel(state);
        console.info(
          '[@slicer-hub/reporting] openEHR sync',
          report.compositionUid
        );
      })
      .catch((err) => {
        state.openehrSyncing = false;
        state.openehrSyncDetail =
          err instanceof Error ? err.message : String(err);
        remountRightPanel(state);
        console.error('[@slicer-hub/reporting] openEHR sync failed', err);
      });
  });
}

function wireCdaPanel(state: AppState): void {
  const el = document.getElementById('openehrComposition');
  if (!el || el.dataset.cdaWired === '1') return;
  el.dataset.cdaWired = '1';
  el.addEventListener('click', (ev) => {
    const t = ev.target as HTMLElement | null;
    if (!t?.closest('[data-cda-sync]')) return;
    if (state.reportFormat !== 'cda') return;
    if (state.cdaSyncing) return;
    state.cdaSyncing = true;
    state.cdaSyncDetail = '';
    remountRightPanel(state);
    void syncAppStateToCda(state)
      .then((report) => {
        state.cdaReport = report;
        state.cdaLoadError = '';
        state.cdaSyncing = false;
        state.cdaSyncDetail = `Synced ${new Date().toLocaleTimeString()}`;
        remountRightPanel(state);
        console.info(
          '[@slicer-hub/reporting] CDA sync',
          report.documentUniqueId
        );
      })
      .catch((err) => {
        state.cdaSyncing = false;
        state.cdaSyncDetail =
          err instanceof Error ? err.message : String(err);
        remountRightPanel(state);
        console.error('[@slicer-hub/reporting] CDA sync failed', err);
      });
  });
}

function remountDisplay(state: AppState, reportDisplay: HTMLElement): void {
  renderReportDisplay(reportDisplay, state);
  remountRightPanel(state);
  mountSegOpacityChip(
    reportDisplay,
    () => state.segOpacity,
    (o) => setSegOpacity(state, o)
  );
  mountSegmentOpacityChips(
    reportDisplay,
    (n) => state.segmentOpacity[n] ?? 1,
    (n, o) => setSegmentOpacity(state, n, o)
  );
}

function wireReportDisplay(state: AppState, reportDisplay: HTMLElement): void {
  reportDisplay.addEventListener('click', (ev) => {
    const t = ev.target as HTMLElement | null;
    if (t?.closest('#rpRefreshIdBtn')) {
      void refreshReportContextFromStatus(state);
      return;
    }
    if (t?.closest('[data-add-snapshot]')) {
      void addSnapshotAndRequestPng(state);
      return;
    }
    const viewSnap = t?.closest(
      '[data-view-snapshot]'
    ) as HTMLElement | null;
    if (viewSnap?.dataset.viewSnapshot) {
      ev.stopPropagation();
      openSnapshotFullView(state, viewSnap.dataset.viewSnapshot);
      return;
    }
    const downloadSnap = t?.closest(
      '[data-download-snapshot]'
    ) as HTMLElement | null;
    if (downloadSnap?.dataset.downloadSnapshot) {
      ev.stopPropagation();
      downloadSnapshotLocally(state, downloadSnap.dataset.downloadSnapshot);
      return;
    }
    const deleteSnap = t?.closest(
      '[data-delete-snapshot]'
    ) as HTMLElement | null;
    if (deleteSnap?.dataset.deleteSnapshot) {
      ev.stopPropagation();
      removeSnapshot(state, deleteSnap.dataset.deleteSnapshot);
      return;
    }
    if (t?.closest('[data-column-order-switch]')) {
      const next =
        getStoredTableColumnOrder() === 'controls-first'
          ? 'identity-first'
          : 'controls-first';
      setStoredTableColumnOrder(next);
      remountDisplay(state, reportDisplay);
      return;
    }
    if (
      t?.closest('#rpSegOpacityChip') ||
      t?.closest('[data-seg-opacity]')
    ) {
      return;
    }
    if (t?.closest('#rpSegAllVisBtn')) {
      void toggleAllSegmentVisibility(state);
      return;
    }
    if (t?.closest('#rpLabelsVisSwitch')) {
      void toggleLabelsVisibility(state);
      return;
    }
    const removeBtn = t?.closest(
      '[data-remove-measurement]'
    ) as HTMLElement | null;
    if (removeBtn?.dataset.removeMeasurement) {
      ev.stopPropagation();
      removeMeasurement(state, removeBtn.dataset.removeMeasurement);
      return;
    }
    const addBtn = t?.closest('[data-add-measurement]') as HTMLElement | null;
    if (addBtn) {
      ev.stopPropagation();
      const segNum = Number(addBtn.dataset.segNumber);
      if (Number.isFinite(segNum)) {
        addMeasurementForSegment(
          state,
          segNum,
          addBtn.dataset.segSop || undefined
        );
      } else {
        addMeasurementForSelectedOrFirst(state);
      }
      return;
    }
    const eye = t?.closest('[data-seg-vis]') as HTMLElement | null;
    if (eye?.dataset.segVis != null) {
      ev.stopPropagation();
      void toggleSegmentVisibility(state, Number(eye.dataset.segVis));
      return;
    }
    const measRow = t?.closest('[data-measurement-id]') as HTMLElement | null;
    if (measRow?.dataset.measurementId) {
      selectMeasurement(state, measRow.dataset.measurementId);
      return;
    }
    const segRow = t?.closest('[data-seg-number]') as HTMLElement | null;
    if (segRow?.dataset.segNumber != null) {
      const num = Number(segRow.dataset.segNumber);
      if (Number.isFinite(num)) {
        selectSegment(state, num, segRow.dataset.segSop || '');
      }
    }
  });
}

function wireMenus(_state: AppState): void {
  const settingsBtn = document.getElementById(
    'castSettingsBtn'
  ) as HTMLButtonElement;
  const settingsMenu = document.getElementById(
    'castSettingsMenu'
  ) as HTMLElement;
  const aboutModal = document.getElementById('aboutModal') as HTMLElement;

  const closeAllMenus = () => {
    closeMenus(settingsMenu);
  };

  settingsBtn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    const open = settingsMenu.hidden;
    closeAllMenus();
    settingsMenu.hidden = !open;
    settingsBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  document.addEventListener('click', () => {
    closeAllMenus();
    settingsBtn.setAttribute('aria-expanded', 'false');
  });

  settingsMenu.addEventListener('click', (ev) => ev.stopPropagation());

  document
    .querySelectorAll<HTMLButtonElement>('[data-theme-option]')
    .forEach((btn) => {
      btn.addEventListener('click', () => {
        applyTheme(btn.dataset.themeOption || THEME_SLICERLIVE);
        closeAllMenus();
      });
    });

  document.getElementById('castAboutBtn')?.addEventListener('click', () => {
    aboutModal.hidden = false;
    closeAllMenus();
  });

  document.querySelectorAll('[data-close-modal]').forEach((el) => {
    el.addEventListener('click', () => {
      aboutModal.hidden = true;
    });
  });
}

function boot(): void {
  const locale = resolveStoredLocale();
  applyDocumentLocale(locale);
  applyHeaderChrome(document, locale);
  applyReportingChrome(document, locale);
  const conf = conferenceStringsFor(locale);
  const startBtn = document.getElementById(
    'startConferenceBtn'
  ) as HTMLButtonElement | null;
  if (startBtn) {
    startBtn.innerHTML = HUB_CONFERENCE_ICON_SVG;
    startBtn.setAttribute('aria-label', conf.conferencing);
    if (!startBtn.disabled) startBtn.title = conf.conferencing;
    else startBtn.title = conf.subscribeHubFirst;
  }
  const endBtn0 = document.getElementById(
    'endConferenceBtn'
  ) as HTMLButtonElement | null;
  if (endBtn0) {
    endBtn0.textContent = conf.leaveConference;
    endBtn0.setAttribute('aria-label', conf.leaveConference);
    endBtn0.title = conf.leaveConference;
  }
  applyTheme(getStoredTheme());

  const state = createInitialState();
  const spaSelect = document.getElementById(
    'spaSourceSelect'
  ) as HTMLSelectElement | null;
  if (spaSelect) {
    spaSelect.value = getSpaSource();
    spaSelect.addEventListener('change', () => {
      setSpaSource(normalizeSpaSource(spaSelect.value));
    });
  }
  let statusWrap: HTMLElement | null = null;
  const reportDisplay = document.getElementById('reportDisplay') as HTMLElement;
  const confStrings = () => conferenceStringsFor(resolveStoredLocale());

  setStatusListener((s) => {
    updateConnectionStatusUi(statusWrap, s);
    setViewerButtonsEnabled(s.connection === 'connected', s);
  });
  setStudyListener((s) => {
    if (s.reportFormat === 'openehr' && refreshDraftFromOpenStudy(s)) {
      remountRightPanel(s);
    }
    renderReportContext(s);
    remountDisplay(s, reportDisplay);
    updateViewerPresenceButtons(s);
  });

  let conferenceDialog: ReturnType<typeof createHubConferenceDialog> | null =
    null;
  let inviteController: ReturnType<
    typeof createHubConferenceInviteController
  > | null = null;
  let openConferenceDialog = (
    _anchor?: HTMLElement | null
  ): void => {
    console.warn('[@slicer-hub/reporting] conference dialog not available');
  };
  try {
    conferenceDialog = createHubConferenceDialog({
      classPrefix: 'hub-conference',
      strings: confStrings(),
      getSession: () => ({
        hubEndpoint: hubEndpoint(state),
        topic: state.topic,
        subscriberName: state.subscriberName,
        userName: state.userName,
        connected: state.connection === 'connected',
        accessToken:
          state.client?.getConnectionState?.()?.token?.trim() || '',
      }),
      onConferenceChange: (view) => {
        setConferenceView(state, view);
      },
      onFollowChange: (followHost) => {
        setConferenceFollowHost(state, followHost);
      },
      onUserNameChange: async (userName) => {
        await rebindSessionUserName(state, userName);
      },
    });
    setSessionStatusControl(conferenceDialog.getSessionControl());
    statusWrap = conferenceDialog.getSessionControl().label;
    openConferenceDialog = (anchor) => conferenceDialog!.open(anchor ?? null);
  } catch (err) {
    console.error('[@slicer-hub/reporting] conference dialog init failed', err);
  }

  try {
    inviteController = createHubConferenceInviteController({
      classPrefix: 'hub-conference-invite',
      strings: confStrings(),
      getSession: () => ({
        hubEndpoint: hubEndpoint(state),
        topic: state.topic,
        subscriberName: state.subscriberName,
        userName: state.userName,
        connected: state.connection === 'connected',
        accessToken:
          state.client?.getConnectionState?.()?.token?.trim() || '',
      }),
      shouldShow: () =>
        shouldShowConferenceInvite({
          selfActors: [REPORTING_ACTOR],
          connectedActors: [],
        }),
      onConferenceChange: (view) => {
        setConferenceView(state, view);
      },
      onFollowChange: (followHost, invite) => {
        setConferenceFollowHost(state, followHost);
        const hostTopic = String(invite?.hostTopic || '').trim();
        if (followHost && hostTopic) {
          void requestStatusFromHostWorklist(state, hostTopic);
        }
      },
      onLeadChange: (info) => {
        const label =
          String(info?.leaderLabel || info?.leaderUserName || '').trim() ||
          'Someone';
        showHubInfoToast(`${label} took over`);
      },
    });
    setConferenceHubHandler((message) =>
      inviteController!.handleHubMessage(message)
    );
  } catch (err) {
    console.error('[@slicer-hub/reporting] conference invite init failed', err);
  }

  wireLanguagePicker({
    getLocale: resolveStoredLocale,
    setLocale: (code: AppLocale) => {
      persistLocale(code);
      applyHeaderChrome(document, code);
      applyReportingChrome(document, code);
      const strings = conferenceStringsFor(code);
      conferenceDialog?.setStrings?.(strings);
      inviteController?.setStrings?.(strings);
      const startBtn = document.getElementById(
        'startConferenceBtn'
      ) as HTMLButtonElement | null;
      if (startBtn) {
        if (!startBtn.querySelector('svg')) {
          startBtn.innerHTML = HUB_CONFERENCE_ICON_SVG;
        }
        startBtn.setAttribute('aria-label', strings.conferencing);
        if (!startBtn.disabled) startBtn.title = strings.conferencing;
        else startBtn.title = strings.subscribeHubFirst;
      }
      const endBtn = document.getElementById(
        'endConferenceBtn'
      ) as HTMLButtonElement | null;
      if (endBtn) {
        endBtn.textContent = strings.leaveConference;
        endBtn.setAttribute('aria-label', strings.leaveConference);
        endBtn.title = strings.leaveConference;
      }
      renderConferenceRoster(state);
      renderReportContext(state);
    },
  });

  document.getElementById('closeContextBtn')?.addEventListener('click', () => {
    void handleReportingClose(state).catch((err) => {
      console.error('[@slicer-hub/reporting] close context failed', err);
    });
  });

  for (const id of [
    'reportSaveBtn',
    'reportCompleteBtn',
    'reportCancelBtn',
  ] as const) {
    document.getElementById(id)?.addEventListener('click', () => {
      window.close();
    });
  }

  document
    .getElementById('startConferenceBtn')
    ?.addEventListener('click', (ev) => {
      const btn =
        ev.currentTarget instanceof HTMLElement ? ev.currentTarget : null;
      openConferenceDialog(btn);
    });

  document.getElementById('endConferenceBtn')?.addEventListener('click', () => {
    const view = state.conference;
    if (!view || state.connection !== 'connected') return;
    const endBtn = document.getElementById(
      'endConferenceBtn'
    ) as HTMLButtonElement | null;
    const hostAction = Boolean(view.isConferenceOwner);
    if (endBtn) {
      endBtn.disabled = true;
      const s = conferenceStringsFor(resolveStoredLocale());
      endBtn.textContent = hostAction ? s.ending : s.leaving;
    }
    void deleteHubConference(
      hubEndpoint(state),
      view.hostTopic,
      hostAction ? undefined : state.topic,
      state.client?.getConnectionState?.()?.token?.trim() || ''
    )
      .then(() => {
        setConferenceView(state, null);
      })
      .catch((err) => {
        console.error('[@slicer-hub/reporting] end conference failed', err);
      })
      .finally(() => {
        updateConnectionStatusUi(statusWrap, state);
      });
  });

  wireMenus(state);
  wireViewerButtons(state);
  wireInferenceInfoButtons(state);
  wireReportDisplay(state, reportDisplay);
  updateConnectionStatusUi(statusWrap, state);
  setViewerButtonsEnabled(state.connection === 'connected', state);
  renderReportContext(state);
  remountDisplay(state, reportDisplay);

  console.info(
    '[@slicer-hub/reporting] boot hub=',
    state.hubKey,
    hubEndpoint(state),
    'topic=',
    state.topic || '(from token)'
  );

  applyReportFormatChrome(state);
  if (state.reportFormat === 'cda') {
    wireCdaPanel(state);
    state.cdaLoading = true;
    remountRightPanel(state);
    loadDemoCdaReport(window.location, state)
      .then((report) => {
        state.cdaReport = report;
        state.cdaLoadError = '';
        state.cdaLoading = false;
        remountRightPanel(state);
        console.info(
          '[@slicer-hub/reporting] CDA document',
          report.documentUniqueId || '(local demo)'
        );
      })
      .catch((err) => {
        state.cdaLoading = false;
        state.cdaLoadError =
          err instanceof Error ? err.message : String(err);
        remountRightPanel(state);
        console.error('[@slicer-hub/reporting] CDA load failed', err);
      });
  } else {
    wireOpenehrPanel(state);
    const deepLink = resolveCompositionTarget(window.location);
    if (deepLink) {
      state.openehrLoading = true;
      remountRightPanel(state);
      loadDemoOpenehrReport()
        .then((report) => {
          state.openehrReport = report;
          hydrateAnomaliesFromReport(state);
          hydrateMeasurementsFromReport(state);
          state.openehrLoadError = '';
          state.openehrLoading = false;
          remountDisplay(state, reportDisplay);
          console.info(
            '[@slicer-hub/reporting] openEHR composition',
            report.compositionUid
          );
        })
        .catch((err) => {
          state.openehrLoading = false;
          state.openehrLoadError =
            err instanceof Error ? err.message : String(err);
          state.openehrReport = createDraftOpenehrReport(state);
          remountRightPanel(state);
          console.error('[@slicer-hub/reporting] openEHR load failed', err);
        });
    } else {
      state.openehrReport = createDraftOpenehrReport(state);
      state.openehrLoadError = '';
      state.openehrLoading = false;
      remountRightPanel(state);
      console.info('[@slicer-hub/reporting] openEHR draft (unsaved)');
    }
  }

  autoConnect(state).catch((err) => {
    console.error('[@slicer-hub/reporting] auto-connect error', err);
  });
}

boot();
