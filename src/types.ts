export interface Point {
  x: number;
  y: number;
}

export interface Segment {
  a: Point;
  b: Point;
}

/** Tamanho do quadro da câmera, em pixels. */
export interface Frame {
  width: number;
  height: number;
}

/** Os 21 pontos de uma mão, em pixels do quadro já espelhado. */
export type HandPoints = readonly Point[];

export interface TrackedHand {
  id: number;
  points: HandPoints;
  /** Falso enquanto a mão está sumida, mas ainda dentro da tolerância. */
  visible: boolean;
}

/** Índices dos pontos no modelo do MediaPipe. */
export const WRIST = 0;
export const THUMB_TIP = 4;
export const INDEX_BASE = 5;
export const INDEX_TIP = 8;
export const MIDDLE_BASE = 9;
export const PINKY_BASE = 17;
