import {
  GetRequestDataType,
  SUPPORTED_GET_REQUEST_TYPES,
} from './types';

export type CapturedImage = {
  contentType: 'image/png' | 'image/jpeg';
  data: string;
  width: number;
  height: number;
};

export type CaptureViewportOptions = {
  viewportId?: string;
  renderViewport?: (viewportId: string) => void;
};

export const HUB_VIEW_THUMBNAIL_MAX_WIDTH = 160;

export function extractBase64FromDataUrl(dataUrl: string): string {
  const marker = 'base64,';
  const idx = dataUrl.indexOf(marker);
  return idx >= 0 ? dataUrl.slice(idx + marker.length) : '';
}

export function captureCanvasThumbnailBase64(
  sourceCanvas: HTMLCanvasElement,
  maxWidth = HUB_VIEW_THUMBNAIL_MAX_WIDTH,
  mimeType: 'image/png' | 'image/jpeg' = 'image/png',
  quality?: number
): CapturedImage | null {
  const width = sourceCanvas.width;
  const height = sourceCanvas.height;
  if (width <= 0 || height <= 0) {
    return null;
  }
  const scale = Math.min(1, maxWidth / width);
  const outWidth = Math.max(1, Math.round(width * scale));
  const outHeight = Math.max(1, Math.round(height * scale));
  const tmp = document.createElement('canvas');
  tmp.width = outWidth;
  tmp.height = outHeight;
  const ctx = tmp.getContext('2d');
  if (!ctx) {
    return null;
  }
  ctx.drawImage(sourceCanvas, 0, 0, outWidth, outHeight);
  return encodeCanvas(tmp, mimeType, quality);
}

function encodeCanvas(
  canvas: HTMLCanvasElement,
  mimeType: 'image/png' | 'image/jpeg',
  quality?: number
): CapturedImage | null {
  try {
    const dataUrl =
      mimeType === 'image/jpeg'
        ? canvas.toDataURL(mimeType, quality)
        : canvas.toDataURL(mimeType);
    const data = extractBase64FromDataUrl(dataUrl);
    return data
      ? {
          contentType: mimeType,
          data,
          width: canvas.width,
          height: canvas.height,
        }
      : null;
  } catch {
    return null;
  }
}

export function getViewportRoot(viewportId: string): Element | null {
  if (typeof document === 'undefined' || !viewportId) {
    return null;
  }
  const escaped = CSS.escape(viewportId);
  return (
    document.querySelector(`[data-viewport-uid="${escaped}"]`) ||
    document.querySelector(`[data-viewport-id="${escaped}"]`) ||
    document.querySelector(`[data-viewportid="${escaped}"]`)
  );
}

function listViewportCanvases(root: Element): HTMLCanvasElement[] {
  return Array.from(root.querySelectorAll<HTMLCanvasElement>('canvas')).filter(
    canvas => canvas.width > 0 && canvas.height > 0
  );
}

function largestCanvas(
  canvases: HTMLCanvasElement[]
): HTMLCanvasElement | null {
  if (!canvases.length) {
    return null;
  }
  return canvases.reduce((best, canvas) => {
    const bestArea = best.width * best.height;
    const area = canvas.width * canvas.height;
    return area > bestArea ? canvas : best;
  });
}

/** Composite every canvas in the viewport onto a 2D canvas (WebGL-safe). */
export function compositeViewportCanvases(
  root: Element
): HTMLCanvasElement | null {
  const canvases = listViewportCanvases(root);
  const base = largestCanvas(canvases);
  if (!base) {
    return null;
  }
  const out = document.createElement('canvas');
  out.width = base.width;
  out.height = base.height;
  const ctx = out.getContext('2d');
  if (!ctx) {
    return null;
  }
  try {
    ctx.drawImage(base, 0, 0, out.width, out.height);
  } catch {
    return null;
  }
  for (const canvas of canvases) {
    if (canvas === base) {
      continue;
    }
    try {
      ctx.drawImage(canvas, 0, 0, out.width, out.height);
    } catch {
      /* overlay canvas may be tainted or not yet painted */
    }
  }
  return out;
}

function isLikelyViewportOverlaySvg(
  svg: SVGSVGElement,
  root: Element
): boolean {
  const svgRect = svg.getBoundingClientRect();
  const rootRect = root.getBoundingClientRect();
  if (svgRect.width <= 0 || svgRect.height <= 0) {
    return false;
  }
  if (rootRect.width <= 0 || rootRect.height <= 0) {
    return true;
  }
  return (
    svgRect.width >= rootRect.width * 0.5 &&
    svgRect.height >= rootRect.height * 0.5
  );
}

