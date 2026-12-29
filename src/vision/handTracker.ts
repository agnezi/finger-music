import { config } from '../config';
import { distance } from '../instrument/geometry';
import { handSize } from '../instrument/pinch';
import { WRIST, type Frame, type HandPoints, type TrackedHand } from '../types';

interface Track {
  id: number;
  points: HandPoints;
  lastSeen: number;
}

/**
 * Dá uma identidade estável a cada mão. O MediaPipe não garante a ordem da lista e às vezes
 * erra o rótulo esquerda/direita, então as mãos são casadas pela posição do pulso.
 */
export class HandTracker {
  private tracks: Track[] = [];
  private nextId = 1;

  constructor(private readonly frame: Frame) {}

  update(detections: readonly HandPoints[], now: number): TrackedHand[] {
    const { lostAfterMs, maxJump } = config.tracking;
    this.tracks = this.tracks.filter((track) => now - track.lastSeen <= lostAfterMs);

    const hands = withoutDuplicates(detections);
    const pairs = this.tracks
      .flatMap((track) => hands.map((points) => ({
        track, points, jump: distance(track.points[WRIST]!, points[WRIST]!),
      })))
      .filter((pair) => pair.jump <= maxJump * this.frame.width)
      .sort((p, q) => p.jump - q.jump);

    const seen = new Set<Track>();
    const matched = new Set<HandPoints>();
    for (const { track, points } of pairs) {
      if (seen.has(track) || matched.has(points)) continue;
      track.points = points;
      track.lastSeen = now;
      seen.add(track);
      matched.add(points);
    }
    for (const points of hands) {
      if (matched.has(points)) continue;
      const track = { id: this.nextId++, points, lastSeen: now };
      this.tracks.push(track);
      seen.add(track);
    }
    return this.tracks.map((track) => ({ id: track.id, points: track.points, visible: seen.has(track) }));
  }
}

function withoutDuplicates(detections: readonly HandPoints[]): HandPoints[] {
  const kept: HandPoints[] = [];
  for (const points of detections) {
    const limit = config.tracking.duplicateDistance * handSize(points);
    if (!kept.some((other) => meanDistance(points, other) < limit)) kept.push(points);
  }
  return kept;
}

function meanDistance(p: HandPoints, q: HandPoints): number {
  return p.reduce((sum, point, i) => sum + distance(point, q[i]!), 0) / p.length;
}
