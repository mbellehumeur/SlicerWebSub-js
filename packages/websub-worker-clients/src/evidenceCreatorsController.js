/**
 * Headless evidence-creators controller — shared select / probe / eligibility.
 * OHIF (React) and IRA (DOM) bind views to this state.
 */
import {
  HUB_INFERENCE_SERVERS,
  formatProductInstanceLabel,
  isLocalCapableInferenceServer,
  pickDefaultProductInstance,
} from '@slicer-hub/client';
import { modalityEligibilityForServer, normalizeStudyModality } from './modality.js';

/**
 * @typedef {import('@slicer-hub/client').HubInferenceServerDef} HubInferenceServerDef
 * @typedef {import('@slicer-hub/client').CastProductStatusProbe} CastProductStatusProbe
 * @typedef {import('@slicer-hub/client').HubProductInstance} HubProductInstance
 */

/**
 * @typedef {{
 *   server: HubInferenceServerDef,
 *   probe: CastProductStatusProbe | null,
 *   probing: boolean,
 *   instances: HubProductInstance[],
 *   selectedSubscriberName: string | null,
 * }} EvidenceCreatorRow
 */

/**
 * @typedef {{
 *   selectedId: string | null,
 *   rows: EvidenceCreatorRow[],
 *   probing: boolean,
 *   studyModality: string,
 *   wsConnected: boolean,
 *   hasOpenStudy: boolean,
 * }} EvidenceCreatorsState
 */

const LAST_SUBSCRIBER_PREFIX = 'hub-ec-last-subscriber:';

/**
 * @param {string} product
 * @returns {string}
 */
function lastSubscriberStorageKey(product) {
  return `${LAST_SUBSCRIBER_PREFIX}${String(product || '').trim().toUpperCase()}`;
}

/**
 * @param {string} product
 * @returns {string}
 */
export function getRememberedProductSubscriber(product) {
  const productKey = String(product || '').trim();
  if (!productKey || typeof localStorage === 'undefined') return '';
  try {
    return String(
      localStorage.getItem(lastSubscriberStorageKey(productKey)) || ''
    ).trim();
  } catch {
    return '';
  }
}

/**
 * @param {string} product
 * @param {string} subscriberName
 */
export function rememberProductSubscriber(product, subscriberName) {
  const name = String(subscriberName || '').trim();
  const productKey = String(product || '').trim();
  if (!name || !productKey || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(lastSubscriberStorageKey(productKey), name);
  } catch {
    /* ignore quota / private mode */
  }
}

/**
 * @param {HubProductInstance[] | null | undefined} instances
 * @param {string} [product]
 * @param {string | null} [currentSelection]
 * @returns {string | null}
 */
export function resolveSelectedProductSubscriber(
  instances,
  product = '',
  currentSelection = null
) {
  const list = Array.isArray(instances) ? instances : [];
  const current = String(currentSelection || '').trim();
  if (current && list.some((inst) => inst.online && inst.subscriberName === current)) {
    return current;
  }
  const remembered = getRememberedProductSubscriber(product);
  const picked = pickDefaultProductInstance(list, remembered);
  return picked?.subscriberName || null;
}

/**
 * @returns {EvidenceCreatorsState}
 */
export function createEvidenceCreatorsState() {
  return {
    selectedId: HUB_INFERENCE_SERVERS[0]?.id ?? null,
    rows: HUB_INFERENCE_SERVERS.map((server) => ({
      server,
      probe: null,
      probing: false,
      instances: [],
      selectedSubscriberName: null,
    })),
    probing: false,
    studyModality: '',
    wsConnected: false,
    hasOpenStudy: false,
  };
}

/**
 * Sort probe rows: online / local-capable first, then probing/unknown, then
 * offline at the bottom. Within each availability group, modality-eligible
 * first. Stable catalog order within each subgroup.
 *
 * @template {{ server: HubInferenceServerDef, probe?: { online?: boolean } | null, probing?: boolean }} T
 * @param {T[]} rows
 * @param {string} [studyModality]
 * @param {readonly HubInferenceServerDef[]} [catalog=HUB_INFERENCE_SERVERS]
 * @returns {T[]}
 */
