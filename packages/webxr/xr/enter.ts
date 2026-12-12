import type { WebGLRenderer } from 'three';
import { XR_SESSION_INIT, type XrMode, type XrSystemLike } from './support.ts';

export async function enterXr(
  renderer: WebGLRenderer,
  xr: XrSystemLike,
  mode: XrMode,
  onEnd: () => void
): Promise<boolean> {
  let session: XRSession;
  try {
    session = await xr.requestSession(mode, XR_SESSION_INIT);
  } catch {
    return false;
  }
  const onSessionEnd = () => {
    renderer.setAnimationLoop(null);
    onEnd();
  };
  session.addEventListener('end', onSessionEnd, { once: true });
  try {
    await renderer.xr.setSession(session);
    return true;
  } catch {
    await session.end().catch(() => undefined);
    return false;
  }
}
