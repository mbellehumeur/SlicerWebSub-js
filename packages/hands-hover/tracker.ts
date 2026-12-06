/**
 * Webcam + MediaPipe Hand Landmarker → HandsHover RawHand frames.
 */

import {
  LOG_PREFIX,
  MEDIAPIPE_MODEL_URL,
  MEDIAPIPE_WASM_URL,
} from './config.ts';
import { HAND_CONNECTIONS, type RawHand, type Vec3 } from './gestures/hands.ts';

type HandLandmarkerLike = {
  detectForVideo: (
    video: HTMLVideoElement,
    timestampMs: number
  ) => {
    landmarks?: Array<Array<{ x: number; y: number; z: number }>>;
    worldLandmarks?: Array<Array<{ x: number; y: number; z: number }>>;
    handednesses?: Array<Array<{ score?: number; categoryName?: string }>>;
  };
  close?: () => void;
  setOptions?: (opts: Record<string, unknown>) => Promise<void>;
};

export type TrackerFrame = {
  t: number;
  hands: RawHand[];
  videoWidth: number;
  videoHeight: number;
};

export type TrackerCallbacks = {
  onFrame?: (frame: TrackerFrame) => void;
  onStatus?: (detail: string) => void;
  onError?: (err: Error) => void;
};

function toVec3(p: { x: number; y: number; z: number }): Vec3 {
  return [p.x, p.y, p.z];
}

export class HandTracker {
  private video: HTMLVideoElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private stream: MediaStream | null = null;
  private landmarker: HandLandmarkerLike | null = null;
  private raf = 0;
  private running = false;
  private callbacks: TrackerCallbacks;
  private lastVideoTime = -1;

  constructor(callbacks: TrackerCallbacks = {}) {
    this.callbacks = callbacks;
  }

  async start(opts: {
    video: HTMLVideoElement;
    canvas?: HTMLCanvasElement | null;
    deviceId?: string;
  }): Promise<void> {
    await this.stop();
    this.video = opts.video;
    this.canvas = opts.canvas || null;
    this.callbacks.onStatus?.('Loading MediaPipe…');

    // Keep as a bare CDN URL so esbuild leaves the dynamic import external.
    const visionMod = await import(
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/vision_bundle.mjs'
    );
    const { FilesetResolver, HandLandmarker } = visionMod as {
      FilesetResolver: {
        forVisionTasks: (wasm: string) => Promise<unknown>;
      };
      HandLandmarker: {
        createFromOptions: (
          vision: unknown,
          options: Record<string, unknown>
        ) => Promise<HandLandmarkerLike>;
      };
    };

    const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
    this.landmarker = await HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: MEDIAPIPE_MODEL_URL,
        delegate: 'GPU',
      },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });

    this.callbacks.onStatus?.('Opening camera…');
    const constraints: MediaStreamConstraints = {
      audio: false,
      video: opts.deviceId
        ? { deviceId: { exact: opts.deviceId }, facingMode: 'user' }
        : { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
    };
    this.stream = await navigator.mediaDevices.getUserMedia(constraints);
    this.video.srcObject = this.stream;
    this.video.playsInline = true;
    this.video.muted = true;
    await this.video.play();

    this.running = true;
    this.callbacks.onStatus?.('Tracking');
    this.loop();
  }

  async stop(): Promise<void> {
    this.running = false;
    if (this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) track.stop();
      this.stream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
    }
    try {
      this.landmarker?.close?.();
    } catch {
      /* ignore */
    }
    this.landmarker = null;
    this.lastVideoTime = -1;
  }

  private loop = (): void => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);
    const video = this.video;
    const landmarker = this.landmarker;
    if (!video || !landmarker || video.readyState < 2) return;
    if (video.currentTime === this.lastVideoTime) return;
    this.lastVideoTime = video.currentTime;

    try {
      const result = landmarker.detectForVideo(video, performance.now());
      const hands: RawHand[] = [];
      const landmarks = result.landmarks || [];
      const world = result.worldLandmarks || [];
      const handed = result.handednesses || [];
      for (let i = 0; i < landmarks.length; i++) {
        const lm = landmarks[i].map(toVec3);
        // Mirror X so image coords match HandsHover (selfie-style).
        const mirrored: Vec3[] = lm.map(([x, y, z]) => [1 - x, y, z]);
        const wlm = world[i] ? world[i].map(toVec3) : null;
        const score = Number(handed[i]?.[0]?.score ?? 0.9);
        hands.push({ lm: mirrored, wlm, score });
      }
      const frame: TrackerFrame = {
        t: performance.now() / 1000,
        hands,
        videoWidth: video.videoWidth,
        videoHeight: video.videoHeight,
      };
      this.drawOverlay(frame);
      this.callbacks.onFrame?.(frame);
    } catch (err) {
      console.error(`${LOG_PREFIX} detect failed`, err);
      this.callbacks.onError?.(
        err instanceof Error ? err : new Error(String(err))
      );
    }
  };

  private drawOverlay(frame: TrackerFrame): void {
    const canvas = this.canvas;
    const video = this.video;
    if (!canvas || !video) return;
    const w = canvas.clientWidth || video.clientWidth || frame.videoWidth;
    const h = canvas.clientHeight || video.clientHeight || frame.videoHeight;
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);

    for (const hand of frame.hands) {
      ctx.strokeStyle = 'rgba(80, 220, 140, 0.9)';
      ctx.lineWidth = 2;
      for (const [a, b] of HAND_CONNECTIONS) {
        const pa = hand.lm[a];
        const pb = hand.lm[b];
        if (!pa || !pb) continue;
        ctx.beginPath();
        ctx.moveTo(pa[0] * w, pa[1] * h);
        ctx.lineTo(pb[0] * w, pb[1] * h);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255, 220, 80, 0.95)';
      for (const p of hand.lm) {
        ctx.beginPath();
        ctx.arc(p[0] * w, p[1] * h, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

export async function listVideoInputs(): Promise<MediaDeviceInfo[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices.filter((d) => d.kind === 'videoinput');
}
