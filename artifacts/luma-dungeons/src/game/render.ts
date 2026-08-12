export type Ctx2D = CanvasRenderingContext2D;

export function createOffscreenCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Failed to create offscreen 2d context');
  return { canvas, ctx };
}

export function fillRect(
  ctx: Ctx2D,
  color: string,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

export function strokeRect(
  ctx: Ctx2D,
  color: string,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  ctx.strokeStyle = color;
  ctx.strokeRect(x, y, w, h);
}

export function fillCircle(
  ctx: Ctx2D,
  color: string,
  x: number,
  y: number,
  radius: number,
) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

/** Background track plus a proportional foreground fill, clamped to 0..1. */
export function drawMeter(
  ctx: Ctx2D,
  options: {
    x: number;
    y: number;
    w: number;
    h: number;
    ratio: number;
    fill: string;
    track: string;
  },
) {
  const { x, y, w, h, ratio, fill, track } = options;
  fillRect(ctx, track, x, y, w, h);
  fillRect(ctx, fill, x, y, w * Math.max(0, Math.min(1, ratio)), h);
}

export function drawPixelText(
  ctx: Ctx2D,
  text: string,
  x: number,
  y: number,
  options: { size: number; color: string; centered?: boolean } = {
    size: 12,
    color: '#fff',
  },
) {
  ctx.font = `${options.size}px "Press Start 2P"`;
  ctx.fillStyle = options.color;
  const drawX = options.centered ? x - ctx.measureText(text).width / 2 : x;
  ctx.fillText(text, drawX, y);
}

/** Radial gradient disc, used both for light masks and additive glows. */
export function drawRadialGlow(
  ctx: Ctx2D,
  x: number,
  y: number,
  radius: number,
  options: { inner?: string; outer?: string; innerRadius?: number } = {},
) {
  const {
    inner = 'rgba(255,255,255,1)',
    outer = 'rgba(255,255,255,0)',
    innerRadius = 0,
  } = options;
  const grad = ctx.createRadialGradient(x, y, innerRadius, x, y, radius);
  grad.addColorStop(0, inner);
  grad.addColorStop(1, outer);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

/** Wooden stick with a flame on top; `scale` keeps the pixel proportions. */
export function drawTorch(ctx: Ctx2D, x: number, y: number, scale = 1) {
  fillRect(ctx, '#8B4513', x - 2 * scale, y - 5 * scale, 4 * scale, 12 * scale);
  fillRect(ctx, '#ff8c00', x - 3 * scale, y - 8 * scale, 6 * scale, 6 * scale);
}

export function withTransform(ctx: Ctx2D, draw: () => void) {
  ctx.save();
  draw();
  ctx.restore();
}
