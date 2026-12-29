import type { HandPoints } from '../types';

const BONES: readonly (readonly [number, number])[] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

/** Desenha o quadro como em um espelho. */
export function drawCameraFrame(ctx: CanvasRenderingContext2D, image: ImageBitmap): void {
  const { width, height } = ctx.canvas;
  ctx.save();
  ctx.setTransform(-1, 0, 0, 1, width, 0);
  ctx.drawImage(image, 0, 0, width, height);
  ctx.restore();
}

export function drawSkeletons(ctx: CanvasRenderingContext2D, hands: readonly HandPoints[]): void {
  const unit = ctx.canvas.width / 1280;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#ff1f1f';
  ctx.lineWidth = 3.5 * unit;
  ctx.fillStyle = '#5bff3a';
  for (const points of hands) {
    ctx.beginPath();
    for (const [from, to] of BONES) {
      ctx.moveTo(points[from]!.x, points[from]!.y);
      ctx.lineTo(points[to]!.x, points[to]!.y);
    }
    ctx.stroke();
    ctx.beginPath();
    for (const { x, y } of points) {
      ctx.moveTo(x + 6 * unit, y);
      ctx.arc(x, y, 6 * unit, 0, 2 * Math.PI);
    }
    ctx.fill();
  }
}
