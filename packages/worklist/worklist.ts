import {
  HUB_WORKLIST_WINDOW_NAME,
  deleteHubConference,
  transferHubConferenceLead,
} from '@slicer-hub/client';
import {
  clearHubDialogNearAnchor,
  createHubConferenceDialog,
  createHubConferenceInviteController,
  confirmHubConferenceTakeover,
  HUB_CONFERENCE_ICON_SVG,
  placeHubDialogNearAnchor,
  shouldShowConferenceInvite,
  showHubInfoToast,
} from '@slicer-hub/conference-ui';
import { refreshHelpIfOpen, showHelp } from './help';
import {
  applyChromeLabels,
  conferenceStrings,
  getLocale,
  initI18n,
  onLanguageChanged,
  setLocale,
} from './i18n';
import { wireLanguagePicker } from '@slicer-hub/i18n';
import {
  addSegrouletteToWorklist,
  autoConnect,
  connectedActorsFromState,
  createInitialState,
  dismissOpenStartHint,
  ensureCbctDentalLoaded,
  ensureOpenehrLoaded,
  ensureFhirServiceRequestLoaded,
  ensureTxrvLoaded,
  ensureFlexrayLoaded,
  ensureVox2SegLamLoaded,
  ensureIdcSegmentationsLoaded,
  ensureIdcWsiLoaded,
  ensureSlicerLiveViewer,
  ensureSlicerScenesLoaded,
  handleClassroomOpenClick,
  handleWorklistClose,
  hubEndpoint,
  openHubViewer,
  openSlicerMirrorViewer,
  openWebxrViewer,
  publishSegrouletteOpen,
  rebindSessionUserName,
  requestStatusFromHostWorklist,
  setConferenceFollowHost,
  setConferenceHubHandler,
  setConferenceView,
  selectDefaultWorklistOrg,
  setStatusListener,
  setViewerButtonsEnabled,
  setWorklistListener,
  syncClassroomOpenLink,
  type AppState,
} from './hub';
import {
  LOG_PREFIX,
  WORKLIST_ACTOR,
  WORKLIST_ORG_MINE,
  WORKLIST_ORG_OPENEHR,
  WORKLIST_ORG_FHIR_SR,
  WORKLIST_ORG_TXRV,
  WORKLIST_ORG_FLEXRAY,
  WORKLIST_ORG_VOX2SEGLAM,
  getDefaultViewer,
  getSpaSource,
  getStoredUserName,
  isIdcCategoryFilterValue,
  normalizeDefaultViewer,
  normalizeSpaSource,
  setDefaultViewer,
  setSpaSource,
} from './config';
import {
  setStoredTheme,
  THEME_SLICERLIVE,
  type ViewerKind,
} from './config';
import { openSegrouletteDialog } from './segroulette-dialog';
import { openIdcSearchDialog } from './idc-search-dialog';
import { wireInferenceInfoButtons } from './inference-info-dialog';
import {
  loadIdcCustomWorklistsFromSession,
  refreshOrgSelectWithCustomWorklists,
} from './idc-nl-worklists';
import {
  loadMyWorklistFromStorage,
  mergeMyWorklistStudies,
  myWorklistStudies,
  parseMyWorklistFile,
} from './samples';
import {
  renderConferenceRoster,
  renderWorklistContext,
  renderWorklistTable,
  setSessionStatusControl,
  syncSizeSortHeader,
  toggleSizeSortDir,
  updateConnectionStatusUi,
} from './worklist-ui';

function applyTheme(): void {
  document.documentElement.dataset.theme = THEME_SLICERLIVE;
  setStoredTheme(THEME_SLICERLIVE);
}

const MODAL_ANCHORED = 'wl-modal-backdrop-anchored';

function wireMenus(): void {
  const helpBtn = document.getElementById(
    'castHelpBtn'
  ) as HTMLButtonElement | null;
  const helpModal = document.getElementById('helpModal') as HTMLElement;
  const helpDialog = helpModal.querySelector('.wl-modal') as HTMLElement | null;

  const closeHelpModal = () => {
    helpModal.hidden = true;
    clearHubDialogNearAnchor(helpModal, helpDialog, MODAL_ANCHORED);
  };

  const openHelpModal = () => {
    showHelp(helpModal);
    placeHubDialogNearAnchor({
      overlay: helpModal,
      dialog: helpDialog,
      anchor: helpBtn,
      anchoredClass: MODAL_ANCHORED,
      align: 'end',
    });
  };

  helpBtn?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (helpModal.hidden) {
      openHelpModal();
      return;
    }
    closeHelpModal();
  });

  document.querySelectorAll('[data-close-modal]').forEach((el) => {
    el.addEventListener('click', () => {
      closeHelpModal();
    });
  });

  helpModal.addEventListener('click', (ev) => {
    if (ev.target === helpModal) {
      closeHelpModal();
    }
  });
}

