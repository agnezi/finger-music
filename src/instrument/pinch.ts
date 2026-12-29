import { config } from '../config';
import {
  INDEX_BASE, INDEX_TIP, MIDDLE_BASE, PINKY_BASE, THUMB_TIP, WRIST,
  type HandPoints, type Point,
} from '../types';
import { distance, lerp } from './geometry';

/** Tamanho aparente da mão. A largura da palma cobre o caso da mão apontada para a câmera. */
export function handSize(points: HandPoints): number {
  const palmLength = distance(points[WRIST]!, points[MIDDLE_BASE]!);
  const palmWidth = distance(points[INDEX_BASE]!, points[PINKY_BASE]!);
  return Math.max(palmLength, palmWidth * 1.3, 1);
}

/** Distância entre polegar e indicador, em tamanhos de mão. */
export function pinchGap(points: HandPoints): number {
  return distance(points[THUMB_TIP]!, points[INDEX_TIP]!) / handSize(points);
}

export function isPinching(wasPinching: boolean, gap: number): boolean {
  return gap < (wasPinching ? config.pinch.exit : config.pinch.enter);
}

export function pinchPoint(points: HandPoints): Point {
  return lerp(points[THUMB_TIP]!, points[INDEX_TIP]!, 0.5);
}
