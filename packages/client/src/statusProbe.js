import { requestEventFor } from './eventNames.js';
import {
  HUB_INFERENCE_SERVERS,
  findInferenceServerByProduct,
} from './inferenceServers.js';
import { parseCollatedRequestResult } from './collatedRequest.js';
import {
  isDentalSegProduct,
  isEucaimProduct,
  isFlexrayProduct,
  isLungScreeningProduct,
  isMhubProduct,
  isNeuroSegProduct,
  isStatusPayloadOnline,
  isTangerineProduct,
  isImpactsegProduct,
  isFennecsegProduct,
  isNnunetProduct,
  isTorchXrayVisionProduct,
  isTotalSegmentatorProduct,
  isVox2seglamProduct,
  productNameFromStatusResponseItem,
  statusItemValue,
} from './statusProtocol.js';

/**
 * @typedef {object} HubProductInstance
 * @property {string} subscriberName
 * @property {string} displayName
 * @property {string} [location]
 * @property {number} priority
 * @property {string} [role]
 * @property {string} [instanceId]
 * @property {string} availability
 * @property {boolean} online
 * @property {unknown[]} items
 * @property {string} [productName]
 * @property {string} [job]
 */

/**
 * @typedef {object} CastProductStatusProbe
 * @property {boolean} online
 * @property {unknown[]} items
 * @property {string} [job]
 * @property {string} [error]
 * @property {unknown} [raw]
 * @property {string} [productName]
 * @property {HubProductInstance[]} [instances]
 */

const DEFAULT_INSTANCE_PRIORITY = 100;

/**
 * @param {unknown} data
 * @returns {CastProductStatusProbe}
 */
function probeFromStatusData(data, productName, raw) {
  if (!data || typeof data !== 'object') {
    return { online: false, items: [], raw, ...(productName ? { productName } : {}) };
  }
  const payload = /** @type {{ items?: unknown }} */ (data);
  const items = Array.isArray(payload.items) ? payload.items : [];
  const job = statusItemValue(items, 'job');
  const online = isStatusPayloadOnline(data);
  return {
    online,
    items,
    ...(job ? { job } : {}),
    raw,
    ...(productName ? { productName } : {}),
  };
}

/**
 * Parse one collated STATUS response row into a product instance (for pinning).
 * Prefers status ``items`` keys from contact.md; falls back to envelope ``subscriber``.
 * @param {Record<string, unknown>} item
 * @returns {HubProductInstance | null}
 */
export function productInstanceFromStatusResponseItem(item) {
  if (!item || typeof item !== 'object') return null;
  const data = item.data;
  const items =
    data && typeof data === 'object' && Array.isArray(/** @type {{ items?: unknown }} */ (data).items)
      ? /** @type {{ items: unknown[] }} */ (data).items
      : [];
  const envelopeSub = String(item.subscriber ?? '').trim();
  const subscriberName =
    statusItemValue(items, 'subscriber_name') || envelopeSub;
  if (!subscriberName) return null;

  const productName =
    productNameFromStatusResponseItem(item) ||
    (data && typeof data === 'object'
      ? String(/** @type {{ product?: unknown }} */ (data).product || '').trim()
      : '') ||
    undefined;
  const availabilityRaw = statusItemValue(items, 'availability');
  const onlineFromPayload =
    data && typeof data === 'object' ? isStatusPayloadOnline(data) : false;
  const availability = (
    availabilityRaw || (onlineFromPayload ? 'online' : 'offline')
  ).toLowerCase();
  const online = availability === 'online' || onlineFromPayload;
  const priorityRaw = statusItemValue(items, 'priority');
  const priorityNum = Number(priorityRaw);
  const priority =
    Number.isFinite(priorityNum) && priorityNum >= 0
      ? priorityNum
      : DEFAULT_INSTANCE_PRIORITY;
  const displayName =
    statusItemValue(items, 'display_name') || subscriberName;
  const location = statusItemValue(items, 'location') || undefined;
  const role = statusItemValue(items, 'role') || undefined;
  const instanceId = statusItemValue(items, 'instance_id') || undefined;
  const job = statusItemValue(items, 'job') || undefined;

  return {
    subscriberName,
    displayName,
    ...(location ? { location } : {}),
    priority,
    ...(role ? { role } : {}),
    ...(instanceId ? { instanceId } : {}),
    availability,
    online,
    items,
    ...(productName ? { productName } : {}),
    ...(job ? { job } : {}),
  };
}