function setReportCreatorMenuOpen(open: boolean): void {
  const btn = document.getElementById(
    'openReportingBtn'
  ) as HTMLButtonElement | null;
  const menu = document.getElementById(
    'reportCreatorMenu'
  ) as HTMLElement | null;
  if (!btn || !menu) return;
  const next = Boolean(open) && !btn.disabled;
  menu.hidden = !next;
  btn.setAttribute('aria-expanded', next ? 'true' : 'false');
}

function wireReportCreatorSelect(state: AppState): void {
  const btn = document.getElementById(
    'openReportingBtn'
  ) as HTMLButtonElement | null;
  const menu = document.getElementById(
    'reportCreatorMenu'
  ) as HTMLElement | null;
  if (!btn || !menu) return;

  btn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (btn.disabled) return;
    setReportCreatorMenuOpen(menu.hidden);
  });

  menu.addEventListener('click', (ev) => {
    const item = (ev.target as HTMLElement | null)?.closest(
      '[data-report-creator]'
    ) as HTMLButtonElement | null;
    if (!item || btn.disabled) return;
    ev.stopPropagation();
    setReportCreatorMenuOpen(false);
    if (item.dataset.reportCreator === 'openehr') {
      openHubViewer(state, 'reporting');
    }
  });

  document.addEventListener('click', () => {
    setReportCreatorMenuOpen(false);
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') setReportCreatorMenuOpen(false);
  });
}

function wireViewerButtons(state: AppState, onWorklistChanged: () => void): void {
  const map: Array<{ id: string; kind: ViewerKind }> = [
    { id: 'openAiraBtn', kind: 'aira' },
    { id: 'openIraBtn', kind: 'ira' },
    { id: 'openOhifBtn', kind: 'ohif' },
    { id: 'openSlimBtn', kind: 'slim' },
  ];
  for (const { id, kind } of map) {
    document.getElementById(id)?.addEventListener('click', () => {
      openHubViewer(state, kind);
    });
  }
  wireReportCreatorSelect(state);
  document.getElementById('openSt444Btn')?.addEventListener('click', (ev) => {
    handleClassroomOpenClick(state, ev);
  });
  document.getElementById('openSlicerMirrorBtn')?.addEventListener('click', () => {
    openSlicerMirrorViewer(state);
  });
  document.getElementById('openWebxrBtn')?.addEventListener('click', () => {
    openWebxrViewer(state);
  });
  document.getElementById('openSegrouletteBtn')?.addEventListener('click', () => {
    openSegrouletteDialog({
      onOpen: (entry) =>
        publishSegrouletteOpen(state, entry).catch((err) => {
          console.error(`${LOG_PREFIX} SegRoulette open failed`, err);
        }),
      onAddToWorklist: (entry) =>
        addSegrouletteToWorklist(state, entry)
          .then(() => {
            const orgSelect = document.getElementById(
              'worklistOrgSelect'
            ) as HTMLSelectElement | null;
            if (orgSelect) orgSelect.value = WORKLIST_ORG_MINE;
            onWorklistChanged();
          })
          .catch((err) => {
            console.error(`${LOG_PREFIX} SegRoulette add failed`, err);
          }),
    });
  });
}

