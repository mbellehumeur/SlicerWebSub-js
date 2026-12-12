/**
 * Reporting-style header chrome: Worklist, OHIF, theme/About, lang, conference buttons.
 */

import { HUB_WORKLIST_WINDOW_NAME } from '@slicer-hub/client';
import {
  HUB_CONFERENCE_ICON_SVG,
  showHubInfoToast,
} from '@slicer-hub/conference-ui';
import {
  applyDocumentLocale,
  applyHeaderChrome,
  conferenceStringsFor,
  persistLocale,
  resolveStoredLocale,
  wireLanguagePicker,
  type AppLocale,
} from '@slicer-hub/i18n';
import {
  LOG_PREFIX,
  THEME_SLICERLIVE,
  applyTheme,
  getHubDefinitions,
  getStoredTheme,
  hubOriginFromEndpoint,
  resolveOhifUrl,
  resolveWorklistUrl,
} from './config.ts';
import type { AppState } from './hub.ts';

const WORKLIST_WINDOW_NAME = HUB_WORKLIST_WINDOW_NAME;
let worklistWindow: Window | null = null;
let ohifWindow: Window | null = null;

const TITLE_WORKLIST = 'Open Worklist';
const TITLE_WORKLIST_ONLINE = 'Worklist is connected';
const TITLE_WORKLIST_OFFLINE = 'Open Worklist (not detected on topic)';
const TITLE_OHIF = 'Open OHIF';
const TITLE_OHIF_ONLINE = 'OHIF is connected';
const TITLE_OHIF_OFFLINE = 'Open OHIF (not detected on topic)';
const TITLE_DISABLED = 'Subscribe to the hub first';

function sessionToken(state: AppState): string {
  try {
    return String(state.client?.getConnectionState?.()?.token || '').trim();
  } catch {
    return '';
  }
}

function spaResolveOpts(state: AppState): { hubOrigin: string | null } {
  const def = getHubDefinitions()[state.hubKey];
  return {
    hubOrigin: hubOriginFromEndpoint(def?.hubEndpoint || ''),
  };
}

function ohifWindowName(state: AppState): string {
  return `hubViewer-ohif-${String(state.topic || 'anon').replace(/[^\w.-]+/g, '_')}`;
}

function focusExistingWorklistWindow(): boolean {
  if (!worklistWindow || worklistWindow.closed) return false;
  try {
    worklistWindow.focus();
    return true;
  } catch {
    return false;
  }
}

function focusExistingOhifWindow(state: AppState): boolean {
  if (ohifWindow && !ohifWindow.closed) {
    try {
      ohifWindow.focus();
      return true;
    } catch {
      /* ignore */
    }
  }
  ohifWindow = null;
  try {
    const existing = window.open('', ohifWindowName(state));
    if (existing && !existing.closed && existing.location.href !== 'about:blank') {
      ohifWindow = existing;
      existing.focus();
      return true;
    }
  } catch {
    /* ignore */
  }
  return false;
}

export function openWorklist(state: AppState): void {
  if (state.connection !== 'connected') {
    console.warn(`${LOG_PREFIX} open worklist skipped: not connected`);
    return;
  }
  if (focusExistingWorklistWindow()) return;

  const url = new URL(resolveWorklistUrl(undefined, spaResolveOpts(state)));
  if (state.topic) url.searchParams.set('topic', state.topic);
  const token = sessionToken(state);
  if (token) url.searchParams.set('id-token', token);
  const win = window.open(url.toString(), WORKLIST_WINDOW_NAME);
  if (win) worklistWindow = win;
}

export function openOhif(state: AppState): void {
  if (state.connection !== 'connected') {
    console.warn(`${LOG_PREFIX} open OHIF skipped: not connected`);
    return;
  }
  if (focusExistingOhifWindow(state)) return;

  const url = new URL(resolveOhifUrl(undefined, spaResolveOpts(state)));
  if (state.topic) url.searchParams.set('topic', state.topic);
  const token = sessionToken(state);
  if (token) url.searchParams.set('id-token', token);
  const win = window.open(url.toString(), ohifWindowName(state));
  if (win) {
    ohifWindow = win;
    try {
      win.focus();
    } catch {
      /* ignore */
    }
    return;
  }
  console.warn(
    `${LOG_PREFIX} OHIF window.open blocked (popup blocker or no user gesture)`
  );
  showHubInfoToast(
    'Browser blocked opening OHIF — click OHIF or allow popups'
  );
}

export function updatePresenceButtons(state: AppState): void {
  const hubOn = state.connection === 'connected';

  const worklist = document.getElementById(
    'openWorklistBtn'
  ) as HTMLButtonElement | null;
  if (worklist) {
    const online = Boolean(state.worklistOnline);
    worklist.classList.toggle(
      'rp-viewer-btn-connected',
      hubOn && online && !worklist.disabled
    );
    if (!worklist.disabled) {
      worklist.title = online ? TITLE_WORKLIST_ONLINE : TITLE_WORKLIST_OFFLINE;
    }
  }

  const ohif = document.getElementById(
    'openOhifBtn'
  ) as HTMLButtonElement | null;
  if (ohif) {
    const online = Boolean(state.ohifOnline);
    ohif.classList.toggle(
      'rp-viewer-btn-connected',
      hubOn && online && !ohif.disabled
    );
    if (!ohif.disabled) {
      ohif.title = online ? TITLE_OHIF_ONLINE : TITLE_OHIF_OFFLINE;
    }
  }
}

