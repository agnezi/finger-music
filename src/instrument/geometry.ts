import type { Point, Segment } from '../types';

export function distance(p: Point, q: Point): number {
  return Math.hypot(p.x - q.x, p.y - q.y);
}

export function lerp(p: Point, q: Point, t: number): Point {
  return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
}

/** Posição de um ponto visto a partir da corda. */
export interface Projection {
  /** 0 na ponta `a`, 1 na ponta `b`. */
  along: number;
  /** Distância perpendicular em pixels; o sinal diz de que lado está. */
  offset: number;
}

export function project(p: Point, { a, b }: Segment): Projection {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) return { along: 0, offset: distance(p, a) };
  const px = p.x - a.x;
  const py = p.y - a.y;
  return { along: (px * dx + py * dy) / length ** 2, offset: (dx * py - dy * px) / length };
}

/**
 * Diz onde, ao longo da corda (0 a 1), o dedo a cruzou entre dois instantes, ou null.
 * Cada projeção é feita contra a corda daquele instante, então vale também para corda em movimento.
 */
export function crossing(before: Projection, after: Projection): number | null {
  if (before.offset < 0 === after.offset < 0) return null;
  const t = before.offset / (before.offset - after.offset);
  const along = before.along + (after.along - before.along) * t;
  return along >= 0 && along <= 1 ? along : null;
}

export function distanceToSegment(p: Point, segment: Segment): number {
  const along = Math.min(Math.max(project(p, segment).along, 0), 1);
  return distance(p, lerp(segment.a, segment.b, along));
}
