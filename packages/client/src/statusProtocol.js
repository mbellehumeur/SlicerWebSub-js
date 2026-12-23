/** Wire product names used by TotalSegmentator service providers. */
export const TOTAL_SEGMENTATOR_PRODUCT_ALIASES = [
  'TOTALSEG',
  'TOTAL_SEGMENTATOR',
  'TOTAL-SEGMENTATOR',
];

export const LUNG_SCREENING_PRODUCT_ALIASES = [
  'LUNGSCREENING',
  'LUNG_SCREENING',
];

export const NEURO_SEG_PRODUCT_ALIASES = [
  'NEURO_SEG',
  'NEUROSEG',
  'NEURO-SEG',
];

export const DENTAL_SEG_PRODUCT_ALIASES = [
  'DENTAL_SEG',
  'DENTALSEG',
  'DENTAL-SEG',
  'DENTALSEGMENTATOR',
];

export const TORCHXRAYVISION_PRODUCT_ALIASES = [
  'TORCHXRAYVISION',
  'TXRV',
  'TORCH_XRAY_VISION',
  'TORCH-XRAY-VISION',
];

export const FLEXRAY_PRODUCT_ALIASES = ['FLEXRAY', 'FLEX_RAY', 'FLEX-RAY'];

export const TANGERINE_PRODUCT_ALIASES = ['TANGERINE'];

export const IMPACTSEG_PRODUCT_ALIASES = ['IMPACTSEG'];

export const FENNECSEG_PRODUCT_ALIASES = ['FENNECSEG', 'FENNEC_SEG', 'FENNEC-SEG'];

/** Exact wire name. Do not add NNUNET_EUCAIM / NNUNET-EUCAIM (those are EUCAIM). */
export const NNUNET_PRODUCT_ALIASES = ['NNUNET'];

export const MHUB_PRODUCT_ALIASES = ['MHUB', 'MHUB_AI', 'MHUBAI'];

export const EUCAIM_PRODUCT_ALIASES = ['EUCAIM', 'NNUNET_EUCAIM', 'NNUNET-EUCAIM'];

export const VOX2SEGLAM_PRODUCT_ALIASES = [
  'VOX2SEGLAM',
  'VOX2_SEG_LAM',
  'VOX2-SEG-LAM',
];

export function normalizeProductToken(name) {
  return String(name || '')
    .trim()
    .toUpperCase()
    .replace(/-/g, '_');
}

function productMatchesAliases(name, aliases) {
  const normalized = normalizeProductToken(name);
  if (!normalized) {
    return false;
  }
  const compact = normalized.replace(/_/g, '');
  return aliases.some((alias) => {
    const token = normalizeProductToken(alias);
    return token === normalized || token.replace(/_/g, '') === compact;
  });
}

export function isTotalSegmentatorProduct(name) {
  return productMatchesAliases(name, TOTAL_SEGMENTATOR_PRODUCT_ALIASES);
}

export function isLungScreeningProduct(name) {
  return productMatchesAliases(name, LUNG_SCREENING_PRODUCT_ALIASES);
}

export function isNeuroSegProduct(name) {
  return productMatchesAliases(name, NEURO_SEG_PRODUCT_ALIASES);
}

export function isDentalSegProduct(name) {
  return productMatchesAliases(name, DENTAL_SEG_PRODUCT_ALIASES);
}

export function isTorchXrayVisionProduct(name) {
  return productMatchesAliases(name, TORCHXRAYVISION_PRODUCT_ALIASES);
}

export function isFlexrayProduct(name) {
  return productMatchesAliases(name, FLEXRAY_PRODUCT_ALIASES);
}

export function isTangerineProduct(name) {
  return productMatchesAliases(name, TANGERINE_PRODUCT_ALIASES);
}

export function isImpactsegProduct(name) {
  return productMatchesAliases(name, IMPACTSEG_PRODUCT_ALIASES);
}

export function isFennecsegProduct(name) {
  return productMatchesAliases(name, FENNECSEG_PRODUCT_ALIASES);
}

export function isNnunetProduct(name) {
  return productMatchesAliases(name, NNUNET_PRODUCT_ALIASES);
}

export function isMhubProduct(name) {
  return productMatchesAliases(name, MHUB_PRODUCT_ALIASES);
}