export function orderEvidenceCreatorProbeRows(
  rows,
  studyModality = '',
  catalog = HUB_INFERENCE_SERVERS
) {
  const list = Array.isArray(rows) ? [...rows] : [];
  const modality = studyModality || '';
  const catalogIndex = (server) => {
    const id = String(server?.id || '').trim();
    const idx = catalog.findIndex((s) => s.id === id);
    return idx < 0 ? Number.MAX_SAFE_INTEGER : idx;
  };
  const relevanceKey = (row) => {
    const id = String(row?.server?.id || '').trim();
    return modalityEligibilityForServer(id, modality).ok ? 0 : 1;
  };
  const availabilityKey = (row) => {
    if (isLocalCapableInferenceServer(row?.server) || row?.probe?.online) {
      return 0;
    }
    if (row?.probing || !row?.probe) return 1;
    return 2;
  };
  return list.sort((a, b) => {
    const avail = availabilityKey(a) - availabilityKey(b);
    if (avail !== 0) return avail;
    const rel = relevanceKey(a) - relevanceKey(b);
    if (rel !== 0) return rel;
    return catalogIndex(a.server) - catalogIndex(b.server);
  });
}

/**
 * @param {EvidenceCreatorsState} state
 * @returns {EvidenceCreatorRow[]}
 */
export function orderedEvidenceCreatorRows(state) {
  return orderEvidenceCreatorProbeRows(state.rows, state.studyModality);
}

/**
 * @param {EvidenceCreatorsState} state
 * @returns {EvidenceCreatorRow | null}
 */
export function selectedEvidenceCreatorRow(state) {
  const ordered = orderedEvidenceCreatorRows(state);
  return ordered.find((row) => row.server.id === state.selectedId) ?? null;
}

/**
 * @param {EvidenceCreatorsState} state
 * @param {string} serverId
 * @returns {EvidenceCreatorsState}
 */
export function selectEvidenceCreator(state, serverId) {
  return { ...state, selectedId: String(serverId || '') || null };
}

/**
 * @param {EvidenceCreatorsState} state
 * @param {string} serverId
 * @param {string} subscriberName
 * @returns {EvidenceCreatorsState}
 */
export function selectEvidenceCreatorInstance(state, serverId, subscriberName) {
  const id = String(serverId || '').trim();
  const pin = String(subscriberName || '').trim() || null;
  return {
    ...state,
    rows: state.rows.map((row) =>
      row.server.id === id ? { ...row, selectedSubscriberName: pin } : row
    ),
  };
}

/**
 * @param {EvidenceCreatorsState} state
 * @param {unknown} modality
 * @returns {EvidenceCreatorsState}
 */
export function setEvidenceCreatorsStudyModality(state, modality) {
  return { ...state, studyModality: normalizeStudyModality(modality) };
}

/**
 * @param {EvidenceCreatorsState} state
 * @param {boolean} wsConnected
 * @param {boolean} hasOpenStudy
 * @returns {EvidenceCreatorsState}
 */
export function setEvidenceCreatorsSession(
  state,
  wsConnected,
  hasOpenStudy
) {
  return {
    ...state,
    wsConnected: Boolean(wsConnected),
    hasOpenStudy: Boolean(hasOpenStudy),
  };
}

/**
 * Modality gate for a catalog server (FleXray CR/DX, Dental CT/CBCT, …).
 * @param {string} serverId
 * @param {string} studyModality
 * @returns {{ ok: boolean, reason: string }}
 */
export function evidenceCreatorModalityGate(serverId, studyModality) {
  return modalityEligibilityForServer(serverId, studyModality);
}

/**
 * Auto-select among available (online / local-capable) servers.
 * Keep an explicit selection while it remains available (even if modality-
 * ineligible, so users can browse details). When auto-picking, prefer a
 * modality-eligible id and never default to an ineligible server
 * (e.g. FleXray on CT) just because it is always Available.
 *
 * @param {readonly string[]} availableIds ordered available server ids
 * @param {string} [studyModality]
 * @param {string | null} [selectedId]
 * @returns {string | null}
 */
export function preferredEvidenceCreatorId(
  availableIds,
  studyModality = '',
  selectedId = null
) {
  const ids = (Array.isArray(availableIds) ? availableIds : [])
    .map((id) => String(id || '').trim())
    .filter(Boolean);
  if (!ids.length) return null;

  if (selectedId && ids.includes(selectedId)) {
    return selectedId;
  }

  const modality = studyModality || '';
  const eligible = (id) => evidenceCreatorModalityGate(id, modality).ok;
  const hit = ids.find(eligible);
  return hit ?? null;
}