export function setChromeButtonsEnabled(
  enabled: boolean,
  state?: AppState
): void {
  const worklist = document.getElementById(
    'openWorklistBtn'
  ) as HTMLButtonElement | null;
  if (worklist) {
    worklist.disabled = !enabled;
    if (enabled) {
      worklist.removeAttribute('disabled');
      worklist.title = TITLE_WORKLIST;
    } else {
      worklist.setAttribute('disabled', '');
      worklist.title = TITLE_DISABLED;
      worklist.classList.remove('rp-viewer-btn-connected');
    }
  }

  const ohif = document.getElementById(
    'openOhifBtn'
  ) as HTMLButtonElement | null;
  if (ohif) {
    ohif.disabled = !enabled;
    if (enabled) {
      ohif.removeAttribute('disabled');
      ohif.title = TITLE_OHIF;
    } else {
      ohif.setAttribute('disabled', '');
      ohif.title = TITLE_DISABLED;
      ohif.classList.remove('rp-viewer-btn-connected');
    }
  }

  const start = document.getElementById(
    'startConferenceBtn'
  ) as HTMLButtonElement | null;
  const end = document.getElementById(
    'endConferenceBtn'
  ) as HTMLButtonElement | null;
  const conf = conferenceStringsFor(resolveStoredLocale());
  if (start) {
    start.disabled = !enabled;
    if (enabled) {
      start.removeAttribute('disabled');
      start.title = conf.conferencing;
    } else {
      start.setAttribute('disabled', '');
      start.title = conf.subscribeHubFirst;
    }
  }
  if (end) {
    // Leave stays hidden until a real conference is joined (worklist-owned).
    end.disabled = true;
    end.hidden = true;
  }

  if (state) updatePresenceButtons(state);
}

function closeMenus(settingsMenu: HTMLElement | null): void {
  if (!settingsMenu) return;
  settingsMenu.setAttribute('hidden', '');
}

export function wireChrome(state: AppState): void {
  applyTheme(getStoredTheme());

  const locale = resolveStoredLocale();
  applyDocumentLocale(locale);
  applyHeaderChrome(document, locale);

  const conf = conferenceStringsFor(locale);
  const startBtn = document.getElementById(
    'startConferenceBtn'
  ) as HTMLButtonElement | null;
  if (startBtn) {
    startBtn.innerHTML = HUB_CONFERENCE_ICON_SVG;
    startBtn.setAttribute('aria-label', conf.conferencing);
    startBtn.title = conf.subscribeHubFirst;
  }
  const endBtn = document.getElementById(
    'endConferenceBtn'
  ) as HTMLButtonElement | null;
  if (endBtn) {
    endBtn.textContent = conf.leaveConference;
    endBtn.setAttribute('aria-label', conf.leaveConference);
    endBtn.title = conf.leaveConference;
  }

  document.getElementById('openWorklistBtn')?.addEventListener('click', () => {
    openWorklist(state);
  });
  document.getElementById('openOhifBtn')?.addEventListener('click', () => {
    openOhif(state);
  });

  startBtn?.addEventListener('click', () => {
    showHubInfoToast(
      'Start conferences from the Worklist Conferencing control'
    );
    openWorklist(state);
  });

  const settingsBtn = document.getElementById('castSettingsBtn');
  const settingsMenu = document.getElementById('castSettingsMenu');
  const aboutModal = document.getElementById('aboutModal') as HTMLElement | null;

  settingsBtn?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (!settingsMenu) return;
    const open = settingsMenu.hasAttribute('hidden');
    closeMenus(settingsMenu);
    if (open) settingsMenu.removeAttribute('hidden');
    else settingsMenu.setAttribute('hidden', '');
    settingsBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  settingsMenu?.addEventListener('click', (ev) => ev.stopPropagation());

  document
    .querySelectorAll<HTMLButtonElement>('[data-theme-option]')
    .forEach((btn) => {
      btn.addEventListener('click', () => {
        applyTheme(btn.dataset.themeOption || THEME_SLICERLIVE);
        closeMenus(settingsMenu);
        settingsBtn?.setAttribute('aria-expanded', 'false');
      });
    });

  document.getElementById('castAboutBtn')?.addEventListener('click', () => {
    closeMenus(settingsMenu);
    settingsBtn?.setAttribute('aria-expanded', 'false');
    if (aboutModal) aboutModal.hidden = false;
  });

  aboutModal?.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      aboutModal.hidden = true;
    });
  });
  aboutModal?.addEventListener('click', (ev) => {
    if (ev.target === aboutModal) aboutModal.hidden = true;
  });

  document.addEventListener('click', () => {
    closeMenus(settingsMenu);
    settingsBtn?.setAttribute('aria-expanded', 'false');
  });

  wireLanguagePicker({
    getLocale: resolveStoredLocale,
    setLocale: (next: AppLocale) => {
      persistLocale(next);
      applyDocumentLocale(next);
      applyHeaderChrome(document, next);
      const c = conferenceStringsFor(next);
      if (startBtn) {
        if (!startBtn.querySelector('svg')) {
          startBtn.innerHTML = HUB_CONFERENCE_ICON_SVG;
        }
        startBtn.setAttribute('aria-label', c.conferencing);
        if (!startBtn.disabled) startBtn.title = c.conferencing;
        else startBtn.title = c.subscribeHubFirst;
      }
      if (endBtn) {
        endBtn.textContent = c.leaveConference;
        endBtn.setAttribute('aria-label', c.leaveConference);
        endBtn.title = c.leaveConference;
      }
    },
  });

  setChromeButtonsEnabled(state.connection === 'connected', state);
}