/**
 * Default instance among online replies: lowest priority, then remembered name, then name.
 * @param {HubProductInstance[]} instances
 * @param {string} [rememberedSubscriberName]
 * @returns {HubProductInstance | null}
 */
export function pickDefaultProductInstance(
  instances,
  rememberedSubscriberName
) {
  const list = (Array.isArray(instances) ? instances : []).filter(
    (inst) => inst && inst.online && String(inst.subscriberName || '').trim()
  );
  if (!list.length) return null;
  const remembered = String(rememberedSubscriberName || '').trim();
  list.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    if (remembered) {
      const aHit = a.subscriberName === remembered ? 0 : 1;
      const bHit = b.subscriberName === remembered ? 0 : 1;
      if (aHit !== bHit) return aHit - bHit;
    }
    return a.subscriberName.localeCompare(b.subscriberName);
  });
  return list[0] || null;
}

/**
 * Human label for an instance picker option.
 * @param {HubProductInstance} inst
 * @returns {string}
 */
export function formatProductInstanceLabel(inst) {
  if (!inst) return '';
  const parts = [inst.displayName || inst.subscriberName];
  if (inst.role) parts.push(inst.role);
  if (inst.location && inst.location !== inst.displayName) {
    parts.push(inst.location);
  }
  const avail = inst.online ? 'online' : inst.availability || 'offline';
  parts.push(avail);
  return parts.filter(Boolean).join(' · ');
}

/**
 * Parse a HubClient.request STATUS result into a probe summary for one product.
 * Uses the first response row that looks like a status payload.
 * @param {unknown} requestResult
 * @returns {CastProductStatusProbe}
 */
export function parseProductStatusProbe(requestResult) {
  if (!requestResult || typeof requestResult !== 'object') {
    return { online: false, items: [], error: 'Empty STATUS result' };
  }
  const result = /** @type {{ ok?: boolean, status?: number, data?: unknown }} */ (
    requestResult
  );
  if (result.ok === false) {
    return {
      online: false,
      items: [],
      error: `HTTP ${result.status ?? '?'}`,
      raw: result.data,
    };
  }
  const { responses } = parseCollatedRequestResult(result.data);
  for (const item of responses) {
    const data = item.data;
    if (!data || typeof data !== 'object') {
      continue;
    }
    const productName = productNameFromStatusResponseItem(item) || undefined;
    const probe = probeFromStatusData(data, productName, result.data);
    if (probe.online || Array.isArray(/** @type {{ items?: unknown }} */ (data).items)) {
      return probe;
    }
  }
  return { online: false, items: [], raw: result.data };
}

/**
 * @param {{ request: (args: Record<string, unknown>) => Promise<unknown> }} client
 * @param {{
 *   subscriberName: string,
 *   subscriberProductName?: string,
 *   subscriberActor?: string,
 *   topic?: string,
 *   targetActor?: string,
 *   targetProductName?: string,
 *   timeoutSeconds?: number,
 * }} opts
 * @returns {Promise<unknown>}
 */