/**
 * Whether the selected server can run given connection / probe / modality / pin.
 * @param {EvidenceCreatorsState} state
 * @param {{ filesReady?: boolean, extraReason?: string }} [opts]
 * @returns {{ canRun: boolean, reason: string, modalityOk: boolean }}
 */
export function evidenceCreatorRunEligibility(state, opts = {}) {
  const row = selectedEvidenceCreatorRow(state);
  if (!row) {
    return { canRun: false, reason: 'Select an Evidence Creator.', modalityOk: true };
  }
  const modalityGate = evidenceCreatorModalityGate(
    row.server.id,
    state.studyModality
  );
  if (!modalityGate.ok) {
    return {
      canRun: false,
      reason: modalityGate.reason,
      modalityOk: false,
    };
  }
  if (!state.wsConnected && !isLocalCapableInferenceServer(row.server)) {
    return {
      canRun: false,
      reason: 'Connect to the hub to run remote Evidence Creators.',
      modalityOk: true,
    };
  }
  const online =
    isLocalCapableInferenceServer(row.server) || Boolean(row.probe?.online);
  if (!online) {
    return {
      canRun: false,
      reason: 'Server is offline — refresh status or start the worker.',
      modalityOk: true,
    };
  }
  // Remote products always pin. Local-capable (e.g. FleXray) pin when a
  // remote instance answered STATUS — hub publish must not product-fan-out.
  const instances = row.instances || [];
  const needsInstancePin =
    !isLocalCapableInferenceServer(row.server) || instances.length > 0;
  if (needsInstancePin) {
    const pin = String(row.selectedSubscriberName || '').trim();
    if (!pin) {
      return {
        canRun: false,
        reason: 'Select a worker instance (or refresh status).',
        modalityOk: true,
      };
    }
    const instOnline = instances.some(
      (inst) => inst.subscriberName === pin && inst.online
    );
    if (!instOnline) {
      return {
        canRun: false,
        reason: 'Selected instance is offline — pick another or refresh.',
        modalityOk: true,
      };
    }
  }
  if (!state.hasOpenStudy || opts.filesReady === false) {
    return {
      canRun: false,
      reason: 'Open a study first.',
      modalityOk: true,
    };
  }
  if (opts.extraReason) {
    return { canRun: false, reason: opts.extraReason, modalityOk: true };
  }
  return { canRun: true, reason: '', modalityOk: true };
}

/**
 * Apply probe results from hubService.probeInferenceServers / probeCastInferenceServers.
 * Preserves a still-online instance selection; otherwise defaults by priority + prefs.
 * @param {EvidenceCreatorsState} state
 * @param {Array<{ server: HubInferenceServerDef, probe: CastProductStatusProbe, instances?: HubProductInstance[] }>} probed
 * @returns {EvidenceCreatorsState}
 */
export function applyEvidenceCreatorProbes(state, probed) {
  const byId = new Map(probed.map((p) => [p.server.id, p]));
  return {
    ...state,
    probing: false,
    rows: HUB_INFERENCE_SERVERS.map((server) => {
      const hit = byId.get(server.id);
      const prev = state.rows.find((r) => r.server.id === server.id);
      if (isLocalCapableInferenceServer(server)) {
        return {
          server,
          probe: { online: true, items: hit?.probe?.items || [], instances: [] },
          probing: false,
          instances: [],
          selectedSubscriberName: null,
        };
      }
      const instances =
        (Array.isArray(hit?.instances) && hit.instances.length
          ? hit.instances
          : hit?.probe?.instances) || [];
      const probe = hit?.probe
        ? { ...hit.probe, instances }
        : { online: false, items: [], instances: [] };
      const selectedSubscriberName = resolveSelectedProductSubscriber(
        instances,
        server.product,
        prev?.selectedSubscriberName ?? null
      );
      return {
        server,
        probe,
        probing: false,
        instances,
        selectedSubscriberName,
      };
    }),
  };
}

export { formatProductInstanceLabel, pickDefaultProductInstance };
