import {
  matchesHubProduct,
  messageProductName,
  messageSubscriberName,
  productNameFromStatusResponseItem,
  type CastMessage,
  type CastRequestResponseItem,
} from '@slicer-hub/client';

/** True when a Hub product name is the reporting app (`RPT`, not `RPT-CDA`). */
export function isReportingHubProduct(productName: string): boolean {
  return matchesHubProduct(productName, 'reporting');
}

export function reportingOnlineFromSubscribers(
  subscribers: ReadonlySet<string>
): boolean {
  return subscribers.size > 0;
}

export function clearReportingSubscribers(
  subscribers: Set<string>
): boolean {
  if (subscribers.size === 0) {
    return false;
  }
  subscribers.clear();
  return true;
}

export function markReportingSubscriber(
  subscribers: Set<string>,
  subscriber: string,
  productName: string
): boolean {
  const name = String(subscriber || '').trim();
  if (!name || !isReportingHubProduct(productName)) {
    return false;
  }
  if (subscribers.has(name)) {
    return false;
  }
  subscribers.add(name);
  return true;
}

export function markReportingFromMessage(
  subscribers: Set<string>,
  message: CastMessage | Record<string, unknown>
): boolean {
  const subscriber = messageSubscriberName(message);
  if (!subscriber) {
    return false;
  }
  return markReportingSubscriber(
    subscribers,
    subscriber,
    messageProductName(message)
  );
}

export function applyReportingFromStatusResponses(
  subscribers: Set<string>,
  responses: Array<CastRequestResponseItem | Record<string, unknown>>
): boolean {
  if (!Array.isArray(responses)) {
    return false;
  }
  let changed = false;
  for (const item of responses) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const row = item as CastRequestResponseItem;
    const subscriber = String(row.subscriber ?? '').trim();
    if (
      markReportingSubscriber(
        subscribers,
        subscriber,
        productNameFromStatusResponseItem(row)
      )
    ) {
      changed = true;
    }
  }
  return changed;
}

export function removeReportingSubscriber(
  subscribers: Set<string>,
  subscriber: string
): boolean {
  const name = String(subscriber || '').trim();
  if (!name || !subscribers.has(name)) {
    return false;
  }
  subscribers.delete(name);
  return true;
}
