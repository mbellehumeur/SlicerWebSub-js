/** Known Hub client product matchers (presence badges, peer tracking). */

/**
 * @param {string} productName
 * @returns {string}
 */
export function normalizeHubProductName(productName) {
  return String(productName || '')
    .trim()
    .toUpperCase();
}

/**
 * @type {Record<string, (product: string) => boolean>}
 */
export const HUB_PRODUCT_MATCHERS = Object.freeze({
  ira: (p) => p === 'SLICERLIVE-IRA' || p.startsWith('SLICERLIVE-IRA'),
  ohif: (p) => p === 'OHIF' || p.startsWith('OHIF'),
  volview: (p) => p === 'VOLVIEW' || p.startsWith('VOLVIEW'),
  slicer: (p) =>
    p === '3DSLICER-ID' ||
    p === 'SLICER-HUB' ||
    p.startsWith('3DSLICER') ||
    p.startsWith('SLICER-HUB'),
  /** slicer-mirror Four-Up LiveScene stream client (not desktop Image Display). */
  slicerMirror: (p) =>
    p === 'SLICER-MIRROR' || p.startsWith('SLICER-MIRROR'),
  mhub: (p) =>
    p === 'MHUB' ||
    p.startsWith('MHUB') ||
    p === 'MHUB_AI' ||
    p.startsWith('MHUB_AI') ||
    p === 'MHUBAI' ||
    p.startsWith('MHUBAI'),
  eucaim: (p) =>
    p === 'EUCAIM' ||
    p.startsWith('EUCAIM') ||
    p === 'NNUNET_EUCAIM' ||
    p.startsWith('NNUNET_EUCAIM') ||
    p === 'NNUNET-EUCAIM' ||
    p.startsWith('NNUNET-EUCAIM'),
  vox2seglam: (p) =>
    p === 'VOX2SEGLAM' ||
    p.startsWith('VOX2SEGLAM') ||
    p === 'VOX2_SEG_LAM' ||
    p.startsWith('VOX2_SEG_LAM') ||
    p === 'VOX2-SEG-LAM' ||
    p.startsWith('VOX2-SEG-LAM'),
  lung: (p) => p === 'LUNGSCREENING' || p.startsWith('LUNGSCREENING'),
  totalseg: (p) =>
    p === 'TOTALSEG' ||
    p.startsWith('TOTALSEG') ||
    p === 'TOTAL_SEGMENTATOR' ||
    p.startsWith('TOTAL_SEGMENTATOR') ||
    p === 'TOTAL-SEGMENTATOR' ||
    p.startsWith('TOTAL-SEGMENTATOR'),
  neuro: (p) =>
    p === 'NEURO_SEG' ||
    p.startsWith('NEURO_SEG') ||
    p === 'NEUROSEG' ||
    p.startsWith('NEUROSEG'),
  dental: (p) =>
    p === 'DENTAL_SEG' ||
    p.startsWith('DENTAL_SEG') ||
    p === 'DENTALSEG' ||
    p.startsWith('DENTALSEG') ||
    p === 'DENTALSEGMENTATOR' ||
    p.startsWith('DENTALSEGMENTATOR'),
  txrv: (p) =>
    p === 'TORCHXRAYVISION' ||
    p.startsWith('TORCHXRAYVISION') ||
    p === 'TXRV' ||
    p.startsWith('TXRV') ||
    p === 'TORCH_XRAY_VISION' ||
    p.startsWith('TORCH_XRAY_VISION') ||
    p === 'TORCH-XRAY-VISION' ||
    p.startsWith('TORCH-XRAY-VISION'),
  flexray: (p) =>
    p === 'FLEXRAY' ||
    p.startsWith('FLEXRAY') ||
    p === 'FLEX_RAY' ||
    p.startsWith('FLEX_RAY'),
  tangerine: (p) => p === 'TANGERINE' || p.startsWith('TANGERINE'),
  impactseg: (p) =>
    p === 'IMPACTSEG' ||
    p.startsWith('IMPACTSEG') ||
    p === 'IMPACT_SEG' ||
    p.startsWith('IMPACT_SEG') ||
    p === 'IMPACT-SEG' ||
    p.startsWith('IMPACT-SEG'),
  fennecseg: (p) =>
    p === 'FENNECSEG' ||
    p.startsWith('FENNECSEG') ||
    p === 'FENNEC_SEG' ||
    p.startsWith('FENNEC_SEG') ||
    p === 'FENNEC-SEG' ||
    p.startsWith('FENNEC-SEG'),
  // Exact match only: NNUNET_EUCAIM / NNUNET-EUCAIM belong to EUCAIM.
  nnunet: (p) => p === 'NNUNET',
  reporting: (p) =>
    p === 'RPT' ||
    (p.startsWith('RPT-') && !p.startsWith('RPT-CDA')) ||
    p === 'CAST-RPT' ||
    (p.startsWith('CAST-RPT-') && !p.startsWith('CAST-RPT-CDA')),
  cda: (p) =>
    p === 'RPT-CDA' ||
    p.startsWith('RPT-CDA') ||
    p === 'CAST-RPT-CDA' ||
    p.startsWith('CAST-RPT-CDA'),
  aira: (p) =>
    p === 'AIRA' ||
    p.startsWith('AIRA-') ||
    p === 'CAST-AIRA' ||
    p.startsWith('CAST-AIRA'),
  classroom: (p) =>
    p === 'CLASSROOM' ||
    p.startsWith('CLASSROOM-') ||
    p === 'CAST-CLASSROOM' ||
    p.startsWith('CAST-CLASSROOM'),
});

/**
 * @param {string} productName
 * @param {keyof typeof HUB_PRODUCT_MATCHERS | string} kind
 */
export function matchesHubProduct(productName, kind) {
  const matcher = HUB_PRODUCT_MATCHERS[kind];
  if (!matcher) {
    return false;
  }
  return matcher(normalizeHubProductName(productName));
}
