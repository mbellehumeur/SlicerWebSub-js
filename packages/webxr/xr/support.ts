export type XrMode = 'immersive-ar' | 'immersive-vr';

export interface XrSystemLike {
  isSessionSupported(mode: XrMode): Promise<boolean>;
  requestSession(mode: XrMode, init: XRSessionInit): Promise<XRSession>;
}

export const XR_SESSION_INIT: XRSessionInit = {
  optionalFeatures: ['local-floor', 'hand-tracking'],
};

export async function xrMode(
  xr: XrSystemLike | undefined
): Promise<XrMode | null> {
  if (!xr) return null;
  try {
    if (await xr.isSessionSupported('immersive-ar')) return 'immersive-ar';
    if (await xr.isSessionSupported('immersive-vr')) return 'immersive-vr';
  } catch {
    // ignored
  }
  return null;
}

export const browserXr = (): XrSystemLike | undefined =>
  (globalThis.navigator as { xr?: XrSystemLike } | undefined)?.xr;
