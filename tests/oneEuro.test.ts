import { expect, test } from 'vitest';
import { PointFilter } from '../src/vision/oneEuro';

test('o primeiro ponto passa sem alteração', () => {
  expect(new PointFilter().next({ x: 10, y: 20 }, 0)).toEqual({ x: 10, y: 20 });
});

test('reduz o tremor de uma mão parada', () => {
  const filter = new PointFilter();
  const out: number[] = [];
  for (let i = 0; i < 60; i++) out.push(filter.next({ x: 500 + (i % 2 ? 3 : -3), y: 0 }, i * 33).x);
  const tail = out.slice(20);
  expect(Math.max(...tail) - Math.min(...tail)).toBeLessThan(3);
});

test('acompanha um movimento rápido com atraso menor que um quadro', () => {
  const filter = new PointFilter();
  let x = 0;
  let filtered = 0;
  for (let i = 0; i < 30; i++) {
    x = i * 40;
    filtered = filter.next({ x, y: 0 }, i * 33).x;
  }
  expect(x - filtered).toBeLessThan(40);
});

test('tempo repetido não gera valor inválido', () => {
  const filter = new PointFilter();
  filter.next({ x: 0, y: 0 }, 100);
  const p = filter.next({ x: 10, y: 10 }, 100);
  expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
});
