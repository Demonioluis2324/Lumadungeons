import { randomSigned } from './geometry';

export type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  c: string;
  s: number;
};

export type Popup = {
  text: string;
  x: number;
  y: number;
  life: number;
  c: string;
};

export function spawnBurst(
  particles: Particle[],
  options: {
    x: number;
    y: number;
    count: number;
    color: string;
    size: number;
    life: number;
    /** Peak absolute velocity of a particle on each axis. */
    spread: number;
    /** Randomize life between life/2 and life instead of using it directly. */
    randomLife?: boolean;
    /** Launch particles upwards only (e.g. chest sparkles). */
    upward?: boolean;
  },
) {
  const { x, y, count, color, size, life, spread, randomLife, upward } = options;
  for (let i = 0; i < count; i++) {
    particles.push({
      x,
      y,
      vx: randomSigned(spread),
      vy: upward ? -(Math.random() * spread) : randomSigned(spread),
      life: randomLife ? life / 2 + Math.random() * (life / 2) : life,
      c: color,
      s: size,
    });
  }
}

export function addPopup(
  popups: Popup[],
  text: string,
  x: number,
  y: number,
  color: string,
  life = 1,
) {
  popups.push({ text, x, y, life, c: color });
}

export function advanceParticles(particles: Particle[], dt: number) {
  return particles.filter(p => {
    p.x += p.vx;
    p.y += p.vy;
    p.life -= dt;
    return p.life > 0;
  });
}

export function advancePopups(popups: Popup[], dt: number, riseSpeed = 25) {
  return popups.filter(p => {
    p.y -= dt * riseSpeed;
    p.life -= dt;
    return p.life > 0;
  });
}