function loadSvgAsImage(svg: SVGSVGElement): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    let settled = false;
    const finish = (img: HTMLImageElement | null) => {
      if (settled) {
        return;
      }
      settled = true;
      resolve(img);
    };
    const timer = window.setTimeout(() => finish(null), 250);
    try {
      const clone = svg.cloneNode(true) as SVGSVGElement;
      if (!clone.getAttribute('xmlns')) {
        clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      }
      const xml = new XMLSerializer().serializeToString(clone);
      const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        window.clearTimeout(timer);
        URL.revokeObjectURL(url);
        finish(img);
      };
      img.onerror = () => {
        window.clearTimeout(timer);
        URL.revokeObjectURL(url);
        finish(null);
      };
      img.src = url;
    } catch {
      window.clearTimeout(timer);
      finish(null);
    }
  });
}

async function compositeSvgOverlays(
  root: Element,
  target: HTMLCanvasElement
): Promise<void> {
  const ctx = target.getContext('2d');
  if (!ctx) {
    return;
  }
  const overlays = Array.from(root.querySelectorAll('svg')).filter(svg =>
    isLikelyViewportOverlaySvg(svg, root)
  );
  for (const svg of overlays) {
    const img = await loadSvgAsImage(svg);
    if (!img) {
      continue;
    }
    try {
      ctx.drawImage(img, 0, 0, target.width, target.height);
    } catch {
      /* overlay composite is best-effort */
    }
  }
}

export function getCanvasForViewportId(
  viewportId: string
): HTMLCanvasElement | null {
  const root = getViewportRoot(viewportId);
  if (!root) {
    return null;
  }
  return compositeViewportCanvases(root) || largestCanvas(listViewportCanvases(root));
}

export function captureViewportThumbnailPng(viewportId: string) {
  const canvas = getCanvasForViewportId(viewportId);
  if (!canvas) {
    return null;
  }
  return captureCanvasThumbnailBase64(canvas);
}

export function getPreferredViewerCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const canvases = Array.from(
    document.querySelectorAll<HTMLCanvasElement>('canvas')
  ).filter(canvas => canvas.width > 0 && canvas.height > 0);
  if (!canvases.length) {
    return null;
  }
  return (
    canvases.find(c =>
      c.closest(
        '.viewport-element, .cornerstone-viewport-element, [data-viewport-id], [data-viewport-uid], [data-viewportid]'
      )
    ) ||
    canvases[0] ||
    null
  );
}

function waitForAnimationFrame(): Promise<void> {
  return new Promise(resolve => {
    let settled = false;
    const finish = () => {
      if (settled) {
        return;
      }
      settled = true;
      resolve();
    };
    // Background tabs throttle rAF; hub GET timeout is 2s, so never wait on rAF alone.
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => finish());
    }
    window.setTimeout(finish, 50);
  });
}

async function captureViewportCanvas(
  options?: CaptureViewportOptions
): Promise<HTMLCanvasElement | null> {
  const viewportId = options?.viewportId?.trim() || '';
  if (viewportId) {
    try {
      options?.renderViewport?.(viewportId);
    } catch {
      /* capture still uses the last painted frame */
    }
    await waitForAnimationFrame();
    const root = getViewportRoot(viewportId);
    if (root) {
      const composited = compositeViewportCanvases(root);
      if (composited) {
        await compositeSvgOverlays(root, composited);
        return composited;
      }
    }
  }
  return getPreferredViewerCanvas();
}

export function normalizeGetRequestDataType(
  value: unknown
): GetRequestDataType | null {
  if (typeof value !== 'string') {
    return null;
  }
  const normalized = value.trim().toUpperCase() as GetRequestDataType;
  return SUPPORTED_GET_REQUEST_TYPES.includes(normalized) ? normalized : null;
}

function mimeAndQuality(dataType: GetRequestDataType): {
  mimeType: 'image/png' | 'image/jpeg';
  quality?: number;
  thumbnail: boolean;
} {
  if (dataType === 'PNGTHUMBNAIL') {
    return { mimeType: 'image/png', thumbnail: true };
  }
  if (dataType === 'JPGTHUMBNAIL') {
    return { mimeType: 'image/jpeg', quality: 0.85, thumbnail: true };
  }
  if (dataType === 'JPGFULLSIZE') {
    return { mimeType: 'image/jpeg', quality: 0.92, thumbnail: false };
  }
  return { mimeType: 'image/png', thumbnail: false };
}

export function contentTypeForGetRequest(
  dataType: GetRequestDataType
): 'image/png' | 'image/jpeg' {
  return mimeAndQuality(dataType).mimeType;
}

export async function buildGetRequestImagePayload(
  dataType: GetRequestDataType,
  options?: CaptureViewportOptions
): Promise<CapturedImage | null> {
  const source = await captureViewportCanvas(options);
  if (!source) {
    return null;
  }
  const { mimeType, quality, thumbnail } = mimeAndQuality(dataType);
  if (thumbnail) {
    return captureCanvasThumbnailBase64(
      source,
      HUB_VIEW_THUMBNAIL_MAX_WIDTH,
      mimeType,
      quality
    );
  }
  return encodeCanvas(source, mimeType, quality);
}
