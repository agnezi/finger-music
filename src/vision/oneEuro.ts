import { config } from '../config';
import type { Point } from '../types';

/** Peso do valor novo em um filtro passa-baixa com a frequência de corte dada. */
function weight(cutoff: number, dt: number): number {
  const r = 2 * Math.PI * cutoff * dt;
  return r / (r + 1);
}

/** Filtro One Euro (Casiez et al., 2012): firme com a mão parada, solto com ela em movimento. */
export class PointFilter {
  private value: Point | null = null;
  private velocity: Point = { x: 0, y: 0 };
  private time = 0;

  next(raw: Point, now: number): Point {
    if (!this.value) {
      this.value = { ...raw };
      this.time = now;
      return this.value;
    }
    const dt = (now - this.time) / 1000;
    if (dt <= 0) return this.value;
    this.time = now;

    const { minCutoff, beta, derivativeCutoff } = config.smoothing;
    const previous = this.value;
    const vw = weight(derivativeCutoff, dt);
    this.velocity = {
      x: this.velocity.x + vw * ((raw.x - previous.x) / dt - this.velocity.x),
      y: this.velocity.y + vw * ((raw.y - previous.y) / dt - this.velocity.y),
    };
    const speed = Math.hypot(this.velocity.x, this.velocity.y);
    const w = weight(minCutoff + beta * speed, dt);
    this.value = {
      x: previous.x + w * (raw.x - previous.x),
      y: previous.y + w * (raw.y - previous.y),
    };
    return this.value;
  }
}