export async function requestHubStatus(client, opts) {
  const subscriberName = String(opts?.subscriberName || '').trim();
  if (!client?.request) {
    return { ok: false, status: 0, data: { error: 'No Hub client' } };
  }
  if (!subscriberName) {
    return { ok: false, status: 0, data: { error: 'No subscriber name' } };
  }
  const topic = String(opts?.topic || '').trim();
  const subscriberProductName = String(opts?.subscriberProductName || '').trim();
  const subscriberActor = String(opts?.subscriberActor || '').trim();
  const targetActor = String(opts?.targetActor || '*').trim() || '*';
  const targetProductName = String(opts?.targetProductName || '').trim();
  const timeoutRaw = Number(opts?.timeoutSeconds);
  const timeoutSeconds =
    Number.isFinite(timeoutRaw) && timeoutRaw > 0 ? timeoutRaw : undefined;
  return client.request({
    'subscriber.name': subscriberName,
    ...(subscriberProductName
      ? { 'subscriber.product.name': subscriberProductName }
      : {}),
    ...(subscriberActor ? { 'subscriber.actor': subscriberActor } : {}),
    'target.actor': targetActor,
    ...(targetProductName ? { 'target.product.name': targetProductName } : {}),
    event: {
      'hub.event': requestEventFor('STATUS'),
      ...(topic ? { 'hub.topic': topic } : {}),
      context: {
        dataType: 'STATUS',
        ...(timeoutSeconds != null ? { timeoutSeconds } : {}),
      },
    },
  });
}

/**
 * Ask Image Display (ID) to export and publish the current LiveScene as ImagingStudy-open.
 * @param {{ request: (args: Record<string, unknown>) => Promise<unknown> }} client
 * @param {{
 *   subscriberName: string,
 *   subscriberProductName?: string,
 *   subscriberActor?: string,
 *   topic?: string,
 *   targetActor?: string,
 *   targetProductName?: string,
 * }} opts
 */
export async function requestHubLiveScene(client, opts) {
  const subscriberName = String(opts?.subscriberName || '').trim();
  if (!client?.request) {
    return { ok: false, status: 0, data: { error: 'No Hub client' } };
  }
  if (!subscriberName) {
    return { ok: false, status: 0, data: { error: 'No subscriber name' } };
  }
  const topic = String(opts?.topic || '').trim();
  const subscriberProductName = String(opts?.subscriberProductName || '').trim();
  const subscriberActor = String(opts?.subscriberActor || '').trim();
  const targetActor = String(opts?.targetActor || 'ID').trim() || 'ID';
  const targetProductName = String(opts?.targetProductName || '').trim();
  return client.request({
    'subscriber.name': subscriberName,
    ...(subscriberProductName
      ? { 'subscriber.product.name': subscriberProductName }
      : {}),
    ...(subscriberActor ? { 'subscriber.actor': subscriberActor } : {}),
    'target.actor': targetActor,
    ...(targetProductName ? { 'target.product.name': targetProductName } : {}),
    event: {
      'hub.event': requestEventFor('LIVESCENE'),
      ...(topic ? { 'hub.topic': topic } : {}),
      context: { dataType: 'LIVESCENE' },
    },
  });
}

/**
 * Ask Image Display (ID) to publish local DICOM DB files as dicom-send.
 * @param {{ request: (args: Record<string, unknown>) => Promise<unknown> }} client
 * @param {{
 *   subscriberName: string,
 *   studyInstanceUID: string,
 *   seriesInstanceUID?: string,
 *   subscriberProductName?: string,
 *   subscriberActor?: string,
 *   topic?: string,
 *   targetActor?: string,
 *   targetProductName?: string,
 * }} opts
 */