async function boot(): Promise<void> {
  // Claim shared name so IRA/reporting can focus this tab via window.open(url, name).
  try {
    window.name = HUB_WORKLIST_WINDOW_NAME;
  } catch {
    /* ignore */
  }
  await initI18n();
  applyTheme();

  const state = createInitialState();
  state.allStudies = mergeMyWorklistStudies(
    state.allStudies,
    loadMyWorklistFromStorage()
  );

  const spaSelect = document.getElementById(
    'spaSourceSelect'
  ) as HTMLSelectElement | null;
  if (spaSelect) {
    spaSelect.value = getSpaSource();
    spaSelect.addEventListener('change', () => {
      setSpaSource(normalizeSpaSource(spaSelect.value));
      syncClassroomOpenLink(state, state.connection === 'connected');
    });
  }

  const defaultViewerSelect = document.getElementById(
    'defaultViewerSelect'
  ) as HTMLSelectElement | null;
  if (defaultViewerSelect) {
    defaultViewerSelect.value = getDefaultViewer();
    defaultViewerSelect.addEventListener('change', () => {
      setDefaultViewer(normalizeDefaultViewer(defaultViewerSelect.value));
    });
  }

  let statusWrap: HTMLElement | null = null;
  const tableBody = document.getElementById('worklistBody') as HTMLElement;
  const emptyRow = document.getElementById('worklistEmpty') as HTMLElement;
  const orgSelect = document.getElementById(
    'worklistOrgSelect'
  ) as HTMLSelectElement;
  loadIdcCustomWorklistsFromSession();
  refreshOrgSelectWithCustomWorklists(orgSelect);
  selectDefaultWorklistOrg();

  const refreshTable = () =>
    renderWorklistTable(tableBody, emptyRow, state, orgSelect.value);

  const sizeSortBtn = document.getElementById(
    'worklistSizeSortBtn'
  ) as HTMLButtonElement | null;
  sizeSortBtn?.addEventListener('click', () => {
    toggleSizeSortDir();
    syncSizeSortHeader();
    refreshTable();
  });
  syncSizeSortHeader();

  const setFooter = (_msg: string) => {
    /* footer status removed */
  };

  setStatusListener((s) => {
    updateConnectionStatusUi(statusWrap, s);
    setViewerButtonsEnabled(s.connection === 'connected', s);
  });
  setWorklistListener(() => refreshTable());

  let conferenceDialog: ReturnType<typeof createHubConferenceDialog> | null =
    null;
  let inviteController: ReturnType<
    typeof createHubConferenceInviteController
  > | null = null;
  let openConferenceDialog = (
    _anchor?: HTMLElement | null
  ): void => {
    console.warn('[@slicer-hub/worklist] conference dialog not available');
  };
  try {
    conferenceDialog = createHubConferenceDialog({
      classPrefix: 'hub-conference',
      strings: conferenceStrings(),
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
    console.error('[@slicer-hub/worklist] conference dialog init failed', err);
  }

  try {
    inviteController = createHubConferenceInviteController({
      classPrefix: 'hub-conference-invite',
      strings: conferenceStrings(),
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
          selfActors: [WORKLIST_ACTOR],
          connectedActors: connectedActorsFromState(state),
        }),
      onConferenceChange: (view) => {
        setConferenceView(state, view);
      },
      onFollowChange: (followHost, invite) => {
        setConferenceFollowHost(state, followHost);
        if (followHost) {
          // Open IRA under the invite click gesture so later ImagingStudy-open
          // can focus the tab instead of hitting a popup blocker.
          ensureSlicerLiveViewer(state, { reason: 'conference-join-follow' });
        }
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
    console.error('[@slicer-hub/worklist] conference invite init failed', err);
  }

  const helpModalEl = document.getElementById('helpModal') as HTMLElement | null;
  onLanguageChanged(() => {
    applyChromeLabels();
    setViewerButtonsEnabled(state.connection === 'connected', state);
    renderWorklistContext(state);
    renderConferenceRoster(state);
    refreshHelpIfOpen(helpModalEl);
    conferenceDialog?.setStrings?.(conferenceStrings());
    inviteController?.setStrings?.(conferenceStrings());
    const refreshTableOnLang = () =>
      renderWorklistTable(tableBody, emptyRow, state, orgSelect.value);
    refreshTableOnLang();
  });

  document.getElementById('closeContextBtn')?.addEventListener('click', () => {
    void handleWorklistClose(state).catch((err) => {
      console.error(`${LOG_PREFIX} close context failed`, err);
    });
  });

  const startConferenceBtn = document.getElementById('startConferenceBtn');
  if (startConferenceBtn) {
    startConferenceBtn.innerHTML = HUB_CONFERENCE_ICON_SVG;
    startConferenceBtn.addEventListener('click', (ev) => {
      const btn =
        ev.currentTarget instanceof HTMLElement ? ev.currentTarget : null;
      openConferenceDialog(btn);
    });
  }

  document.getElementById('endConferenceBtn')?.addEventListener('click', () => {
    const view = state.conference;
    if (!view || state.connection !== 'connected') return;
    const endBtn = document.getElementById(
      'endConferenceBtn'
    ) as HTMLButtonElement | null;
    const hostAction = Boolean(view.isConferenceOwner);
    if (endBtn) {
      endBtn.disabled = true;
      endBtn.textContent = hostAction ? 'Ending…' : 'Leaving…';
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
        console.error('[@slicer-hub/worklist] end conference failed', err);
      })
      .finally(() => {
        updateConnectionStatusUi(statusWrap, state);
      });
  });

  document.getElementById('stopFollowingBtn')?.addEventListener('click', () => {
    if (!state.conference || !state.conferenceFollowHost) return;
    setConferenceFollowHost(state, false);
  });

  document.getElementById('resumeFollowingBtn')?.addEventListener('click', () => {
    if (!state.conference || state.conferenceFollowHost) return;
    if (state.conference.selfRole === 'leading') return;
    setConferenceFollowHost(state, true);
  });

  document
    .getElementById('takeOverConferenceBtn')
    ?.addEventListener('click', () => {
      void (async () => {
        const view = state.conference;
        if (!view || state.connection !== 'connected' || !state.topic) return;
        if (view.selfRole === 'leading' || state.conferenceFollowHost) return;
        const ok = await confirmHubConferenceTakeover({
          strings: conferenceStrings(),
        });
        if (!ok) return;
        try {
          await transferHubConferenceLead(
            hubEndpoint(state),
            view.hostTopic,
            state.topic,
            state.userName || undefined,
            state.client?.getConnectionState?.()?.token?.trim() || ''
          );
        } catch (err) {
          console.error('[@slicer-hub/worklist] take over failed', err);
          showHubInfoToast(
            err instanceof Error ? err.message : 'Failed to take over'
          );
        }
      })();
    });

  document.getElementById('downloadWorklistBtn')?.addEventListener('click', () => {
    const payload = {
      version: 1,
      studies: myWorklistStudies(state.allStudies),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'my-worklist.json';
    a.click();
    URL.revokeObjectURL(url);
  });

  const uploadModal = document.getElementById(
    'uploadWorklistModal'
  ) as HTMLElement | null;
  const uploadFileInput = document.getElementById(
    'uploadWorklistFile'
  ) as HTMLInputElement | null;
  const uploadStatus = document.getElementById(
    'uploadWorklistStatus'
  ) as HTMLElement | null;
  const uploadConfirmBtn = document.getElementById(
    'uploadWorklistConfirmBtn'
  ) as HTMLButtonElement | null;

  const closeUploadModal = () => {
    if (!uploadModal) return;
    uploadModal.hidden = true;
    if (uploadFileInput) uploadFileInput.value = '';
    if (uploadStatus) uploadStatus.textContent = '';
    if (uploadConfirmBtn) uploadConfirmBtn.disabled = true;
  };

  document.getElementById('uploadWorklistBtn')?.addEventListener('click', () => {
    if (uploadFileInput) uploadFileInput.value = '';
    if (uploadStatus) uploadStatus.textContent = '';
    if (uploadConfirmBtn) uploadConfirmBtn.disabled = true;
    if (uploadModal) uploadModal.hidden = false;
  });

  document.querySelectorAll('[data-close-upload-worklist]').forEach((el) => {
    el.addEventListener('click', () => closeUploadModal());
  });
  uploadModal?.addEventListener('click', (ev) => {
    if (ev.target === uploadModal) closeUploadModal();
  });

  uploadFileInput?.addEventListener('change', () => {
    if (uploadStatus) uploadStatus.textContent = '';
    if (uploadConfirmBtn) {
      uploadConfirmBtn.disabled = !uploadFileInput.files?.length;
    }
  });

  uploadConfirmBtn?.addEventListener('click', () => {
    const file = uploadFileInput?.files?.[0];
    if (!file) {
      if (uploadStatus) uploadStatus.textContent = 'Choose a JSON file first.';
      return;
    }
    uploadConfirmBtn.disabled = true;
    if (uploadStatus) uploadStatus.textContent = 'Reading…';
    void file
      .text()
      .then((text) => {
        let data: unknown;
        try {
          data = JSON.parse(text);
        } catch {
          throw new Error('File is not valid JSON');
        }
        const incoming = parseMyWorklistFile(data);
        if (!incoming.length) {
          throw new Error('No studies found in that file');
        }
        state.allStudies = mergeMyWorklistStudies(state.allStudies, incoming);
        orgSelect.value = WORKLIST_ORG_MINE;
        dismissOpenStartHint();
        refreshTable();
        closeUploadModal();
      })
      .catch((err) => {
        const msg =
          err instanceof Error ? err.message : 'Failed to upload worklist';
        if (uploadStatus) uploadStatus.textContent = msg;
        if (uploadConfirmBtn) uploadConfirmBtn.disabled = false;
        console.error('[@slicer-hub/worklist] upload worklist failed', err);
      });
  });

  document.getElementById('openIdcAgentBtn')?.addEventListener('click', () => {
    openIdcSearchDialog({
      getState: () => state,
      onStudiesChanged: () => refreshTable(),
      setOrgFilter: (organization) => {
        dismissOpenStartHint();
        orgSelect.value = organization;
        refreshOrgSelectWithCustomWorklists(orgSelect);
        orgSelect.value = organization;
        refreshTable();
      },
    });
  });

  orgSelect.addEventListener('change', () => {
    dismissOpenStartHint();
    refreshTable();
    if (orgSelect.value === 'cbct-dental') {
      void ensureCbctDentalLoaded(state, setFooter)
        .then(() => {
          refreshTable();
        })
        .catch(() => {
          refreshTable();
        });
    }
    if (orgSelect.value === WORKLIST_ORG_OPENEHR) {
      void ensureOpenehrLoaded(state, setFooter)
        .then(() => {
          refreshTable();
        })
        .catch(() => {
          refreshTable();
        });
    }
    if (orgSelect.value === WORKLIST_ORG_FHIR_SR) {
      void ensureFhirServiceRequestLoaded(state, setFooter)
        .then(() => {
          refreshTable();
        })
        .catch(() => {
          refreshTable();
        });
    }
    if (orgSelect.value === WORKLIST_ORG_TXRV) {
      void ensureTxrvLoaded(state, setFooter)
        .then(() => {
          refreshTable();
        })
        .catch(() => {
          refreshTable();
        });
    }
    if (orgSelect.value === WORKLIST_ORG_FLEXRAY) {
      void ensureFlexrayLoaded(state, setFooter)
        .then(() => {
          refreshTable();
        })
        .catch(() => {
          refreshTable();
        });
    }
    if (orgSelect.value === WORKLIST_ORG_VOX2SEGLAM) {
      void ensureVox2SegLamLoaded(state, setFooter)
        .then(() => {
          refreshTable();
        })
        .catch(() => {
          refreshTable();
        });
    }
    if (isIdcCategoryFilterValue(orgSelect.value)) {
      void ensureIdcSegmentationsLoaded(state, setFooter)
        .then(() => {
          refreshTable();
          if (state.connection === 'connected') {
            updateConnectionStatusUi(statusWrap, state);
          }
        })
        .catch(() => {
          refreshTable();
        });
    }
  });

  wireLanguagePicker({
    getLocale,
    setLocale,
  });
  applyChromeLabels();
  wireMenus();
  wireViewerButtons(state, refreshTable);
  wireInferenceInfoButtons(state);
  updateConnectionStatusUi(statusWrap, state);
  setViewerButtonsEnabled(state.connection === 'connected', state);
  refreshTable();

  void ensureIdcWsiLoaded(state, setFooter)
    .then(() => {
      refreshTable();
    })
    .catch(() => {
      refreshTable();
    });

  void ensureSlicerScenesLoaded(state, setFooter)
    .then(() => {
      refreshTable();
    })
    .catch(() => {
      refreshTable();
    });

  void ensureCbctDentalLoaded(state, setFooter)
    .then(() => {
      refreshTable();
    })
    .catch(() => {
      refreshTable();
    });

  void ensureOpenehrLoaded(state, setFooter)
    .then(() => {
      refreshTable();
    })
    .catch(() => {
      refreshTable();
    });

  void ensureFhirServiceRequestLoaded(state, setFooter)
    .then(() => {
      refreshTable();
    })
    .catch(() => {
      refreshTable();
    });

  void ensureFlexrayLoaded(state, setFooter)
    .then(() => {
      refreshTable();
    })
    .catch(() => {
      refreshTable();
    });

  void ensureVox2SegLamLoaded(state, setFooter)
    .then(() => {
      refreshTable();
    })
    .catch(() => {
      refreshTable();
    });

  if (isIdcCategoryFilterValue(orgSelect.value)) {
    void ensureIdcSegmentationsLoaded(state, setFooter)
      .then(() => {
        refreshTable();
        if (state.connection === 'connected') {
          updateConnectionStatusUi(statusWrap, state);
        }
      })
      .catch(() => {
        refreshTable();
      });
  }

  console.info(
    '[@slicer-hub/worklist] boot hub=',
    state.hubKey,
    hubEndpoint(state),
    'topic=',
    state.topic || '(from token)'
  );

  autoConnect(state).catch((err) => {
    console.error('[@slicer-hub/worklist] auto-connect error', err);
  });
}

void boot();
