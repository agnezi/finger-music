import { expect, test } from 'vitest';
import { syntheticHand } from '../src/debug/syntheticHand';
import { isPinching, pinchGap, pinchPoint } from '../src/instrument/pinch';

const at = { x: 400, y: 300 };

test('a distância não depende do tamanho da mão na imagem', () => {
  expect(pinchGap(syntheticHand({ tip: at, gap: 0.3, size: 80 }))).toBeCloseTo(0.3);
  expect(pinchGap(syntheticHand({ tip: at, gap: 0.3, size: 300 }))).toBeCloseTo(0.3);
});

test('fecha abaixo de 0,25 e só abre acima de 0,40', () => {
  expect(isPinching(false, 0.3)).toBe(false);
  expect(isPinching(false, 0.2)).toBe(true);
  expect(isPinching(true, 0.3)).toBe(true);
  expect(isPinching(true, 0.45)).toBe(false);
});

test('o ponto da pinça fica entre o polegar e o indicador', () => {
  const p = pinchPoint(syntheticHand({ tip: at, gap: 0.5, size: 100 }));
  expect(p.x).toBeCloseTo(385);
  expect(p.y).toBeCloseTo(320);
});