export async function requestHubDicom(client, opts) {
  const subscriberName = String(opts?.subscriberName || '').trim();
  const studyInstanceUID = String(opts?.studyInstanceUID || '').trim();
  if (!client?.request) {
    return { ok: false, status: 0, data: { error: 'No Hub client' } };
  }
  if (!subscriberName) {
    return { ok: false, status: 0, data: { error: 'No subscriber name' } };
  }
  if (!studyInstanceUID) {
    return { ok: false, status: 0, data: { error: 'No studyInstanceUID' } };
  }
  const topic = String(opts?.topic || '').trim();
  const seriesInstanceUID = String(opts?.seriesInstanceUID || '').trim();
  const subscriberProductName = String(opts?.subscriberProductName || '').trim();
  const subscriberActor = String(opts?.subscriberActor || '').trim();
  const targetActor = String(opts?.targetActor || 'ID').trim() || 'ID';
  const targetProductName = String(opts?.targetProductName || '').trim();
  return client.request({
    'subscriber.name': subscriberName,
    ...(subscriberProductName
      ? { 'subscriber.product.name': subscriberProductName }
      : {}),
    ...(subscriberActor ? { 'subscriber.actor': subscriberActor } : {}),
    'target.actor': targetActor,
    ...(targetProductName ? { 'target.product.name': targetProductName } : {}),
    event: {
      'hub.event': requestEventFor('DICOM'),
      ...(topic ? { 'hub.topic': topic } : {}),
      context: {
        dataType: 'DICOM',
        studyInstanceUID,
        ...(seriesInstanceUID ? { seriesInstanceUID } : {}),
      },
    },
  });
}

/**
 * Ask 3D Slicer Image Display for study-level local DICOM worklist rows.
 * @param {{ request: (args: Record<string, unknown>) => Promise<unknown> }} client
 * @param {{
 *   subscriberName: string,
 *   subscriberProductName?: string,
 *   subscriberActor?: string,
 *   topic?: string,
 *   targetActor?: string,
 *   targetProductName?: string,
 * }} opts
 */
export async function requestHubSlicerWorklist(client, opts) {
  const subscriberName = String(opts?.subscriberName || '').trim();
  if (!client?.request) {
    return { ok: false, status: 0, data: { error: 'No Hub client' } };
  }
  if (!subscriberName) {
    return { ok: false, status: 0, data: { error: 'No subscriber name' } };
  }
  const topic = String(opts?.topic || '').trim();
  const subscriberProductName = String(opts?.subscriberProductName || '').trim();
  const subscriberActor = String(opts?.subscriberActor || '').trim();
  const targetActor = String(opts?.targetActor || 'ID').trim() || 'ID';
  const targetProductName = String(opts?.targetProductName || '').trim();
  const timeoutRaw = Number(opts?.timeoutSeconds);
  const timeoutSeconds =
    Number.isFinite(timeoutRaw) && timeoutRaw > 0 ? timeoutRaw : 5;
  return client.request({
    'subscriber.name': subscriberName,
    ...(subscriberProductName
      ? { 'subscriber.product.name': subscriberProductName }
      : {}),
    ...(subscriberActor ? { 'subscriber.actor': subscriberActor } : {}),
    'target.actor': targetActor,
    ...(targetProductName ? { 'target.product.name': targetProductName } : {}),
    event: {
      'hub.event': requestEventFor('SLICERWORKLIST'),
      ...(topic ? { 'hub.topic': topic } : {}),
      context: {
        dataType: 'SLICERWORKLIST',
        timeoutSeconds,
      },
    },
  });
}

/**
 * Ask 3D Slicer Image Display for a full ImagingStudy for one StudyInstanceUID.
 * @param {{ request: (args: Record<string, unknown>) => Promise<unknown> }} client
 * @param {{
 *   subscriberName: string,
 *   studyInstanceUID: string,
 *   subscriberProductName?: string,
 *   subscriberActor?: string,
 *   topic?: string,
 *   targetActor?: string,
 *   targetProductName?: string,
 * }} opts
 */
