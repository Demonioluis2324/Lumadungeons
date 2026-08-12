export type Point = { x: number; y: number };

export function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function angleBetween(from: Point, to: Point) {
  return Math.atan2(to.y - from.y, to.x - from.x);
}

export function vectorFromAngle(angle: number, length = 1) {
  return { x: Math.cos(angle) * length, y: Math.sin(angle) * length };
}

export function normalize(dx: number, dy: number) {
  if (dx === 0 && dy === 0) return { dx: 0, dy: 0 };
  const len = Math.hypot(dx, dy);
  return { dx: dx / len, dy: dy / len };
}

export function randomSigned(range: number) {
  return (Math.random() - 0.5) * range;
}
