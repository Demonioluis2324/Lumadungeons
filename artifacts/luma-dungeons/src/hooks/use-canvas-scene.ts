import { useEffect, type RefObject } from 'react';
import type { Ctx2D } from '../game/render';

/** Return false to stop the animation loop. */
export type SceneFrame = (time: number, dt: number) => boolean | void;

export type Scene = {
  frame: SceneFrame;
  dispose?: () => void;
};

type Options = {
  /** While this ref is true the loop keeps running but no frame is drawn. */
  pausedRef?: RefObject<boolean>;
  /** Disable interpolation to keep pixel art crisp. */
  pixelated?: boolean;
  /** Clamp for the per-frame delta in seconds, to survive tab switches. */
  maxDelta?: number;
};

/**
 * Owns the requestAnimationFrame lifecycle for a canvas: builds the scene once
 * the canvas is mounted, drives it with a clamped delta, and tears everything
 * down on unmount.
 */
export function useCanvasScene(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  createScene: (ctx: Ctx2D, canvas: HTMLCanvasElement) => Scene,
  options: Options = {},
) {
  const { pausedRef, pixelated, maxDelta = 0.1 } = options;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (pixelated) ctx.imageSmoothingEnabled = false;

    const scene = createScene(ctx, canvas);
    let lastTime = performance.now();
    let frameId = 0;
    let running = true;

    const loop = (time: number) => {
      if (!running) return;
      frameId = requestAnimationFrame(loop);

      if (pausedRef?.current) {
        lastTime = time;
        return;
      }

      const dt = Math.min((time - lastTime) / 1000, maxDelta);
      lastTime = time;

      if (scene.frame(time, dt) === false) {
        running = false;
        cancelAnimationFrame(frameId);
      }
    };

    frameId = requestAnimationFrame(loop);

    return () => {
      running = false;
      cancelAnimationFrame(frameId);
      scene.dispose?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