export async function requestHubSlicerStudyInfo(client, opts) {
  const subscriberName = String(opts?.subscriberName || '').trim();
  const studyInstanceUID = String(opts?.studyInstanceUID || '').trim();
  if (!client?.request) {
    return { ok: false, status: 0, data: { error: 'No Hub client' } };
  }
  if (!subscriberName) {
    return { ok: false, status: 0, data: { error: 'No subscriber name' } };
  }
  if (!studyInstanceUID) {
    return { ok: false, status: 0, data: { error: 'No studyInstanceUID' } };
  }
  const topic = String(opts?.topic || '').trim();
  const subscriberProductName = String(opts?.subscriberProductName || '').trim();
  const subscriberActor = String(opts?.subscriberActor || '').trim();
  const targetActor = String(opts?.targetActor || 'ID').trim() || 'ID';
  const targetProductName = String(opts?.targetProductName || '').trim();
  const timeoutRaw = Number(opts?.timeoutSeconds);
  const timeoutSeconds =
    Number.isFinite(timeoutRaw) && timeoutRaw > 0 ? timeoutRaw : 5;
  return client.request({
    'subscriber.name': subscriberName,
    ...(subscriberProductName
      ? { 'subscriber.product.name': subscriberProductName }
      : {}),
    ...(subscriberActor ? { 'subscriber.actor': subscriberActor } : {}),
    'target.actor': targetActor,
    ...(targetProductName ? { 'target.product.name': targetProductName } : {}),
    event: {
      'hub.event': requestEventFor('SLICERSTUDYINFO'),
      ...(topic ? { 'hub.topic': topic } : {}),
      context: {
        dataType: 'SLICERSTUDYINFO',
        studyInstanceUID,
        timeoutSeconds,
      },
    },
  });
}

/**
 * STATUS hub-request targeting one product.
 * @param {{ request: (args: Record<string, unknown>) => Promise<unknown> }} client
 * @param {{
 *   targetProductName: string,
 *   subscriberName: string,
 *   subscriberProductName?: string,
 *   subscriberActor?: string,
 *   topic?: string,
 * }} opts
 * @returns {Promise<CastProductStatusProbe>}
 */
