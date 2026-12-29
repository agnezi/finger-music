import type { AirString } from '../instrument/instrument';
import { noteName } from '../music/notes';
import type { Point, Segment } from '../types';

interface Vibration {
  startedAt: number;
  along: number;
  strength: number;
}

const STEPS = 48;
const MODES = [1, 2, 3];
const DECAY_MS = 650;
const CYCLES_PER_SECOND = 8;

/** Fios finos que acompanham a corda vibrando: quanto se afastam e em que atraso. */
const STRANDS = [
  { reach: 1.5, lag: 0.4 },
  { reach: -1.3, lag: 0.9 },
  { reach: 0.9, lag: 1.6 },
  { reach: -0.7, lag: 2.3 },
];

const GLOW = [
  { width: 26, alpha: 0.16 },
  { width: 14, alpha: 0.3 },
  { width: 7, alpha: 0.6 },
];

export class StringView {
  private readonly vibrations = new Map<number, Vibration>();

  pluck(id: number, along: number, strength: number, now: number): void {
    this.vibrations.set(id, { startedAt: now, along, strength });
  }

  /** Com `locked`, as pontas perdem o brilho que convida a agarrar. */
  draw(ctx: CanvasRenderingContext2D, strings: readonly AirString[], locked: boolean, now: number, unit: number): void {
    for (const string of strings) {
      this.drawString(ctx, string, this.vibrations.get(string.id), string.doomed, locked, now, unit);
      drawLabel(ctx, string, unit);
    }
    for (const id of this.vibrations.keys()) {
      if (!strings.some((string) => string.id === id)) this.vibrations.delete(id);
    }
  }

  private drawString(
    ctx: CanvasRenderingContext2D, segment: Segment, vibration: Vibration | undefined,
    doomed: boolean, locked: boolean, now: number, unit: number,
  ): void {
    const wave = vibration ? waveOf(segment, vibration, now, unit) : null;
    const glow = doomed ? '#ff2a2a' : '#9a7bff';

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const main = pathOf(segment, wave && ((x) => wave.at(x, 0)));
    ctx.strokeStyle = glow;
    for (const { width, alpha } of GLOW) {
      ctx.globalAlpha = alpha;
      ctx.lineWidth = width * unit;
      ctx.stroke(main);
    }
    if (wave) {
      ctx.strokeStyle = '#ffe9d6';
      ctx.lineWidth = 1.2 * unit;
      ctx.globalAlpha = 0.6 * wave.energy;
      for (const { reach, lag } of STRANDS) ctx.stroke(pathOf(segment, (x) => reach * wave.at(x, lag)));
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = doomed ? '#ffb0b0' : '#ffffff';
    ctx.lineWidth = 3 * unit;
    ctx.stroke(main);

    if (!locked) {
      ctx.lineWidth = 1.5 * unit;
      ctx.stroke(glint(segment.a, 10 * unit));
      ctx.stroke(glint(segment.b, 10 * unit));
    }
    ctx.restore();
  }
}

function waveOf({ a, b }: Segment, { startedAt, along, strength }: Vibration, now: number, unit: number) {
  const age = Math.max(now - startedAt, 0);
  const energy = Math.exp(-age / DECAY_MS);
  if (energy < 0.01) return null;
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const amplitude = Math.min(34 * unit, length * 0.09) * strength;
  const phase = (age / 1000) * CYCLES_PER_SECOND * 2 * Math.PI;
  return {
    energy,
    at: (x: number, lag: number) => amplitude * MODES.reduce((sum, n) => {
      const share = Math.sin(n * Math.PI * along) / n;
      return sum + share * Math.sin(n * Math.PI * x) * Math.cos(n * phase - lag) * energy ** n;
    }, 0),
  };
}

function pathOf({ a, b }: Segment, displacement: ((x: number) => number) | null): Path2D {
  const path = new Path2D();
  path.moveTo(a.x, a.y);
  if (displacement) {
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = -(b.y - a.y) / length;
    const ny = (b.x - a.x) / length;
    for (let i = 1; i < STEPS; i++) {
      const x = i / STEPS;
      const d = displacement(x);
      path.lineTo(a.x + (b.x - a.x) * x + nx * d, a.y + (b.y - a.y) * x + ny * d);
    }
  }
  path.lineTo(b.x, b.y);
  return path;
}

/** Brilho em cruz que mostra onde agarrar. */
function glint({ x, y }: Point, size: number): Path2D {
  const path = new Path2D();
  path.moveTo(x - size * 0.6, y);
  path.lineTo(x + size * 0.6, y);
  path.moveTo(x, y - size);
  path.lineTo(x, y + size);
  return path;
}

/** O nome cresce enquanto a corda está na mão, para dar para mirar na nota. */
function drawLabel(ctx: CanvasRenderingContext2D, string: AirString, unit: number): void {
  const size = (string.held ? 40 : 24) * unit;
  const x = (string.a.x + string.b.x) / 2;
  const y = (string.a.y + string.b.y) / 2 - 20 * unit;
  ctx.save();
  ctx.font = `700 ${size}px Menlo, ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * 0.18;
  ctx.strokeStyle = 'rgb(0 0 0 / 0.55)';
  ctx.strokeText(noteName(string.midi), x, y);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(noteName(string.midi), x, y);
  ctx.restore();
}
