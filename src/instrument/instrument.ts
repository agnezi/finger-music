import { config } from '../config';
import { lengthToMidi } from '../music/notes';
import { INDEX_TIP, type Frame, type HandPoints, type Point, type Segment, type TrackedHand } from '../types';
import { PointFilter } from '../vision/oneEuro';
import { crossing, distance, distanceToSegment, lerp, project, type Projection } from './geometry';
import { isPinching, pinchGap, pinchPoint } from './pinch';

export interface AirString extends Segment {
  readonly id: number;
  midi: number;
  held: boolean;
  /** Curta demais: some se for solta agora. */
  doomed: boolean;
}

export type InstrumentEvent =
  | { type: 'pinch'; gap: number }
  | { type: 'release'; gap: number }
  | { type: 'create' | 'grab' | 'delete'; string: AirString }
  | {
      type: 'pluck';
      string: AirString;
      /** Onde a corda foi tocada: 0 na ponta `a`, 1 na ponta `b`. */
      along: number;
      point: Point;
      /** Pixels por segundo, perpendicular à corda. */
      speed: number;
      /** Força do toque, de `minVelocity` a 1. */
      velocity: number;
    };

type End = 'a' | 'b';

/** Como a corda estava no último instante em que os dedos não estavam se abrindo. */
interface Firm {
  point: Point;
  midi: number;
  at: number;
}

type Grip =
  | { kind: 'open' }
  /** Pinça fechada no vazio, à espera da outra mão para criar uma corda. */
  | { kind: 'empty' }
  | { kind: 'holding'; string: AirString; end: End; firm: Firm }
  /** Pinça que já fez o que tinha de fazer; só volta a valer depois de abrir. */
  | { kind: 'spent' };

interface HandState {
  grip: Grip;
  filter: PointFilter;
  pinch: Point;
  /** Distância polegar-indicador no quadro anterior. */
  gap: number;
  /** Última posição do indicador em relação a cada corda. */
  projections: Map<number, Projection>;
  projectedAt: number;
  /** Cordas que esta mão acabou de soltar e ainda não pode tocar, e até quando no mínimo. */
  blocked: Map<number, number>;
  lastPluck: Map<number, number>;
}

/** Transforma mãos em cordas e toques. Não conhece câmera, tela nem som. */
export class Instrument {
  strings: AirString[] = [];
  private locked = false;
  private hands = new Map<number, HandState>();
  private nextId = 1;

  constructor(private readonly frame: Frame) {}

  update(hands: readonly TrackedHand[], now: number): InstrumentEvent[] {
    const events: InstrumentEvent[] = [];
    const visible = hands.filter((hand) => hand.visible);

    this.forgetMissing(hands);
    for (const hand of visible) this.updateGrip(this.stateOf(hand.id), hand.points, now, events);
    this.createBetween(visible.map((hand) => this.stateOf(hand.id)), now, events);
    this.updateStrings(now, events);
    for (const hand of visible) this.updatePlucks(this.stateOf(hand.id), hand.points, now, events);
    return events;
  }

  /** Apaga tudo e volta a permitir criar: sem cordas não há o que tocar. */
  clear(): void {
    this.strings = [];
    this.letGo();
    this.locked = false;
  }

  /** Só tocar: as cordas ficam travadas, e a mão toca com os dedos em qualquer posição. */
  get playOnly(): boolean {
    return this.locked;
  }

  setPlayOnly(on: boolean): void {
    this.locked = on;
    this.letGo();
  }

  /** Solta tudo sem esperar os dedos abrirem. A pinça atual só volta a valer depois de abrir. */
  private letGo(): void {
    for (const hand of this.hands.values()) {
      if (hand.grip.kind === 'holding') hand.blocked.set(hand.grip.string.id, 0);
      if (hand.grip.kind !== 'open') hand.grip = { kind: 'spent' };
    }
  }

  private stateOf(id: number): HandState {
    let state = this.hands.get(id);
    if (!state) {
      state = {
        grip: { kind: 'open' },
        filter: new PointFilter(),
        pinch: { x: 0, y: 0 },
        gap: 0,
        projections: new Map(),
        projectedAt: 0,
        blocked: new Map(),
        lastPluck: new Map(),
      };
      this.hands.set(id, state);
    }
    return state;
  }

  private forgetMissing(hands: readonly TrackedHand[]): void {
    for (const id of this.hands.keys()) {
      if (!hands.some((hand) => hand.id === id)) this.hands.delete(id);
    }
  }

  private updateGrip(hand: HandState, points: HandPoints, now: number, events: InstrumentEvent[]): void {
    const gap = pinchGap(points);
    const opening = gap > hand.gap + config.pinch.openingStep;
    hand.gap = gap;
    const wasPinching = hand.grip.kind !== 'open';
    const pinching = isPinching(wasPinching, gap);

    if (this.playOnly) {
      hand.grip = { kind: pinching ? 'spent' : 'open' };
      return;
    }

    if (!pinching) {
      if (!wasPinching) return;
      this.release(hand, points[INDEX_TIP]!, now);
      events.push({ type: 'release', gap });
      return;
    }

    if (!wasPinching) {
      hand.filter = new PointFilter();
      hand.projections.clear();
      events.push({ type: 'pinch', gap });
    }
    hand.pinch = hand.filter.next(pinchPoint(points), now);

    if (!wasPinching) {
      const target = this.nearestFreeEnd(hand.pinch);
      hand.grip = target
        ? { kind: 'holding', ...target, firm: { point: hand.pinch, midi: target.string.midi, at: now } }
        : { kind: 'empty' };
      if (target) events.push({ type: 'grab', string: target.string });
    }
    if (hand.grip.kind !== 'holding') return;
    hand.grip.string[hand.grip.end] = { ...hand.pinch };
    if (!opening) hand.grip.firm = { point: hand.pinch, midi: hand.grip.string.midi, at: now };
  }

