import type { HandPoints, Point } from '../types';

/** Mão aberta, dedos para cima. Pulso na origem; 1 = distância do pulso à base do dedo médio. */
const TEMPLATE: readonly (readonly [number, number])[] = [
  [0, 0],
  [-0.25, -0.15], [-0.45, -0.35], [-0.6, -0.55], [-0.7, -0.75],
  [-0.25, -0.95], [-0.3, -1.3], [-0.32, -1.5], [-0.33, -1.7],
  [0, -1], [0, -1.4], [0, -1.62], [0, -1.85],
  [0.2, -0.93], [0.22, -1.28], [0.24, -1.5], [0.25, -1.7],
  [0.4, -0.8], [0.45, -1.05], [0.48, -1.22], [0.5, -1.4],
];

export interface SyntheticHand {
  /** Onde fica a ponta do indicador. */
  tip: Point;
  /** Distância polegar-indicador, em tamanhos de mão. */
  gap: number;
  size?: number;
  mirrored?: boolean;
}

/** Monta os 21 pontos de uma mão a partir da ponta do indicador. */
export function syntheticHand({ tip, gap, size = 160, mirrored = false }: SyntheticHand): HandPoints {
  const side = mirrored ? -1 : 1;
  const [tipX, tipY] = TEMPLATE[8]!;
  const points = TEMPLATE.map(([x, y]) => ({
    x: tip.x + (x - tipX) * side * size,
    y: tip.y + (y - tipY) * size,
  }));
  points[4] = { x: tip.x - 0.6 * gap * side * size, y: tip.y + 0.8 * gap * size };
  return points;
}