export async function requestHubProductStatus(client, opts) {
  const targetProductName = String(opts?.targetProductName || '').trim();
  const subscriberName = String(opts?.subscriberName || '').trim();
  if (!client?.request) {
    return { online: false, items: [], error: 'No Hub client' };
  }
  if (!subscriberName) {
    return { online: false, items: [], error: 'No subscriber name' };
  }
  if (!targetProductName) {
    return { online: false, items: [], error: 'No target product' };
  }
  try {
    const result = await requestHubStatus(client, {
      subscriberName,
      subscriberProductName: opts?.subscriberProductName,
      subscriberActor: opts?.subscriberActor,
      topic: opts?.topic,
      targetProductName,
    });
    return parseProductStatusProbe(result);
  } catch (err) {
    return {
      online: false,
      items: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * @param {string} productName
 * @param {(typeof HUB_INFERENCE_SERVERS)[number]} server
 */
function productMatchesInferenceServer(productName, server) {
  if (!productName) return false;
  const found = findInferenceServerByProduct(productName);
  if (found && found.id === server.id) return true;
  if (server.id === 'mhub') return isMhubProduct(productName);
  if (server.id === 'eucaim') return isEucaimProduct(productName);
  if (server.id === 'vox2seglam') return isVox2seglamProduct(productName);
  if (server.id === 'totalseg') return isTotalSegmentatorProduct(productName);
  if (server.id === 'lung') return isLungScreeningProduct(productName);
  if (server.id === 'neuro') return isNeuroSegProduct(productName);
  if (server.id === 'dental') return isDentalSegProduct(productName);
  if (server.id === 'txrv') return isTorchXrayVisionProduct(productName);
  if (server.id === 'flexray') return isFlexrayProduct(productName);
  if (server.id === 'tangerine') return isTangerineProduct(productName);
  if (server.id === 'impactseg') return isImpactsegProduct(productName);
  if (server.id === 'fennecseg') return isFennecsegProduct(productName);
  if (server.id === 'nnunet') return isNnunetProduct(productName);
  return false;
}

/**
 * Collect every collated STATUS reply for one catalog server (multi-instance).
 * @param {unknown[]} responses
 * @param {(typeof HUB_INFERENCE_SERVERS)[number]} server
 * @returns {HubProductInstance[]}
 */
function collectInstancesForServer(responses, server) {
  /** @type {Map<string, HubProductInstance>} */
  const byName = new Map();
  for (const item of responses) {
    if (!item || typeof item !== 'object') continue;
    const row = /** @type {Record<string, unknown>} */ (item);
    const productName = productNameFromStatusResponseItem(row);
    if (!productMatchesInferenceServer(productName, server)) continue;
    const inst = productInstanceFromStatusResponseItem(row);
    if (!inst) continue;
    byName.set(inst.subscriberName, inst);
  }
  return [...byName.values()].sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    return a.subscriberName.localeCompare(b.subscriberName);
  });
}

/**
 * Build a summary probe from collected instances (any online ⇒ online).
 * @param {HubProductInstance[]} instances
 * @param {string} productFallback
 * @param {unknown} raw
 * @param {string} [error]
 * @returns {CastProductStatusProbe}
 */
function probeFromInstances(instances, productFallback, raw, error) {
  const online = instances.some((inst) => inst.online);
  const primary = pickDefaultProductInstance(instances) || instances[0] || null;
  return {
    online,
    items: primary?.items || [],
    ...(primary?.job ? { job: primary.job } : {}),
    raw,
    productName: primary?.productName || productFallback,
    instances,
    ...(error ? { error } : {}),
  };
}

/**
 * Map a collated STATUS request result onto HUB_INFERENCE_SERVERS.
 * Collects **all** matching replies per product (multi-server instances).
 * @param {unknown} requestResult
 * @returns {Array<{ server: (typeof HUB_INFERENCE_SERVERS)[number], probe: CastProductStatusProbe, instances: HubProductInstance[] }>}
 */
export function mapInferenceServersFromStatusResult(requestResult) {
  if (!requestResult || typeof requestResult !== 'object') {
    return HUB_INFERENCE_SERVERS.map((server) => ({
      server,
      probe: {
        online: false,
        items: [],
        error: 'Empty STATUS result',
        instances: [],
      },
      instances: [],
    }));
  }
  const result = /** @type {{ ok?: boolean, status?: number, data?: unknown }} */ (
    requestResult
  );
  if (result.ok === false) {
    const error = `HTTP ${result.status ?? '?'}`;
    return HUB_INFERENCE_SERVERS.map((server) => ({
      server,
      probe: {
        online: false,
        items: [],
        error,
        raw: result.data,
        instances: [],
      },
      instances: [],
    }));
  }
  const { responses } = parseCollatedRequestResult(result.data);
  return HUB_INFERENCE_SERVERS.map((server) => {
    const instances = collectInstancesForServer(responses, server);
    return {
      server,
      probe: probeFromInstances(instances, server.product, result.data),
      instances,
    };
  });
}

/**
 * Probe all known Hub inference servers with one general STATUS request.
 * Hub fans out and collates; this maps responses[] onto the catalog.
 * Uses a ~2s fan-out wait so multi-server instances can all reply.
 * @param {{ request: (args: Record<string, unknown>) => Promise<unknown> }} client
 * @param {{
 *   subscriberName: string,
 *   subscriberProductName?: string,
 *   subscriberActor?: string,
 *   topic?: string,
 *   timeoutSeconds?: number,
 * }} opts
 * @returns {Promise<Array<{ server: (typeof HUB_INFERENCE_SERVERS)[number], probe: CastProductStatusProbe, instances: HubProductInstance[] }>>}
 */
export async function probeCastInferenceServers(client, opts) {
  const subscriberName = String(opts?.subscriberName || '').trim();
  if (!client?.request || !subscriberName) {
    return HUB_INFERENCE_SERVERS.map((server) => ({
      server,
      probe: {
        online: false,
        items: [],
        error: !client?.request ? 'No Hub client' : 'No subscriber name',
        instances: [],
      },
      instances: [],
    }));
  }
  try {
    const timeoutRaw = Number(opts?.timeoutSeconds);
    const timeoutSeconds =
      Number.isFinite(timeoutRaw) && timeoutRaw > 0 ? timeoutRaw : 2;
    const result = await requestHubStatus(client, {
      subscriberName,
      subscriberProductName: opts?.subscriberProductName,
      subscriberActor: opts?.subscriberActor,
      topic: opts?.topic,
      targetActor: '*',
      timeoutSeconds,
    });
    return mapInferenceServersFromStatusResult(result);
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    return HUB_INFERENCE_SERVERS.map((server) => ({
      server,
      probe: { online: false, items: [], error, instances: [] },
      instances: [],
    }));
  }
}

/**
 * Publish a URL-file job (dicom-send / nifti-send) to a pinned product instance.
 * Requires ``targetSubscriberName`` so multi-server products do not fan out.
 * @param {{ publish: (args: Record<string, unknown>) => Promise<unknown> }} client
 * @param {{
 *   targetProductName: string,
 *   targetSubscriberName: string,
 *   hubEvent: string,
 *   files: Array<{ url: string, fileName?: string }>,
 *   subscriberName: string,
 *   subscriberProductName?: string,
 *   subscriberActor?: string,
 *   topic: string,
 *   contextExtras?: Record<string, unknown>,
 * }} opts
 * @returns {Promise<{ ok: boolean, detail: string, response?: unknown }>}
 */
export async function publishCastUrlSend(client, opts) {
  const targetProductName = String(opts?.targetProductName || '').trim();
  const targetSubscriberName = String(opts?.targetSubscriberName || '').trim();
  const hubEvent = String(opts?.hubEvent || '').trim();
  const subscriberName = String(opts?.subscriberName || '').trim();
  const topic = String(opts?.topic || '').trim();
  const files = Array.isArray(opts?.files) ? opts.files : [];
  if (!client?.publish) {
    return { ok: false, detail: 'No Hub client' };
  }
  if (!subscriberName) {
    return { ok: false, detail: 'No subscriber name' };
  }
  if (!topic) {
    return { ok: false, detail: 'No Hub topic' };
  }
  if (!targetProductName) {
    return { ok: false, detail: 'No target product' };
  }
  if (!targetSubscriberName) {
    return {
      ok: false,
      detail: 'No target.subscriber.name — refuse product-only fan-out',
    };
  }
  if (!hubEvent) {
    return { ok: false, detail: 'No hub.event' };
  }
  if (!files.length) {
    return { ok: false, detail: 'No volume files' };
  }
  const subscriberProductName = String(opts?.subscriberProductName || '').trim();
  const subscriberActor = String(opts?.subscriberActor || '').trim();
  const contextExtras =
    opts?.contextExtras && typeof opts.contextExtras === 'object'
      ? opts.contextExtras
      : {};
  try {
    const response = await client.publish({
      'subscriber.name': subscriberName,
      ...(subscriberProductName
        ? { 'subscriber.product.name': subscriberProductName }
        : {}),
      ...(subscriberActor ? { 'subscriber.actor': subscriberActor } : {}),
      'target.product.name': targetProductName,
      'target.subscriber.name': targetSubscriberName,
      event: {
        'hub.topic': topic,
        'hub.event': hubEvent,
        context: {
          files: files.map((f) => ({
            url: String(f.url || '').trim(),
            fileName:
              String(f.fileName || 'volume').trim() || 'volume',
          })),
          ...contextExtras,
        },
      },
    });
    const ok = Boolean(response && /** @type {{ ok?: boolean }} */ (response).ok !== false);
    return {
      ok,
      detail: ok
        ? 'published'
        : `publish status ${/** @type {{ status?: number }} */ (response)?.status ?? '?'}`,
      response,
    };
  } catch (err) {
    return {
      ok: false,
      detail: err instanceof Error ? err.message : String(err),
    };
  }
}
