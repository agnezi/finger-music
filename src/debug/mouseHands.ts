import type { Frame, HandPoints, Point } from '../types';
import { syntheticHand } from './syntheticHand';

const PINCH = 0.05;
const OPEN = 0.9;

/**
 * Simula as mãos com o mouse (?debug=mouse), para testar tudo sem câmera:
 * mover toca, arrastar é uma pinça, e Shift + arrastar são duas pinças que se afastam.
 */
export class MouseHands {
  private cursor: Point | null = null;
  private pressed = false;
  private anchor: Point | null = null;

  constructor(stage: HTMLElement, frame: Frame) {
    const move = (event: PointerEvent) => {
      const box = stage.getBoundingClientRect();
      this.cursor = {
        x: ((event.clientX - box.left) / box.width) * frame.width,
        y: ((event.clientY - box.top) / box.height) * frame.height,
      };
    };
    stage.addEventListener('pointermove', move);
    stage.addEventListener('pointerdown', (event) => {
      if ((event.target as Element).closest('button')) return;
      stage.setPointerCapture(event.pointerId);
      move(event);
      this.pressed = true;
      this.anchor = event.shiftKey ? this.cursor : null;
    });
    stage.addEventListener('pointerup', () => {
      this.pressed = false;
      this.anchor = null;
    });
    stage.addEventListener('pointerleave', () => {
      if (!this.pressed) this.cursor = null;
    });
  }

  read(): HandPoints[] {
    if (!this.cursor) return [];
    const hands = [syntheticHand({ tip: this.cursor, gap: this.pressed ? PINCH : OPEN })];
    if (this.anchor) hands.push(syntheticHand({ tip: this.anchor, gap: PINCH, mirrored: true }));
    return hands;
  }
}