export function isEucaimProduct(name) {
  return productMatchesAliases(name, EUCAIM_PRODUCT_ALIASES);
}

export function isVox2seglamProduct(name) {
  return productMatchesAliases(name, VOX2SEGLAM_PRODUCT_ALIASES);
}

export function isInferenceProduct(name) {
  return (
    isMhubProduct(name) ||
    isEucaimProduct(name) ||
    isVox2seglamProduct(name) ||
    isTotalSegmentatorProduct(name) ||
    isLungScreeningProduct(name) ||
    isNeuroSegProduct(name) ||
    isDentalSegProduct(name) ||
    isTorchXrayVisionProduct(name) ||
    isFlexrayProduct(name) ||
    isTangerineProduct(name) ||
    isImpactsegProduct(name) ||
    isFennecsegProduct(name) ||
    isNnunetProduct(name)
  );
}

export function statusItemValue(items, key) {
  if (!Array.isArray(items)) {
    return undefined;
  }
  const needle = String(key).trim().toLowerCase();
  const match = items.find((entry) => {
    if (!entry || typeof entry !== 'object') {
      return false;
    }
    const itemKey = String(entry.key ?? '')
      .trim()
      .toLowerCase();
    return itemKey === needle;
  });
  if (!match) {
    return undefined;
  }
  const value = match.value;
  return typeof value === 'string' ? value.trim() : undefined;
}

export function isStatusPayloadOnline(data) {
  if (!data || typeof data !== 'object') {
    return false;
  }
  if (data.source !== 'status') {
    return false;
  }
  const availability = statusItemValue(data.items, 'availability');
  if (availability) {
    return availability.toLowerCase() === 'online';
  }
  return Array.isArray(data.items) && data.items.length > 0;
}

export function productNameFromStatusResponseItem(item) {
  const fromEnvelope = String(item?.productName ?? '').trim();
  if (fromEnvelope) {
    return fromEnvelope;
  }
  const data = item?.data;
  if (data && typeof data === 'object') {
    const fromPayload = String(data.product ?? '').trim();
    if (fromPayload) {
      return fromPayload;
    }
  }
  return '';
}

function productAvailableFromStatusResponses(responses, matchProduct) {
  if (!Array.isArray(responses)) {
    return false;
  }
  return responses.some((item) => {
    const product = productNameFromStatusResponseItem(item);
    return matchProduct(product) && isStatusPayloadOnline(item.data);
  });
}

export function totalSegmentatorAvailableFromStatusResponses(responses) {
  return productAvailableFromStatusResponses(
    responses,
    isTotalSegmentatorProduct
  );
}

export function lungScreeningAvailableFromStatusResponses(responses) {
  return productAvailableFromStatusResponses(responses, isLungScreeningProduct);
}

export function neuroSegAvailableFromStatusResponses(responses) {
  return productAvailableFromStatusResponses(responses, isNeuroSegProduct);
}

export function dentalSegAvailableFromStatusResponses(responses) {
  return productAvailableFromStatusResponses(responses, isDentalSegProduct);
}

export function torchXrayVisionAvailableFromStatusResponses(responses) {
  return productAvailableFromStatusResponses(
    responses,
    isTorchXrayVisionProduct
  );
}

export function tangerineAvailableFromStatusResponses(responses) {
  return productAvailableFromStatusResponses(responses, isTangerineProduct);
}

export function impactsegAvailableFromStatusResponses(responses) {
  return productAvailableFromStatusResponses(responses, isImpactsegProduct);
}

export function fennecsegAvailableFromStatusResponses(responses) {
  return productAvailableFromStatusResponses(responses, isFennecsegProduct);
}

export function nnunetAvailableFromStatusResponses(responses) {
  return productAvailableFromStatusResponses(responses, isNnunetProduct);
}

export function mhubAvailableFromStatusResponses(responses) {
  return productAvailableFromStatusResponses(responses, isMhubProduct);
}

export function eucaimAvailableFromStatusResponses(responses) {
  return productAvailableFromStatusResponses(responses, isEucaimProduct);
}

export function vox2seglamAvailableFromStatusResponses(responses) {
  return productAvailableFromStatusResponses(responses, isVox2seglamProduct);
}

export function isStatusRequestDataType(value) {
  if (typeof value !== 'string') {
    return false;
  }
  return value.trim().toUpperCase() === 'STATUS';
}