  private release(hand: HandState, tip: Point, now: number): void {
    const { clearDistance, releaseGraceMs } = config.pluck;
    hand.blocked = new Map(
      this.strings
        .filter((string) => distanceToSegment(tip, string) <= clearDistance * this.frame.width)
        .map((string) => [string.id, now]),
    );
    if (hand.grip.kind === 'holding') {
      const { string, end, firm } = hand.grip;
      hand.blocked.set(string.id, now + releaseGraceMs);
      // Abrir os dedos afasta o polegar e puxaria a ponta junto, trocando a nota ao soltar.
      if (now - firm.at <= config.pinch.releaseRewindMs) {
        string[end] = { ...firm.point };
        string.midi = firm.midi;
      }
    }
    hand.grip = { kind: 'open' };
  }

  private nearestFreeEnd(p: Point): { string: AirString; end: End } | null {
    let best: { string: AirString; end: End } | null = null;
    let bestDistance = config.strings.grabRadius * this.frame.width;
    for (const string of this.strings) {
      for (const end of ['a', 'b'] as const) {
        const d = distance(p, string[end]);
        if (d <= bestDistance && !this.isHeld(string, end)) {
          best = { string, end };
          bestDistance = d;
        }
      }
    }
    return best;
  }

  private isHeld(string: AirString, end?: End): boolean {
    return [...this.hands.values()].some(
      ({ grip }) => grip.kind === 'holding' && grip.string === string && (!end || grip.end === end),
    );
  }

  private createBetween(hands: HandState[], now: number, events: InstrumentEvent[]): void {
    const [first, second] = hands.filter((hand) => hand.grip.kind === 'empty');
    if (!first || !second) return;
    const length = distance(first.pinch, second.pinch) / this.frame.width;
    if (length < config.strings.createLength) return;

    const string: AirString = {
      id: this.nextId++,
      a: { ...first.pinch },
      b: { ...second.pinch },
      midi: lengthToMidi(length),
      held: true,
      doomed: false,
    };
    this.strings.push(string);
    const { midi } = string;
    first.grip = { kind: 'holding', string, end: 'a', firm: { point: first.pinch, midi, at: now } };
    second.grip = { kind: 'holding', string, end: 'b', firm: { point: second.pinch, midi, at: now } };
    events.push({ type: 'create', string });
  }

  private updateStrings(now: number, events: InstrumentEvent[]): void {
    for (const string of this.strings) {
      const length = distance(string.a, string.b) / this.frame.width;
      string.midi = lengthToMidi(length, string.midi);
      string.held = this.isHeld(string);
      string.doomed = length < config.strings.deleteLength;
      if (string.doomed && !string.held) events.push({ type: 'delete', string });
    }
    this.strings = this.strings.filter((string) => string.held || !string.doomed);
    for (const { grip } of this.hands.values()) {
      if (grip.kind === 'holding' && grip.firm.at === now) grip.firm.midi = grip.string.midi;
    }
  }

  private updatePlucks(hand: HandState, points: HandPoints, now: number, events: InstrumentEvent[]): void {
    if (hand.grip.kind !== 'open' && !this.playOnly) return;
    const { clearDistance, cooldownMs, maxSpeed, minSpeed, minVelocity } = config.pluck;
    const { width } = this.frame;
    const tip = points[INDEX_TIP]!;
    const dt = (now - hand.projectedAt) / 1000;
    const projections = new Map<number, Projection>();

    for (const string of this.strings) {
      const after = project(tip, string);
      projections.set(string.id, after);

      const blockedUntil = hand.blocked.get(string.id);
      if (blockedUntil !== undefined) {
        const clear = distanceToSegment(tip, string) > clearDistance * width;
        if (clear && now >= blockedUntil) hand.blocked.delete(string.id);
        continue;
      }
      const before = hand.projections.get(string.id);
      if (!before || dt <= 0) continue;
      const along = crossing(before, after);
      if (along === null || this.inDeadZone(string, along)) continue;

      const speed = Math.abs(after.offset - before.offset) / dt;
      const relative = speed / width;
      if (relative < minSpeed) continue;
      if (now - (hand.lastPluck.get(string.id) ?? -Infinity) < cooldownMs) continue;

      hand.lastPluck.set(string.id, now);
      const force = Math.min((relative - minSpeed) / (maxSpeed - minSpeed), 1);
      events.push({
        type: 'pluck',
        string,
        along,
        point: lerp(string.a, string.b, along),
        speed,
        velocity: minVelocity + (1 - minVelocity) * force,
      });
    }
    hand.projections = projections;
    hand.projectedAt = now;
  }

  /** Junto às pontas ficam os dedos que seguram a corda; ali não se toca. */
  private inDeadZone(string: AirString, along: number): boolean {
    const { endDeadZone, endDeadZoneMaxShare } = config.pluck;
    const length = distance(string.a, string.b);
    const share = Math.min((endDeadZone * this.frame.width) / length, endDeadZoneMaxShare);
    return along < share || along > 1 - share;
  }
}
